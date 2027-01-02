import type { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { User } from '../users/user.entity';
import type { UsersService } from '../users/users.service';
import type { JwtPayload, SocketUser } from './auth-user';
import { SessionService } from './session.service';
import { sseTicketSecret } from './sse-ticket';

const SECRET = 'secret-de-test-assez-long-pour-hs256';

describe('SessionService', () => {
  const jwt = new JwtService();
  const bob = {
    id: 4,
    username: 'Bob',
    is_admin: false,
    password: '$2b$hash-1',
  } as User;
  let stored: User | null;
  const users = { findByIdWithPassword: jest.fn() };
  const service = new SessionService(users as unknown as UsersService, jwt, {
    getOrThrow: () => SECRET,
  } as unknown as ConfigService);

  beforeEach(() => {
    stored = { ...bob };
    users.findByIdWithPassword.mockImplementation(() =>
      Promise.resolve(stored),
    );
  });

  const payloadOf = (token: string) =>
    jwt.verify<JwtPayload & { exp: number; iat: number }>(token, {
      secret: SECRET,
    });

  it('accepte un jeton tant que le mot de passe ne change pas', async () => {
    const payload = payloadOf(service.sign(bob, '1d'));
    await expect(service.findUser(payload)).resolves.toEqual(stored);
  });

  it('refuse un jeton émis avant un changement de mot de passe', async () => {
    const payload = payloadOf(service.sign(bob, '30d'));
    stored = { ...bob, password: '$2b$hash-2' };
    await expect(service.findUser(payload)).resolves.toBeNull();
  });

  it('refuse un jeton de compte supprimé ou disparu', async () => {
    const payload = payloadOf(service.sign(bob, '30d'));
    stored = { ...bob, password: '!' };
    await expect(service.findUser(payload)).resolves.toBeNull();
    stored = null;
    await expect(service.findUser(payload)).resolves.toBeNull();
  });

  it('refuse un ancien jeton sans empreinte', async () => {
    await expect(service.findUser({ sub: 4 })).resolves.toBeNull();
  });

  it('ne met pas le hash du mot de passe dans le jeton', () => {
    expect(JSON.stringify(payloadOf(service.sign(bob, '1d')))).not.toContain(
      bob.password,
    );
  });

  it('accepte une durée en secondes', () => {
    const { exp, iat } = payloadOf(service.sign(bob, 600));
    expect(exp - iat).toBe(600);
  });

  it('ticket SSE : 2 min, secret à part, même empreinte', () => {
    const { pwd } = payloadOf(service.sign(bob, '1d'));
    const ticket = service.signSseTicket({
      userId: 4,
      isAdmin: false,
      pwd,
      exp: 0,
    });
    expect(() => payloadOf(ticket)).toThrow();
    const read = jwt.verify<JwtPayload & { exp: number; iat: number }>(ticket, {
      secret: sseTicketSecret(SECRET),
    });
    expect(read).toMatchObject({ sub: 4, pwd });
    expect(read.exp - read.iat).toBe(120);
  });

  describe('readSocketUser', () => {
    const expected = { userId: 4, username: 'Bob', isAdmin: false };

    it('lit le cookie, sinon auth.token', async () => {
      const token = service.sign(bob, '1d');
      await expect(
        service.readSocketUser(`autre=1; token=${token}`),
      ).resolves.toEqual(expected);
      await expect(service.readSocketUser(undefined, token)).resolves.toEqual(
        expected,
      );
    });

    it('rend null sans jeton, ou avec un jeton invalide ou mal typé', async () => {
      const foreign = jwt.sign({ sub: 4, pwd: 'x' }, { secret: 'autre' });
      await expect(service.readSocketUser(undefined)).resolves.toBeNull();
      await expect(
        service.readSocketUser('token=pas-un-jwt'),
      ).resolves.toBeNull();
      await expect(
        service.readSocketUser(undefined, foreign),
      ).resolves.toBeNull();
      await expect(
        service.readSocketUser(undefined, { x: 1 }),
      ).resolves.toBeNull();
    });

    it('rend null après un changement de mot de passe', async () => {
      const token = service.sign(bob, '1d');
      stored = { ...bob, password: '$2b$hash-2' };
      await expect(
        service.readSocketUser(undefined, token),
      ).resolves.toBeNull();
    });
  });

  describe('authenticateSockets', () => {
    const connect = async (token?: string, adminOnly?: boolean) => {
      let middleware!: Parameters<
        Parameters<SessionService['authenticateSockets']>[0]['use']
      >[0];
      service.authenticateSockets(
        { use: (fn) => (middleware = fn) },
        { rejectMessage: 'refus', adminOnly },
      );
      const socket = {
        handshake: { headers: {}, auth: { token } },
        data: {} as Partial<SocketUser>,
      };
      const error = await new Promise<Error | undefined>((resolve) =>
        middleware(socket, resolve),
      );
      return { error, data: socket.data };
    };
    const refused = { error: new Error('refus'), data: {} };

    it('pose l’utilisateur avant de laisser passer', async () => {
      await expect(connect(service.sign(bob, '1d'))).resolves.toEqual({
        error: undefined,
        data: { userId: 4, username: 'Bob', isAdmin: false },
      });
    });

    it('refuse sans jeton, avec le message du namespace', async () => {
      await expect(connect()).resolves.toEqual(refused);
    });

    it('refuse un compte supprimé (mot de passe remplacé)', async () => {
      const token = service.sign(bob, '30d');
      stored = { ...bob, password: '$2b$hash-inutilisable' };
      await expect(connect(token)).resolves.toEqual(refused);
    });

    it('adminOnly : refuse un joueur, accepte un admin', async () => {
      const token = service.sign(bob, '1d');
      await expect(connect(token, true)).resolves.toEqual(refused);
      stored = { ...bob, is_admin: true };
      await expect(connect(token, true)).resolves.toMatchObject({
        error: undefined,
        data: { userId: 4, isAdmin: true },
      });
    });

    it('une base en panne vaut un refus, pas un plantage', async () => {
      users.findByIdWithPassword.mockRejectedValue(new Error('panne'));
      const log = jest
        .spyOn(service['logger'], 'error')
        .mockImplementation(() => undefined);
      await expect(connect(service.sign(bob, '1d'))).resolves.toEqual(refused);
      expect(log).toHaveBeenCalled();
    });
  });
});
