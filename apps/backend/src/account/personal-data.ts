import { NotificationType, TransactionStatus } from '@pipou/shared';

/**
 * Suppressions des données personnelles d'un compte, dans l'ordre des clés
 * étrangères. Restent : `match` (historique JcJ), transactions conclues,
 * `game_record` JcJ, `daily_puzzle` et `sandbox_scenario` (créés par un admin).
 */
export function personalDataDeletes(
  userId: number,
): Array<[string, unknown[]]> {
  const byUser = (table: string): [string, unknown[]] => [
    `DELETE FROM \`${table}\` WHERE \`user_id\` = ?`,
    [userId],
  ];
  return [
    [
      'DELETE `dc` FROM `deck_card` `dc` INNER JOIN `deck` `d` ON `d`.`id` = `dc`.`deck_id` WHERE `d`.`user_id` = ?',
      [userId],
    ],
    byUser('deck'),
    byUser('user_card'),
    byUser('user_booster'),
    byUser('user_bundle'),
    byUser('user_quest'),
    byUser('user_achievement'),
    byUser('player_stats'),
    byUser('login_streak'),
    byUser('login_reward_history'),
    byUser('streak_rescue'),
    byUser('notification'),
    byUser('patchnote_read'),
    [
      'DELETE `boc` FROM `booster_open_card` `boc` INNER JOIN `booster_open_history` `h` ON `h`.`id` = `boc`.`open_history_id` WHERE `h`.`user_id` = ?',
      [userId],
    ],
    byUser('booster_open_history'),
    byUser('adventure_match'),
    byUser('user_tutorial_lesson'),
    byUser('user_puzzle_solve'),
    [
      'DELETE FROM `ai_annotation` WHERE `user_id` = ? OR `decision_id` IN (SELECT `id` FROM `ai_decision` WHERE `user_id` = ?)',
      [userId, userId],
    ],
    byUser('ai_decision'),
    // Annonces en attente : l'objet est en séquestre, il part avec le compte.
    [
      'DELETE FROM `transaction` WHERE `seller_id` = ? AND `status` = ?',
      [userId, TransactionStatus.PENDING],
    ],
    // Parties contre l'IA : personne d'autre n'y figure.
    [
      'DELETE FROM `game_record` WHERE `player1_id` = ? AND `player2_id` IS NULL',
      [userId],
    ],
  ];
}

/**
 * Les notifications « annonce vendue » des vendeurs gardent le pseudo de
 * l'acheteur dans leur `payload` JSON : il y est remplacé par le pseudo
 * anonymisé. Comparaison exacte (JSON_UNQUOTE renvoie une chaîne binaire).
 */
export function soldNotificationsBuyerRename(
  username: string,
  anonymizedName: string,
): [string, unknown[]] {
  return [
    "UPDATE `notification` SET `payload` = JSON_SET(`payload`, '$.buyerUsername', ?) WHERE `type` = ? AND JSON_UNQUOTE(JSON_EXTRACT(`payload`, '$.buyerUsername')) = ?",
    [anonymizedName, NotificationType.LISTING_SOLD, username],
  ];
}
