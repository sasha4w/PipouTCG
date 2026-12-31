import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';
import { QuestService } from '../quests/quests.service';
import { JwtService } from '@nestjs/jwt';
import { MailService } from './mail.service';
import {
  UnauthorizedException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { sseTicketSecret } from './sse-ticket';

jest.mock('bcrypt', () => ({
  hash: jest.fn().mockResolvedValue('hashed_password'),
  compare: jest.fn(),
}));

jest.mock('uuid', () => ({ v4: jest.fn().mockReturnValue('mock-uuid-token') }));

const mockUsersService = {
  findByEmail: jest.fn(),
  findByUsername: jest.fn().mockResolvedValue(null),
  findByResetToken: jest.fn(),
  create: jest.fn(),
  saveResetToken: jest.fn(),
  updatePassword: jest.fn(),
};

const mockJwtService = {
  sign: jest.fn().mockReturnValue('jwt_token'),
};

const mockQuestService = {
  syncUserQuests: jest.fn().mockResolvedValue([]),
};

const mockEventEmitter = { emit: jest.fn() };

const mockMailService = {
  sendResetPassword: jest.fn().mockResolvedValue(undefined),
};

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: mockUsersService },
        { provide: JwtService, useValue: mockJwtService },
        { provide: QuestService, useValue: mockQuestService },
        { provide: MailService, useValue: mockMailService },
        { provide: EventEmitter2, useValue: mockEventEmitter },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  afterEach(() => jest.clearAllMocks());

  describe('createSseTicket', () => {
    const original = process.env.JWT_SECRET;
    afterEach(() => (process.env.JWT_SECRET = original));

    it('signe un ticket de 2 min avec un secret distinct de la session', () => {
      process.env.JWT_SECRET = 'secret-de-test-assez-long-pour-hs256';
      expect(service.createSseTicket({ userId: 3, isAdmin: true })).toEqual({
        ticket: 'jwt_token',
      });
      expect(mockJwtService.sign).toHaveBeenCalledWith(
        { sub: 3, is_admin: true },
        {
          secret: sseTicketSecret('secret-de-test-assez-long-pour-hs256'),
          expiresIn: '2m',
        },
      );
    });
  });

  // ======= LOGIN =======
  describe('login', () => {
    it('should return access_token and empty autoClaimedRewards', async () => {
      const fakeUser = {
        id: 1,
        username: 'john',
        email: 'john@test.com',
        password: 'hashed',
        is_admin: false,
      };
      mockUsersService.findByEmail.mockResolvedValue(fakeUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      const result = await service.login('john@test.com', '123456');

      expect(result).toEqual({
        access_token: 'jwt_token',
        autoClaimedRewards: [],
      });
      expect(mockJwtService.sign).toHaveBeenCalledWith(
        { sub: 1, username: 'john', is_admin: false },
        { expiresIn: '1d' },
      );
    });

    it('should issue a 30 day token when rememberMe is true', async () => {
      mockUsersService.findByEmail.mockResolvedValue({
        id: 1,
        username: 'john',
        password: 'hashed',
        is_admin: false,
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      await service.login('john@test.com', '123456', true);

      expect(mockJwtService.sign).toHaveBeenCalledWith(expect.any(Object), {
        expiresIn: '30d',
      });
    });

    it('should call syncUserQuests fire and forget (not awaited)', async () => {
      const fakeUser = {
        id: 1,
        email: 'john@test.com',
        password: 'hashed',
        is_admin: false,
      };
      mockUsersService.findByEmail.mockResolvedValue(fakeUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      await service.login('john@test.com', '123456');

      // syncUserQuests est appelé mais pas attendu — on vérifie juste qu'il est déclenché
      expect(mockQuestService.syncUserQuests).toHaveBeenCalledWith(1);
    });

    it('should throw UnauthorizedException if user not found', async () => {
      mockUsersService.findByEmail.mockResolvedValue(null);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(service.login('unknown@test.com', '123456')).rejects.toThrow(
        UnauthorizedException,
      );
      expect(bcrypt.compare).toHaveBeenCalledWith('123456', expect.any(String));
    });

    it('should throw UnauthorizedException if password is wrong', async () => {
      mockUsersService.findByEmail.mockResolvedValue({
        id: 1,
        password: 'hashed',
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(
        service.login('john@test.com', 'wrong_password'),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  // ======= REGISTER =======
  describe('register', () => {
    it('should hash password and return user without sensitive fields', async () => {
      const dto = {
        username: 'john',
        email: 'john@test.com',
        password: '123456',
      };
      const fakeUser = {
        id: 1,
        username: 'john',
        email: 'john@test.com',
        password: 'hashed_password',
        resetTokenHash: 'hashed_token',
        resetTokenExpiry: null,
      };
      mockUsersService.findByEmail.mockResolvedValue(null);
      mockUsersService.create.mockResolvedValue(fakeUser);

      const result = await service.register(dto);

      expect(bcrypt.hash).toHaveBeenCalledWith('123456', expect.any(Number));
      expect(mockUsersService.create).toHaveBeenCalledWith({
        username: dto.username,
        email: dto.email,
        password: 'hashed_password',
      });
      // Les champs sensibles sont retirés
      expect(result).not.toHaveProperty('password');
      expect(result).not.toHaveProperty('resetTokenHash');
      expect(result).not.toHaveProperty('resetTokenExpiry');
      expect(result).toMatchObject({ id: 1, username: 'john' });
      // la boîte de réception écoute l'inscription (patchnotes déjà publiés = lus)
      expect(mockEventEmitter.emit).toHaveBeenCalledWith('user.registered', {
        userId: 1,
      });
    });

    it('should throw ConflictException if email already exists', async () => {
      mockUsersService.findByEmail.mockResolvedValue({ id: 1 });

      await expect(
        service.register({
          username: 'john',
          email: 'john@test.com',
          password: '123456',
        }),
      ).rejects.toThrow(ConflictException);
    });

    const dto = {
      username: 'john',
      email: 'john@test.com',
      password: '123456',
    };

    it('indique le champ déjà pris dans la réponse 409', async () => {
      mockUsersService.findByEmail.mockResolvedValue({ id: 1 });
      await expect(service.register(dto)).rejects.toMatchObject({
        response: { statusCode: 409, field: 'email' },
      });

      mockUsersService.findByEmail.mockResolvedValue(null);
      mockUsersService.findByUsername.mockResolvedValueOnce({ id: 2 });
      await expect(service.register(dto)).rejects.toMatchObject({
        response: { statusCode: 409, field: 'username' },
      });
      expect(mockUsersService.create).not.toHaveBeenCalled();
    });

    it('répond 409 si le pseudo est pris pendant l’inscription', async () => {
      mockUsersService.findByEmail.mockResolvedValue(null);
      mockUsersService.findByUsername
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: 2 });
      mockUsersService.create.mockRejectedValueOnce(
        Object.assign(new Error('dup'), { code: 'ER_DUP_ENTRY' }),
      );
      await expect(service.register(dto)).rejects.toMatchObject({
        response: { statusCode: 409, field: 'username' },
      });
    });

    it('laisse passer les autres erreurs SQL', async () => {
      mockUsersService.findByEmail.mockResolvedValue(null);
      mockUsersService.create.mockRejectedValueOnce(new Error('boom'));
      await expect(service.register(dto)).rejects.toThrow('boom');
    });
  });

  // ======= FORGOT PASSWORD =======
  describe('forgotPassword', () => {
    it('should send reset email if user exists', async () => {
      mockUsersService.findByEmail.mockResolvedValue({
        id: 1,
        email: 'john@test.com',
      });
      mockUsersService.saveResetToken.mockResolvedValue(undefined);

      const result = await service.forgotPassword({ email: 'john@test.com' });

      expect(mockUsersService.saveResetToken).toHaveBeenCalledWith(
        1,
        'mock-uuid-token',
        expect.any(Date),
      );
      expect(mockMailService.sendResetPassword).toHaveBeenCalledWith(
        'john@test.com',
        'mock-uuid-token',
      );
      expect(result).toEqual({
        message: 'Si cet email existe, un lien a été envoyé.',
      });
    });

    it('should return same message even if user does not exist', async () => {
      mockUsersService.findByEmail.mockResolvedValue(null);

      const result = await service.forgotPassword({
        email: 'unknown@test.com',
      });

      expect(mockUsersService.saveResetToken).not.toHaveBeenCalled();
      expect(mockMailService.sendResetPassword).not.toHaveBeenCalled();
      expect(result).toEqual({
        message: 'Si cet email existe, un lien a été envoyé.',
      });
    });
  });

  // ======= RESET PASSWORD =======
  describe('resetPassword', () => {
    it('should update password if token is valid', async () => {
      const fakeUser = {
        id: 1,
        resetToken: 'mock-uuid-token',
        resetTokenExpiry: new Date(Date.now() + 10 * 60 * 1000),
      };
      mockUsersService.findByResetToken.mockResolvedValue(fakeUser);
      mockUsersService.updatePassword.mockResolvedValue(undefined);

      const result = await service.resetPassword({
        token: 'mock-uuid-token',
        newPassword: 'newpass123',
      });

      expect(mockUsersService.updatePassword).toHaveBeenCalledWith(
        1,
        'hashed_password',
      );
      expect(result).toEqual({
        message: 'Mot de passe mis à jour avec succès.',
      });
    });

    it('should throw BadRequestException if token not found', async () => {
      mockUsersService.findByResetToken.mockResolvedValue(null);

      await expect(
        service.resetPassword({
          token: 'invalid-token',
          newPassword: 'newpass123',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if token is expired', async () => {
      const fakeUser = {
        id: 1,
        resetToken: 'mock-uuid-token',
        resetTokenExpiry: new Date(Date.now() - 1000),
      };
      mockUsersService.findByResetToken.mockResolvedValue(fakeUser);

      await expect(
        service.resetPassword({
          token: 'mock-uuid-token',
          newPassword: 'newpass123',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
