import { anonymizedUser, anonymizedUsername } from './anonymize';

describe('anonymizedUser', () => {
  const now = new Date('2026-12-23T10:00:00Z');
  const values = anonymizedUser(42, 'hash-inutilisable', now);

  it('remplace pseudo, email et mot de passe', () => {
    expect(values.username).toBe('Joueur supprimé #42');
    expect(values.email).toBe('deleted-42@invalid');
    expect(values.password).toBe('hash-inutilisable');
  });

  it('retire droits et jetons, rend le profil privé, date la suppression', () => {
    expect(values).toMatchObject({
      is_admin: false,
      resetTokenHash: null,
      resetTokenExpiry: null,
      isPrivate: true,
      deletedAt: now,
    });
  });

  it('remet à zéro monnaie, expérience et compteurs', () => {
    for (const key of [
      'gold',
      'dust',
      'experience',
      'moneySpent',
      'moneyEarned',
      'cardsBought',
      'boostersBought',
      'bundlesBought',
      'cardsSold',
      'boostersSold',
      'bundlesSold',
      'dustEarned',
      'cardsForged',
      'cardsDestroyed',
      'boostersOpened',
      'setsCompleted',
      'questsCompleted',
    ] as const) {
      expect(values[key]).toBe(0);
    }
    expect(values).toMatchObject({
      equippedTitle: null,
      starterClaimedAt: null,
      lastQuestRerollAt: null,
    });
  });
});

describe('anonymizedUsername', () => {
  it('est le pseudo écrit sur la ligne anonymisée', () => {
    expect(anonymizedUsername(42)).toBe('Joueur supprimé #42');
    expect(anonymizedUser(42, 'h').username).toBe(anonymizedUsername(42));
  });
});
