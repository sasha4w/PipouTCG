import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { TransactionService } from './transactions.service';
import { Transaction } from './transaction.entity';
import { User } from '../users/user.entity';
import { UserCard } from '../users/user-card.entity';
import { UserBooster } from '../users/user-booster.entity';
import { UserBundle } from '../users/user-bundle.entity';
import { Card } from '../cards/card.entity';
import { ProductType, TransactionStatus } from '@pipou/shared';

// ======= MOCKS =======
const mockTransactionRepo = {
  findAndCount: jest.fn(),
  findOne: jest.fn(),
};

const mockEventEmitter = { emit: jest.fn() };

const mockManager = {
  findOne: jest.fn(),
  create: jest.fn((_entity: unknown, data: object) => ({ ...data })),
  save: jest.fn((entity: unknown) =>
    Promise.resolve(
      Array.isArray(entity) ? entity : { id: 42, ...(entity as object) },
    ),
  ),
  increment: jest.fn(),
  update: jest.fn(),
  getRepository: jest.fn(() => ({
    create: jest.fn((data: object) => ({ ...data })),
  })),
};

const mockCardRepo = { find: jest.fn() };

const mockDataSource = {
  transaction: jest.fn((cb: (manager: typeof mockManager) => unknown) =>
    cb(mockManager),
  ),
  getRepository: jest.fn(() => mockCardRepo),
};

type FindOneStubs = {
  listing?: object | null;
  users?: Record<number, object | null>;
  inventory?: object | null;
  card?: object | null;
  created?: object | null;
};

/** Répond à manager.findOne selon l'entité demandée, pas selon l'ordre des appels. */
function stubFindOne(stubs: FindOneStubs) {
  mockManager.findOne.mockImplementation(
    (entity: unknown, options: { where: { id?: number } }) => {
      if (entity === Transaction) {
        // 1er appel : l'annonce à acheter ; après création : l'annonce relue
        return Promise.resolve(
          options.where.id === 42 ? stubs.created : stubs.listing,
        );
      }
      if (entity === User)
        return Promise.resolve(stubs.users?.[options.where.id!] ?? null);
      if (entity === Card) return Promise.resolve(stubs.card ?? null);
      return Promise.resolve(stubs.inventory ?? null);
    },
  );
}

// ======= FAKE DATA =======
const seller = () => ({ id: 1, username: 'seller', gold: 500, moneyEarned: 0 });
const buyer = () => ({ id: 2, username: 'buyer', gold: 1000, moneySpent: 0 });

const listing = (overrides: object = {}) => ({
  id: 1,
  productType: ProductType.CARD,
  productId: 10,
  quantity: 2,
  unitPrice: 100,
  totalPrice: 200,
  status: TransactionStatus.PENDING,
  itemName: 'Dragon',
  seller: { id: 1, username: 'seller' },
  buyer: null,
  ...overrides,
});

const inventoryEntityFor = {
  [ProductType.CARD]: UserCard,
  [ProductType.BOOSTER]: UserBooster,
  [ProductType.BUNDLE]: UserBundle,
};

