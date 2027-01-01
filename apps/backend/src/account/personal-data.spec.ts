import { NotificationType, TransactionStatus } from '@pipou/shared';
import {
  personalDataDeletes,
  soldNotificationsBuyerRename,
} from './personal-data';

describe('personalDataDeletes', () => {
  const statements = personalDataDeletes(7);
  const sqls = statements.map(([sql]) => sql);
  const indexOf = (table: string) =>
    sqls.findIndex((s) => s.includes(`\`${table}\``));

  it.each([
    'deck_card',
    'deck',
    'user_card',
    'user_booster',
    'user_bundle',
    'user_quest',
    'user_achievement',
    'player_stats',
    'login_streak',
    'login_reward_history',
    'streak_rescue',
    'notification',
    'patchnote_read',
    'booster_open_history',
    'adventure_match',
    'user_tutorial_lesson',
    'user_puzzle_solve',
    'ai_annotation',
    'ai_decision',
    'transaction',
    'game_record',
  ])('vide les données de %s', (table) => {
    expect(indexOf(table)).toBeGreaterThanOrEqual(0);
  });

  it('ne touche ni aux matchs, ni aux puzzles du jour, ni aux scénarios sandbox', () => {
    for (const table of ['match', 'daily_puzzle', 'sandbox_scenario', 'user']) {
      expect(
        sqls.some((s) => s.includes(`\`${table}\` `) && !s.includes('JOIN')),
      ).toBe(false);
    }
  });

  it('respecte les clés étrangères : deck_card, puis deck, puis user_card', () => {
    expect(indexOf('deck_card')).toBeLessThan(
      sqls.findIndex((s) => s.startsWith('DELETE FROM `deck`')),
    );
    expect(
      sqls.findIndex((s) => s.startsWith('DELETE FROM `deck`')),
    ).toBeLessThan(indexOf('user_card'));
    expect(indexOf('ai_annotation')).toBeLessThan(
      sqls.findIndex((s) => s.startsWith('DELETE FROM `ai_decision`')),
    );
  });

  it('vide booster_open_card avant booster_open_history (clé étrangère)', () => {
    expect(indexOf('booster_open_card')).toBeGreaterThanOrEqual(0);
    expect(indexOf('booster_open_card')).toBeLessThan(
      sqls.findIndex((s) => s.startsWith('DELETE FROM `booster_open_history`')),
    );
  });

  it('ne supprime que les annonces en attente du vendeur', () => {
    const [sql, params] = statements.find(([s]) =>
      s.includes('`transaction`'),
    )!;
    expect(sql).toContain('`seller_id` = ?');
    expect(sql).toContain('`status` = ?');
    expect(params).toEqual([7, TransactionStatus.PENDING]);
  });

  it('ne supprime que les enregistrements de parties sans adversaire humain', () => {
    const [sql] = statements.find(([s]) => s.includes('`game_record`'))!;
    expect(sql).toContain('`player1_id` = ?');
    expect(sql).toContain('`player2_id` IS NULL');
  });

  it('chaque requête a autant de paramètres que de « ? »', () => {
    for (const [sql, params] of statements) {
      expect(params).toHaveLength((sql.match(/\?/g) ?? []).length);
    }
  });
});

describe('soldNotificationsBuyerRename', () => {
  const [sql, params] = soldNotificationsBuyerRename(
    'zoe',
    'Joueur supprimé #7',
  );

  it('réécrit buyerUsername dans les notifications LISTING_SOLD de l’acheteur', () => {
    expect(sql).toMatch(/^UPDATE `notification` SET `payload` = JSON_SET\(/);
    expect(sql).toContain("'$.buyerUsername'");
    expect(sql).toContain('`type` = ?');
    expect(params).toEqual([
      'Joueur supprimé #7',
      NotificationType.LISTING_SOLD,
      'zoe',
    ]);
    expect(params).toHaveLength((sql.match(/\?/g) ?? []).length);
  });
});
