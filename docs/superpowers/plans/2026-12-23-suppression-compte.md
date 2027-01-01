# Suppression de compte — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un joueur connecté supprime lui-même son compte depuis Réglages en saisissant son mot de passe. Ses données personnelles sont effacées, et l'historique partagé (matchs JcJ, ventes conclues) est anonymisé.

**Architecture:**
- Le backend gagne un module `account` qui porte `DELETE /users/me`.
- `AccountDeletionService` vérifie le mot de passe et refuse une partie en cours. Il supprime ensuite les données personnelles et anonymise la ligne `user`, en une seule transaction SQL.
- `DeletedUsersCache` (exporté par `UsersModule`) fait refuser les jetons d'un compte supprimé par `JwtStrategy` et par les trois gateways Socket.io.
- Le front ajoute une « Zone de danger » dans Réglages. Elle ouvre une `BottomSheet` de confirmation.

**Tech Stack:** NestJS 11, TypeORM (MySQL), bcrypt, Resend, Jest, Cucumber + Playwright `request` ; React 18, TanStack Query, react-i18next, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-23-suppression-compte-design.md`

## Global Constraints

- Ne jamais toucher Aiven : le `.env` local pointe sur la prod. Tests et API uniquement sur la base Docker locale (`pipoutcg-db-1`, 127.0.0.1:3306), avec `ENV_FILE=.env.e2e`.
- Les types échangés front/back vivent dans `@pipou/shared`. Après modification : `pnpm build:shared`.
- Nouvelle UI : icônes SVG de `apps/frontend/src/components/Icons.tsx`, jamais d'emoji.
- Textes UI en fr / en / ko (`apps/frontend/src/i18n/locales/*.json`).
- Front : erreurs d'API lues avec `apiErrorStatus(error)` (`utils/errors.ts`), jamais `error.response`.
- Lancer les scripts depuis la racine du worktree : `pnpm --filter @pipou/backend <script>` (pnpm échoue depuis `apps/backend`).
- Ne pas pousser ni ouvrir de PR sans demande explicite. Commits locaux uniquement.
- Écarts assumés par rapport à la spec (Task 0 les reporte dans la spec) :
  - Mauvais mot de passe : **403**, pas 401. L'intercepteur axios déconnecte et redirige vers `/login` sur tout 401.
  - Le 409 vaut pour **toute** partie en cours (JcJ, aventure, tutoriel) : elles passent toutes par `FightsService.adopt`, donc par `userToMatch`.
  - Les gateways `puzzle` et `sandbox` vérifient aussi le compte supprimé, pas seulement `fights`.

---

## File Structure

Backend (`apps/backend/src`) :

| Fichier | Rôle |
|---|---|
| `database/migrations/1791000000033-AccountDeletion.ts` (créé) | colonne `user.deleted_at` |
| `users/user.entity.ts` (modifié) | champ `deletedAt` |
| `users/deleted-users.cache.ts` (+ spec, créés) | « ce compte est-il supprimé ? », mis en cache 5 min |
| `users/users.module.ts` (modifié) | fournit et exporte `DeletedUsersCache` |
| `users/users.service.ts` (modifié) | `findAll` exclut les comptes supprimés |
| `auth/jwt.strategy.ts` (+ spec, modifiés) | `validate` async, 401 si le compte est supprimé |
| `fights/socket-auth.ts` (+ spec, modifiés) | `readLiveSocketUser` |
| `fights/fights.gateway.ts`, `puzzles/puzzle.gateway.ts`, `sandbox/sandbox.gateway.ts` (+ specs, modifiés) | handshake refusé pour un compte supprimé |
| `fights/fights.module.ts`, `sandbox/sandbox.module.ts` (modifiés) | importent `UsersModule` ; FightsModule exporte `FightsService` |
| `fights/fights.service.ts` (modifié) | `isInGame(userId)` |
| `auth/mail.service.ts` (+ spec, modifiés) | `sendAccountDeleted(email)` |
| `account/anonymize.ts` (+ spec, créés) | valeurs d'anonymisation de la ligne `user` (pur) |
| `account/personal-data.ts` (+ spec, créés) | requêtes SQL de suppression des données personnelles (pur) |
| `account/account-deletion.service.ts` (+ spec, créés) | orchestration |
| `account/account.controller.ts` (+ spec, créés) | `DELETE /users/me` |
| `account/dto/delete-account.dto.ts` (créé) | validation du corps |
| `account/account.module.ts` (créé), `app.module.ts` (modifié) | câblage |

e2e : `apps/backend/test/e2e/features/account-deletion.feature` (créé). Dans `test/e2e/steps/common.steps.ts`, la regex « avec le body » accepte DELETE.

Shared : `packages/shared/src/api/requests.ts` reçoit `DeleteAccountRequest`.

Frontend (`apps/frontend/src`) :

| Fichier | Rôle |
|---|---|
| `services/auth.service.ts` (modifié) | `deleteAccount(password)` |
| `features/account/DeleteAccountDialog.tsx` + `.css` + `.test.tsx` (créés) | confirmation présentationnelle |
| `pages/Settings.tsx` + `Settings.css` (modifiés) | Zone de danger + mutation |
| `pages/Login.tsx` (modifié) | message « Compte supprimé » sur `/login?deleted=1` |
| `i18n/locales/{fr,en,ko}.json` (modifiés) | textes |

---

### Task 0: Rebaser sur main après le merge de la PR #45, puis amender la spec

La suppression lit `password` et `email`, qui deviennent `select: false` dans la PR #45 (fuite de données). Le code ci-dessous charge ces colonnes explicitement (`addSelect`). Il marche avec et sans #45, mais doit être testé sur la base corrigée.

**Files:**
- Modify: `docs/superpowers/specs/2026-12-23-suppression-compte-design.md`

- [ ] **Step 1: Vérifier que #45 est mergée**

Run: `gh pr view 45 --json state -q .state`
Expected: `MERGED`. Sinon, s'arrêter et prévenir l'utilisateur.

- [ ] **Step 2: Rebaser**

```bash
cd "c:/Users/Sasha/Desktop/projet/2026/tcg project/PipouTCG-delete"
git fetch origin main
git rebase origin/main
grep -n "select: false" apps/backend/src/users/user.entity.ts
```
Expected: rebase sans conflit. Le grep montre `select: false` sur email, password, resetTokenHash et resetTokenExpiry.

- [ ] **Step 3: Vérifier le numéro de migration libre**

Run: `ls apps/backend/src/database/migrations | sort | tail -2`
Expected: la dernière est `1791000000032-SecretesBoss.ts`. Si main a ajouté une `…033`, prendre le numéro suivant partout dans ce plan : nom de fichier, nom de classe, propriété `name`.

- [ ] **Step 4: Reporter les écarts dans la spec**

Dans la spec, section endpoint :
- remplacer `401 mot de passe incorrect` par `403 mot de passe incorrect (un 401 déclencherait la déconnexion automatique du front)` ;
- remplacer `409 match JcJ en cours` par `409 partie en cours (JcJ, aventure ou tutoriel)`.

Section `DeletedUsersCache` : remplacer la mention de `readSocketUser` / `FightsGateway.handleConnection` par « `readLiveSocketUser`, utilisé par les gateways fights, puzzle et sandbox ».

- [ ] **Step 5: Commit**

```bash
git add docs/superpowers/specs/2026-12-23-suppression-compte-design.md
git commit -m "docs(compte): 403 pour le mot de passe, 409 pour toute partie, gateways puzzle et sandbox"
```

---

### Task 1: Colonne `deleted_at`, type partagé, liste admin

**Files:**
- Create: `apps/backend/src/database/migrations/1791000000033-AccountDeletion.ts`
- Modify: `apps/backend/src/users/user.entity.ts`
- Modify: `apps/backend/src/users/users.service.ts` (`findAll`, vers la ligne 73)
- Modify: `apps/backend/src/users/users.service.spec.ts`
- Modify: `packages/shared/src/api/requests.ts`

**Interfaces:**
- Produces: `User.deletedAt: Date | null` (colonne `deleted_at`) ; `interface DeleteAccountRequest { password: string }` exporté par `@pipou/shared`.

- [ ] **Step 1: Test qui échoue — `findAll` exclut les comptes supprimés**

Dans `users.service.spec.ts`, ajouter `import { IsNull } from 'typeorm';` en tête s'il n'y est pas. Puis ajouter dans le `describe` de `findAll` (ou en créer un) :

```ts
it('exclut les comptes supprimés de la liste admin', async () => {
  mockUserRepo.findAndCount.mockResolvedValue([[], 0]);
  await service.findAll({ page: 1, limit: 20 });
  expect(mockUserRepo.findAndCount).toHaveBeenCalledWith(
    expect.objectContaining({ where: { deletedAt: IsNull() } }),
  );
});
```

Si `mockUserRepo` n'a pas `findAndCount`, l'ajouter à sa déclaration : `findAndCount: jest.fn()`.

- [ ] **Step 2: Lancer le test**

Run: `pnpm --filter @pipou/backend exec jest src/users/users.service.spec.ts -t "comptes supprimés"`
Expected: FAIL. `findAndCount` est appelé sans `where`.

- [ ] **Step 3: Migration**

Créer `apps/backend/src/database/migrations/1791000000033-AccountDeletion.ts` :

```ts
import { MigrationInterface, QueryRunner } from 'typeorm';

/** Date de suppression du compte : NULL tant que le compte existe. */
export class AccountDeletion1791000000033 implements MigrationInterface {
  name = 'AccountDeletion1791000000033';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE `user` ADD `deleted_at` TIMESTAMP NULL DEFAULT NULL',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE `user` DROP COLUMN `deleted_at`');
  }
}
```

- [ ] **Step 4: Champ d'entité**

Dans `user.entity.ts`, après `lastQuestRerollAt` :

```ts
  // Pas de @DeleteDateColumn : TypeORM masquerait alors l'utilisateur dans
  // toutes les relations (adversaire d'un match, vendeur d'une vente conclue),
  // or l'historique partagé doit rester lisible, anonymisé.
  @Column({ name: 'deleted_at', type: 'timestamp', nullable: true, default: null })
  deletedAt!: Date | null;
