import { BadRequestException } from '@nestjs/common';
import { PuzzleObjectiveType } from '@pipou/shared';
import type { SocketUser } from '../auth/auth-user';
import type { SessionService } from '../auth/session.service';
import { SandboxGateway } from './sandbox.gateway';
import type { SandboxService } from './sandbox.service';
import type { PuzzlesAdminService } from '../puzzles/puzzles-admin.service';
import type { SandboxSocket } from './sandbox-socket.types';

function setup() {
  const sandbox = {
    resume: jest.fn(),
    disconnect: jest.fn(),
    snapshot: jest.fn(),
  };
  const puzzlesAdmin = { createFromSandbox: jest.fn() };
  const sessionAuth = { authenticateSockets: jest.fn() };
  const gateway = new SandboxGateway(
    sandbox as unknown as SandboxService,
    sessionAuth as unknown as SessionService,
    puzzlesAdmin as unknown as PuzzlesAdminService,
  );
  const client = (session: SocketUser | null = null) => {
    const emit = jest.fn();
    const disconnect = jest.fn();
    const socket = {
      id: 'sock',
      data: { session },
      emit,
      disconnect,
    } as unknown as SandboxSocket;
    return { socket, emit, disconnect };
  };
  return { gateway, sandbox, sessionAuth, puzzlesAdmin, client };
}

describe('SandboxGateway', () => {
  it('refuse un joueur qui n’est pas admin', () => {
    const { gateway, sandbox, client } = setup();
    const {
      socket: c,
      emit,
      disconnect,
    } = client({ userId: 2, username: 'Bob', isAdmin: false });

    gateway.handleConnection(c);

    expect(emit).toHaveBeenCalledWith('sandbox:error', {
      message: 'Sandbox réservé aux admins',
    });
    expect(disconnect).toHaveBeenCalled();
    expect(sandbox.resume).not.toHaveBeenCalled();
  });

  it('afterInit branche la vérification des sessions', () => {
    const { gateway, sessionAuth } = setup();
    const server = {} as never;
    gateway.afterInit(server);
    expect(sessionAuth.authenticateSockets).toHaveBeenCalledWith(server);
  });

  it('refuse une connexion sans jeton', () => {
    const { gateway, client } = setup();
    const { socket: c, disconnect } = client();

    gateway.handleConnection(c);

    expect(disconnect).toHaveBeenCalled();
  });

  it('un admin retrouve son sandbox en cours', () => {
    const { gateway, sandbox, client } = setup();
    const { socket: c, disconnect } = client({
      userId: 4,
      username: 'Admin',
      isAdmin: true,
    });

    gateway.handleConnection(c);

    expect(disconnect).not.toHaveBeenCalled();
    expect(c.data).toMatchObject({
      userId: 4,
      username: 'Admin',
      isAdmin: true,
    });
    expect(sandbox.resume).toHaveBeenCalledWith(4, 'sock', gateway.server);
  });

  describe('sandbox:save_puzzle', () => {
    const payload = {
      title: 'Défi',
      objective: { type: PuzzleObjectiveType.WIN_GAME },
    };
    const socketOf = (c: ReturnType<ReturnType<typeof setup>['client']>) => {
      c.socket.data.userId = 4;
      c.socket.data.username = 'Admin';
      return c;
    };

    it('enregistre le défi depuis l’état du sandbox', async () => {
      const { gateway, sandbox, puzzlesAdmin, client } = setup();
      const c = socketOf(client());
      sandbox.snapshot.mockReturnValue({ a: 1 });
      puzzlesAdmin.createFromSandbox.mockResolvedValue(9);

      await gateway.savePuzzle(c.socket, payload);

      expect(puzzlesAdmin.createFromSandbox).toHaveBeenCalledWith(
        { userId: 4, username: 'Admin' },
        { a: 1 },
        payload,
      );
      expect(c.emit).toHaveBeenCalledWith('sandbox:puzzle_saved', {
        puzzleId: 9,
      });
    });

    it('renvoie l’erreur de validation au client', async () => {
      const { gateway, sandbox, puzzlesAdmin, client } = setup();
      const c = socketOf(client());
      sandbox.snapshot.mockReturnValue({ a: 1 });
      puzzlesAdmin.createFromSandbox.mockRejectedValue(
        new BadRequestException('Phase KO'),
      );

      await gateway.savePuzzle(c.socket, payload);

      expect(c.emit).toHaveBeenCalledWith('sandbox:error', {
        message: 'Phase KO',
      });
    });

    it('renvoie une erreur générique pour une erreur inattendue', async () => {
      const { gateway, sandbox, puzzlesAdmin, client } = setup();
      const c = socketOf(client());
      sandbox.snapshot.mockReturnValue({ a: 1 });
      puzzlesAdmin.createFromSandbox.mockRejectedValue(new TypeError('boom'));

      await expect(
        gateway.savePuzzle(c.socket, payload),
      ).resolves.toBeUndefined();

      expect(c.emit).toHaveBeenCalledWith('sandbox:error', {
        message: 'Erreur interne.',
      });
    });

    it('refuse sans sandbox ouvert', async () => {
      const { gateway, sandbox, puzzlesAdmin, client } = setup();
      const c = socketOf(client());
      sandbox.snapshot.mockReturnValue(null);

      await gateway.savePuzzle(c.socket, payload);

      expect(puzzlesAdmin.createFromSandbox).not.toHaveBeenCalled();
      expect(c.emit).toHaveBeenCalledWith('sandbox:error', {
        message: 'Aucun sandbox ouvert',
      });
    });
  });
});
