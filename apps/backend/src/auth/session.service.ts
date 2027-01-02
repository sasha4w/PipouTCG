import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as cookie from 'cookie';
import { createHmac } from 'crypto';
import type { User } from '../users/user.entity';
import { UsersService } from '../users/users.service';
import type { JwtPayload, SessionUser, SocketUser } from './auth-user';
import { SSE_TICKET_TTL, sseTicketSecret } from './sse-ticket';

/** Ce que l'authentification lit et écrit sur une socket, tous namespaces confondus. */
interface AuthSocket {
  handshake: {
    headers: { cookie?: string };
    auth?: Record<string, unknown>;
  };
  data: Partial<SocketUser>;
}

interface AuthServer {
  use(
    middleware: (socket: AuthSocket, next: (err?: Error) => void) => void,
  ): unknown;
}

export interface SocketAuthOptions {
  /** Message reçu par le client dans `connect_error`. */
  rejectMessage: string;
  /** Namespace réservé aux admins (sandbox). */
  adminOnly?: boolean;
}

/**
 * Jetons de session. Chaque jeton porte une empreinte du mot de passe : changer
 * de mot de passe ou supprimer le compte invalide donc tous les jetons émis
 * avant, sans rien stocker en base.
 */
@Injectable()
export class SessionService {
  private readonly logger = new Logger(SessionService.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  /** `expiresIn` en secondes, ou une durée comme `'30d'`. */
  sign(
    user: Pick<User, 'id' | 'username' | 'is_admin' | 'password'>,
    expiresIn: number | '1d' | '30d',
  ): string {
    const payload: JwtPayload = {
      sub: user.id,
      username: user.username,
      is_admin: user.is_admin,
      pwd: this.fingerprint(user.password),
    };
    return this.jwtService.sign(payload, { secret: this.secret, expiresIn });
  }

  /** Ticket à usage SSE : 2 min, signé avec un secret distinct de la session. */
  signSseTicket(user: SessionUser): string {
    return this.jwtService.sign(
      { sub: user.userId, is_admin: user.isAdmin, pwd: user.pwd },
      { secret: sseTicketSecret(this.secret), expiresIn: SSE_TICKET_TTL },
    );
  }

  /**
   * Compte d'un jeton dont la signature est déjà vérifiée, ou null si le compte
   * n'existe plus ou si son mot de passe a changé depuis.
   */
  async findUser(
    payload: Pick<JwtPayload, 'sub'> & { pwd?: string },
  ): Promise<User | null> {
    if (!payload.pwd) return null;
    const user = await this.usersService.findByIdWithPassword(
      Number(payload.sub),
    );
    return user && this.fingerprint(user.password) === payload.pwd
      ? user
      : null;
  }

  /**
   * Vérifie la session avant la connexion au namespace et pose l'identité dans
   * `socket.data`. Un middleware, et non `handleConnection` : Socket.io
   * l'attend, donc aucun message n'arrive d'un socket sans identité. Un refus
   * parvient au client en `connect_error`, sans reconnexion automatique.
   */
  authenticateSockets(server: AuthServer, options: SocketAuthOptions): void {
    server.use((socket, next) => {
      void this.readSocketUser(
        socket.handshake.headers.cookie,
        socket.handshake.auth?.token,
      ).then((user) => {
        if (!user || (options.adminOnly && !user.isAdmin)) {
          next(new Error(options.rejectMessage));
          return;
        }
        Object.assign(socket.data, user);
        next();
      });
    });
  }

  /**
   * Utilisateur d'un handshake Socket.io, ou null. Jeton lu dans le cookie,
   * sinon dans `auth.token` (navigateurs qui bloquent les cookies tiers).
   */
  async readSocketUser(
    cookieHeader: string | undefined,
    authToken?: unknown,
  ): Promise<SocketUser | null> {
    const token =
      cookie.parse(cookieHeader ?? '')['token'] ||
      (typeof authToken === 'string' ? authToken : undefined);
    if (!token) return null;

    let payload: JwtPayload;
    try {
      payload = this.jwtService.verify<JwtPayload>(token, {
        secret: this.secret,
      });
    } catch {
      return null;
    }
    try {
      const user = await this.findUser(payload);
      return (
        user && {
          userId: user.id,
          username: user.username,
          isAdmin: user.is_admin,
        }
      );
    } catch (err) {
      this.logger.error('Vérification de session impossible', err);
      return null;
    }
  }

  private get secret(): string {
    return this.configService.getOrThrow<string>('JWT_SECRET');
  }

  /** HMAC et non simple hash : le contenu d'un JWT est lisible par son porteur. */
  private fingerprint(passwordHash: string): string {
    return createHmac('sha256', this.secret)
      .update(`session:${passwordHash}`)
      .digest('base64url')
      .slice(0, 22);
  }
}