```

- [ ] **Step 5: Filtrer `findAll`**

Dans `users.service.ts`, importer `IsNull` depuis `typeorm`. Ajouter à l'objet passé à `findAndCount` dans `findAll` :

```ts
      where: { deletedAt: IsNull() },
```

- [ ] **Step 6: Type partagé**

Dans `packages/shared/src/api/requests.ts`, après `ResetPasswordRequest` :

```ts
export interface DeleteAccountRequest {
  /** Mot de passe actuel : confirme que c'est bien le titulaire qui supprime. */
  password: string;
}
```

Vérifier qu'il est réexporté : `grep -n "requests" packages/shared/src/index.ts packages/shared/src/api/index.ts`. Ces fichiers font déjà `export * from './requests'` (ou équivalent) : rien à ajouter. Puis lancer `pnpm build:shared`.

- [ ] **Step 7: Lancer les tests**

Run: `pnpm --filter @pipou/backend exec jest src/users`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add apps/backend/src/database/migrations/1791000000033-AccountDeletion.ts apps/backend/src/users packages/shared/src/api/requests.ts
git commit -m "feat(compte): colonne deleted_at et liste admin sans les comptes supprimés"
```

---

### Task 2: `DeletedUsersCache`, `JwtStrategy`, handshakes Socket.io

**Files:**
- Create: `apps/backend/src/users/deleted-users.cache.ts`, `apps/backend/src/users/deleted-users.cache.spec.ts`
- Modify: `apps/backend/src/users/users.module.ts`
- Modify: `apps/backend/src/auth/jwt.strategy.ts`, `apps/backend/src/auth/jwt.strategy.spec.ts`
- Modify: `apps/backend/src/fights/socket-auth.ts` (+ son spec s'il existe, sinon créer `socket-auth.spec.ts`)
- Modify: `apps/backend/src/fights/fights.gateway.ts`, `apps/backend/src/fights/fights.gateway.spec.ts`
- Modify: `apps/backend/src/puzzles/puzzle.gateway.ts`, `apps/backend/src/puzzles/puzzle.gateway.spec.ts`
- Modify: `apps/backend/src/sandbox/sandbox.gateway.ts`, `apps/backend/src/sandbox/sandbox.gateway.spec.ts`
- Modify: `apps/backend/src/fights/fights.module.ts`, `apps/backend/src/sandbox/sandbox.module.ts`

**Interfaces:**
- Consumes: `User.deletedAt` (Task 1).
- Produces:
  - `class DeletedUsersCache { isDeleted(userId: number): Promise<boolean>; markDeleted(userId: number): void }`, exporté par `UsersModule`.
  - `readLiveSocketUser(cookieHeader: string | undefined, jwt: JwtService, secret: string, authToken: unknown, deletedUsers: Pick<DeletedUsersCache, 'isDeleted'>): Promise<SocketUser | null>`.

- [ ] **Step 1: Tests du cache (échouent)**

Créer `apps/backend/src/users/deleted-users.cache.spec.ts` :

```ts
import type { Repository } from 'typeorm';
import { DeletedUsersCache } from './deleted-users.cache';
import type { User } from './user.entity';

describe('DeletedUsersCache', () => {
  const findOne = jest.fn();
  const repo = { findOne } as unknown as Repository<User>;
  let cache: DeletedUsersCache;
  let now: number;

  beforeEach(() => {
    findOne.mockReset();
    now = 1_000_000;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
    cache = new DeletedUsersCache(repo);
  });

  afterEach(() => jest.restoreAllMocks());

  it('un compte actif n’est pas supprimé', async () => {
    findOne.mockResolvedValue({ id: 1, deletedAt: null });
    await expect(cache.isDeleted(1)).resolves.toBe(false);
  });

  it('un compte avec deleted_at est supprimé', async () => {
    findOne.mockResolvedValue({ id: 1, deletedAt: new Date() });
    await expect(cache.isDeleted(1)).resolves.toBe(true);
  });

  it('un compte introuvable est traité comme supprimé', async () => {
    findOne.mockResolvedValue(null);
    await expect(cache.isDeleted(1)).resolves.toBe(true);
  });

  it('garde la réponse 5 minutes, puis relit la base', async () => {
    findOne.mockResolvedValue({ id: 1, deletedAt: null });
    await cache.isDeleted(1);
    now += 4 * 60_000;
    await cache.isDeleted(1);
    expect(findOne).toHaveBeenCalledTimes(1);
    now += 2 * 60_000;
    await cache.isDeleted(1);
    expect(findOne).toHaveBeenCalledTimes(2);
  });

  it('markDeleted vaut tout de suite et pour toujours, sans requête', async () => {
    findOne.mockResolvedValue({ id: 1, deletedAt: null });
    await cache.isDeleted(1);
    cache.markDeleted(1);
    now += 60 * 60_000;
    await expect(cache.isDeleted(1)).resolves.toBe(true);
    expect(findOne).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 2: Lancer**

Run: `pnpm --filter @pipou/backend exec jest src/users/deleted-users.cache.spec.ts`
Expected: FAIL, `Cannot find module './deleted-users.cache'`.

- [ ] **Step 3: Implémenter le cache**

Créer `apps/backend/src/users/deleted-users.cache.ts` :

```ts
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
    const deleted = !row || row.deletedAt !== null;
    this.entries.set(userId, { deleted, checkedAt: now });
    return deleted;
  }

  markDeleted(userId: number): void {
    this.entries.set(userId, { deleted: true, checkedAt: Date.now() });
  }
}
```

Dans `users.module.ts`, importer `DeletedUsersCache`. Puis :

```ts
  providers: [UsersService, DeletedUsersCache],
  exports: [UsersService, DeletedUsersCache],
```

- [ ] **Step 4: Lancer**

Run: `pnpm --filter @pipou/backend exec jest src/users/deleted-users.cache.spec.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Tests `JwtStrategy` (échouent)**

Dans `jwt.strategy.spec.ts`, ajouter un faux cache et le passer en second argument du constructeur :

```ts
  const isDeleted = jest.fn().mockResolvedValue(false);
  const strategy = new JwtStrategy(
    { getOrThrow: () => SECRET } as unknown as ConfigService,
    { isDeleted } as unknown as DeletedUsersCache,
  ) as unknown as {
    _jwtFromRequest: Opts['jwtFromRequest'];
    _secretOrKeyProvider: Opts['secretOrKeyProvider'];
    validate: (p: JwtPayload) => Promise<AuthUser>;
  };
```

Imports à ajouter : `import { UnauthorizedException } from '@nestjs/common';`, `import type { DeletedUsersCache } from '../users/deleted-users.cache';` et `import type { AuthUser, JwtPayload } from './auth-user';`.

Puis ajouter deux tests :

