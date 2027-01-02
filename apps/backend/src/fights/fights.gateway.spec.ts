import type { SessionService } from '../auth/session.service';
import { FightsGateway } from './fights.gateway';
import type { FightsService } from './fights.service';
import type { UserSockets } from '../users/user-sockets';
import type { FightServer, FightSocket } from './fight-socket.types';

describe('FightsGateway : fight:summon', () => {
  it('transmet au moteur les alliés sacrifiés par la Relève', async () => {
    const act = jest.fn(() => Promise.resolve({}));
    const gateway = new FightsGateway(
      { act } as unknown as FightsService,
      {} as SessionService,
      {} as UserSockets,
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

// Les refus de connexion sont testés dans session.service.spec.ts.
describe('FightsGateway : connexion', () => {
  const setup = () => {
    const fights = { reconnect: jest.fn(), emitState: jest.fn() };
    const sessionAuth = { authenticateSockets: jest.fn() };
    const userSockets = { register: jest.fn() };
    const gateway = new FightsGateway(
      fights as unknown as FightsService,
      sessionAuth as unknown as SessionService,
      userSockets as unknown as UserSockets,
    );
    return { gateway, fights, sessionAuth, userSockets };
  };

  it('afterInit vérifie les sessions et inscrit le namespace', () => {
    const { gateway, sessionAuth, userSockets } = setup();
    const server = {} as FightServer;
    gateway.afterInit(server);
    expect(sessionAuth.authenticateSockets).toHaveBeenCalledWith(server, {
      rejectMessage: 'Authentification invalide',
    });
    expect(userSockets.register).toHaveBeenCalledWith(server);
  });

  it('place le joueur dans sa room et reprend sa partie', () => {
    const { gateway, fights } = setup();
    const join = jest.fn();
    gateway.handleConnection({
      id: 'sock',
      data: { userId: 3, username: 'Zoe', isAdmin: false },
      emit: jest.fn(),
      join,
    } as unknown as FightSocket);
    expect(join).toHaveBeenCalledWith('user:3');
    expect(fights.reconnect).toHaveBeenCalledWith(3, 'sock');
  });
});
