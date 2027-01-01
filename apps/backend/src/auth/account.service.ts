import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as bcrypt from 'bcrypt';
import { DataSource, EntityManager } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { TransactionStatus } from '@pipou/shared';
import type { AccountErrorResponse } from '@pipou/shared';
import { UserAchievement } from '../achievements/user-achievement.entity';
import { AdventureMatch } from '../adventure/entities/adventure-match.entity';
import { BoosterOpenHistory } from '../boosters/booster-open-history.entity';
import { LoginRewardHistory } from '../daily-reward/login-reward-histority.entity';
import { LoginStreak } from '../daily-reward/login-streak.entity';
import { StreakRescue } from '../daily-reward/streak-rescue.entity';
import { Deck } from '../decks/deck.entity';
import { PlayerStats } from '../fights/entities/player-stats.entity';
import { FightsService } from '../fights/fights.service';
import { Notification } from '../notifications/notification.entity';
import { PatchnoteRead } from '../notifications/patchnote-read.entity';
import { UserPuzzleSolve } from '../puzzles/user-puzzle-solve.entity';
import { Transaction } from '../transactions/transaction.entity';
import { UserTutorialLesson } from '../tutorial/user-tutorial-lesson.entity';
import { UserBooster } from '../users/user-booster.entity';
import { UserBundle } from '../users/user-bundle.entity';
import { UserCard } from '../users/user-card.entity';
import { UserQuest } from '../users/user-quest.entity';
import { User } from '../users/user.entity';
import { UsersService } from '../users/users.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { SessionService } from './session.service';

/**
 * Tout ce qui n'appartient qu'au joueur, effacé avec son compte. Les matchs et
 * les ventes restent : ils font aussi partie de l'historique d'un autre joueur.
 * Chaque entité doit avoir une relation `user`.
 */
export const OWNED_ENTITIES = [
  Deck,
  UserCard,
  UserBooster,
  UserBundle,
  UserQuest,
  UserAchievement,
  UserPuzzleSolve,
  UserTutorialLesson,
  AdventureMatch,
  BoosterOpenHistory,
  LoginRewardHistory,
  LoginStreak,
  StreakRescue,
  Notification,
  PatchnoteRead,
  PlayerStats,
];

@Injectable()
export class AccountService {
  constructor(
    private readonly usersService: UsersService,
    private readonly fightsService: FightsService,
    private readonly dataSource: DataSource,
    private readonly eventEmitter: EventEmitter2,
    private readonly sessions: SessionService,
  ) {}

  /**
   * Ferme toutes les sessions du joueur et rend le jeton qui garde connecté
   * l'appareil courant, valable `sessionSeconds`.
   */
  async changePassword(
    userId: number,
    dto: ChangePasswordDto,
    sessionSeconds: number,
  ): Promise<string> {
    const user = await this.checkPassword(userId, dto.currentPassword);
    const hash = await bcrypt.hash(
      dto.newPassword,
      process.env.NODE_ENV === 'test' ? 1 : 10,
    );
    await this.usersService.updatePassword(userId, hash);
    return this.sessions.sign({ ...user, password: hash }, sessionSeconds);
  }

  /**
   * Efface les données du joueur et rend sa ligne `user` anonyme. La ligne
   * reste, sinon les adversaires et les acheteurs perdraient leur historique.
   */
  async deleteAccount(userId: number, password: string) {
    const user = await this.checkPassword(userId, password);
    if (user.is_admin)
      throw new ForbiddenException(
        'Un compte admin ne peut pas être supprimé depuis les réglages.',
      );
    if (this.fightsService.isBusy(userId)) {
      const body: AccountErrorResponse = {
        statusCode: 409,
        error: 'Conflict',
        message: 'Termine ta partie en cours avant de supprimer ton compte.',
        field: 'match',
      };
      throw new ConflictException(body);
    }

    const cancelled = await this.dataSource.transaction((manager) =>
      this.eraseUser(manager, userId),
    );
    for (const transactionId of cancelled)
      this.eventEmitter.emit('listing.cancelled', { transactionId });

    return { message: 'Compte supprimé.' };
  }

  /** Rend les identifiants des annonces retirées du marché. */
  private async eraseUser(
    manager: EntityManager,
    userId: number,
  ): Promise<number[]> {
    // Annonces verrouillées avant le joueur, dans le même ordre qu'un achat.
    const listings = await manager.find(Transaction, {
      where: { seller: { id: userId }, status: TransactionStatus.PENDING },
      lock: { mode: 'pessimistic_write' },
    });
    const ids = listings.map((listing) => listing.id);
    if (ids.length)
      await manager.update(Transaction, ids, {
        status: TransactionStatus.CANCELLED,
      });

    for (const entity of OWNED_ENTITIES)
      await manager.delete(entity, { user: { id: userId } });

    await manager.update(User, userId, {
      // Plus de 20 caractères : aucun joueur ne peut avoir pris ce pseudo.
      username: `Compte supprimé (n° ${userId})`,
      email: `${uuidv4()}@deleted.invalid`,
      // Pas un hash bcrypt : aucun mot de passe ne peut correspondre.
      password: '!',
      resetTokenHash: null,
      resetTokenExpiry: null,
      isPrivate: true,
      equippedTitle: null,
      gold: 0,
      dust: 0,
      experience: 0,
    });
    return ids;
  }

  /**
   * 400 et non 401 : pour le front, un 401 veut dire « session expirée » et
   * renvoie à la connexion.
   */
  private async checkPassword(userId: number, password: string) {
    const user = await this.usersService.findByIdWithPassword(userId);
    if (!user || !(await bcrypt.compare(password, user.password))) {
      const body: AccountErrorResponse = {
        statusCode: 400,
        error: 'Bad Request',
        message: 'Mot de passe actuel incorrect.',
        field: 'password',
      };
      throw new BadRequestException(body);
    }
    return user;
  }
}