```ts
  it('valide le jeton d’un compte actif', async () => {
    isDeleted.mockResolvedValueOnce(false);
    await expect(
      strategy.validate({ sub: 4, is_admin: false } as JwtPayload),
    ).resolves.toEqual({ userId: 4, isAdmin: false });
  });

  it('refuse le jeton d’un compte supprimé', async () => {
    isDeleted.mockResolvedValueOnce(true);
    await expect(
      strategy.validate({ sub: 4, is_admin: false } as JwtPayload),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
```

Si `JwtPayload` exige d'autres champs (ex. `username`), le cast `as JwtPayload` suffit.

- [ ] **Step 6: Lancer**

Run: `pnpm --filter @pipou/backend exec jest src/auth/jwt.strategy.spec.ts`
Expected: FAIL. Le second test résout au lieu de rejeter.

- [ ] **Step 7: Implémenter**

Dans `jwt.strategy.ts` :
- ajouter `UnauthorizedException` à l'import `@nestjs/common` ;
- ajouter `import { DeletedUsersCache } from '../users/deleted-users.cache';`.

Changer le constructeur :

```ts
  constructor(
    private readonly configService: ConfigService,
    private readonly deletedUsers: DeletedUsersCache,
  ) {
```

Le corps du constructeur ne change pas. Remplacer `validate` :

```ts
  async validate(payload: JwtPayload): Promise<AuthUser> {
    if (await this.deletedUsers.isDeleted(payload.sub)) {
      throw new UnauthorizedException('Compte supprimé');
    }
    return {
      userId: payload.sub,
      isAdmin: payload.is_admin,
    };
  }
```

`AuthModule` importe déjà `UsersModule`, qui exporte maintenant le cache : rien à câbler.

- [ ] **Step 8: Lancer**

Run: `pnpm --filter @pipou/backend exec jest src/auth/jwt.strategy.spec.ts`
Expected: PASS.

- [ ] **Step 9: Test `readLiveSocketUser` (échoue)**

Vérifier si `apps/backend/src/fights/socket-auth.spec.ts` existe (`ls apps/backend/src/fights/socket-auth*`). Sinon le créer avec les imports ci-dessous. Ajouter :

```ts
import { JwtService } from '@nestjs/jwt';
import { readLiveSocketUser } from './socket-auth';

describe('readLiveSocketUser', () => {
  const secret = 'secret-de-test-assez-long-pour-hs256';
  const jwt = new JwtService();
  const token = jwt.sign({ sub: 9, username: 'zoe' }, { secret });

  it('renvoie l’utilisateur d’un compte actif', async () => {
    const user = await readLiveSocketUser(undefined, jwt, secret, token, {
      isDeleted: () => Promise.resolve(false),
    });
    expect(user).toEqual({ userId: 9, username: 'zoe', isAdmin: false });
  });

  it('renvoie null pour un compte supprimé', async () => {
    const user = await readLiveSocketUser(undefined, jwt, secret, token, {
      isDeleted: () => Promise.resolve(true),
    });
    expect(user).toBeNull();
  });

  it('renvoie null sans jeton, sans interroger le cache', async () => {
    const isDeleted = jest.fn();
    expect(
      await readLiveSocketUser(undefined, jwt, secret, undefined, { isDeleted }),
    ).toBeNull();
    expect(isDeleted).not.toHaveBeenCalled();
  });
});
```

Si le fichier existe déjà avec ses propres imports, ne pas dupliquer `JwtService` : ajouter seulement `readLiveSocketUser` à l'import existant.

- [ ] **Step 10: Lancer**

