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
