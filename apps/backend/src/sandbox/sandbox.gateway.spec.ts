import { BadRequestException } from '@nestjs/common';
import { PuzzleObjectiveType } from '@pipou/shared';
import type { SessionService } from '../auth/session.service';
import { SandboxGateway } from './sandbox.gateway';
import type { SandboxService } from './sandbox.service';
import type { PuzzlesAdminService } from '../puzzles/puzzles-admin.service';
import type { UserSockets } from '../users/user-sockets';
import type { SandboxServer, SandboxSocket } from './sandbox-socket.types';

function setup() {
  const sandbox = {
    resume: jest.fn(),
    disconnect: jest.fn(),
    snapshot: jest.fn(),
  };
  const puzzlesAdmin = { createFromSandbox: jest.fn() };
  const sessionAuth = { authenticateSockets: jest.fn() };
  const userSockets = { register: jest.fn() };
  const gateway = new SandboxGateway(
    sandbox as unknown as SandboxService,
    sessionAuth as unknown as SessionService,
    puzzlesAdmin as unknown as PuzzlesAdminService,
    userSockets as unknown as UserSockets,
  );
  const server = {} as SandboxServer;
  gateway.server = server;
  const client = () => {
    const emit = jest.fn();
    const join = jest.fn();
    const socket = {
      id: 'sock',
      data: { userId: 4, username: 'Admin', isAdmin: true },
      emit,
      join,
    } as unknown as SandboxSocket;
    return { socket, emit, join };
  };
  return {
    gateway,
    sandbox,
    puzzlesAdmin,
    sessionAuth,
    userSockets,
    server,
    client,
  };
}

// Les refus de connexion sont testés dans session.service.spec.ts.
describe('SandboxGateway', () => {
  it('afterInit réserve le namespace aux admins et l’inscrit', () => {
    const { gateway, sessionAuth, userSockets, server } = setup();
    gateway.afterInit(server);
    expect(sessionAuth.authenticateSockets).toHaveBeenCalledWith(server, {
      rejectMessage: 'Sandbox réservé aux admins',
      adminOnly: true,
    });
    expect(userSockets.register).toHaveBeenCalledWith(server);
  });

  it('un admin retrouve son sandbox en cours, dans sa room', () => {
    const { gateway, sandbox, server, client } = setup();
    const { socket, join } = client();
    gateway.handleConnection(socket);
    expect(join).toHaveBeenCalledWith('user:4');
    expect(sandbox.resume).toHaveBeenCalledWith(4, 'sock', server);
  });

  describe('sandbox:save_puzzle', () => {
    const payload = {
      title: 'Défi',
      objective: { type: PuzzleObjectiveType.WIN_GAME },
    };

    it('enregistre le défi depuis l’état du sandbox', async () => {
      const { gateway, sandbox, puzzlesAdmin, client } = setup();
      const c = client();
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
      const c = client();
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
      const c = client();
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
      const c = client();
      sandbox.snapshot.mockReturnValue(null);

      await gateway.savePuzzle(c.socket, payload);

      expect(puzzlesAdmin.createFromSandbox).not.toHaveBeenCalled();
      expect(c.emit).toHaveBeenCalledWith('sandbox:error', {
        message: 'Aucun sandbox ouvert',
      });
    });
  });
});