Run: `pnpm --filter @pipou/backend exec jest src/fights/socket-auth`
Expected: FAIL, `readLiveSocketUser is not a function` (ou erreur TS d'export manquant).

- [ ] **Step 11: Implémenter `readLiveSocketUser`**

Dans `socket-auth.ts`, ajouter en tête `import type { DeletedUsersCache } from '../users/deleted-users.cache';`. Puis, en fin de fichier :

```ts
/** Comme `readSocketUser`, mais null aussi quand le compte a été supprimé. */
export async function readLiveSocketUser(
  cookieHeader: string | undefined,
  jwt: JwtService,
  secret: string,
  authToken: unknown,
  deletedUsers: Pick<DeletedUsersCache, 'isDeleted'>,
): Promise<SocketUser | null> {
  const user = readSocketUser(cookieHeader, jwt, secret, authToken);
  if (!user) return null;
  return (await deletedUsers.isDeleted(user.userId)) ? null : user;
}
```

- [ ] **Step 12: Brancher les trois gateways**

Même changement dans `fights/fights.gateway.ts`, `puzzles/puzzle.gateway.ts` et `sandbox/sandbox.gateway.ts` :

1. Importer `readLiveSocketUser` au lieu de `readSocketUser`. Ajouter `import { DeletedUsersCache } from '../users/deleted-users.cache';`.
2. Ajouter en **dernier** paramètre du constructeur : `private readonly deletedUsers: DeletedUsersCache,`.
3. `handleConnection(client: X): void {` devient `async handleConnection(client: X): Promise<void> {`.
4. Remplacer l'appel :

```ts
    const user = await readLiveSocketUser(
      client.handshake.headers.cookie,
      this.jwtService,
      this.configService.getOrThrow<string>('JWT_SECRET'),
      client.handshake.auth?.token,
      this.deletedUsers,
    );
```

Le reste de chaque `handleConnection` ne change pas.

Modules :
- `fights/fights.module.ts` : ajouter `UsersModule` aux `imports` (import `../users/users.module`). Remplacer `exports: [GameEngine]` par `exports: [GameEngine, FightsService]` : Task 4 en a besoin.
- `sandbox/sandbox.module.ts` : ajouter `UsersModule` aux `imports`.
- `PuzzlesModule` importe déjà `UsersModule`.

Il n'y a pas de cycle : `UsersModule` n'importe que `TypeOrmModule`.

- [ ] **Step 13: Adapter les specs des gateways**

`fights/fights.gateway.spec.ts` : ajouter un 4ᵉ argument au `new FightsGateway(...)` :

```ts
      { isDeleted: () => Promise.resolve(false) } as unknown as DeletedUsersCache,
```

avec `import type { DeletedUsersCache } from '../users/deleted-users.cache';`.

`puzzles/puzzle.gateway.spec.ts` : même 4ᵉ argument au `new PuzzleGateway(...)`. Puis remplacer chaque `gateway.handleConnection(socket);` par `await gateway.handleConnection(socket);`. Rendre `async` chaque callback `it` concerné.

`sandbox/sandbox.gateway.spec.ts` : même argument en **5ᵉ** position du `new SandboxGateway(...)`. Puis remplacer chaque `gateway.handleConnection(c);` par `await gateway.handleConnection(c);`, avec des `it` async.

Ajouter un test dans `puzzle.gateway.spec.ts`. Il construit une gateway dont le cache dit « supprimé », et réutilise les helpers existants du fichier (le jeton valide et la fabrique `client(...)` utilisés par le test « connexion acceptée ») :

```ts
it('refuse le handshake d’un compte supprimé', async () => {
  const deletedGateway = new PuzzleGateway(
    sessions as unknown as PuzzleSessionService,
    jwt,
    config,
    { isDeleted: () => Promise.resolve(true) } as unknown as DeletedUsersCache,
  );
  const socket = client(/* même payload que le test de connexion acceptée */);
  await deletedGateway.handleConnection(socket);
  expect(socket.disconnect).toHaveBeenCalled();
});
```

Remplacer le commentaire du `client(...)` par l'argument exact du test de connexion acceptée existant. Adapter `socket.disconnect` au nom du mock retourné par `client()`. Lire les lignes 25-60 du spec avant d'écrire.

- [ ] **Step 14: Lancer**

Run: `pnpm --filter @pipou/backend exec jest src/fights src/puzzles src/sandbox src/auth src/users`
Expected: PASS.

Run: `pnpm --filter @pipou/backend typecheck`
Expected: aucune erreur. Un test qui construit `JwtStrategy` ou une gateway ailleurs doit être corrigé de la même façon (`grep -rn "new JwtStrategy\|new FightsGateway\|new PuzzleGateway\|new SandboxGateway" apps/backend/src apps/backend/test`).

- [ ] **Step 15: Commit**

```bash
git add apps/backend/src
git commit -m "feat(compte): jetons et sockets refusés pour un compte supprimé"
```

---

### Task 3: Email de confirmation

**Files:**
- Modify: `apps/backend/src/auth/mail.service.ts`, `apps/backend/src/auth/mail.service.spec.ts`

**Interfaces:**
- Produces: `MailService.sendAccountDeleted(email: string): Promise<void>`. Ne lève jamais d'exception : l'absence de clé et l'erreur Resend sont seulement journalisées.

- [ ] **Step 1: Tests (échouent)**

Dans `mail.service.spec.ts`, ajouter :

```ts
  it('envoie la confirmation de suppression de compte', async () => {
    process.env.RESEND_API_KEY = 're_test';
    const service = new MailService();

    await service.sendAccountDeleted('john@test.com');

    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'john@test.com',
        html: expect.stringContaining('supprimé') as string,
      }),
    );
  });

  it('n’envoie rien sans clé Resend, sans lever d’erreur', async () => {
    delete process.env.RESEND_API_KEY;
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    const service = new MailService();

    await expect(service.sendAccountDeleted('john@test.com')).resolves.toBeUndefined();
    expect(send).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalled();
  });

  it('journalise une erreur Resend sans la propager', async () => {
    process.env.RESEND_API_KEY = 're_test';
    send.mockResolvedValue({ data: null, error: { message: 'boom' } });
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const service = new MailService();

    await expect(service.sendAccountDeleted('john@test.com')).resolves.toBeUndefined();
    expect(error).toHaveBeenCalled();
  });
```

- [ ] **Step 2: Lancer**

Run: `pnpm --filter @pipou/backend exec jest src/auth/mail.service.spec.ts`
Expected: FAIL, `service.sendAccountDeleted is not a function`.

- [ ] **Step 3: Implémenter**

Dans `mail.service.ts`, après `sendResetPassword` :

```ts
  /** Confirme une suppression de compte. Échec journalisé, jamais propagé. */
  async sendAccountDeleted(email: string): Promise<void> {
    if (!this.resend) {
      this.logger.warn(
        `RESEND_API_KEY absente : confirmation de suppression non envoyée à ${email}`,
      );
      return;
    }

    const { error } = await this.resend.emails.send({
      from: process.env.MAIL_FROM ?? 'TCG App <onboarding@resend.dev>',
      to: email,
      subject: 'Ton compte PipouTCG a été supprimé',
      html: `
        <h2>Compte supprimé</h2>
        <p>Ton compte PipouTCG a bien été supprimé, avec tes cartes, tes decks et ta progression.</p>
        <p>Ton pseudo n'apparaît plus dans l'historique des matchs ni des ventes.</p>
        <p>Si tu n'es pas à l'origine de cette suppression, réponds à cet email.</p>
      `,
    });
    if (error) {
      this.logger.error(
        `Envoi de la confirmation de suppression à ${email} échoué : ${error.message}`,
      );
    }
  }
```

- [ ] **Step 4: Lancer**

Run: `pnpm --filter @pipou/backend exec jest src/auth/mail.service.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src/auth/mail.service.ts apps/backend/src/auth/mail.service.spec.ts
git commit -m "feat(compte): email de confirmation de suppression"
```

---

### Task 4: `AccountDeletionService`

**Files:**
- Modify: `apps/backend/src/fights/fights.service.ts` (+ son spec)
- Create: `apps/backend/src/account/anonymize.ts`, `apps/backend/src/account/anonymize.spec.ts`
- Create: `apps/backend/src/account/personal-data.ts`, `apps/backend/src/account/personal-data.spec.ts`
- Create: `apps/backend/src/account/account-deletion.service.ts`, `apps/backend/src/account/account-deletion.service.spec.ts`

**Interfaces:**
- Consumes:
  - `DeletedUsersCache.markDeleted` (Task 2) ;
  - `MailService.sendAccountDeleted` (Task 3) ;
  - `FightsService.leaveQueue(userId: number): void` (existant) ;
  - `User.deletedAt` (Task 1).
- Produces:
  - `FightsService.isInGame(userId: number): boolean` ;
  - `anonymizedUser(userId: number, unusablePasswordHash: string, now?: Date): QueryDeepPartialEntity<User>` ;
  - `personalDataDeletes(userId: number): Array<[sql: string, params: unknown[]]>` ;
  - `AccountDeletionService.deleteAccount(userId: number, password: string): Promise<void>`. Il lève `NotFoundException`, `ForbiddenException` (mot de passe) ou `ConflictException` (partie en cours).

- [ ] **Step 1: Test `isInGame` (échoue)**

Trouver le spec qui construit `FightsService` : `grep -ln "new FightsService\|FightsService" apps/backend/src/fights/*.spec.ts | head`. Dans le spec qui teste déjà `adopt` (sinon `fights.service.spec.ts`), ajouter :

```ts
  it('isInGame : vrai pour les deux joueurs d’une partie adoptée', () => {
    service.adopt(game);
    expect(service.isInGame(game.player1.userId)).toBe(true);
    expect(service.isInGame(game.player2.userId)).toBe(true);
    expect(service.isInGame(987654)).toBe(false);
  });
```

Utiliser le `service` et la fabrique de `GameState` déjà présents dans ce spec (`game`, `makeGame()`…). Lire le `beforeEach` du spec pour reprendre leurs noms exacts.

- [ ] **Step 2: Lancer**

Run: `pnpm --filter @pipou/backend exec jest src/fights/fights.service -t isInGame`
Expected: FAIL, `service.isInGame is not a function`.

- [ ] **Step 3: Implémenter**

Dans `fights.service.ts`, sous `leaveQueue` :

```ts
  /** Vrai si le joueur a une partie en cours (JcJ, aventure ou tutoriel). */
  isInGame(userId: number): boolean {
    return this.userToMatch.has(userId);
  }
```

- [ ] **Step 4: Lancer**

Run: `pnpm --filter @pipou/backend exec jest src/fights/fights.service -t isInGame`
Expected: PASS.

- [ ] **Step 5: Tests `anonymize` et `personal-data` (échouent)**

Créer `apps/backend/src/account/anonymize.spec.ts` :

```ts
import { anonymizedUser } from './anonymize';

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
      'gold', 'dust', 'experience', 'moneySpent', 'moneyEarned', 'cardsBought',
      'boostersBought', 'bundlesBought', 'cardsSold', 'boostersSold',
      'bundlesSold', 'dustEarned', 'cardsForged', 'cardsDestroyed',
      'boostersOpened', 'setsCompleted', 'questsCompleted',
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
```

Créer `apps/backend/src/account/personal-data.spec.ts` :

```ts
import { TransactionStatus } from '@pipou/shared';
import { personalDataDeletes } from './personal-data';

describe('personalDataDeletes', () => {
  const statements = personalDataDeletes(7);
  const sqls = statements.map(([sql]) => sql);
  const indexOf = (table: string) =>
    sqls.findIndex((s) => s.includes(`\`${table}\``));

  it.each([
    'deck_card', 'deck', 'user_card', 'user_booster', 'user_bundle',
    'user_quest', 'user_achievement', 'player_stats', 'login_streak',
    'login_reward_history', 'streak_rescue', 'notification', 'patchnote_read',
    'booster_open_history', 'adventure_match', 'user_tutorial_lesson',
    'user_puzzle_solve', 'ai_annotation', 'ai_decision', 'transaction',
    'game_record',
  ])('vide les données de %s', (table) => {
    expect(indexOf(table)).toBeGreaterThanOrEqual(0);
  });

  it('ne touche ni aux matchs, ni aux puzzles du jour, ni aux scénarios sandbox', () => {
    for (const table of ['match', 'daily_puzzle', 'sandbox_scenario', 'user']) {
      expect(sqls.some((s) => s.includes(`\`${table}\` `) && !s.includes('JOIN'))).toBe(false);
    }
  });

  it('respecte les clés étrangères : deck_card, puis deck, puis user_card', () => {
    expect(indexOf('deck_card')).toBeLessThan(sqls.findIndex((s) => s.startsWith('DELETE FROM `deck`')));
    expect(sqls.findIndex((s) => s.startsWith('DELETE FROM `deck`'))).toBeLessThan(indexOf('user_card'));
    expect(indexOf('ai_annotation')).toBeLessThan(sqls.findIndex((s) => s.startsWith('DELETE FROM `ai_decision`')));
  });

  it('ne supprime que les annonces en attente du vendeur', () => {
    const [sql, params] = statements.find(([s]) => s.includes('`transaction`'))!;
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
```

- [ ] **Step 6: Lancer**

Run: `pnpm --filter @pipou/backend exec jest src/account`
Expected: FAIL, modules introuvables.

- [ ] **Step 7: Implémenter `anonymize.ts`**

```ts
import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import type { User } from '../users/user.entity';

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
    username: `Joueur supprimé #${userId}`,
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
```

- [ ] **Step 8: Implémenter `personal-data.ts`**

Les noms de colonnes viennent de `information_schema` de la base locale : toutes les FK vers `user` s'appellent `user_id`.

```ts
import { TransactionStatus } from '@pipou/shared';

/**
 * Suppressions des données personnelles d'un compte, dans l'ordre des clés
 * étrangères. Restent : `match` (historique JcJ), transactions conclues,
 * `game_record` JcJ, `daily_puzzle` et `sandbox_scenario` (créés par un admin).
 */
export function personalDataDeletes(userId: number): Array<[string, unknown[]]> {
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
```

La sous-requête de `ai_annotation` lit `ai_decision` sans la modifier : MySQL l'accepte.

- [ ] **Step 9: Lancer**

Run: `pnpm --filter @pipou/backend exec jest src/account`
Expected: PASS.

- [ ] **Step 10: Tests du service (échouent)**

Créer `apps/backend/src/account/account-deletion.service.spec.ts` :

```ts
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import type { DataSource } from 'typeorm';
import type { MailService } from '../auth/mail.service';
import type { FightsService } from '../fights/fights.service';
import type { DeletedUsersCache } from '../users/deleted-users.cache';
import { User } from '../users/user.entity';
import { AccountDeletionService } from './account-deletion.service';

describe('AccountDeletionService', () => {
  let storedHash: string;
  let found: Partial<User> | null;
  const qb = {
    addSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    getOne: jest.fn(() => Promise.resolve(found)),
  };
  const manager = { query: jest.fn(), update: jest.fn() };
  const dataSource = {
    getRepository: jest.fn(() => ({ createQueryBuilder: () => qb })),
    transaction: jest.fn((cb: (m: typeof manager) => Promise<void>) => cb(manager)),
  };
  const fights = { isInGame: jest.fn(() => false), leaveQueue: jest.fn() };
  const cache = { markDeleted: jest.fn() };
  const mail = { sendAccountDeleted: jest.fn(() => Promise.resolve()) };
  const service = new AccountDeletionService(
    dataSource as unknown as DataSource,
    fights as unknown as FightsService,
    cache as unknown as DeletedUsersCache,
    mail as unknown as MailService,
  );

  beforeAll(async () => {
    storedHash = await bcrypt.hash('bon-mot-de-passe', 1);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    found = { id: 7, email: 'zoe@test.com', password: storedHash };
    fights.isInGame.mockReturnValue(false);
  });

  it('charge mot de passe et email explicitement (colonnes select: false)', async () => {
    await service.deleteAccount(7, 'bon-mot-de-passe');
    expect(qb.addSelect).toHaveBeenCalledWith(['user.password', 'user.email']);
    expect(qb.andWhere).toHaveBeenCalledWith('user.deletedAt IS NULL');
  });

  it('compte introuvable ou déjà supprimé : 404, rien n’est touché', async () => {
    found = null;
    await expect(service.deleteAccount(7, 'x')).rejects.toBeInstanceOf(NotFoundException);
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('mauvais mot de passe : 403, rien n’est touché', async () => {
    await expect(service.deleteAccount(7, 'faux')).rejects.toBeInstanceOf(ForbiddenException);
    expect(dataSource.transaction).not.toHaveBeenCalled();
    expect(cache.markDeleted).not.toHaveBeenCalled();
  });

  it('partie en cours : 409, rien n’est touché', async () => {
    fights.isInGame.mockReturnValue(true);
    await expect(service.deleteAccount(7, 'bon-mot-de-passe')).rejects.toBeInstanceOf(ConflictException);
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('supprime les données puis anonymise, dans une seule transaction', async () => {
    await service.deleteAccount(7, 'bon-mot-de-passe');

    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining('`user_card`'),
      [7],
    );
    expect(manager.update).toHaveBeenCalledWith(
      User,
      7,
      expect.objectContaining({
        username: 'Joueur supprimé #7',
        email: 'deleted-7@invalid',
        deletedAt: expect.any(Date) as Date,
      }),
    );
    const [, , values] = manager.update.mock.calls[0] as [unknown, unknown, { password: string }];
    expect(values.password).not.toBe(storedHash);
    expect(await bcrypt.compare('bon-mot-de-passe', values.password)).toBe(false);
    expect(manager.update.mock.invocationCallOrder[0]).toBeGreaterThan(
      manager.query.mock.invocationCallOrder.at(-1)!,
    );
  });

  it('après la transaction : cache, file d’attente, email à l’ancienne adresse', async () => {
    await service.deleteAccount(7, 'bon-mot-de-passe');
    expect(cache.markDeleted).toHaveBeenCalledWith(7);
    expect(fights.leaveQueue).toHaveBeenCalledWith(7);
    expect(mail.sendAccountDeleted).toHaveBeenCalledWith('zoe@test.com');
  });

  it('un échec de l’email ne fait pas échouer la suppression', async () => {
    mail.sendAccountDeleted.mockRejectedValueOnce(new Error('réseau'));
    await expect(service.deleteAccount(7, 'bon-mot-de-passe')).resolves.toBeUndefined();
  });

  it('une erreur SQL fait échouer sans marquer le compte supprimé', async () => {
    manager.query.mockRejectedValueOnce(new Error('FK'));
    await expect(service.deleteAccount(7, 'bon-mot-de-passe')).rejects.toThrow('FK');
    expect(cache.markDeleted).not.toHaveBeenCalled();
    expect(mail.sendAccountDeleted).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 11: Lancer**

Run: `pnpm --filter @pipou/backend exec jest src/account/account-deletion.service.spec.ts`
Expected: FAIL, module introuvable.

- [ ] **Step 12: Implémenter le service**

Créer `apps/backend/src/account/account-deletion.service.ts` :

```ts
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
```

- [ ] **Step 13: Lancer**

Run: `pnpm --filter @pipou/backend exec jest src/account src/fights/fights.service`
Expected: PASS.

- [ ] **Step 14: Commit**

```bash
git add apps/backend/src/account apps/backend/src/fights/fights.service.ts apps/backend/src/fights/*.spec.ts
git commit -m "feat(compte): service de suppression (données effacées, historique anonymisé)"
```

---

### Task 5: Endpoint `DELETE /users/me` et e2e

**Files:**
- Create: `apps/backend/src/account/dto/delete-account.dto.ts`
- Create: `apps/backend/src/account/account.controller.ts`, `apps/backend/src/account/account.controller.spec.ts`
- Create: `apps/backend/src/account/account.module.ts`
- Modify: `apps/backend/src/app.module.ts`
- Modify: `apps/backend/test/e2e/steps/common.steps.ts:167`
- Create: `apps/backend/test/e2e/features/account-deletion.feature`

**Interfaces:**
- Consumes: `AccountDeletionService.deleteAccount` (Task 4) ; `DeleteAccountRequest` (Task 1) ; `FightsModule` exporte `FightsService` (Task 2).
- Produces: `DELETE /users/me`, corps `{ password }`, réponse `200 { deleted: true }`, cookie `token` effacé. Erreurs : 400 (corps invalide), 401 (non connecté), 403, 404, 409.

- [ ] **Step 1: Test du contrôleur (échoue)**

Créer `apps/backend/src/account/account.controller.spec.ts` :

```ts
import type { Response } from 'express';
import type { AuthenticatedRequest } from '../auth/auth-user';
import { AccountController } from './account.controller';
import type { AccountDeletionService } from './account-deletion.service';

describe('AccountController', () => {
  const deleteAccount = jest.fn(() => Promise.resolve());
  const controller = new AccountController({
    deleteAccount,
  } as unknown as AccountDeletionService);
  const res = { clearCookie: jest.fn() } as unknown as Response;
  const req = { user: { userId: 7, isAdmin: false } } as AuthenticatedRequest;

  it('supprime le compte connecté et efface le cookie de session', async () => {
    await expect(
      controller.deleteMe(req, { password: 'pw' }, res),
    ).resolves.toEqual({ deleted: true });
    expect(deleteAccount).toHaveBeenCalledWith(7, 'pw');
    expect(res.clearCookie).toHaveBeenCalledWith('token', {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
    });
  });

  it('ne touche pas au cookie si la suppression échoue', async () => {
    deleteAccount.mockRejectedValueOnce(new Error('403'));
    (res.clearCookie as jest.Mock).mockClear();
    await expect(controller.deleteMe(req, { password: 'x' }, res)).rejects.toThrow();
    expect(res.clearCookie).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Lancer**

Run: `pnpm --filter @pipou/backend exec jest src/account/account.controller.spec.ts`
Expected: FAIL, module introuvable.

- [ ] **Step 3: DTO, contrôleur, module**

`apps/backend/src/account/dto/delete-account.dto.ts` :

```ts
import { IsNotEmpty, IsString } from 'class-validator';
import type { DeleteAccountRequest } from '@pipou/shared';

export class DeleteAccountDto implements DeleteAccountRequest {
  @IsString()
  @IsNotEmpty()
  password!: string;
}
```

`apps/backend/src/account/account.controller.ts` :

```ts
import {
  Body,
  Controller,
  Delete,
  HttpCode,
  Request,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import type { AuthenticatedRequest } from '../auth/auth-user';
import { JwtAuthGuard } from '../auth/jwt.authguard';
import { AccountDeletionService } from './account-deletion.service';
import { DeleteAccountDto } from './dto/delete-account.dto';

const isTest = process.env.NODE_ENV === 'test';

// Préfixe `users` partagé avec UsersController : un contrôleur à part évite
// un cycle UsersModule -> FightsModule -> UsersModule.
@Controller('users')
export class AccountController {
  constructor(private readonly deletion: AccountDeletionService) {}

  @UseGuards(JwtAuthGuard)
  // 5 essais par quart d'heure : la route vérifie un mot de passe.
  @Throttle({ default: { ttl: 15 * 60_000, limit: isTest ? 999999 : 5 } })
  @Delete('me')
  @HttpCode(200)
  async deleteMe(
    @Request() req: AuthenticatedRequest,
    @Body() dto: DeleteAccountDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.deletion.deleteAccount(req.user.userId, dto.password);
    res.clearCookie('token', { httpOnly: true, secure: true, sameSite: 'none' });
    return { deleted: true };
  }
}
```

`apps/backend/src/account/account.module.ts` :

```ts
import { Module } from '@nestjs/common';
import { MailService } from '../auth/mail.service';
import { FightsModule } from '../fights/fights.module';
import { UsersModule } from '../users/users.module';
import { AccountController } from './account.controller';
import { AccountDeletionService } from './account-deletion.service';

@Module({
  imports: [UsersModule, FightsModule],
  controllers: [AccountController],
  // MailService est sans état (lit l'environnement) : une instance locale
  // évite d'importer AuthModule.
  providers: [AccountDeletionService, MailService],
})
export class AccountModule {}
```

Dans `app.module.ts`, importer `AccountModule` et l'ajouter au tableau `imports`, juste après `AuthModule`.

- [ ] **Step 4: Lancer**

Run: `pnpm --filter @pipou/backend exec jest src/account`
Expected: PASS.

Run: `pnpm --filter @pipou/backend typecheck && pnpm --filter @pipou/backend lint`
Expected: aucune erreur. En cas d'erreur Prettier : `pnpm --filter @pipou/backend exec prettier --write src/account`.

- [ ] **Step 5: Étape e2e DELETE avec corps**

Dans `test/e2e/steps/common.steps.ts`, ligne ~167, remplacer :

```ts
  /^j'envoie une requête (POST|PUT|PATCH) authentifiée sur "([^"]*)" avec le body:$/,
```

par :

```ts
  /^j'envoie une requête (POST|PUT|PATCH|DELETE) authentifiée sur "([^"]*)" avec le body:$/,
```

- [ ] **Step 6: Feature e2e**

Créer `apps/backend/test/e2e/features/account-deletion.feature`. Chaque scénario est rejouable sur la même base : le compte supprimé libère son email et son pseudo.

```gherkin
Feature: Suppression de compte
  En tant que joueur
  Je veux supprimer mon compte
  Pour que mes données personnelles soient effacées

  Scenario: Un mauvais mot de passe ne supprime rien
    Given je suis connecté en tant que "suppr-mdp@test.com" avec le mot de passe "password123"
    When j'envoie une requête DELETE authentifiée sur "/users/me" avec le body:
      """
      { "password": "mauvais-mot-de-passe" }
      """
    Then le statut de réponse est 403
    When j'envoie une requête GET authentifiée sur "/users/me"
    Then le statut de réponse est 200

  Scenario: Un corps sans mot de passe est refusé
    Given je suis connecté en tant que "suppr-vide@test.com" avec le mot de passe "password123"
    When j'envoie une requête DELETE authentifiée sur "/users/me" avec le body:
      """
      {}
      """
    Then le statut de réponse est 400

  Scenario: Après suppression, le jeton et le mot de passe ne marchent plus et l'email est libre
    Given je suis connecté en tant que "suppr-ok@test.com" avec le mot de passe "password123"
    When j'envoie une requête DELETE authentifiée sur "/users/me" avec le body:
      """
      { "password": "password123" }
      """
    Then le statut de réponse est 200
    And la réponse contient un champ "deleted"
    When j'envoie une requête GET authentifiée sur "/users/me"
    Then le statut de réponse est 401
    When j'envoie une requête POST non authentifiée sur "/auth/login" avec le body:
      """
      { "email": "suppr-ok@test.com", "password": "password123" }
      """
    Then le statut de réponse est 401
    When j'envoie une requête POST non authentifiée sur "/auth/register" avec le body:
      """
      { "username": "suppr_ok", "email": "suppr-ok@test.com", "password": "password123" }
      """
    Then le statut de réponse est 201
```

- [ ] **Step 7: Lancer l'e2e sur une base locale neuve**

Depuis `apps/backend`, après `pnpm --filter @pipou/backend build` à la racine :

```bash
cd "c:/Users/Sasha/Desktop/projet/2026/tcg project/PipouTCG-delete/apps/backend"
docker exec pipoutcg-db-1 sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" -e "DROP DATABASE IF EXISTS cardcollect_del; CREATE DATABASE cardcollect_del"'
DB_NAME=cardcollect_del ENV_FILE=.env.e2e NODE_ENV=test node dist/main > api.log 2>&1 &
until curl -sf http://localhost:3001/health > /dev/null; do sleep 2; done
DB_NAME=cardcollect_del npx dotenv -e .env.e2e -- npx cucumber-js --config test/cucumber.cjs test/e2e/features/account-deletion.feature
```

Expected: 3 scénarios passent. Si le statut de `/auth/register` n'est pas 201, lire `api.log` et `auth.controller.ts`. Ne changer l'attendu que si `register` renvoie un autre code de succès par conception.

Avant ce lancement, vérifier que `DB_NAME` en variable d'environnement prime bien sur `.env.e2e` côté fixtures : `grep -n "DB_NAME" test/e2e/support/fixtures.ts`.

- [ ] **Step 8: Rejouer pour vérifier l'idempotence, puis toute la suite**

Run: la même commande cucumber une 2ᵉ fois. Expected: PASS.

Run: `DB_NAME=cardcollect_del npx dotenv -e .env.e2e -- npx cucumber-js --config test/cucumber.cjs`
Expected: tous les scénarios passent (≥ 124).

Puis arrêter l'API (`kill %1` ou TaskStop), supprimer `api.log` et la base `cardcollect_del` : `docker exec pipoutcg-db-1 sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" -e "DROP DATABASE cardcollect_del"'`.

- [ ] **Step 9: Commit**

```bash
cd "c:/Users/Sasha/Desktop/projet/2026/tcg project/PipouTCG-delete"
git add apps/backend/src/account apps/backend/src/app.module.ts apps/backend/test/e2e
git commit -m "feat(compte): DELETE /users/me et scénarios e2e"
```

---

### Task 6: Front — service, dialogue, Réglages, message de connexion

**Files:**
- Modify: `apps/frontend/src/services/auth.service.ts`
- Create: `apps/frontend/src/features/account/DeleteAccountDialog.tsx`, `DeleteAccountDialog.css`, `DeleteAccountDialog.test.tsx`
- Modify: `apps/frontend/src/pages/Settings.tsx`, `apps/frontend/src/pages/Settings.css`
- Modify: `apps/frontend/src/pages/Login.tsx`
- Modify: `apps/frontend/src/i18n/locales/fr.json`, `en.json`, `ko.json`

**Interfaces:**
- Consumes: `DELETE /users/me` (Task 5) ; `DeleteAccountRequest` (`@pipou/shared`).
- Produces:
  - `authService.deleteAccount(password: string): Promise<void>` ;
  - composant `DeleteAccountDialog`, props `{ pending: boolean; errorStatus: number | null; onConfirm: (password: string) => void; onCancel: () => void }`.

- [ ] **Step 1: Textes i18n**

Dans `fr.json`, ajouter dans l'objet `"settings"` (après `"logout"`) :

```json
    "danger_zone": "Zone de danger",
    "delete_account": "Supprimer mon compte",
    "delete_title": "Supprimer ton compte ?",
    "delete_intro": "Tu vas perdre définitivement :",
    "delete_loss_cards": "tes cartes, boosters et bundles",
    "delete_loss_decks": "tes decks",
    "delete_loss_progress": "ton or, ta poussière, ton niveau, tes quêtes et tes succès",
    "delete_kept": "Tes anciens matchs et ventes restent visibles pour les autres joueurs, sous le nom « Joueur supprimé ».",
    "delete_irreversible": "C'est irréversible.",
    "delete_password_label": "Mot de passe",
    "delete_cancel": "Annuler",
    "delete_submit": "Supprimer définitivement",
    "delete_pending": "Suppression…",
    "delete_close": "Fermer",
    "delete_err_password": "Mot de passe incorrect.",
    "delete_err_in_game": "Termine ta partie en cours avant de supprimer ton compte.",
    "delete_err_generic": "La suppression a échoué. Réessaie plus tard.",
```

Dans l'objet `"login"` :

```json
    "account_deleted": "Ton compte a été supprimé.",
```

`en.json`, mêmes clés :

```json
    "danger_zone": "Danger zone",
    "delete_account": "Delete my account",
    "delete_title": "Delete your account?",
    "delete_intro": "You will permanently lose:",
    "delete_loss_cards": "your cards, boosters and bundles",
    "delete_loss_decks": "your decks",
    "delete_loss_progress": "your gold, dust, level, quests and achievements",
    "delete_kept": "Your past matches and sales stay visible to other players as “Deleted player”.",
    "delete_irreversible": "This cannot be undone.",
    "delete_password_label": "Password",
    "delete_cancel": "Cancel",
    "delete_submit": "Delete permanently",
    "delete_pending": "Deleting…",
    "delete_close": "Close",
    "delete_err_password": "Wrong password.",
    "delete_err_in_game": "Finish your current game before deleting your account.",
    "delete_err_generic": "Deletion failed. Please try again later.",
```

```json
    "account_deleted": "Your account has been deleted.",
```

`ko.json`, mêmes clés :

```json
    "danger_zone": "위험 구역",
    "delete_account": "계정 삭제",
    "delete_title": "계정을 삭제할까요?",
    "delete_intro": "다음 항목이 영구적으로 사라집니다:",
    "delete_loss_cards": "카드, 부스터, 번들",
    "delete_loss_decks": "덱",
    "delete_loss_progress": "골드, 가루, 레벨, 퀘스트, 업적",
    "delete_kept": "지난 대전과 판매 기록은 '삭제된 플레이어'라는 이름으로 다른 플레이어에게 계속 표시됩니다.",
    "delete_irreversible": "되돌릴 수 없습니다.",
    "delete_password_label": "비밀번호",
    "delete_cancel": "취소",
    "delete_submit": "영구 삭제",
    "delete_pending": "삭제 중…",
    "delete_close": "닫기",
    "delete_err_password": "비밀번호가 올바르지 않습니다.",
    "delete_err_in_game": "계정을 삭제하기 전에 진행 중인 게임을 끝내 주세요.",
    "delete_err_generic": "삭제에 실패했습니다. 나중에 다시 시도해 주세요.",
```

```json
    "account_deleted": "계정이 삭제되었습니다.",
```

Vérifier que les trois fichiers restent du JSON valide : `node -e "for (const l of ['fr','en','ko']) JSON.parse(require('fs').readFileSync('apps/frontend/src/i18n/locales/'+l+'.json','utf8'))"`.

- [ ] **Step 2: Test du dialogue (échoue)**

Créer `apps/frontend/src/features/account/DeleteAccountDialog.test.tsx` :

```tsx
import { describe, it, expect, vi, beforeAll } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import i18n from "../../i18n";
import DeleteAccountDialog from "./DeleteAccountDialog";

function renderDialog(
  over: Partial<Parameters<typeof DeleteAccountDialog>[0]> = {},
) {
  const props = {
    pending: false,
    errorStatus: null,
    onConfirm: vi.fn(),
    onCancel: vi.fn(),
    ...over,
  };
  render(<DeleteAccountDialog {...props} />);
  return props;
}

describe("DeleteAccountDialog", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("fr");
  });

  it("liste ce qui sera perdu et dit que c'est irréversible", () => {
    renderDialog();
    expect(screen.getByText("tes decks")).toBeInTheDocument();
    expect(screen.getByText("C'est irréversible.")).toBeInTheDocument();
  });

  it("le bouton reste désactivé tant que le mot de passe est vide", () => {
    renderDialog();
    expect(
      screen.getByRole("button", { name: /Supprimer définitivement/ }),
    ).toBeDisabled();
  });

  it("envoie le mot de passe saisi", () => {
    const { onConfirm } = renderDialog();
    fireEvent.change(screen.getByLabelText("Mot de passe"), {
      target: { value: "secret1" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Supprimer définitivement/ }),
    );
    expect(onConfirm).toHaveBeenCalledWith("secret1");
  });

  it.each([
    [403, "Mot de passe incorrect."],
    [409, "Termine ta partie en cours avant de supprimer ton compte."],
    [500, "La suppression a échoué. Réessaie plus tard."],
  ])("affiche l'erreur du statut %i", (status, message) => {
    renderDialog({ errorStatus: status });
    expect(screen.getByRole("alert")).toHaveTextContent(message);
  });

  it("Annuler ferme sans rien envoyer", () => {
    const { onCancel, onConfirm } = renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(onCancel).toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
```

Si `toBeInTheDocument` n'est pas disponible (`grep -rn "jest-dom" apps/frontend/src/test* apps/frontend/vite*.ts apps/frontend/vitest*`), remplacer par `toBeTruthy()` sur `getByText(...)`.

- [ ] **Step 3: Lancer**

Run: `pnpm --filter @pipou/frontend exec vitest run src/features/account`
Expected: FAIL, module introuvable.

- [ ] **Step 4: Implémenter le dialogue**

`apps/frontend/src/features/account/DeleteAccountDialog.tsx` :

```tsx
import { useState } from "react";
import { useTranslation } from "react-i18next";
import BottomSheet from "../../components/BottomSheet";
import Button from "../../components/Button";
import { IconAlert, IconTrash } from "../../components/Icons";
import "./DeleteAccountDialog.css";

interface Props {
  pending: boolean;
  /** Statut HTTP du dernier échec, null s'il n'y en a pas. */
  errorStatus: number | null;
  onConfirm: (password: string) => void;
  onCancel: () => void;
}

function errorKey(status: number | null): string | null {
  if (status === null) return null;
  if (status === 403) return "settings.delete_err_password";
  if (status === 409) return "settings.delete_err_in_game";
  return "settings.delete_err_generic";
}

/** Confirmation de suppression du compte : rien ne part avant le mot de passe. */
export default function DeleteAccountDialog({
  pending,
  errorStatus,
  onConfirm,
  onCancel,
}: Props) {
  const { t } = useTranslation();
  const [password, setPassword] = useState("");
  const error = errorKey(errorStatus);

  return (
    <BottomSheet
      title={t("settings.delete_title")}
      closeLabel={t("settings.delete_close")}
      onClose={onCancel}
    >
      <form
        className="delete-account"
        onSubmit={(e) => {
          e.preventDefault();
          if (password) onConfirm(password);
        }}
      >
        <p className="delete-account__intro">{t("settings.delete_intro")}</p>
        <ul className="delete-account__losses">
          <li>{t("settings.delete_loss_cards")}</li>
          <li>{t("settings.delete_loss_decks")}</li>
          <li>{t("settings.delete_loss_progress")}</li>
        </ul>
        <p className="delete-account__kept">{t("settings.delete_kept")}</p>
        <p className="delete-account__warning">
          <IconAlert size={16} color="currentColor" />
          {t("settings.delete_irreversible")}
        </p>

        <label className="delete-account__field">
          <span>{t("settings.delete_password_label")}</span>
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>

        {error && (
          <p className="delete-account__error" role="alert">
            {t(error)}
          </p>
        )}

        <div className="delete-account__actions">
          <Button type="button" variant="ghost-gold" disabled={pending} onClick={onCancel}>
            {t("settings.delete_cancel")}
          </Button>
          <Button type="submit" variant="danger" disabled={pending || !password}>
            <IconTrash size={16} color="currentColor" />
            {pending ? t("settings.delete_pending") : t("settings.delete_submit")}
          </Button>
        </div>
      </form>
    </BottomSheet>
  );
}
```

Vérifier que `Button` transmet `type` au `<button>` : `grep -n "type\|\.\.\.rest\|\.\.\.props" apps/frontend/src/components/Button.tsx`. S'il ne le transmet pas, retirer `type="submit"` et mettre `onClick={() => onConfirm(password)}` sur le bouton de suppression. Garder alors le `onSubmit` du formulaire pour la touche Entrée.

`apps/frontend/src/features/account/DeleteAccountDialog.css`. Les couleurs reprennent celles de `Settings.css` (bordeaux `#7a1c3b`, texte `#3d1020`) :

```css
.delete-account {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 0 1.1rem 1.1rem;
  font-family: "Comfortaa", system-ui, sans-serif;
  color: #3d1020;
}

.delete-account__intro,
.delete-account__kept {
  margin: 0;
  font-size: 0.9rem;
}

.delete-account__losses {
  margin: 0;
  padding-left: 1.2rem;
  font-size: 0.9rem;
  font-weight: 700;
}

.delete-account__kept {
  opacity: 0.75;
}

.delete-account__warning {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  margin: 0;
  font-weight: 700;
  color: #b3261e;
}

.delete-account__field {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  font-size: 0.85rem;
  font-weight: 700;
}

.delete-account__field input {
  font: inherit;
  font-weight: 400;
  padding: 0.65rem 0.8rem;
  border-radius: 12px;
  border: 1.5px solid rgba(61, 16, 32, 0.2);
}

.delete-account__field input:focus-visible {
  outline: 2px solid #7a1c3b;
  outline-offset: 1px;
}

.delete-account__error {
  margin: 0;
  font-size: 0.85rem;
  color: #b3261e;
}

.delete-account__actions {
  display: flex;
  gap: 0.6rem;
  justify-content: flex-end;
  flex-wrap: wrap;
}
```

- [ ] **Step 5: Lancer**

Run: `pnpm --filter @pipou/frontend exec vitest run src/features/account`
Expected: PASS (7 tests).

- [ ] **Step 6: Service**

Dans `auth.service.ts`, ajouter `import type { DeleteAccountRequest } from "@pipou/shared";`. Puis, dans l'objet, après `logout` :

```ts
  /** Le jeton local n'est effacé qu'après une suppression réussie. */
  async deleteAccount(password: string) {
    const body: DeleteAccountRequest = { password };
    await api.delete("/users/me", { data: body });
    clearAuthToken();
  },
```

- [ ] **Step 7: Réglages**

Dans `Settings.tsx` :
- ajouter `useMutation` à l'import `@tanstack/react-query` ;
- importer `DeleteAccountDialog` depuis `"../features/account/DeleteAccountDialog"`, `{ IconTrash }` depuis `"../components/Icons"` et `{ apiErrorStatus }` depuis `"../utils/errors"`.

Dans le composant, après `handleLogout` :

```tsx
  const [deleting, setDeleting] = useState(false);
  const deletion = useMutation({
    mutationFn: (password: string) => authService.deleteAccount(password),
    onSuccess: () => {
      queryClient.clear();
      window.location.href = "/login?deleted=1";
    },
  });
  const deletionErrorStatus = deletion.isError
    ? (apiErrorStatus(deletion.error) ?? 0)
    : null;
```

Après le `<Button … className="settings-logout">`, avant `</div>` de fin de page :

```tsx
      <div className="settings-section settings-danger">
        <span className="settings-danger__label">{t("settings.danger_zone")}</span>
        <Button
          variant="danger-inverse"
          fullWidth
          onClick={() => {
            deletion.reset();
            setDeleting(true);
          }}
        >
          <IconTrash size={18} color="currentColor" />
          {t("settings.delete_account")}
        </Button>
      </div>

      {deleting && (
        <DeleteAccountDialog
          pending={deletion.isPending}
          errorStatus={deletionErrorStatus}
          onConfirm={(password) => deletion.mutate(password)}
          onCancel={() => setDeleting(false)}
        />
      )}
```

Si la version de TanStack Query expose `isLoading` et non `isPending` (`grep '"@tanstack/react-query"' apps/frontend/package.json` : v4 = `isLoading`), utiliser `isLoading`.

Dans `Settings.css`, en fin de fichier :

```css
/* ── Zone de danger ── */
.settings-danger {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 0.9rem 1.1rem;
  border-color: rgba(179, 38, 30, 0.35);
}

.settings-danger__label {
  font-family: "Lilita One", cursive;
  font-size: 1rem;
  color: #b3261e;
}
```

- [ ] **Step 8: Message sur la page de connexion**

Dans `Login.tsx` :
- remplacer `import { useNavigate } from "react-router-dom";` par `import { useNavigate, useSearchParams } from "react-router-dom";` ;
- au début du composant, avant les `useState`, ajouter `const [searchParams] = useSearchParams();` ;
- remplacer `const [success, setSuccess] = useState("");` par :

```tsx
  const [success, setSuccess] = useState(() =>
    searchParams.get("deleted") === "1" ? t("login.account_deleted") : "",
  );
```

`t` doit être déclaré avant cette ligne (`const { t } = useTranslation();`). Si ce n'est pas le cas, déplacer ce `useState` sous la déclaration de `t`.

Ajouter un test dans le test existant de la page de connexion s'il y en a un (`ls apps/frontend/src/pages/Login*.test.tsx`). S'il n'y en a pas, ne pas en créer : la capture de la Task 7 couvre ce message.

- [ ] **Step 9: Vérifier le front**

Run: `pnpm --filter @pipou/frontend test && pnpm --filter @pipou/frontend typecheck && pnpm --filter @pipou/frontend lint`
Expected: tout passe.

- [ ] **Step 10: Commit**

```bash
git add apps/frontend/src
git commit -m "feat(compte): suppression du compte depuis les réglages"
```

---

### Task 7: Vérification visuelle et finale

**Files:** aucun fichier suivi par git. Les captures vont dans le dossier scratchpad de la session.

- [ ] **Step 1: Lancer back et front en local (jamais Aiven)**

Suivre la mémoire `local-test-env` :
- backend sur la base Docker `cardcollect_dev` avec `ENV_FILE=.env.dev.local` ;
- front Vite avec `VITE_API_URL` pointant sur l'API locale (relais IPv6 si nécessaire, mémoire `frontend-visual-check`).

Avant de démarrer l'API, vérifier que `DB_HOST` vaut `127.0.0.1` dans l'environnement utilisé.

- [ ] **Step 2: Captures Playwright (viewport 430 px, thème clair)**

Créer un compte jetable via l'UI ou `POST /auth/register`. Puis capturer :
1. Réglages, Zone de danger visible ;
2. dialogue ouvert, mot de passe vide (bouton désactivé) ;
3. dialogue après un mauvais mot de passe (message 403) ;
4. `/login?deleted=1` après une vraie suppression.

Regarder chaque capture. Contrôler :
- icônes SVG présentes, aucun emoji ajouté ;
- texte non tronqué à 430 px ;
- dialogue lisible ;
- après suppression, la navigation vers `/collection` renvoie sur `/login`.

- [ ] **Step 3: Contrôle base après suppression**

Sur `cardcollect_dev`, remplacer `<id>` par l'id du compte jetable :

```bash
docker exec pipoutcg-db-1 sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" cardcollect_dev -e "SELECT id, username, email, gold, deleted_at FROM user WHERE id = <id>; SELECT COUNT(*) FROM user_card WHERE user_id = <id>; SELECT COUNT(*) FROM deck WHERE user_id = <id>;"'
```

Expected :
- `username` = `Joueur supprimé #<id>` ;
- `email` = `deleted-<id>@invalid` ;
- `gold` = 0 ;
- `deleted_at` renseigné ;
- comptes `user_card` et `deck` à 0.

- [ ] **Step 4: Suite complète**

Depuis la racine du worktree :

```bash
pnpm build:shared
pnpm --filter @pipou/backend test
pnpm --filter @pipou/backend lint
pnpm --filter @pipou/backend typecheck
pnpm --filter @pipou/frontend test
pnpm --filter @pipou/frontend lint
pnpm --filter @pipou/frontend typecheck
pnpm --filter @pipou/frontend build
```

Expected : tout passe. La suite cucumber complète a déjà tourné en Task 5, Step 8.

- [ ] **Step 5: Ranger**

Arrêter API et Vite. Supprimer les fichiers de log créés dans le worktree. Vérifier `git status` : seuls les commits du plan, aucun fichier parasite (`.env*` modifié, `api.log`).

- [ ] **Step 6: Rendre la main**

Résumer à l'utilisateur : commits, tests passés, captures (chemins absolus). Demander s'il veut pousser la branche et ouvrir la PR. Ne pas pousser sans son accord.
