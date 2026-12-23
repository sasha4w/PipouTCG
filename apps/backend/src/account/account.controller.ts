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
    res.clearCookie('token', {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
    });
    return { deleted: true };
  }
}
