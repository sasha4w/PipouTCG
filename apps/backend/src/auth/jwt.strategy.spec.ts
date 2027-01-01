import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { JwtStrategy } from './jwt.strategy';
import { sseTicketSecret } from './sse-ticket';
import type { DeletedUsersCache } from '../users/deleted-users.cache';
import type { AuthUser, JwtPayload } from './auth-user';

const SECRET = 'secret-de-test-assez-long-pour-hs256';

type Opts = {
  jwtFromRequest: (req: Request) => string | null;
  secretOrKeyProvider: (
    req: Request,
    raw: string,
    done: (err: unknown, secret: string) => void,
  ) => void;
};

describe('JwtStrategy', () => {
  const jwt = new JwtService();
  const isDeleted = jest.fn().mockResolvedValue(false);
  const strategy = new JwtStrategy(
    { getOrThrow: () => SECRET } as unknown as ConfigService,
    { isDeleted } as unknown as DeletedUsersCache,
  ) as unknown as {
    _jwtFromRequest: Opts['jwtFromRequest'];
    _secretOrKeyProvider: Opts['secretOrKeyProvider'];
    validate: (p: JwtPayload) => Promise<AuthUser>;
  };

  const req = (r: Partial<Request>) =>
    ({ headers: {}, query: {}, path: '/x', ...r }) as Request;
  const secretFor = (r: Request, token: string) => {
    let out = '';
    strategy._secretOrKeyProvider(r, token, (_e, s) => {
      out = s;
    });
    return out;
  };

  it('lit le jeton du cookie en priorité', () => {
    expect(
      strategy._jwtFromRequest(
        req({
          cookies: { token: 'c' },
          headers: { authorization: 'Bearer h' },
        }),
      ),
    ).toBe('c');
  });

  it('lit le jeton du header Authorization: Bearer', () => {
    const r = req({ headers: { authorization: 'Bearer abc' } });
    expect(strategy._jwtFromRequest(r)).toBe('abc');
    expect(secretFor(r, 'abc')).toBe(SECRET);
  });

  it('accepte un ticket en query sur une route /events, avec le secret SSE', () => {
    const r = req({ query: { token: 't' }, path: '/transactions/events' });
    expect(strategy._jwtFromRequest(r)).toBe('t');
    expect(secretFor(r, 't')).toBe(sseTicketSecret(SECRET));
  });

  it('refuse un jeton en query hors des routes /events', () => {
    const r = req({ query: { token: 't' }, path: '/users/me' });
    expect(strategy._jwtFromRequest(r)).toBeNull();
  });

  it('valide le jeton d’un compte actif', async () => {
    isDeleted.mockResolvedValueOnce(false);
    await expect(
      strategy.validate({ sub: 4, is_admin: false } as JwtPayload),
    ).resolves.toEqual({ userId: 4, isAdmin: false });
  });

  it('refuse le jeton d’un compte supprimé', async () => {
    isDeleted.mockResolvedValueOnce(true);
    await expect(
      strategy.validate({ sub: 4, is_admin: false } as JwtPayload),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('un jeton de session passé en query est rejeté (secret SSE différent)', () => {
    const session = jwt.sign({ sub: 1 }, { secret: SECRET });
    const r = req({ query: { token: session }, path: '/notifications/events' });
    expect(() => {
      jwt.verify(session, { secret: secretFor(r, session) });
    }).toThrow();
  });
});
