import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './user.entity';

const TTL_MS = 5 * 60_000;

interface Entry {
  deleted: boolean;
  checkedAt: number;
}

/**
 * Le JWT est sans état : sans ce contrôle, le jeton d'un compte supprimé
 * resterait valable jusqu'à son expiration (30 jours avec « rester connecté »).
 * Le cache est en mémoire : valable tant que l'API tourne sur une seule
 * instance Render. Une suppression est définitive, donc mise en cache sans fin.
 */
@Injectable()
export class DeletedUsersCache {
  private readonly entries = new Map<number, Entry>();

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  async isDeleted(userId: number): Promise<boolean> {
    const now = Date.now();
    const hit = this.entries.get(userId);
    if (hit && (hit.deleted || now - hit.checkedAt < TTL_MS)) {
      return hit.deleted;
    }
    const row = await this.users.findOne({
      where: { id: userId },
      select: { id: true, deletedAt: true },
    });
    // markDeleted a pu passer pendant la requête : ne pas l'écraser.
    if (this.entries.get(userId)?.deleted) return true;
    const deleted = !row || row.deletedAt !== null;
    this.entries.set(userId, { deleted, checkedAt: now });
    return deleted;
  }

  markDeleted(userId: number): void {
    this.entries.set(userId, { deleted: true, checkedAt: Date.now() });
  }
}
