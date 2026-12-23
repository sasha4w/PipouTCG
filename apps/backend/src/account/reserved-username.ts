import { ValidateBy, type ValidationOptions } from 'class-validator';

/** Début normalisé de `anonymizedUsername` (« Joueur supprimé #<id> »). */
const RESERVED_PREFIX = 'joueur supprime';

/**
 * La colonne `user.username` est unique en `utf8mb4_0900_ai_ci` : insensible
 * à la casse et aux accents. Un joueur nommé « joueur supprime #5 » ferait
 * échouer l'anonymisation du compte 5 (clé dupliquée) et usurperait les
 * comptes supprimés. Normalisation : compatibilité Unicode (pleine chasse),
 * accents et caractères invisibles retirés, minuscules, espaces réduits.
 */
export function isReservedUsername(username: string): boolean {
  const normalized = username
    .normalize('NFKD')
    .replace(/[\p{M}\p{Cf}]/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  return normalized.startsWith(RESERVED_PREFIX);
}

/** Refuse les pseudos réservés aux comptes supprimés. */
export function IsNotReservedUsername(
  options?: ValidationOptions,
): PropertyDecorator {
  return ValidateBy(
    {
      name: 'isNotReservedUsername',
      validator: {
        validate: (value: unknown) =>
          typeof value !== 'string' || !isReservedUsername(value),
        defaultMessage: () => 'Ce pseudo est réservé',
      },
    },
    options,
  );
}
