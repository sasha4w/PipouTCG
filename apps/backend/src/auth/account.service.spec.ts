import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import * as bcrypt from 'bcrypt';
import { getMetadataArgsStorage, type DataSource } from 'typeorm';
import { TransactionStatus } from '@pipou/shared';
import { Match } from '../fights/entities/match.entity';
import type { FightsService } from '../fights/fights.service';
import { Transaction } from '../transactions/transaction.entity';
import { UserCard } from '../users/user-card.entity';
import { User } from '../users/user.entity';
import type { UsersService } from '../users/users.service';
import { AccountService, OWNED_ENTITIES } from './account.service';
import type { SessionService } from './session.service';

jest.mock('uuid', () => ({ v4: () => 'uuid' }));

describe('AccountService', () => {
  const users = { findByIdWithPassword: jest.fn(), updatePassword: jest.fn() };
  const fights = { isBusy: jest.fn() };
  const events = { emit: jest.fn() };
  const sessions = { sign: jest.fn(() => 'nouveau-jeton') };
  const manager = { find: jest.fn(), update: jest.fn(), delete: jest.fn() };
  const dataSource = {
    transaction: jest.fn((run: (m: typeof manager) => unknown) => run(manager)),
  };
  const service = new AccountService(
    users as unknown as UsersService,
    fights as unknown as FightsService,
    dataSource as unknown as DataSource,
    events as unknown as EventEmitter2,
    sessions as unknown as SessionService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    users.findByIdWithPassword.mockResolvedValue({
      id: 7,
      is_admin: false,
      password: bcrypt.hashSync('bon-mdp', 4),
    });
    fights.isBusy.mockReturnValue(false);
    manager.find.mockResolvedValue([]);
  });

  describe('changePassword', () => {
    it('enregistre le nouveau mot de passe haché', async () => {
      const token = await service.changePassword(
        7,
        { currentPassword: 'bon-mdp', newPassword: 'nouveau' },
        600,
      );
      const [id, hash] = users.updatePassword.mock.calls[0] as [number, string];
      expect(id).toBe(7);
      expect(bcrypt.compareSync('nouveau', hash)).toBe(true);
      // Jeton signé avec le nouveau hash, sinon il serait refusé aussitôt
      expect(token).toBe('nouveau-jeton');
      expect(sessions.sign).toHaveBeenCalledWith(
        expect.objectContaining({ id: 7, password: hash }),
        600,
      );
    });

    it('refuse un mauvais mot de passe en 400, avec le champ', async () => {
      const err: unknown = await service
        .changePassword(
          7,
          { currentPassword: 'faux', newPassword: 'nouveau' },
          600,
        )
        .catch((e: unknown) => e);
      expect(err).toBeInstanceOf(BadRequestException);
      expect((err as BadRequestException).getResponse()).toMatchObject({
        field: 'password',
      });
      expect(users.updatePassword).not.toHaveBeenCalled();
    });
  });

  describe('deleteAccount', () => {
    it('refuse un mauvais mot de passe', async () => {
      await expect(service.deleteAccount(7, 'faux')).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(dataSource.transaction).not.toHaveBeenCalled();
    });

    it('refuse un compte admin', async () => {
      users.findByIdWithPassword.mockResolvedValue({
        id: 7,
        is_admin: true,
        password: bcrypt.hashSync('bon-mdp', 4),
      });
      await expect(service.deleteAccount(7, 'bon-mdp')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(dataSource.transaction).not.toHaveBeenCalled();
    });

    it('refuse pendant une partie', async () => {
      fights.isBusy.mockReturnValue(true);
      await expect(service.deleteAccount(7, 'bon-mdp')).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(dataSource.transaction).not.toHaveBeenCalled();
    });

    it('efface les données, garde les matchs et rend la ligne anonyme', async () => {
      await service.deleteAccount(7, 'bon-mdp');

      const erased = manager.delete.mock.calls.map(
        ([entity]: unknown[]) => entity,
      );
      expect(erased).toContain(UserCard);
      expect(erased).not.toContain(Match);
      expect(erased).not.toContain(Transaction);
      expect(manager.delete).toHaveBeenCalledWith(UserCard, {
        user: { id: 7 },
      });
      expect(manager.update).toHaveBeenCalledWith(
        User,
        7,
        expect.objectContaining({
          username: 'Compte supprimé (n° 7)',
          email: 'uuid@deleted.invalid',
          password: '!',
          isPrivate: true,
        }),
      );
    });

    // TypeORM ne signale une relation inconnue qu'à l'exécution de la requête.
    it.each(OWNED_ENTITIES.map((entity) => [entity.name, entity] as const))(
      '%s a bien une relation `user`',
      (_name, entity) => {
        const relation = getMetadataArgsStorage().relations.find(
          ({ target, propertyName }) =>
            target === entity && propertyName === 'user',
        );
        expect(relation).toBeDefined();
      },
    );

    it('retire ses annonces du marché et prévient les autres joueurs', async () => {
      manager.find.mockResolvedValue([{ id: 3 }, { id: 4 }]);
      await service.deleteAccount(7, 'bon-mdp');
      expect(manager.update).toHaveBeenCalledWith(Transaction, [3, 4], {
        status: TransactionStatus.CANCELLED,
      });
      expect(events.emit).toHaveBeenCalledWith('listing.cancelled', {
        transactionId: 3,
      });
      expect(events.emit).toHaveBeenCalledTimes(2);
    });
  });

  it("le mot de passe d'un compte supprimé ne peut jamais correspondre", async () => {
    expect(await bcrypt.compare('!', '!')).toBe(false);
  });
});
