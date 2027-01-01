import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import type { User } from '../users/user.entity';

/** Pseudo affiché à la place de celui d'un compte supprimé. */
export function anonymizedUsername(userId: number): string {
  return `Joueur supprimé #${userId}`;
}

/**
 * Valeurs écrites sur la ligne `user` d'un compte supprimé. La ligne reste,
 * pour que matchs JcJ et ventes conclues gardent un adversaire ou un vendeur.
 * Elle ne porte plus rien de personnel. L'email unique libère l'adresse,
 * qui peut servir à une nouvelle inscription.
 */
export function anonymizedUser(
  userId: number,
  unusablePasswordHash: string,
  now: Date = new Date(),
): QueryDeepPartialEntity<User> {
  return {
    username: anonymizedUsername(userId),
    email: `deleted-${userId}@invalid`,
    password: unusablePasswordHash,
    is_admin: false,
    resetTokenHash: null,
    resetTokenExpiry: null,
    starterClaimedAt: null,
    isPrivate: true,
    gold: 0,
    moneySpent: 0,
    moneyEarned: 0,
    cardsBought: 0,
    boostersBought: 0,
    bundlesBought: 0,
    cardsSold: 0,
    boostersSold: 0,
    bundlesSold: 0,
    dust: 0,
    dustEarned: 0,
    cardsForged: 0,
    cardsDestroyed: 0,
    experience: 0,
    boostersOpened: 0,
    setsCompleted: 0,
    equippedTitle: null,
    questsCompleted: 0,
    lastQuestRerollAt: null,
    deletedAt: now,
  };
}
