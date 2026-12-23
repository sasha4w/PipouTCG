import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  readLiveSocketUser,
  readSocketUser,
  socketAuthMiddleware,
} from './socket-auth';

const SECRET = 'secret-de-test-assez-long-pour-hs256';

describe('readSocketUser', () => {
  const jwt = new JwtService();
  const cookieFor = (payload: object) =>
    `autre=1; token=${jwt.sign(payload, { secret: SECRET })}`;

  it("lit l'utilisateur et son droit admin depuis le cookie token", () => {
    expect(
      readSocketUser(
        cookieFor({ sub: 4, username: 'Admin', is_admin: true }),
        jwt,
        SECRET,
      ),
    ).toEqual({ userId: 4, username: 'Admin', isAdmin: true });
  });

  it("un joueur sans is_admin n'est pas admin", () => {
    expect(
      readSocketUser(cookieFor({ sub: 2, username: 'Bob' }), jwt, SECRET)
        ?.isAdmin,
    ).toBe(false);
  });

  it('lit le jeton dans auth.token quand le cookie est bloqué', () => {
    const token = jwt.sign({ sub: 7, username: 'Opera' }, { secret: SECRET });
    expect(readSocketUser(undefined, jwt, SECRET, token)).toEqual({
      userId: 7,
      username: 'Opera',
      isAdmin: false,
    });
  });

  it('rejette un auth.token invalide, mal typé ou signé par un autre secret', () => {
    const foreign = jwt.sign({ sub: 7, username: 'X' }, { secret: 'autre' });
    expect(readSocketUser(undefined, jwt, SECRET, foreign)).toBeNull();
    expect(readSocketUser(undefined, jwt, SECRET, 'nimportequoi')).toBeNull();
    expect(readSocketUser(undefined, jwt, SECRET, { x: 1 })).toBeNull();
  });

  it('renvoie null sans cookie ou avec un jeton invalide', () => {
    expect(readSocketUser(undefined, jwt, SECRET)).toBeNull();
    expect(readSocketUser('token=pas-un-jwt', jwt, SECRET)).toBeNull();
  });
});

describe('readLiveSocketUser', () => {
  const jwt = new JwtService();
  const token = jwt.sign({ sub: 9, username: 'zoe' }, { secret: SECRET });

  it('renvoie l’utilisateur d’un compte actif', async () => {
    const user = await readLiveSocketUser(undefined, jwt, SECRET, token, {
      isDeleted: () => Promise.resolve(false),
    });
    expect(user).toEqual({ userId: 9, username: 'zoe', isAdmin: false });
  });

  it('renvoie null pour un compte supprimé', async () => {
    const user = await readLiveSocketUser(undefined, jwt, SECRET, token, {
      isDeleted: () => Promise.resolve(true),
    });
    expect(user).toBeNull();
  });

  it('renvoie null sans jeton, sans interroger le cache', async () => {
    const isDeleted = jest.fn();
    expect(
      await readLiveSocketUser(undefined, jwt, SECRET, undefined, {
        isDeleted,
      }),
    ).toBeNull();
    expect(isDeleted).not.toHaveBeenCalled();
  });
});

describe('socketAuthMiddleware', () => {
  const jwt = new JwtService();
  const config = { getOrThrow: () => SECRET };
  const tokenOf = (payload: object) => jwt.sign(payload, { secret: SECRET });
  const socketWith = (token?: string) => ({
    handshake: { headers: {}, auth: token ? { token } : {} },
    data: {} as Partial<{ userId: number; username: string; isAdmin: boolean }>,
  });
  /** Lance le middleware et attend son verdict : undefined (accepté) ou l'erreur. */
  const run = (
    middleware: ReturnType<typeof socketAuthMiddleware>,
    socket: ReturnType<typeof socketWith>,
  ) => new Promise<Error | undefined>((resolve) => middleware(socket, resolve));
  const live = { isDeleted: () => Promise.resolve(false) };

  it('accepte un compte actif et renseigne socket.data avant la connexion', async () => {
    const socket = socketWith(tokenOf({ sub: 4, username: 'Bob' }));
    const err = await run(
      socketAuthMiddleware(jwt, config, live, { rejectMessage: 'non' }),
      socket,
    );
    expect(err).toBeUndefined();
    expect(socket.data).toEqual({ userId: 4, username: 'Bob', isAdmin: false });
  });

  it('refuse un handshake sans jeton, avec le message du namespace', async () => {
    const socket = socketWith();
    const err = await run(
      socketAuthMiddleware(jwt, config, live, {
        rejectMessage: 'Non authentifié.',
      }),
      socket,
    );
    expect(err?.message).toBe('Non authentifié.');
    expect(socket.data).toEqual({});
  });

  it('refuse un compte supprimé', async () => {
    const socket = socketWith(tokenOf({ sub: 4, username: 'Bob' }));
    const err = await run(
      socketAuthMiddleware(
        jwt,
        config,
        { isDeleted: () => Promise.resolve(true) },
        { rejectMessage: 'non' },
      ),
      socket,
    );
    expect(err?.message).toBe('non');
    expect(socket.data).toEqual({});
  });

  it('refuse quand la base ne répond pas, au lieu de laisser un socket sans identité', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const socket = socketWith(tokenOf({ sub: 4, username: 'Bob' }));
    const err = await run(
      socketAuthMiddleware(
        jwt,
        config,
        { isDeleted: () => Promise.reject(new Error('ECONNRESET')) },
        { rejectMessage: 'non' },
      ),
      socket,
    );
    expect(err?.message).toBe('non');
    expect(socket.data).toEqual({});
  });

  it('adminOnly : refuse un joueur, accepte un admin', async () => {
    const middleware = socketAuthMiddleware(jwt, config, live, {
      rejectMessage: 'admins',
      adminOnly: true,
    });
    const player = socketWith(tokenOf({ sub: 2, username: 'Bob' }));
    expect((await run(middleware, player))?.message).toBe('admins');
    expect(player.data).toEqual({});

    const admin = socketWith(
      tokenOf({ sub: 4, username: 'Admin', is_admin: true }),
    );
    expect(await run(middleware, admin)).toBeUndefined();
    expect(admin.data).toMatchObject({ userId: 4, isAdmin: true });
  });
});
