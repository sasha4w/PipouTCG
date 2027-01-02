import { BadRequestException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import type { UsersService } from '../users/users.service';
import { PasswordService } from './password.service';
import type { SessionService } from './session.service';

describe('PasswordService', () => {
  const users = { findByIdWithPassword: jest.fn(), updatePassword: jest.fn() };
  const sessions = { sign: jest.fn(() => 'nouveau-jeton') };
  const service = new PasswordService(
    users as unknown as UsersService,
    sessions as unknown as SessionService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    users.findByIdWithPassword.mockResolvedValue({
      id: 7,
      is_admin: false,
      password: bcrypt.hashSync('bon-mdp', 4),
    });
  });

  describe('changePassword', () => {
    it('enregistre le nouveau mot de passe haché', async () => {
      const token = await service.changePassword(
        7,
        { currentPassword: 'bon-mdp', newPassword: 'nouveau' },
        600,
      );
      const [id, hash] = users.updatePassword.mock.calls[0] as [number, string];
      expect(id).toBe(7);
      expect(bcrypt.compareSync('nouveau', hash)).toBe(true);
      // Jeton signé avec le nouveau hash, sinon il serait refusé aussitôt
      expect(token).toBe('nouveau-jeton');
      expect(sessions.sign).toHaveBeenCalledWith(
        expect.objectContaining({ id: 7, password: hash }),
        600,
      );
    });

    it('refuse un mauvais mot de passe en 400, avec le champ', async () => {
      const err: unknown = await service
        .changePassword(
          7,
          { currentPassword: 'faux', newPassword: 'nouveau' },
          600,
        )
        .catch((e: unknown) => e);
      expect(err).toBeInstanceOf(BadRequestException);
      expect((err as BadRequestException).getResponse()).toMatchObject({
        field: 'password',
      });
      expect(users.updatePassword).not.toHaveBeenCalled();
    });
  });
});