describe('TransactionService', () => {
  let service: TransactionService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TransactionService,
        {
          provide: getRepositoryToken(Transaction),
          useValue: mockTransactionRepo,
        },
        { provide: DataSource, useValue: mockDataSource },
        { provide: EventEmitter2, useValue: mockEventEmitter },
      ],
    }).compile();

    service = module.get<TransactionService>(TransactionService);
    mockCardRepo.find.mockResolvedValue([]);
  });

  afterEach(() => jest.clearAllMocks());

  // ============================================================
  // FIND ALL
  // ============================================================
  describe('findAll', () => {
    it('should return paginated pending listings', async () => {
      mockTransactionRepo.findAndCount.mockResolvedValue([[listing()], 1]);

      const result = await service.findAll({ page: 1, limit: 20 });
      expect(result.data).toEqual([listing()]);
      expect(result.meta.total).toBe(1);
      expect(result.meta.totalPages).toBe(1);
    });
  });

  // ============================================================
  // COMPTES DES AUTRES JOUEURS
  // ============================================================
  describe('ce que la réponse dit du vendeur et de l’acheteur', () => {
    const publicSeller = { id: 1, username: 'seller' };
    const publicBuyer = { id: 2, username: 'buyer' };
    const full = () =>
      listing({
        seller: { ...seller(), email: 's@test.com' },
        buyer: { ...buyer(), email: 'b@test.com' },
      });

    it.each([
      ['findAll', () => service.findAll()],
      ['findOtherListings', () => service.findOtherListings({}, 2)],
      ['findUserListings', () => service.findUserListings({}, 1)],
      ['getUserHistory', () => service.getUserHistory(1)],
      ['getRecentSales', () => service.getRecentSales({})],
      ['findCompleted', () => service.findCompleted()],
    ])('%s : id et pseudo seulement', async (_name, run) => {
      mockTransactionRepo.findAndCount.mockResolvedValue([[full()], 1]);
      const { data } = await run();
      expect(data[0].seller).toEqual(publicSeller);
      expect(data[0].buyer).toEqual(publicBuyer);
    });

    it('findCompletedById : id et pseudo seulement', async () => {
      mockTransactionRepo.findOne.mockResolvedValue(full());
      const sale = await service.findCompletedById(1);
      expect(sale.seller).toEqual(publicSeller);
      expect(sale.buyer).toEqual(publicBuyer);
    });

    it('cancelListing : id et pseudo seulement', async () => {
      stubFindOne({
        listing: listing({ seller: seller() }),
        inventory: { quantity: 1 },
      });
      const cancelled = await service.cancelListing(1, 1);
      expect(cancelled.seller).toEqual(publicSeller);
    });

    it('buyListing : id et pseudo seulement', async () => {
      stubFindOne({
        listing: listing({ seller: seller() }),
        users: { 1: seller(), 2: buyer() },
      });
      const bought = await service.buyListing(1, 2);
      expect(bought.seller).toEqual(publicSeller);
      expect(bought.buyer).toEqual(publicBuyer);
    });
  });

  // ============================================================
  // CREATE LISTING
  // ============================================================
  describe('createListing', () => {
    const dto = (productType: ProductType, quantity = 2) => ({
      productType,
      productId: 10,
      quantity,
      unitPrice: 100,
    });

    it.each([ProductType.CARD, ProductType.BOOSTER, ProductType.BUNDLE])(
      'should reserve %s stock and create a pending listing',
      async (productType) => {
        const inventory = { id: 5, quantity: 5, card: { name: 'Dragon' } };
        const created = listing({ id: 42, productType });
        stubFindOne({ inventory, created });

        const result = await service.createListing(dto(productType), 1);

        expect(mockManager.findOne).toHaveBeenCalledWith(
          inventoryEntityFor[productType],
          expect.objectContaining({ lock: { mode: 'pessimistic_write' } }),
        );
        expect(inventory.quantity).toBe(3);
        expect(mockManager.save).toHaveBeenCalledWith(
          expect.objectContaining({
            seller: { id: 1 },
            productType,
            quantity: 2,
            totalPrice: 200,
            status: TransactionStatus.PENDING,
          }),
        );
        expect(result).toEqual({ ...created, card: null });
        expect(mockEventEmitter.emit).toHaveBeenCalledWith(
          'listing.created',
          expect.objectContaining({ id: 42, quantity: 2 }),
        );
      },
    );

    it('should throw if the seller does not own the item', async () => {
      stubFindOne({ inventory: null });

      await expect(
        service.createListing(dto(ProductType.CARD), 1),
      ).rejects.toThrow(BadRequestException);
      expect(mockManager.save).not.toHaveBeenCalled();
    });

    it('should throw if the seller does not have enough quantity', async () => {
      stubFindOne({ inventory: { id: 5, quantity: 1 } });

      await expect(
        service.createListing(dto(ProductType.BOOSTER, 5), 1),
      ).rejects.toThrow(BadRequestException);
      expect(mockManager.save).not.toHaveBeenCalled();
    });
  });

  describe('verrou de collection', () => {
    const dto = (quantity: number) => ({
      productType: ProductType.CARD,
      productId: 10,
      quantity,
      unitPrice: 100,
    });

    it('refuse de vendre une copie verrouillée', async () => {
      stubFindOne({
        inventory: {
          id: 5,
          quantity: 5,
          lockedQuantity: 3,
          card: { name: 'D' },
        },
      });
      await expect(service.createListing(dto(3), 1)).rejects.toThrow(
        BadRequestException,
      );
      expect(mockManager.save).not.toHaveBeenCalled();
    });

    it('vend les copies libres', async () => {
      const inventory = {
        id: 5,
        quantity: 5,
        lockedQuantity: 3,
        card: { name: 'D' },
      };
      stubFindOne({ inventory, created: listing({ id: 42 }) });
      await service.createListing(dto(2), 1);
      expect(inventory.quantity).toBe(3);
      expect(inventory.lockedQuantity).toBe(3);
    });

    it("refuse d'augmenter un listing au-delà du libre", async () => {
      const inventory = { id: 5, quantity: 3, lockedQuantity: 2 };
      stubFindOne({ listing: listing(), inventory });
      await expect(
        service.updateListing(1, { quantity: 4 }, 1),
      ).rejects.toThrow(BadRequestException);
      expect(inventory.quantity).toBe(3);
      expect(mockManager.save).not.toHaveBeenCalled();
    });

    it("autorise d'augmenter dans la limite du libre", async () => {
      const inventory = { id: 5, quantity: 3, lockedQuantity: 2 };
      stubFindOne({ listing: listing(), inventory });
      await service.updateListing(1, { quantity: 3 }, 1);
      expect(inventory.quantity).toBe(2);
    });
  });

  // ============================================================
  // BUY LISTING
  // ============================================================
  describe('buyListing', () => {
    it('should throw if listing not found', async () => {
      stubFindOne({ listing: null });

      await expect(service.buyListing(999, 2)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw if listing already sold', async () => {
      stubFindOne({
        listing: listing({ status: TransactionStatus.COMPLETED }),
      });

      await expect(service.buyListing(1, 2)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw if requested quantity exceeds the listing', async () => {
      stubFindOne({ listing: listing(), users: { 1: seller(), 2: buyer() } });

      await expect(service.buyListing(1, 2, 3)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw if buyer not found', async () => {
      stubFindOne({ listing: listing(), users: { 1: seller() } });

      await expect(service.buyListing(1, 2)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw if buyer is the seller', async () => {
      stubFindOne({ listing: listing(), users: { 1: seller() } });

      await expect(service.buyListing(1, 1)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw if buyer does not have enough gold', async () => {
      stubFindOne({
        listing: listing(),
        users: { 1: seller(), 2: { ...buyer(), gold: 10 } },
      });

      await expect(service.buyListing(1, 2)).rejects.toThrow(
        BadRequestException,
      );
      expect(mockManager.save).not.toHaveBeenCalled();
    });

    it('should complete a full CARD purchase', async () => {
      const b = buyer();
      const s = seller();
      stubFindOne({
        listing: listing(),
        users: { 1: s, 2: b },
        inventory: null,
        card: { id: 10, cardSet: { id: 7 } },
      });

      const result = await service.buyListing(1, 2);

      expect(b.gold).toBe(800);
      expect(s.gold).toBe(700);
      expect(mockManager.create).toHaveBeenCalledWith(UserCard, {
        user: { id: 2 },
        card: { id: 10 },
        quantity: 2,
      });
      expect(mockManager.increment).toHaveBeenCalledWith(
        User,
        { id: 2 },
        'cardsBought',
        2,
      );
      expect(mockManager.increment).toHaveBeenCalledWith(
        User,
        { id: 1 },
        'cardsSold',
        2,
      );
      expect(mockManager.update).toHaveBeenCalledWith(
        Transaction,
        1,
        expect.objectContaining({
          status: TransactionStatus.COMPLETED,
          totalPrice: 200,
        }),
      );
      expect(mockEventEmitter.emit).toHaveBeenCalledWith('card.set.check', {
        userId: 2,
        setId: 7,
      });
      expect(result).toEqual(
        expect.objectContaining({ purchasedQty: 2, totalPrice: 200 }),
      );
    });

    it('should add to the buyer stack if they already own the item', async () => {
      const buyerStack = { id: 9, quantity: 3 };
      stubFindOne({
        listing: listing(),
        users: { 1: seller(), 2: buyer() },
        inventory: buyerStack,
      });

      await service.buyListing(1, 2);

      expect(buyerStack.quantity).toBe(5);
      expect(mockManager.create).not.toHaveBeenCalled();
    });

    it('should keep a partial purchase listed with the remaining quantity', async () => {
      stubFindOne({ listing: listing(), users: { 1: seller(), 2: buyer() } });

      await service.buyListing(1, 2, 1);

      expect(mockManager.update).toHaveBeenCalledWith(
        Transaction,
        1,
        expect.objectContaining({ quantity: 1, totalPrice: 100 }),
      );
      expect(mockEventEmitter.emit).toHaveBeenCalledWith('listing.updated', {
        transactionId: 1,
        newQuantity: 1,
      });
    });

    it('should record a partial purchase as its own completed sale', async () => {
      stubFindOne({ listing: listing(), users: { 1: seller(), 2: buyer() } });

      await service.buyListing(1, 2, 1);

      // la vente partielle laisse une trace visible dans les historiques
      expect(mockManager.create).toHaveBeenCalledWith(Transaction, {
        productType: ProductType.CARD,
        productId: 10,
        itemName: 'Dragon',
        quantity: 1,
        unitPrice: 100,
        totalPrice: 100,
        status: TransactionStatus.COMPLETED,
        seller: { id: 1 },
        buyer: { id: 2 },
      });
      // la notification du vendeur pointe vers cette vente (id 42), pas vers l'annonce
      expect(mockEventEmitter.emit).toHaveBeenCalledWith(
        'listing.sold',
        expect.objectContaining({
          sellerId: 1,
          transactionId: 42,
          totalPrice: 100,
        }),
      );
    });

    it('should point the sale notification at the listing on a full purchase', async () => {
      stubFindOne({ listing: listing(), users: { 1: seller(), 2: buyer() } });

      await service.buyListing(1, 2);

      expect(mockManager.create).not.toHaveBeenCalledWith(
        Transaction,
        expect.anything(),
      );
      expect(mockEventEmitter.emit).toHaveBeenCalledWith(
        'listing.sold',
        expect.objectContaining({ transactionId: 1, totalPrice: 200 }),
      );
    });

    it.each([
      [ProductType.BOOSTER, 'boostersBought', 'boostersSold'],
      [ProductType.BUNDLE, 'bundlesBought', 'bundlesSold'],
    ])(
      'should update %s purchase counters',
      async (productType, boughtField, soldField) => {
        stubFindOne({
          listing: listing({ productType }),
          users: { 1: seller(), 2: buyer() },
        });

        await service.buyListing(1, 2);

        expect(mockManager.create).toHaveBeenCalledWith(
          inventoryEntityFor[productType],
          expect.objectContaining({ quantity: 2 }),
        );
        expect(mockManager.increment).toHaveBeenCalledWith(
          User,
          { id: 2 },
          boughtField,
          2,
        );
        expect(mockManager.increment).toHaveBeenCalledWith(
          User,
          { id: 1 },
          soldField,
          2,
        );
      },
    );
  });

  // ============================================================
  // LISTINGS — carte vendue
  // ============================================================
  describe('findOtherListings', () => {
    it('should attach the sold card to card listings only', async () => {
      const booster = listing({
        id: 2,
        productType: ProductType.BOOSTER,
        productId: 3,
      });
      const card = { id: 10, name: 'Dragon', rarity: 'epic', image: null };
      mockTransactionRepo.findAndCount.mockResolvedValue([
        [listing(), booster],
        2,
      ]);
      mockCardRepo.find.mockResolvedValue([card]);

      const result = await service.findOtherListings({}, 2);

      expect(mockCardRepo.find).toHaveBeenCalledTimes(1);
      expect(mockCardRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({
          relations: { cardSet: true, image: true },
        }),
      );
      expect(result.data[0]).toMatchObject({ id: 1, card });
      expect(result.data[1]).toMatchObject({ id: 2, card: null });
    });

    it('should not query cards when no listing is a card', async () => {
      mockTransactionRepo.findAndCount.mockResolvedValue([
        [listing({ productType: ProductType.BUNDLE })],
        1,
      ]);

      await service.findUserListings({}, 1);

      expect(mockCardRepo.find).not.toHaveBeenCalled();
    });
  });

  // ============================================================
  // UPDATE LISTING
  // ============================================================
  describe('updateListing', () => {
    it('should reserve more stock when only the quantity increases', async () => {
      const current = listing();
      const inventory = { id: 5, quantity: 3 };
      stubFindOne({ listing: current, inventory });

      await service.updateListing(1, { quantity: 4 }, 1);

      expect(inventory.quantity).toBe(1);
      expect(current).toMatchObject({
        quantity: 4,
        unitPrice: 100,
        totalPrice: 400,
      });
      expect(mockEventEmitter.emit).toHaveBeenCalledWith(
        'listing.updated',
        expect.objectContaining({ transactionId: 1, newQuantity: 4 }),
      );
    });

    it('should give stock back when only the quantity decreases', async () => {
      const current = listing({ quantity: 5, totalPrice: 500 });
      const inventory = { id: 5, quantity: 0 };
      stubFindOne({ listing: current, inventory });

      await service.updateListing(1, { quantity: 2 }, 1);

      expect(inventory.quantity).toBe(3);
      expect(current).toMatchObject({ quantity: 2, totalPrice: 200 });
    });

    it('should refuse a quantity above the available stock', async () => {
      const inventory = { id: 5, quantity: 1 };
      stubFindOne({ listing: listing(), inventory });

      await expect(
        service.updateListing(1, { quantity: 5 }, 1),
      ).rejects.toThrow('Stock insuffisant. Disponible : 1.');
      expect(inventory.quantity).toBe(1);
      expect(mockManager.save).not.toHaveBeenCalled();
    });

    it('should change only the price without touching the inventory', async () => {
      const current = listing();
      stubFindOne({ listing: current, inventory: { id: 5, quantity: 3 } });

      await service.updateListing(1, { unitPrice: 50 }, 1);

      expect(current).toMatchObject({
        quantity: 2,
        unitPrice: 50,
        totalPrice: 100,
      });
      expect(mockManager.save).toHaveBeenCalledTimes(1);
    });

    it("should refuse to edit someone else's listing", async () => {
      stubFindOne({ listing: listing() });

      await expect(
        service.updateListing(1, { quantity: 1 }, 2),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // ============================================================
  // GET USER HISTORY
  // ============================================================
  describe('getUserHistory', () => {
    it('should return paginated transaction history', async () => {
      mockTransactionRepo.findAndCount.mockResolvedValue([[listing()], 1]);

      const result = await service.getUserHistory(1, { page: 1, limit: 20 });
      expect(result.data).toEqual([listing()]);
      expect(result.meta.total).toBe(1);
      expect(result.meta.totalPages).toBe(1);
    });

    it('should use default pagination if not provided', async () => {
      mockTransactionRepo.findAndCount.mockResolvedValue([[], 0]);

      const result = await service.getUserHistory(1, {});
      expect(result.meta.page).toBe(1);
      expect(result.meta.limit).toBe(20);
    });

    it('should sort by date by default and by price on request', async () => {
      mockTransactionRepo.findAndCount.mockResolvedValue([[], 0]);

      await service.getUserHistory(1, {}, 'seller');
      expect(mockTransactionRepo.findAndCount).toHaveBeenLastCalledWith(
        expect.objectContaining({ order: { updatedAt: 'DESC' } }),
      );

      await service.getUserHistory(1, {}, 'seller', 'price');
      expect(mockTransactionRepo.findAndCount).toHaveBeenLastCalledWith(
        expect.objectContaining({
          order: { totalPrice: 'DESC', updatedAt: 'DESC' },
        }),
      );
    });
  });

  describe('getRecentSales', () => {
    it('should sort by date by default and by price on request', async () => {
      mockTransactionRepo.findAndCount.mockResolvedValue([[], 0]);

      await service.getRecentSales({});
      expect(mockTransactionRepo.findAndCount).toHaveBeenLastCalledWith(
        expect.objectContaining({
          where: [{ status: TransactionStatus.COMPLETED }],
          order: { updatedAt: 'DESC' },
        }),
      );

      await service.getRecentSales({}, 'price');
      expect(mockTransactionRepo.findAndCount).toHaveBeenLastCalledWith(
        expect.objectContaining({
          order: { totalPrice: 'DESC', updatedAt: 'DESC' },
        }),
      );
    });

    it("should keep only a player's sales when filtered", async () => {
      mockTransactionRepo.findAndCount.mockResolvedValue([[], 0]);

      await service.getRecentSales({}, 'date', { userId: 7, role: 'buyer' });
      expect(mockTransactionRepo.findAndCount).toHaveBeenLastCalledWith(
        expect.objectContaining({
          where: [{ status: TransactionStatus.COMPLETED, buyer: { id: 7 } }],
        }),
      );
    });
  });
});
