import type { SocketUser } from '../auth/auth-user';
import type { SessionService } from '../auth/session.service';
import { PuzzleGateway } from './puzzle.gateway';
import type { PuzzleSessionService } from './puzzle-session.service';
import type { UserSockets } from '../users/user-sockets';
import type { PuzzleServer, PuzzleSocket } from './puzzle-socket.types';

function setup() {
  const sessions = {
    bind: jest.fn(),
    start: jest.fn().mockResolvedValue(undefined),
    act: jest.fn().mockResolvedValue(undefined),
    restart: jest.fn(),
    close: jest.fn(),
    disconnect: jest.fn(),
  };
  const sessionAuth = { authenticateSockets: jest.fn() };
  const userSockets = { register: jest.fn() };
  const gateway = new PuzzleGateway(
    sessions as unknown as PuzzleSessionService,
    sessionAuth as unknown as SessionService,
    userSockets as unknown as UserSockets,
  );
  const client = (user: SocketUser) => {
    const emit = jest.fn();
    const join = jest.fn();
    const socket = {
      id: 'sock',
      data: { ...user },
      emit,
      join,
    } as unknown as PuzzleSocket;
    return { socket, emit, join };
  };
  return { gateway, sessions, sessionAuth, userSockets, client };
}

// Les refus de connexion sont testés dans session.service.spec.ts.
describe('PuzzleGateway', () => {
  it('place un joueur non admin dans sa room', () => {
    const { gateway, client } = setup();
    const { socket, join } = client({
      userId: 4,
      username: 'Bob',
      isAdmin: false,
    });
    gateway.handleConnection(socket);
    expect(join).toHaveBeenCalledWith('user:4');
  });

  it('afterInit vérifie les sessions, lie le serveur et inscrit le namespace', () => {
    const { gateway, sessions, sessionAuth, userSockets } = setup();
    const server = {} as PuzzleServer;
    gateway.afterInit(server);
    expect(sessionAuth.authenticateSockets).toHaveBeenCalledWith(server, {
      rejectMessage: 'Non authentifié.',
    });
    expect(sessions.bind).toHaveBeenCalledWith(server);
    expect(userSockets.register).toHaveBeenCalledWith(server);
  });

  it('start transmet utilisateur, socket et payload', async () => {
    const { gateway, sessions, client } = setup();
    const { socket } = client({ userId: 4, username: 'Bob', isAdmin: true });
    gateway.handleConnection(socket);
    await gateway.start(socket, { puzzleId: 2 });
    expect(sessions.start).toHaveBeenCalledWith(
      { userId: 4, username: 'Bob', isAdmin: true },
      'sock',
      { puzzleId: 2 },
    );
  });

  it('erreur de service : puzzle:error', async () => {
    const { gateway, sessions, client } = setup();
    sessions.act.mockRejectedValue(new Error('Boum'));
    const { socket, emit } = client({
      userId: 4,
      username: 'Bob',
      isAdmin: false,
    });
    gateway.handleConnection(socket);
    await gateway.action(socket, { type: 'end_phase' });
    expect(emit).toHaveBeenCalledWith('puzzle:error', { message: 'Boum' });
  });

  it('erreur synchrone (restart) : puzzle:error', async () => {
    const { gateway, sessions, client } = setup();
    sessions.restart.mockImplementation(() => {
      throw new Error('Aucun défi en cours.');
    });
    const { socket, emit } = client({
      userId: 4,
      username: 'Bob',
      isAdmin: false,
    });
    gateway.handleConnection(socket);
    await gateway.restart(socket);
    expect(emit).toHaveBeenCalledWith('puzzle:error', {
      message: 'Aucun défi en cours.',
    });
  });

  it('déconnexion : prévient la session', () => {
    const { gateway, sessions, client } = setup();
    const { socket } = client({ userId: 4, username: 'Bob', isAdmin: false });
    gateway.handleConnection(socket);
    gateway.handleDisconnect(socket);
    expect(sessions.disconnect).toHaveBeenCalledWith(4, 'sock');
  });
});
