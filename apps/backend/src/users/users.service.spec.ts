import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException, BadRequestException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { IsNull } from 'typeorm';
import { UsersService } from './users.service';
import { User } from './user.entity';
import { UserCard } from './user-card.entity';
import { UserBooster } from './user-booster.entity';
import { UserBundle } from './user-bundle.entity';
import { createHash } from 'crypto';

const sha256 = (value: string) =>
  createHash('sha256').update(value).digest('hex');

// ======= MOCKS REPOSITORIES =======
const mockUserRepo = {
  findAndCount: jest.fn(),
  findOne: jest.fn(),
  findOneBy: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
  update: jest.fn(),
  increment: jest.fn(),
  createQueryBuilder: jest.fn(),
};

const mockCardQb = {
  leftJoinAndSelect: jest.fn().mockReturnThis(),
  leftJoin: jest.fn().mockReturnThis(),
  addSelect: jest.fn().mockReturnThis(),
  orderBy: jest.fn().mockReturnThis(),
  addOrderBy: jest.fn().mockReturnThis(),
  getRawAndEntities: jest.fn(),
};

const mockLockManager = { findOne: jest.fn(), save: jest.fn() };

const mockUserCardRepo = {
  findAndCount: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
  manager: {
    getRepository: () => ({ createQueryBuilder: () => mockCardQb }),
    transaction: jest.fn((cb: (m: typeof mockLockManager) => unknown) =>
      cb(mockLockManager),
    ),
  },
};

const mockUserBoosterRepo = {
  findAndCount: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
  remove: jest.fn(),
};

const mockUserBundleRepo = {
  findAndCount: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
  remove: jest.fn(),
};

