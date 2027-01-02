import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DataSource } from 'typeorm';
import { TransactionStatus } from '@pipou/shared';
import { MailService } from '../auth/mail.service';
import { FightsService } from '../fights/fights.service';
import { Transaction } from '../transactions/transaction.entity';
import { UserSockets } from '../users/user-sockets';
import { User } from '../users/user.entity';
import { anonymizedUser, anonymizedUsername } from './anonymize';
import {
  personalDataDeletes,
  soldNotificationsBuyerRename,
} from './personal-data';

const BCRYPT_ROUNDS = process.env.NODE_ENV === 'test' ? 1 : 10;

@Injectable()
export class AccountDeletionService {
  private readonly logger = new Logger(AccountDeletionService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly fights: FightsService,
    private readonly mail: MailService,
    private readonly userSockets: UserSockets,
    private readonly events: EventEmitter2,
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
    if (!user) throw new UnauthorizedException('Compte introuvable');

    if (!(await bcrypt.compare(password, user.password))) {
      throw new ForbiddenException('Mot de passe incorrect');
    }
    if (this.fights.isInGame(userId)) {
      throw new ConflictException(
        'Termine ta partie en cours avant de supprimer ton compte',
      );
    }

    // Personne ne connaît ce mot de passe : plus aucune connexion possible, et
    // les jetons déjà émis ne valent plus rien (empreinte de SessionService).
    const unusableHash = await bcrypt.hash(
      randomBytes(32).toString('hex'),
      BCRYPT_ROUNDS,
    );
    const listings = await this.dataSource.transaction(async (manager) => {
      // Verrouillées avant le joueur, dans le même ordre qu'un achat.
      const pending = await manager.find(Transaction, {
        select: { id: true },
        where: { seller: { id: userId }, status: TransactionStatus.PENDING },
        lock: { mode: 'pessimistic_write' },
      });
      for (const [sql, params] of [
        ...personalDataDeletes(userId),
        soldNotificationsBuyerRename(user.username, anonymizedUsername(userId)),
      ]) {
        await manager.query(sql, params);
      }
      await manager.update(User, userId, anonymizedUser(userId, unusableHash));
      return pending;
    });

    // Les pages Marché ouvertes retirent ses annonces.
    for (const { id } of listings)
      this.events.emit('listing.cancelled', { transactionId: id });
    // Autres onglets ou appareils : leurs sockets gardent l'identité lue au
    // handshake et pourraient relancer une partie sur le compte anonymisé.
    this.userSockets.disconnectUser(userId);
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
