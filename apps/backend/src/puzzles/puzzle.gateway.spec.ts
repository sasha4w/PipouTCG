import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { ConfigService } from '@nestjs/config';
import type { DeletedUsersCache } from '../users/deleted-users.cache';
import { PuzzleGateway } from './puzzle.gateway';
import type { PuzzleSessionService } from './puzzle-session.service';
import type { UserSockets } from '../users/user-sockets';
import type { PuzzleServer, PuzzleSocket } from './puzzle-socket.types';

const SECRET = 'secret-de-test-assez-long-pour-hs256';

function setup(
  isDeleted: () => Promise<boolean> = () => Promise.resolve(false),
) {
  const jwt = new JwtService();
  const sessions = {
    bind: jest.fn(),
    start: jest.fn().mockResolvedValue(undefined),
    act: jest.fn().mockResolvedValue(undefined),
    restart: jest.fn(),
    close: jest.fn(),
    disconnect: jest.fn(),
  };
  const userSockets = { register: jest.fn() };
  const config = { getOrThrow: () => SECRET } as unknown as ConfigService;
  const gateway = new PuzzleGateway(
    sessions as unknown as PuzzleSessionService,
    jwt,
    config,
    { isDeleted } as unknown as DeletedUsersCache,
    userSockets as unknown as UserSockets,
  );
  const use = jest.fn<
    void,
    [(socket: PuzzleSocket, next: (err?: Error) => void) => void]
  >();
  const server = { use } as unknown as PuzzleServer;
  gateway.afterInit(server);
  const middleware = use.mock.calls[0][0];

  const client = (payload?: object) => {
    const emit = jest.fn();
    const disconnect = jest.fn();
    const join = jest.fn();
    const socket = {
      id: 'sock',
      handshake: {
        headers: {
          cookie: payload
            ? `token=${jwt.sign(payload, { secret: SECRET })}`
            : undefined,
        },
      },
      data: {},
      emit,
      disconnect,
      join,
    } as unknown as PuzzleSocket;
    return { socket, emit, disconnect, join };
  };
  /** Handshake complet : middleware, puis `connection` s'il accepte. */
  const connect = async (socket: PuzzleSocket) => {
    const err = await new Promise<Error | undefined>((resolve) =>
      middleware(socket, resolve),
    );
    if (!err) gateway.handleConnection(socket);
    return err;
  };
  return { gateway, sessions, userSockets, server, client, connect };
}

describe('PuzzleGateway', () => {
  it('handshake sans jeton : refusé avant la connexion', async () => {
    const { client, connect } = setup();
    const { socket, join } = client();
    expect((await connect(socket))?.message).toBe('Non authentifié.');
    expect(join).not.toHaveBeenCalled();
  });

  it('refuse le handshake d’un compte supprimé', async () => {
    const { client, connect } = setup(() => Promise.resolve(true));
    const { socket } = client({ sub: 4, username: 'Bob' });
    expect((await connect(socket))?.message).toBe('Non authentifié.');
    expect(socket.data).toEqual({});
  });

  it('refuse le handshake quand le compte ne peut pas être vérifié', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const { client, connect } = setup(() => Promise.reject(new Error('DB')));
    const { socket } = client({ sub: 4, username: 'Bob' });
    expect((await connect(socket))?.message).toBe('Non authentifié.');
    expect(socket.data).toEqual({});
  });

  it('accepte un joueur non admin et le place dans sa room', async () => {
    const { client, connect } = setup();
    const { socket, join } = client({ sub: 4, username: 'Bob' });
    expect(await connect(socket)).toBeUndefined();
    expect(socket.data).toMatchObject({ userId: 4, isAdmin: false });
    expect(join).toHaveBeenCalledWith('user:4');
  });

  it('afterInit lie le serveur à la session et au registre des sockets', () => {
    const { sessions, userSockets, server } = setup();
    expect(sessions.bind).toHaveBeenCalledWith(server);
    expect(userSockets.register).toHaveBeenCalledWith(server);
  });

  it('start transmet utilisateur, socket et payload', async () => {
    const { gateway, sessions, client, connect } = setup();
    const { socket } = client({ sub: 4, username: 'Bob', is_admin: true });
    await connect(socket);
    await gateway.start(socket, { puzzleId: 2 });
    expect(sessions.start).toHaveBeenCalledWith(
      { userId: 4, username: 'Bob', isAdmin: true },
      'sock',
      { puzzleId: 2 },
    );
  });

  it('erreur de service : puzzle:error', async () => {
    const { gateway, sessions, client, connect } = setup();
    sessions.act.mockRejectedValue(new Error('Boum'));
    const { socket, emit } = client({ sub: 4, username: 'Bob' });
    await connect(socket);
    await gateway.action(socket, { type: 'end_phase' });
    expect(emit).toHaveBeenCalledWith('puzzle:error', { message: 'Boum' });
  });

  it('erreur synchrone (restart) : puzzle:error', async () => {
    const { gateway, sessions, client, connect } = setup();
    sessions.restart.mockImplementation(() => {
      throw new Error('Aucun défi en cours.');
    });
    const { socket, emit } = client({ sub: 4, username: 'Bob' });
    await connect(socket);
    await gateway.restart(socket);
    expect(emit).toHaveBeenCalledWith('puzzle:error', {
      message: 'Aucun défi en cours.',
    });
  });

  it('déconnexion : prévient la session', async () => {
    const { gateway, sessions, client, connect } = setup();
    const { socket } = client({ sub: 4, username: 'Bob' });
    await connect(socket);
    gateway.handleDisconnect(socket);
    expect(sessions.disconnect).toHaveBeenCalledWith(4, 'sock');
  });
});
