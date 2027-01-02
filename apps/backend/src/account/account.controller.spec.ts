import type { Response } from 'express';
import type { AuthenticatedRequest } from '../auth/auth-user';
import { AccountController } from './account.controller';
import type { AccountDeletionService } from './account-deletion.service';

describe('AccountController', () => {
  const deleteAccount = jest.fn(() => Promise.resolve());
  const controller = new AccountController({
    deleteAccount,
  } as unknown as AccountDeletionService);
  const clearCookie = jest.fn();
  const res = { clearCookie } as unknown as Response;
  const req = { user: { userId: 7, isAdmin: false } } as AuthenticatedRequest;

  it('supprime le compte connecté et efface le cookie de session', async () => {
    await expect(
      controller.deleteMe(req, { password: 'pw' }, res),
    ).resolves.toEqual({ deleted: true });
    expect(deleteAccount).toHaveBeenCalledWith(7, 'pw');
    expect(clearCookie).toHaveBeenCalledWith('token', {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
    });
  });

  it('ne touche pas au cookie si la suppression échoue', async () => {
    deleteAccount.mockRejectedValueOnce(new Error('403'));
    clearCookie.mockClear();
    await expect(
      controller.deleteMe(req, { password: 'x' }, res),
    ).rejects.toThrow();
    expect(clearCookie).not.toHaveBeenCalled();
  });
});
