import { UserSockets, userRoom } from './user-sockets';

describe('UserSockets', () => {
  const serverMock = () => {
    const disconnectSockets = jest.fn();
    const server = { in: jest.fn(() => ({ disconnectSockets })) };
    return { server, disconnectSockets };
  };

  it('ferme les sockets du joueur dans chaque namespace inscrit', () => {
    const registry = new UserSockets();
    const fight = serverMock();
    const puzzle = serverMock();
    registry.register(fight.server);
    registry.register(puzzle.server);

    registry.disconnectUser(7);

    for (const { server, disconnectSockets } of [fight, puzzle]) {
      expect(server.in).toHaveBeenCalledWith('user:7');
      expect(disconnectSockets).toHaveBeenCalledWith(true);
    }
  });

  it('sans namespace inscrit, ne fait rien', () => {
    expect(() => new UserSockets().disconnectUser(7)).not.toThrow();
  });

  it('nomme la room du joueur', () => {
    expect(userRoom(12)).toBe('user:12');
  });
});
