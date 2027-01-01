import type { SocketUser } from '../auth/auth-user';
import type { SessionService } from '../auth/session.service';
import { PuzzleGateway } from './puzzle.gateway';
import type { PuzzleSessionService } from './puzzle-session.service';
import type { PuzzleSocket } from './puzzle-socket.types';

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
  const gateway = new PuzzleGateway(
    sessions as unknown as PuzzleSessionService,
    sessionAuth as unknown as SessionService,
  );
  const client = (session: SocketUser | null = null) => {
    const emit = jest.fn();
    const disconnect = jest.fn();
    const socket = {
      id: 'sock',
      data: { session },
      emit,
      disconnect,
    } as unknown as PuzzleSocket;
    return { socket, emit, disconnect };
  };
  return { gateway, sessions, sessionAuth, client };
}

describe('PuzzleGateway', () => {
  it('connexion sans jeton : déconnecte', () => {
    const { gateway, client } = setup();
    const { socket, disconnect } = client();
    gateway.handleConnection(socket);
    expect(disconnect).toHaveBeenCalled();
  });

  it('accepte un joueur non admin', () => {
    const { gateway, client } = setup();
    const { socket, disconnect } = client({
      userId: 4,
      username: 'Bob',
      isAdmin: false,
    });
    gateway.handleConnection(socket);
    expect(disconnect).not.toHaveBeenCalled();
    expect(socket.data).toMatchObject({ userId: 4, isAdmin: false });
  });

  it('afterInit vérifie les sessions et lie le serveur', () => {
    const { gateway, sessions, sessionAuth } = setup();
    const server = {} as never;
    gateway.afterInit(server);
    expect(sessionAuth.authenticateSockets).toHaveBeenCalledWith(server);
    expect(sessions.bind).toHaveBeenCalledWith(server);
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
