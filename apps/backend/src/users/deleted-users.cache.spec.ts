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

  it('une lecture lancée avant markDeleted ne l’écrase pas', async () => {
    let answer!: (row: unknown) => void;
    findOne.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const pending = cache.isDeleted(1);
    cache.markDeleted(1);
    answer({ id: 1, deletedAt: null });
    await expect(pending).resolves.toBe(true);
    await expect(cache.isDeleted(1)).resolves.toBe(true);
  });
});
