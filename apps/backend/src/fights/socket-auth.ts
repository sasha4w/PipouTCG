import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { JwtService } from '@nestjs/jwt';
import * as cookie from 'cookie';
import type { DeletedUsersCache } from '../users/deleted-users.cache';

export interface SocketUser {
  userId: number;
  username: string;
  isAdmin: boolean;
}

/**
 * Utilisateur authentifié d'un handshake Socket.io, ou null. Jeton lu dans le
 * cookie, sinon dans `auth.token` (navigateurs qui bloquent les cookies tiers).
 */
export function readSocketUser(
  cookieHeader: string | undefined,
  jwt: JwtService,
  secret: string,
  authToken?: unknown,
): SocketUser | null {
  const token =
    cookie.parse(cookieHeader ?? '')['token'] ||
    (typeof authToken === 'string' ? authToken : undefined);
  if (!token) return null;
  try {
    const payload = jwt.verify<{
      sub: number;
      username: string;
      is_admin?: boolean;
    }>(token, { secret });
    return {
      userId: Number(payload.sub),
      username: payload.username,
      isAdmin: payload.is_admin === true,
    };
  } catch {
    return null;
  }
}

/** Comme `readSocketUser`, mais null aussi quand le compte a été supprimé. */
export async function readLiveSocketUser(
  cookieHeader: string | undefined,
  jwt: JwtService,
  secret: string,
  authToken: unknown,
  deletedUsers: Pick<DeletedUsersCache, 'isDeleted'>,
): Promise<SocketUser | null> {
  const user = readSocketUser(cookieHeader, jwt, secret, authToken);
  if (!user) return null;
  return (await deletedUsers.isDeleted(user.userId)) ? null : user;
}

export interface SocketAuthOptions {
  /** Message reçu par le client dans `connect_error`. */
  rejectMessage: string;
  /** Namespace réservé aux admins (sandbox). */
  adminOnly?: boolean;
}

/** Ce que le middleware lit et écrit sur un socket, quel que soit le namespace. */
interface AuthenticatedSocket {
  handshake: { headers: { cookie?: string }; auth?: { token?: unknown } };
  data: Partial<SocketUser>;
}

const authLogger = new Logger('SocketAuth');

/**
 * Middleware Socket.io (`server.use`) : il s'exécute avant l'événement
 * `connection`, donc aucun message ne peut arriver sur un socket sans
 * identité. Refus (jeton absent ou invalide, compte supprimé, base
 * injoignable, non-admin sur un namespace admin) : `next(err)`, que le client
 * reçoit en `connect_error` sans reconnexion automatique.
 */
export function socketAuthMiddleware(
  jwt: JwtService,
  config: Pick<ConfigService, 'getOrThrow'>,
  deletedUsers: Pick<DeletedUsersCache, 'isDeleted'>,
  options: SocketAuthOptions,
): (socket: AuthenticatedSocket, next: (err?: Error) => void) => void {
  return (socket, next) => {
    readLiveSocketUser(
      socket.handshake.headers.cookie,
      jwt,
      config.getOrThrow<string>('JWT_SECRET'),
      socket.handshake.auth?.token,
      deletedUsers,
    ).then(
      (user) => {
        if (!user || (options.adminOnly && !user.isAdmin)) {
          next(new Error(options.rejectMessage));
          return;
        }
        socket.data.userId = user.userId;
        socket.data.username = user.username;
        socket.data.isAdmin = user.isAdmin;
        next();
      },
      (err: unknown) => {
        authLogger.error(
          `Handshake refusé, compte non vérifiable : ${String(err)}`,
        );
        next(new Error(options.rejectMessage));
      },
    );
  };
}
