import type { SessionService } from '../auth/session.service';
import { FightsGateway } from './fights.gateway';
import type { FightsService } from './fights.service';

describe('FightsGateway : fight:summon', () => {
  it('transmet au moteur les alliés sacrifiés par la Relève', async () => {
    const act = jest.fn(() => Promise.resolve({}));
    const gateway = new FightsGateway(
      { act } as unknown as FightsService,
      {} as SessionService,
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

describe('FightsGateway : connexion', () => {
  const setup = () => {
    const sessionAuth = { authenticateSockets: jest.fn() };
    const gateway = new FightsGateway(
      {} as FightsService,
      sessionAuth as unknown as SessionService,
    );
    return { gateway, sessionAuth };
  };

  it('afterInit branche la vérification des sessions', () => {
    const { gateway, sessionAuth } = setup();
    const server = {} as never;
    gateway.afterInit(server);
    expect(sessionAuth.authenticateSockets).toHaveBeenCalledWith(server);
  });

  it('session refusée : erreur puis déconnexion', () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    const client = {
      data: { session: null },
      emit: jest.fn(),
      disconnect: jest.fn(),
    };
    setup().gateway.handleConnection(client as never);
    expect(client.emit).toHaveBeenCalledWith('fight:error', {
      message: 'Authentification invalide',
    });
    expect(client.disconnect).toHaveBeenCalled();
    log.mockRestore();
  });
});