describe('UsersService', () => {
  let service: UsersService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: getRepositoryToken(User), useValue: mockUserRepo },
        { provide: getRepositoryToken(UserCard), useValue: mockUserCardRepo },
        {
          provide: getRepositoryToken(UserBooster),
          useValue: mockUserBoosterRepo,
        },
        {
          provide: getRepositoryToken(UserBundle),
          useValue: mockUserBundleRepo,
        },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  afterEach(() => jest.clearAllMocks());

  // ======= FIND ALL =======
  describe('findAll', () => {
    it('should return paginated users', async () => {
      const fakeUsers = [{ id: 1, username: 'john' }];
      mockUserRepo.findAndCount.mockResolvedValue([fakeUsers, 1]);

      const result = await service.findAll({ page: 1, limit: 20 });

      expect(result.data).toEqual(fakeUsers);
      expect(result.meta.total).toBe(1);
      expect(result.meta.totalPages).toBe(1);
    });

    it('exclut les comptes supprimés de la liste admin', async () => {
      mockUserRepo.findAndCount.mockResolvedValue([[], 0]);
      await service.findAll({ page: 1, limit: 20 });
      expect(mockUserRepo.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({ where: { deletedAt: IsNull() } }),
      );
    });
  });

  // ======= COLLECTION =======
  describe('getCollection', () => {
    const card = (
      id: number,
      setId: number,
      type: string,
      cost: number,
      rarity: string,
      name: string,
    ) => ({
      id,
      name,
      type,
      cost,
      rarity,
      atk: 0,
      hp: 0,
      cardSet: { id: setId, name: `Set ${setId}` },
      image: null,
    });

    it('trie chaque set par type, coût, rareté puis nom', async () => {
      const entities = [
        card(1, 1, 'support', 1, 'common', 'Potion'),
        card(2, 1, 'monster', 3, 'common', 'Golem'),
        card(3, 1, 'monster', 1, 'rare', 'Lutin'),
        card(4, 1, 'monster', 1, 'common', 'Rat'),
        card(5, 1, 'monster', 1, 'common', 'Chat'),
        card(6, 2, 'monster', 2, 'epic', 'Dragon'),
        card(7, 2, 'monster', 0, 'secret', 'Pipou'),
      ];
      mockCardQb.getRawAndEntities.mockResolvedValue({
        entities,
        raw: entities.map((c) => ({
          quantity: c.id === 4 ? 2 : 0,
          locked_quantity: c.id === 4 ? 1 : null,
        })),
      });

      const { sets } = await service.getCollection(1);

      expect(sets.map((s) => s.id)).toEqual([1, 2]);
      expect(sets[0].cards.map((c) => c.name)).toEqual([
        'Chat',
        'Rat',
        'Lutin',
        'Golem',
        'Potion',
      ]);
      expect(sets[1].cards.map((c) => c.name)).toEqual(['Pipou', 'Dragon']);
      expect(sets[0]).toMatchObject({ owned: 1, total: 5 });
      expect(sets[0].cards.find((c) => c.name === 'Rat')).toMatchObject({
        owned: true,
        quantity: 2,
        lockedQuantity: 1,
      });
      expect(sets[0].cards.find((c) => c.name === 'Chat')).toMatchObject({
        lockedQuantity: 0,
      });
    });
  });

  // ======= VERROU =======
  describe('setCardLock', () => {
    it('enregistre le verrou sous verrou de ligne', async () => {
      const uc = { id: 1, quantity: 5, lockedQuantity: 0 };
      mockLockManager.findOne.mockResolvedValue(uc);
      const res = await service.setCardLock(1, 10, 3);
      expect(mockLockManager.findOne).toHaveBeenCalledWith(
        UserCard,
        expect.objectContaining({ lock: { mode: 'pessimistic_write' } }),
      );
      expect(uc.lockedQuantity).toBe(3);
      expect(mockLockManager.save).toHaveBeenCalledWith(uc);
      expect(res).toEqual({ cardId: 10, lockedQuantity: 3 });
    });

    it('accepte 0', async () => {
      const uc = { id: 1, quantity: 5, lockedQuantity: 4 };
      mockLockManager.findOne.mockResolvedValue(uc);
      await service.setCardLock(1, 10, 0);
      expect(uc.lockedQuantity).toBe(0);
    });

    it('refuse un verrou supérieur à la quantité', async () => {
      mockLockManager.findOne.mockResolvedValue({
        id: 1,
        quantity: 2,
        lockedQuantity: 0,
      });
      await expect(service.setCardLock(1, 10, 3)).rejects.toThrow(
        BadRequestException,
      );
      expect(mockLockManager.save).not.toHaveBeenCalled();
    });

    it('refuse une carte non possédée', async () => {
      mockLockManager.findOne.mockResolvedValue(null);
      await expect(service.setCardLock(1, 10, 1)).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  // ======= FIND ONE =======
  describe('findOne', () => {
    it('should return user with level data', async () => {
      const fakeUser = { id: 1, username: 'john', experience: 25 };
      mockUserRepo.findOne.mockResolvedValue(fakeUser);

      const result = await service.findOne(1);

      expect(result).toMatchObject({
        id: 1,
        level: expect.any(Number) as number,
      });
    });

    it('should throw NotFoundException if user not found', async () => {
      mockUserRepo.findOne.mockResolvedValue(null);

      await expect(service.findOne(999)).rejects.toThrow(NotFoundException);
    });
  });

  // ======= TOGGLE PRIVACY =======
  describe('togglePrivacy', () => {
    it('should toggle isPrivate to true', async () => {
      const fakeUser = { id: 1, isPrivate: false };
      mockUserRepo.findOneBy.mockResolvedValue(fakeUser);
      mockUserRepo.save.mockResolvedValue({ ...fakeUser, isPrivate: true });

      const result = await service.togglePrivacy(1);
      expect(result).toEqual({ isPrivate: true });
    });

    it('should throw NotFoundException if user not found', async () => {
      mockUserRepo.findOneBy.mockResolvedValue(null);

      await expect(service.togglePrivacy(999)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  // ======= CALCULATE LEVEL DATA =======
  describe('calculateLevelData', () => {
    it('should return level 1 at 0 xp', () => {
      const result = service.calculateLevelData(0);
      expect(result.level).toBe(1);
      expect(result.currentXp).toBe(0);
    });

    it('should level up correctly at 10 xp', () => {
      const result = service.calculateLevelData(10);
      expect(result.level).toBe(2);
    });

    it('should return correct progressPercent', () => {
      const result = service.calculateLevelData(5);
      expect(result.progressPercent).toBe(50);
    });
  });

  // ======= ADD CARD TO USER =======
  describe('addCardToUser', () => {
    it('should increment quantity if card already owned', async () => {
      const existing = { id: 1, quantity: 2 };
      mockUserCardRepo.findOne.mockResolvedValue(existing);
      mockUserCardRepo.save.mockResolvedValue({ ...existing, quantity: 3 });

      await service.addCardToUser(1, 10, 1);

      expect(mockUserCardRepo.save).toHaveBeenCalledWith({
        id: 1,
        quantity: 3,
      });
    });

    it('should create new entry if card not owned', async () => {
      mockUserCardRepo.findOne.mockResolvedValue(null);
      mockUserCardRepo.create.mockReturnValue({ quantity: 1 });
      mockUserCardRepo.save.mockResolvedValue({ quantity: 1 });

      await service.addCardToUser(1, 10, 1);

      expect(mockUserCardRepo.create).toHaveBeenCalled();
      expect(mockUserCardRepo.save).toHaveBeenCalled();
    });
  });

  // ======= REMOVE BOOSTER =======
  describe('removeBoosterFromUser', () => {
    it('should decrement quantity if > 1', async () => {
      const existing = { quantity: 2 };
      mockUserBoosterRepo.findOne.mockResolvedValue(existing);
      mockUserBoosterRepo.save.mockResolvedValue({ quantity: 1 });

      await service.removeBoosterFromUser(1, 5);
      expect(mockUserBoosterRepo.save).toHaveBeenCalled();
    });

    it('should remove entry if quantity becomes 0', async () => {
      const existing = { quantity: 1 };
      mockUserBoosterRepo.findOne.mockResolvedValue(existing);
      mockUserBoosterRepo.remove.mockResolvedValue(null);

      const result = await service.removeBoosterFromUser(1, 5);
      expect(mockUserBoosterRepo.remove).toHaveBeenCalled();
      expect(result).toBeNull();
    });

    it('should throw BadRequestException if booster not owned', async () => {
      mockUserBoosterRepo.findOne.mockResolvedValue(null);

      await expect(service.removeBoosterFromUser(1, 5)).rejects.toThrow(
        BadRequestException,
      );
    });

    describe('inside a transaction (manager)', () => {
      const txRepo = { findOne: jest.fn(), save: jest.fn(), remove: jest.fn() };
      const manager = { getRepository: () => txRepo } as never;

      beforeEach(() => {
        txRepo.findOne.mockReset();
        txRepo.save.mockReset();
        txRepo.remove.mockReset();
      });

      it('takes a pessimistic write lock on the row', async () => {
        txRepo.findOne.mockResolvedValue({ quantity: 3 });
        await service.removeBoosterFromUser(1, 5, manager, 1);
        expect(txRepo.findOne).toHaveBeenCalledWith(
          expect.objectContaining({ lock: { mode: 'pessimistic_write' } }),
        );
      });

      it('throws and writes nothing when quantity > stock', async () => {
        txRepo.findOne.mockResolvedValue({ quantity: 5 });
        await expect(
          service.removeBoosterFromUser(1, 5, manager, 10),
        ).rejects.toThrow(BadRequestException);
        expect(txRepo.save).not.toHaveBeenCalled();
        expect(txRepo.remove).not.toHaveBeenCalled();
      });

      it('removes the row when exact stock is taken', async () => {
        const row = { quantity: 10 };
        txRepo.findOne.mockResolvedValue(row);
        const result = await service.removeBoosterFromUser(1, 5, manager, 10);
        expect(txRepo.remove).toHaveBeenCalledWith(row);
        expect(result).toBeNull();
      });

      it('leaves 2 when taking 10 of 12', async () => {
        txRepo.findOne.mockResolvedValue({ quantity: 12 });
        txRepo.save.mockImplementation((r: unknown) => Promise.resolve(r));
        const result = await service.removeBoosterFromUser(1, 5, manager, 10);
        expect(result).toEqual({ quantity: 2 });
        expect(txRepo.remove).not.toHaveBeenCalled();
      });
    });
  });

  // ======= REMOVE BUNDLE =======
  describe('removeBundleFromUser', () => {
    it('should throw BadRequestException if bundle not owned', async () => {
      mockUserBundleRepo.findOne.mockResolvedValue(null);

      await expect(service.removeBundleFromUser(1, 5)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should remove entry if quantity becomes 0', async () => {
      const existing = { quantity: 1 };
      mockUserBundleRepo.findOne.mockResolvedValue(existing);
      mockUserBundleRepo.remove.mockResolvedValue(null);

      const result = await service.removeBundleFromUser(1, 5);
      expect(result).toBeNull();
    });
  });

  // ======= SAVE RESET TOKEN =======
  describe('saveResetToken', () => {
    it('should store only the SHA-256 hash of the token', async () => {
      mockUserRepo.update.mockResolvedValue(undefined);
      const expiry = new Date();

      await service.saveResetToken(1, 'uuid-token', expiry);

      expect(mockUserRepo.update).toHaveBeenCalledWith(1, {
        resetTokenHash: sha256('uuid-token'),
        resetTokenExpiry: expiry,
      });
    });
  });

  // ======= FIND BY EMAIL / RESET TOKEN =======
  // Ces colonnes sont en `select: false` : la requête doit les demander.
  function mockUserQb(result: unknown) {
    const qb = {
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(result),
    };
    mockUserRepo.createQueryBuilder.mockReturnValue(qb);
    return qb;
  }

  describe('findByEmail', () => {
    it('should select password and email explicitly', async () => {
      const fakeUser = { id: 1, email: 'a@b.c', password: 'hash' };
      const qb = mockUserQb(fakeUser);

      const result = await service.findByEmail('a@b.c');
      expect(qb.addSelect).toHaveBeenCalledWith([
        'user.password',
        'user.email',
      ]);
      expect(qb.where).toHaveBeenCalledWith('user.email = :email', {
        email: 'a@b.c',
      });
      expect(result).toEqual(fakeUser);
    });
  });

  describe('findByResetToken', () => {
    it('should look the user up by the token hash, with its expiry', async () => {
      const fakeUser = { id: 1, resetTokenExpiry: new Date() };
      const qb = mockUserQb(fakeUser);

      const result = await service.findByResetToken('uuid-token');
      expect(qb.addSelect).toHaveBeenCalledWith('user.resetTokenExpiry');
      expect(qb.where).toHaveBeenCalledWith('user.resetTokenHash = :hash', {
        hash: sha256('uuid-token'),
      });
      expect(result).toEqual(fakeUser);
    });

    it('should return null if token not found', async () => {
      mockUserQb(null);

      const result = await service.findByResetToken('invalid-token');
      expect(result).toBeNull();
    });
  });

  // ======= UPDATE PASSWORD =======
  describe('updatePassword', () => {
    it('should update password and clear reset token', async () => {
      mockUserRepo.update.mockResolvedValue(undefined);

      await service.updatePassword(1, 'hashed_newpass');

      expect(mockUserRepo.update).toHaveBeenCalledWith(1, {
        password: 'hashed_newpass',
        resetTokenHash: null,
        resetTokenExpiry: null,
      });
    });
  });
});
