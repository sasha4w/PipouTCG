import { BadRequestException, Logger } from '@nestjs/common';
import { PuzzleObjectiveType } from '@pipou/shared';
import { JwtService } from '@nestjs/jwt';
import type { ConfigService } from '@nestjs/config';
import type { DeletedUsersCache } from '../users/deleted-users.cache';
import { SandboxGateway } from './sandbox.gateway';
import type { SandboxService } from './sandbox.service';
import type { PuzzlesAdminService } from '../puzzles/puzzles-admin.service';
import type { UserSockets } from '../users/user-sockets';
import type { SandboxServer, SandboxSocket } from './sandbox-socket.types';

const SECRET = 'secret-de-test-assez-long-pour-hs256';

function setup(
  isDeleted: () => Promise<boolean> = () => Promise.resolve(false),
) {
  const jwt = new JwtService();
  const sandbox = {
    resume: jest.fn(),
    disconnect: jest.fn(),
    snapshot: jest.fn(),
  };
  const puzzlesAdmin = { createFromSandbox: jest.fn() };
  const userSockets = { register: jest.fn() };
  const config = { getOrThrow: () => SECRET } as unknown as ConfigService;
  const gateway = new SandboxGateway(
    sandbox as unknown as SandboxService,
    jwt,
    config,
    puzzlesAdmin as unknown as PuzzlesAdminService,
    { isDeleted } as unknown as DeletedUsersCache,
    userSockets as unknown as UserSockets,
  );
  const use = jest.fn<
    void,
    [(socket: SandboxSocket, next: (err?: Error) => void) => void]
  >();
  const server = { use } as unknown as SandboxServer;
  gateway.afterInit(server);
  gateway.server = server;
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
    } as unknown as SandboxSocket;
    return { socket, emit, disconnect, join };
  };
  /** Handshake complet : middleware, puis `connection` s'il accepte. */
  const connect = async (socket: SandboxSocket) => {
    const err = await new Promise<Error | undefined>((resolve) =>
      middleware(socket, resolve),
    );
    if (!err) gateway.handleConnection(socket);
    return err;
  };
  return {
    gateway,
    sandbox,
    puzzlesAdmin,
    userSockets,
    server,
    client,
    connect,
  };
}

describe('SandboxGateway', () => {
  it('refuse au handshake un joueur qui n’est pas admin', async () => {
    const { sandbox, client, connect } = setup();
    const { socket } = client({ sub: 2, username: 'Bob', is_admin: false });

    expect((await connect(socket))?.message).toBe('Sandbox réservé aux admins');
    expect(socket.data).toEqual({});
    expect(sandbox.resume).not.toHaveBeenCalled();
  });

  it('refuse une connexion sans jeton', async () => {
    const { client, connect } = setup();
    const { socket } = client();

    expect(await connect(socket)).toBeInstanceOf(Error);
  });

  it('refuse un admin dont le compte est supprimé', async () => {
    const { sandbox, client, connect } = setup(() => Promise.resolve(true));
    const { socket } = client({ sub: 4, username: 'Admin', is_admin: true });

    expect(await connect(socket)).toBeInstanceOf(Error);
    expect(sandbox.resume).not.toHaveBeenCalled();
  });

  it('refuse quand le compte ne peut pas être vérifié (base injoignable)', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const { sandbox, client, connect } = setup(() =>
      Promise.reject(new Error('DB')),
    );
    const { socket } = client({ sub: 4, username: 'Admin', is_admin: true });

    expect(await connect(socket)).toBeInstanceOf(Error);
    expect(socket.data).toEqual({});
    expect(sandbox.resume).not.toHaveBeenCalled();
  });

  it('un admin retrouve son sandbox en cours, dans sa room', async () => {
    const { gateway, sandbox, client, connect } = setup();
    const { socket: c, join } = client({
      sub: 4,
      username: 'Admin',
      is_admin: true,
    });

    expect(await connect(c)).toBeUndefined();

    expect(c.data).toMatchObject({
      userId: 4,
      username: 'Admin',
      isAdmin: true,
    });
    expect(join).toHaveBeenCalledWith('user:4');
    expect(sandbox.resume).toHaveBeenCalledWith(4, 'sock', gateway.server);
  });

  it('afterInit inscrit le namespace au registre des sockets', () => {
    const { userSockets, server } = setup();
    expect(userSockets.register).toHaveBeenCalledWith(server);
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
