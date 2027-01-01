import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { FightsGateway } from './fights.gateway';
import type { FightsService } from './fights.service';
import type { DeletedUsersCache } from '../users/deleted-users.cache';
import type { UserSockets } from '../users/user-sockets';
import type { FightServer, FightSocket } from './fight-socket.types';

describe('FightsGateway : fight:summon', () => {
  it('transmet au moteur les alliés sacrifiés par la Relève', async () => {
    const act = jest.fn(() => Promise.resolve({}));
    const gateway = new FightsGateway(
      { act } as unknown as FightsService,
      new JwtService(),
      {} as ConfigService,
      {
        isDeleted: () => Promise.resolve(false),
      } as unknown as DeletedUsersCache,
      { register: jest.fn() } as unknown as UserSockets,
    );
    const client = { data: { userId: 7 }, emit: jest.fn() };
    await gateway.summonMonster(client as never, {
      matchId: 3,
      handIndex: 0,
      zoneIndex: 1,
      paymentHandIndices: [],
      releveInstanceIds: ['a', 'b'],
    });
    expect(act).toHaveBeenCalledWith(
      3,
      7,
      expect.objectContaining({
        type: 'summon',
        releveInstanceIds: ['a', 'b'],
      }),
      undefined,
    );
  });
});

describe('FightsGateway : handshake', () => {
  const SECRET = 'secret-de-test-assez-long-pour-hs256';
  const jwt = new JwtService();

  function setup(
    isDeleted: () => Promise<boolean> = () => Promise.resolve(false),
  ) {
    const fights = { reconnect: jest.fn(), emitState: jest.fn() };
    const userSockets = { register: jest.fn() };
    const gateway = new FightsGateway(
      fights as unknown as FightsService,
      jwt,
      { getOrThrow: () => SECRET } as unknown as ConfigService,
      { isDeleted } as unknown as DeletedUsersCache,
      userSockets as unknown as UserSockets,
    );
    const use = jest.fn<
      void,
      [(socket: FightSocket, next: (err?: Error) => void) => void]
    >();
    const server = { use } as unknown as FightServer;
    gateway.afterInit(server);
    const middleware = use.mock.calls[0][0];
    const join = jest.fn();
    const socketOf = (payload?: object) =>
      ({
        id: 'sock',
        handshake: {
          headers: {},
          auth: payload ? { token: jwt.sign(payload, { secret: SECRET }) } : {},
        },
        data: {},
        emit: jest.fn(),
        join,
      }) as unknown as FightSocket;
    const connect = async (socket: FightSocket) => {
      const err = await new Promise<Error | undefined>((resolve) =>
        middleware(socket, resolve),
      );
      if (!err) gateway.handleConnection(socket);
      return err;
    };
    return { fights, userSockets, server, join, socketOf, connect };
  }

  it('refuse un handshake sans jeton', async () => {
    const { fights, socketOf, connect } = setup();
    const err = await connect(socketOf());
    expect(err?.message).toBe('Authentification invalide');
    expect(fights.reconnect).not.toHaveBeenCalled();
  });

  it('refuse un compte supprimé', async () => {
    const { fights, socketOf, connect } = setup(() => Promise.resolve(true));
    const socket = socketOf({ sub: 3, username: 'Zoe' });
    expect(await connect(socket)).toBeInstanceOf(Error);
    expect(socket.data).toEqual({});
    expect(fights.reconnect).not.toHaveBeenCalled();
  });

  it('refuse quand le compte ne peut pas être vérifié', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const { fights, socketOf, connect } = setup(() =>
      Promise.reject(new Error('DB')),
    );
    expect(await connect(socketOf({ sub: 3, username: 'Zoe' }))).toBeInstanceOf(
      Error,
    );
    expect(fights.reconnect).not.toHaveBeenCalled();
  });

  it('accepte un compte actif : room du joueur et reprise de partie', async () => {
    const { fights, join, socketOf, connect } = setup();
    const socket = socketOf({ sub: 3, username: 'Zoe' });
    expect(await connect(socket)).toBeUndefined();
    expect(socket.data).toEqual({ userId: 3, username: 'Zoe', isAdmin: false });
    expect(join).toHaveBeenCalledWith('user:3');
    expect(fights.reconnect).toHaveBeenCalledWith(3, 'sock');
  });

  it('afterInit inscrit le namespace au registre des sockets', () => {
    const { userSockets, server } = setup();
    expect(userSockets.register).toHaveBeenCalledWith(server);
  });
});
