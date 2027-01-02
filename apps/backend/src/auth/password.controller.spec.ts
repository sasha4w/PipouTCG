import type { Response } from 'express';
import { PasswordController } from './password.controller';
import type { PasswordService } from './password.service';

describe('PasswordController : changePassword', () => {
  it('reconnecte cet appareil pour le temps qui restait', async () => {
    jest.useFakeTimers({ now: 1_000_000 });
    const passwords = { changePassword: jest.fn().mockResolvedValue('jeton') };
    const res = { cookie: jest.fn() };
    const dto = { currentPassword: 'a', newPassword: 'b' };

    const body = await new PasswordController(
      passwords as unknown as PasswordService,
    ).changePassword(
      { user: { userId: 7, isAdmin: false, pwd: 'p', exp: 1_600 } },
      dto,
      res as unknown as Response,
    );

    expect(passwords.changePassword).toHaveBeenCalledWith(7, dto, 600);
    expect(res.cookie).toHaveBeenCalledWith(
      'token',
      'jeton',
      expect.objectContaining({ httpOnly: true, maxAge: 600_000 }),
    );
    expect(body.access_token).toBe('jeton');
    jest.useRealTimers();
  });
});
