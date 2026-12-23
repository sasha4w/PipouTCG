import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { DataSource } from 'typeorm';
import { MailService } from '../auth/mail.service';
import { FightsService } from '../fights/fights.service';
import { DeletedUsersCache } from '../users/deleted-users.cache';
import { User } from '../users/user.entity';
import { anonymizedUser } from './anonymize';
import { personalDataDeletes } from './personal-data';

const BCRYPT_ROUNDS = process.env.NODE_ENV === 'test' ? 1 : 10;

@Injectable()
export class AccountDeletionService {
  private readonly logger = new Logger(AccountDeletionService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly fights: FightsService,
    private readonly deletedUsers: DeletedUsersCache,
    private readonly mail: MailService,
  ) {}

  /**
   * Supprime les données personnelles du compte et anonymise ce qui est
   * partagé avec d'autres joueurs. Irréversible.
   */
  async deleteAccount(userId: number, password: string): Promise<void> {
    const user = await this.dataSource
      .getRepository(User)
      .createQueryBuilder('user')
      .addSelect(['user.password', 'user.email'])
      .where('user.id = :id', { id: userId })
      .andWhere('user.deletedAt IS NULL')
      .getOne();
    if (!user) throw new NotFoundException('Compte introuvable');

    if (!(await bcrypt.compare(password, user.password))) {
      throw new ForbiddenException('Mot de passe incorrect');
    }
    if (this.fights.isInGame(userId)) {
      throw new ConflictException(
        'Termine ta partie en cours avant de supprimer ton compte',
      );
    }

    // Personne ne connaît ce mot de passe : plus aucune connexion possible.
    const unusableHash = await bcrypt.hash(
      randomBytes(32).toString('hex'),
      BCRYPT_ROUNDS,
    );
    await this.dataSource.transaction(async (manager) => {
      for (const [sql, params] of personalDataDeletes(userId)) {
        await manager.query(sql, params);
      }
      await manager.update(User, userId, anonymizedUser(userId, unusableHash));
    });

    this.deletedUsers.markDeleted(userId);
    this.fights.leaveQueue(userId);
    try {
      await this.mail.sendAccountDeleted(user.email);
    } catch (err) {
      this.logger.error(
        `Confirmation de suppression non envoyée (compte ${userId}) : ${String(err)}`,
      );
    }
  }
}
