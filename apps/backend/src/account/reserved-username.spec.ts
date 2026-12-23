import { isReservedUsername } from './reserved-username';

describe('isReservedUsername', () => {
  it.each([
    'Joueur supprimé #1',
    'joueur supprime #5',
    'JOUEUR SUPPRIMÉ',
    '  Joueur   supprimé #2',
    'Joueur\u00a0supprimé #3',
    'Joue\u200bur supprimé #4',
    'Ｊｏｕｅｕｒ supprimé #6',
    'joueur supprimèe',
  ])(
    'réserve « %s » (collation insensible à la casse et aux accents)',
    (name) => {
      expect(isReservedUsername(name)).toBe(true);
    },
  );

  it.each(['Joueur', 'joueur_supprime', 'Un joueur supprimé', 'pipou'])(
    'laisse passer « %s »',
    (name) => {
      expect(isReservedUsername(name)).toBe(false);
    },
  );
});
