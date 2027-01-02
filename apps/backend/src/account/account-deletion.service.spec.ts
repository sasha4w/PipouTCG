import {
  ConflictException,
  ForbiddenException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { NotificationType } from '@pipou/shared';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import * as bcrypt from 'bcrypt';
import type { DataSource } from 'typeorm';
import type { MailService } from '../auth/mail.service';
import type { FightsService } from '../fights/fights.service';
import type { UserSockets } from '../users/user-sockets';
import { User } from '../users/user.entity';
import { AccountDeletionService } from './account-deletion.service';

describe('AccountDeletionService', () => {
  let storedHash: string;
  let found: Partial<User> | null;
  const qb = {
    addSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    getOne: jest.fn(() => Promise.resolve(found)),
  };
  const manager = {
    find: jest.fn(),
    query: jest.fn(),
    update: jest.fn(),
  };
  const dataSource = {
    getRepository: jest.fn(() => ({ createQueryBuilder: () => qb })),
    transaction: jest.fn((cb: (m: typeof manager) => Promise<unknown>) =>
      cb(manager),
    ),
  };
  const fights = { isInGame: jest.fn(() => false), leaveQueue: jest.fn() };
  const events = { emit: jest.fn() };
  const mail = { sendAccountDeleted: jest.fn(() => Promise.resolve()) };
  const userSockets = { disconnectUser: jest.fn() };
  const service = new AccountDeletionService(
    dataSource as unknown as DataSource,
    fights as unknown as FightsService,
    mail as unknown as MailService,
    userSockets as unknown as UserSockets,
    events as unknown as EventEmitter2,
  );

  beforeAll(async () => {
    storedHash = await bcrypt.hash('bon-mot-de-passe', 1);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    found = {
      id: 7,
      username: 'zoe',
      email: 'zoe@test.com',
      password: storedHash,
    };
    fights.isInGame.mockReturnValue(false);
    manager.find.mockResolvedValue([]);
  });

  it('charge mot de passe et email explicitement (colonnes select: false)', async () => {
    await service.deleteAccount(7, 'bon-mot-de-passe');
    expect(qb.addSelect).toHaveBeenCalledWith(['user.password', 'user.email']);
    expect(qb.andWhere).toHaveBeenCalledWith('user.deletedAt IS NULL');
  });

  it('compte introuvable ou déjà supprimé : 401, rien n’est touché', async () => {
    found = null;
    await expect(service.deleteAccount(7, 'x')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('mauvais mot de passe : 403, rien n’est touché', async () => {
    await expect(service.deleteAccount(7, 'faux')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('partie en cours : 409, rien n’est touché', async () => {
    fights.isInGame.mockReturnValue(true);
    await expect(
      service.deleteAccount(7, 'bon-mot-de-passe'),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('supprime les données puis anonymise, dans une seule transaction', async () => {
    await service.deleteAccount(7, 'bon-mot-de-passe');

    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining('`user_card`'),
      [7],
    );
    expect(manager.update).toHaveBeenCalledWith(
      User,
      7,
      expect.objectContaining({
        username: 'Joueur supprimé #7',
        email: 'deleted-7@invalid',
        deletedAt: expect.any(Date) as Date,
      }),
    );
    const [, , values] = manager.update.mock.calls[0] as [
      unknown,
      unknown,
      { password: string },
    ];
    expect(values.password).not.toBe(storedHash);
    expect(await bcrypt.compare('bon-mot-de-passe', values.password)).toBe(
      false,
    );
    expect(manager.update.mock.invocationCallOrder[0]).toBeGreaterThan(
      manager.query.mock.invocationCallOrder.at(-1)!,
    );
  });

  it('après la transaction : file d’attente, email à l’ancienne adresse', async () => {
    await service.deleteAccount(7, 'bon-mot-de-passe');
    expect(fights.leaveQueue).toHaveBeenCalledWith(7);
    expect(mail.sendAccountDeleted).toHaveBeenCalledWith('zoe@test.com');
  });

  it('après le commit, ferme les sockets ouverts du joueur (autres onglets)', async () => {
    await service.deleteAccount(7, 'bon-mot-de-passe');
    expect(userSockets.disconnectUser).toHaveBeenCalledWith(7);
    expect(
      userSockets.disconnectUser.mock.invocationCallOrder[0],
    ).toBeGreaterThan(manager.update.mock.invocationCallOrder[0]);
  });

  it('retire ses annonces des pages Marché ouvertes', async () => {
    manager.find.mockResolvedValue([{ id: 3 }, { id: 4 }]);
    await service.deleteAccount(7, 'bon-mot-de-passe');
    expect(events.emit.mock.calls).toEqual([
      ['listing.cancelled', { transactionId: 3 }],
      ['listing.cancelled', { transactionId: 4 }],
    ]);
  });

  it('renomme l’acheteur dans les notifications de vente des autres joueurs', async () => {
    await service.deleteAccount(7, 'bon-mot-de-passe');
    const rewrite = manager.query.mock.calls.find(
      ([sql]: [string]) =>
        sql.startsWith('UPDATE `notification`') && sql.includes('JSON_SET'),
    ) as [string, unknown[]] | undefined;
    expect(rewrite).toBeDefined();
    expect(rewrite![1]).toEqual([
      'Joueur supprimé #7',
      NotificationType.LISTING_SOLD,
      'zoe',
    ]);
  });

  it('un échec de l’email ne fait pas échouer la suppression', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementationOnce(() => {});
    mail.sendAccountDeleted.mockRejectedValueOnce(new Error('réseau'));
    await expect(
      service.deleteAccount(7, 'bon-mot-de-passe'),
    ).resolves.toBeUndefined();
  });

  it('une erreur SQL fait échouer sans rien annoncer', async () => {
    manager.query.mockRejectedValueOnce(new Error('FK'));
    await expect(service.deleteAccount(7, 'bon-mot-de-passe')).rejects.toThrow(
      'FK',
    );
    expect(events.emit).not.toHaveBeenCalled();
    expect(userSockets.disconnectUser).not.toHaveBeenCalled();
    expect(mail.sendAccountDeleted).not.toHaveBeenCalled();
  });
});
