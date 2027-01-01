import type { Response } from 'express';
import { AccountController } from './account.controller';
import type { AccountService } from './account.service';

describe('AccountController : changePassword', () => {
  it('reconnecte cet appareil pour le temps qui restait', async () => {
    jest.useFakeTimers({ now: 1_000_000 });
    const account = { changePassword: jest.fn().mockResolvedValue('jeton') };
    const res = { cookie: jest.fn() };
    const dto = { currentPassword: 'a', newPassword: 'b' };

    const body = await new AccountController(
      account as unknown as AccountService,
    ).changePassword(
      { user: { userId: 7, isAdmin: false, pwd: 'p', exp: 1_600 } },
      dto,
      res as unknown as Response,
    );

    expect(account.changePassword).toHaveBeenCalledWith(7, dto, 600);
    expect(res.cookie).toHaveBeenCalledWith(
      'token',
      'jeton',
      expect.objectContaining({ httpOnly: true, maxAge: 600_000 }),
    );
    expect(body.access_token).toBe('jeton');
    jest.useRealTimers();
  });
});
