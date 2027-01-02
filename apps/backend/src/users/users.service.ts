import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan, EntityManager, In, IsNull } from 'typeorm';
import { createHash } from 'crypto';
import { CardType, Rarity } from '@pipou/shared';
import type { CardLockResponse } from '@pipou/shared';

import { User } from './user.entity';
import { UserCard } from './user-card.entity';
import { UserBooster } from './user-booster.entity';
import { UserBundle } from './user-bundle.entity';
import { Card } from '../cards/card.entity';
import { PaginationDto } from '../common/dto/pagination.dto';

/** Carte de la collection d'un joueur, avec ce qu'il en possède. */
export interface PortfolioCard {
  id: number;
  name: string;
  rarity: Card['rarity'];
  type: Card['type'];
  supportType: Card['supportType'];
  equipmentSlot: Card['equipmentSlot'];
  isTerrain: boolean;
  chargeMax: Card['chargeMax'];
  chargeMode: Card['chargeMode'];
  atk: number;
  hp: number;
  cost: number;
  description: string | null;
  image: { id: number; url: string } | null;
  owned: boolean;
  quantity: number;
  lockedQuantity: number;
}

const RARITY_ORDER: readonly string[] = Object.values(Rarity);

/** Ordre d'affichage dans un set : monstres puis supports, coût, rareté, nom. */
function comparePortfolioCards(a: PortfolioCard, b: PortfolioCard): number {
  const aSupport = a.type === CardType.SUPPORT ? 1 : 0;
  const bSupport = b.type === CardType.SUPPORT ? 1 : 0;
  return (
    aSupport - bSupport ||
    a.cost - b.cost ||
    RARITY_ORDER.indexOf(a.rarity) - RARITY_ORDER.indexOf(b.rarity) ||
    a.name.localeCompare(b.name) ||
    a.id - b.id
  );
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,

    @InjectRepository(UserCard)
    private userCardRepository: Repository<UserCard>,

    @InjectRepository(UserBooster)
    private userBoosterRepository: Repository<UserBooster>,

    @InjectRepository(UserBundle)
    private userBundleRepository: Repository<UserBundle>,
  ) {}

  /* ===================== BASIC ===================== */

  async findAll({ page = 1, limit = 20 }: PaginationDto) {
    const [users, total] = await this.userRepository.findAndCount({
      select: [
        'id',
        'username',
        'email',
        'is_admin',
        'gold',
        'experience',
        'isPrivate',
      ],
      where: { deletedAt: IsNull() },
      skip: (page - 1) * limit,
      take: limit,
      order: { id: 'ASC' },
    });

    return {
      data: users,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: number) {
    const user = await this.userRepository.findOne({
      where: { id },
      select: [
        'id',
        'username',
        'email',
        'is_admin',
        'gold',
        'experience',
        'isPrivate',
        'boostersOpened',
        'cardsBought',
        'cardsSold',
        'moneyEarned',
        'setsCompleted',
        'dust',
        'starterClaimedAt',
      ],
    });
    if (!user) throw new NotFoundException('User not found');

    const levelData = this.calculateLevelData(user.experience);
    return { ...user, dust: Number(user.dust), ...levelData };
  }

  /** Avec `password` et `email` (`select: false`) : pour l'authentification. */
  async findByEmail(email: string) {
    return this.userRepository
      .createQueryBuilder('user')
      .addSelect(['user.password', 'user.email'])
      .where('user.email = :email', { email })
      .getOne();
  }

  /** Avec `password` (`select: false`) : pour confirmer une action sensible. */
  async findByIdWithPassword(id: number) {
    return this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.password')
      .where('user.id = :id', { id })
      .getOne();
  }

  async findByUsername(username: string) {
    return this.userRepository.findOneBy({ username });
  }

  create(data: Partial<User>) {
    const user = this.userRepository.create(data);
    return this.userRepository.save(user);
  }
  private hashResetToken(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }

  async saveResetToken(userId: number, token: string, expiry: Date) {
    await this.userRepository.update(userId, {
      resetTokenHash: this.hashResetToken(token),
      resetTokenExpiry: expiry,
    });
  }

  async findByResetToken(token: string) {
    return this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.resetTokenExpiry')
      .where('user.resetTokenHash = :hash', {
        hash: this.hashResetToken(token),
      })
      .getOne();
  }

  async updatePassword(userId: number, hashedPassword: string) {
    await this.userRepository.update(userId, {
      password: hashedPassword,
      resetTokenHash: null,
      resetTokenExpiry: null,
    });
  }
  /* ===================== PRIVACY ===================== */

  async togglePrivacy(userId: number) {
    const user = await this.userRepository.findOneBy({ id: userId });
    if (!user) throw new NotFoundException('User not found');

    user.isPrivate = !user.isPrivate;
    await this.userRepository.save(user);

    return { isPrivate: user.isPrivate };
  }

  /* ===================== INVENTORY ===================== */

  async getInventory(userId: number, page = 1, limit = 200) {
    const [
      [userCards, totalCards],
      [boosters, totalBoosters],
      [bundles, totalBundles],
    ] = await Promise.all([
      this.userCardRepository.findAndCount({
        where: { user: { id: userId }, quantity: MoreThan(0) },
        relations: { card: { cardSet: true, image: true } }, // image ajoutée
        skip: (page - 1) * limit,
        take: limit,
        order: {
          card: { cardSet: { id: 'ASC' }, id: 'ASC' }, // tri par set puis carte
        },
      }),
      this.userBoosterRepository.findAndCount({
        where: { user: { id: userId } },
        relations: { booster: true },
        take: 20,
      }),
      this.userBundleRepository.findAndCount({
        where: { user: { id: userId } },
        relations: { bundle: true },
        take: 20,
      }),
    ]);

    return {
      cards: {
        data: userCards.map((uc) => ({
          userCardId: uc.id,
          id: uc.card.id,
          name: uc.card.name,
          rarity: uc.card.rarity,
          atk: uc.card.atk,
          hp: uc.card.hp,
          cost: uc.card.cost,
          description: uc.card.description ?? undefined,
          type: uc.card.type,
          set: uc.card.cardSet?.name,
          setId: uc.card.cardSet?.id,
          supportType: uc.card.supportType ?? null,
          equipmentSlot: uc.card.equipmentSlot ?? null,
          isTerrain: uc.card.isTerrain ?? false,
          chargeMax: uc.card.chargeMax ?? null,
          chargeMode: uc.card.chargeMode ?? null,
          image: uc.card.image
            ? { id: uc.card.image.id, url: uc.card.image.url }
            : null,
          quantity: uc.quantity,
        })),
        meta: {
          total: totalCards,
          page,
          limit,
          totalPages: Math.ceil(totalCards / limit),
        },
      },
      boosters: {
        data: boosters.map((ub) => ({
          id: ub.booster.id,
          name: ub.booster.name,
          price: ub.booster.price,
          quantity: ub.quantity,
        })),
        meta: {
          total: totalBoosters,
          page: 1,
          limit: 20,
          totalPages: Math.ceil(totalBoosters / 20),
        },
      },
      bundles: {
        data: bundles.map((ub) => ({
          id: ub.bundle.id,
          name: ub.bundle.name,
          price: ub.bundle.price,
          quantity: ub.quantity,
        })),
        meta: {
          total: totalBundles,
          page: 1,
          limit: 20,
          totalPages: Math.ceil(totalBundles / 20),
        },
      },
    };
  }

  async getCardPortfolio(
    userId: number,
    { page = 1, limit = 20 }: PaginationDto = {},
  ) {
    const [userCards, total] = await this.userCardRepository.findAndCount({
      where: { user: { id: userId } },
      relations: { card: { cardSet: true } },
      skip: (page - 1) * limit,
      take: limit,
      order: { id: 'ASC' },
    });
    return {
      data: userCards.map((uc) => ({
        id: uc.card.id,
        name: uc.card.name,
        rarity: uc.card.rarity,
        atk: uc.card.atk,
        hp: uc.card.hp,
        type: uc.card.type,
        set: uc.card.cardSet?.name,
        setId: uc.card.cardSet?.id,
        quantity: uc.quantity,
      })),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async getCardsOwned(
    userId: number,
    { page = 1, limit = 20 }: PaginationDto = {},
  ) {
    const [userCards, total] = await this.userCardRepository.findAndCount({
      where: { user: { id: userId }, quantity: MoreThan(0) },
      relations: { card: { cardSet: true } },
      skip: (page - 1) * limit,
      take: limit,
      order: { id: 'ASC' },
    });
    return {
      data: userCards.map((uc) => ({
        id: uc.card.id,
        name: uc.card.name,
        rarity: uc.card.rarity,
        atk: uc.card.atk,
        hp: uc.card.hp,
        type: uc.card.type,
        set: uc.card.cardSet?.name,
        setId: uc.card.cardSet?.id,
        quantity: uc.quantity,
      })),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }
  async getUserBoosters(
    userId: number,
    { page = 1, limit = 20 }: PaginationDto = {},
  ) {
    const [boosters, total] = await this.userBoosterRepository.findAndCount({
      where: { user: { id: userId } },
      relations: { booster: true },
      skip: (page - 1) * limit,
      take: limit,
    });
    return {
      data: boosters.map((ub) => ({
        id: ub.booster.id,
        name: ub.booster.name,
        price: ub.booster.price,
        quantity: ub.quantity,
      })),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async getUserBundles(
    userId: number,
    { page = 1, limit = 20 }: PaginationDto = {},
  ) {
    const [bundles, total] = await this.userBundleRepository.findAndCount({
      where: { user: { id: userId } },
      relations: { bundle: true },
      skip: (page - 1) * limit,
      take: limit,
    });
    return {
      data: bundles.map((ub) => ({
        id: ub.bundle.id,
        name: ub.bundle.name,
        price: ub.bundle.price,
        quantity: ub.quantity,
      })),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }
  /* ===================== COLLECTION ===================== */

  async getCollection(userId: number) {
    // 1. Toutes les cartes de tous les sets, avec ce que l'user possède
    const allCards = await this.userCardRepository.manager
      .getRepository(Card)
      .createQueryBuilder('card')
      .leftJoinAndSelect('card.cardSet', 'cardSet')
      .leftJoinAndSelect('card.image', 'image')
      .leftJoin(
        'user_card',
        'uc',
        'uc.card_id = card.id AND uc.user_id = :userId',
        { userId },
      )
      .addSelect('COALESCE(uc.quantity, 0)', 'quantity')
      .addSelect('COALESCE(uc.locked_quantity, 0)', 'locked_quantity')
      .orderBy('cardSet.id', 'ASC')
      .getRawAndEntities();

    // 2. Groupe par set
    const setsMap = new Map<
      number,
      {
        id: number;
        name: string;
        owned: number;
        total: number;
        cards: PortfolioCard[];
      }
    >();
    // Colonne calculée (COALESCE) : TypeORM la renvoie dans raw, non typée
    const raw = allCards.raw as {
      quantity: string | number | null;
      locked_quantity: string | number | null;
    }[];

    allCards.entities.forEach((card, i) => {
      const quantity = Number(raw[i].quantity ?? 0);
      const lockedQuantity = Number(raw[i].locked_quantity ?? 0);
      const setId = card.cardSet.id;

      if (!setsMap.has(setId)) {
        setsMap.set(setId, {
          id: setId,
          name: card.cardSet.name,
          owned: 0,
          total: 0,
          cards: [],
        });
      }

      const set = setsMap.get(setId)!;
      set.total++;
      if (quantity > 0) set.owned++;

      set.cards.push({
        id: card.id,
        name: card.name,
        rarity: card.rarity,
        type: card.type,
        supportType: card.supportType ?? null,
        equipmentSlot: card.equipmentSlot ?? null,
        isTerrain: card.isTerrain ?? false,
        chargeMax: card.chargeMax ?? null,
        chargeMode: card.chargeMode ?? null,
        atk: card.atk,
        hp: card.hp,
        cost: card.cost,
        description: card.description ?? null,
        image: card.image ? { id: card.image.id, url: card.image.url } : null,
        owned: quantity > 0,
        quantity,
        lockedQuantity,
      });
    });

    const sets = Array.from(setsMap.values());
    sets.forEach((set) => set.cards.sort(comparePortfolioCards));
    return { sets };
  }
  /** Règle le verrou d'une carte possédée : 0 <= locked <= quantité. */
  async setCardLock(
    userId: number,
    cardId: number,
    locked: number,
  ): Promise<CardLockResponse> {
    return this.userCardRepository.manager.transaction(async (manager) => {
      const uc = await manager.findOne(UserCard, {
        where: { user: { id: userId }, card: { id: cardId } },
        lock: { mode: 'pessimistic_write' },
      });
      if (!uc || uc.quantity < 1) {
        throw new BadRequestException('Tu ne possèdes pas cette carte');
      }
      if (locked > uc.quantity) {
        throw new BadRequestException(
          `Verrou supérieur à la quantité possédée (${uc.quantity})`,
        );
      }
      uc.lockedQuantity = locked;
      await manager.save(uc);
      return { cardId, lockedQuantity: locked };
    });
  }

  /* ===================== CARD MANAGEMENT ===================== */
  /** Parmi `cardIds`, ceux que le joueur possède déjà. */
  async findOwnedCardIds(
    userId: number,
    cardIds: number[],
  ): Promise<Set<number>> {
    if (cardIds.length === 0) return new Set();
    const owned = await this.userCardRepository.find({
      where: { user: { id: userId }, card: { id: In(cardIds) } },
      relations: { card: true },
    });
    return new Set(owned.map((uc) => uc.card.id));
  }

  async addCardToUser(
    userId: number,
    cardId: number,
    quantity = 1,
    manager?: EntityManager, // ← optionnel pour les transactions
  ) {
    const repo = manager
      ? manager.getRepository(UserCard)
      : this.userCardRepository;

    const existing = await repo.findOne({
      where: { user: { id: userId }, card: { id: cardId } },
    });

    if (existing) {
      existing.quantity += quantity;
      return repo.save(existing);
    }

    return repo.save(
      repo.create({
        user: { id: userId },
        card: { id: cardId },
        quantity,
      }),
    );
  }

  /* ===================== BUNDLE MANAGEMENT ===================== */

  async addBundleToUser(userId: number, bundleId: number, quantity = 1) {
    const existing = await this.userBundleRepository.findOne({
      where: { user: { id: userId }, bundle: { id: bundleId } },
    });

    if (existing) {
      existing.quantity += quantity;
      return this.userBundleRepository.save(existing);
    }

    return this.userBundleRepository.save(
      this.userBundleRepository.create({
        user: { id: userId },
        bundle: { id: bundleId },
        quantity,
      }),
    );
  }
  async removeBundleFromUser(
    userId: number,
    bundleId: number,
    manager?: EntityManager,
  ) {
    const repo = manager
      ? manager.getRepository(UserBundle)
      : this.userBundleRepository;

    const ub = await repo.findOne({
      where: { user: { id: userId }, bundle: { id: bundleId } },
    });

    if (!ub || ub.quantity <= 0) {
      throw new BadRequestException('Vous ne possédez pas ce bundle.');
    }

    ub.quantity--;

    if (ub.quantity <= 0) {
      await repo.remove(ub);
      return null;
    }
    return repo.save(ub);
  }

  /* ===================== BOOSTER MANAGEMENT ===================== */

  async addBoosterToUser(
    userId: number,
    boosterId: number,
    quantity = 1,
    manager?: EntityManager,
  ) {
    const repo = manager
      ? manager.getRepository(UserBooster)
      : this.userBoosterRepository;

    const existing = await repo.findOne({
      where: { user: { id: userId }, booster: { id: boosterId } },
    });

    if (existing) {
      existing.quantity += quantity;
      return repo.save(existing);
    }

    return repo.save(
      repo.create({
        user: { id: userId },
        booster: { id: boosterId },
        quantity,
      }),
    );
  }

  async removeBoosterFromUser(
    userId: number,
    boosterId: number,
    manager?: EntityManager,
    quantity = 1,
  ) {
    const repo = manager
      ? manager.getRepository(UserBooster)
      : this.userBoosterRepository;

    // Dans une transaction : verrou d'écriture pour sérialiser les ouvertures
    // concurrentes (sinon REPEATABLE READ laisse deux requêtes lire le même stock).
    const ub = await repo.findOne({
      where: { user: { id: userId }, booster: { id: boosterId } },
      ...(manager ? { lock: { mode: 'pessimistic_write' as const } } : {}),
    });

    if (!ub || ub.quantity < quantity) {
      throw new BadRequestException("L'utilisateur ne possède pas ce booster.");
    }

    ub.quantity -= quantity;

    if (ub.quantity <= 0) {
      await repo.remove(ub);
      return null;
    }
    return repo.save(ub);
  }

  async updatePostOpeningStats(userId: number, xpAmount: number, count = 1) {
    await this.userRepository.increment(
      { id: userId },
      'boostersOpened',
      count,
    );
    await this.userRepository.increment({ id: userId }, 'experience', xpAmount);
  }

  /* ===================== STATS ===================== */

  async addExperience(userId: number, amount: number, manager?: EntityManager) {
    const repo = manager ? manager.getRepository(User) : this.userRepository;
    await repo.increment({ id: userId }, 'experience', amount);
  }
  async addGold(userId: number, amount: number, manager?: EntityManager) {
    const repo = manager ? manager.getRepository(User) : this.userRepository;
    await repo.increment({ id: userId }, 'gold', amount);
  }
  async incrementBoostersOpened(userId: number) {
    await this.userRepository.increment({ id: userId }, 'boostersOpened', 1);
  }

  async incrementCardsSold(userId: number, amount: number, goldEarned: number) {
    await this.userRepository.increment({ id: userId }, 'cardsSold', amount);
    await this.userRepository.increment(
      { id: userId },
      'moneyEarned',
      goldEarned,
    );
  }

  /* ===================== PROFILE ===================== */

  calculateLevelData(experience: number) {
    let level = 1;
    let xpNeeded = 10;
    let remainingXp = experience;

    while (remainingXp >= xpNeeded) {
      remainingXp -= xpNeeded;
      level++;
      xpNeeded = level * 10;
    }

    return {
      level,
      currentXp: remainingXp,
      xpForNextLevel: xpNeeded,
      progressPercent: Math.floor((remainingXp / xpNeeded) * 100),
    };
  }

  async getProfile(userId: number) {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      select: [
        'id',
        'username',
        'experience',
        'gold',
        'isPrivate',
        'equippedTitle',
        'boostersOpened',
        'cardsBought',
        'cardsSold',
        'cardsForged',
        'cardsDestroyed',
        'dustEarned',
        'moneyEarned',
        'moneySpent',
        'setsCompleted',
        'boostersBought',
        'bundlesBought',
        'boostersSold',
        'bundlesSold',
      ],
    });
    if (!user) return null;

    const levelData = this.calculateLevelData(user.experience);

    return {
      id: user.id,
      username: user.username,
      isPrivate: user.isPrivate,
      equippedTitle: user.equippedTitle,
      level: levelData.level,
      experience: user.experience,
      currentXp: levelData.currentXp,
      xpForNextLevel: levelData.xpForNextLevel,
      progressPercent: levelData.progressPercent,
      gold: Number(user.gold),
      stats: {
        boostersOpened: user.boostersOpened,
        cardsBought: user.cardsBought,
        cardsSold: user.cardsSold,
        cardsForged: user.cardsForged,
        cardsDestroyed: user.cardsDestroyed,
        dustEarned: Number(user.dustEarned),
        moneyEarned: Number(user.moneyEarned),
        moneySpent: Number(user.moneySpent),
        setsCompleted: user.setsCompleted,
        boostersBought: user.boostersBought,
        bundlesBought: user.bundlesBought,
        boostersSold: user.boostersSold,
        bundlesSold: user.bundlesSold,
      },
    };
  }
  /* ===================== PURCHASES ===================== */

  async spendGoldAndRecordPurchase(userId: number, goldAmount: number) {
    // Utilisation du QueryBuilder pour faire les 3 actions en UNE seule requête SQL
    const res = await this.userRepository
      .createQueryBuilder()
      .update(User)
      .set({
        // On retire l'or
        gold: () => `gold - ${goldAmount}`,
        // On ajoute aux statistiques de dépenses totales
        moneySpent: () => `moneySpent + ${goldAmount}`,
        // On incrémente le compteur de boosters achetés
        boostersBought: () => `boostersBought + 1`,
      })
      .where('id = :id', { id: userId })
      .andWhere('gold >= :amount', { amount: goldAmount })
      .execute();
    if (!res.affected) {
      throw new BadRequestException('Not enough gold');
    }
  }
  async spendGoldAndRecordBundlePurchase(userId: number, goldAmount: number) {
    const res = await this.userRepository
      .createQueryBuilder()
      .update(User)
      .set({
        gold: () => `gold - ${goldAmount}`,
        moneySpent: () => `moneySpent + ${goldAmount}`,
        bundlesBought: () => `bundlesBought + 1`, // Stat spécifique au bundle
      })
      .where('id = :id', { id: userId })
      .andWhere('gold >= :amount', { amount: goldAmount })
      .execute();
    if (!res.affected) {
      throw new BadRequestException('Not enough gold');
    }
  }
}
