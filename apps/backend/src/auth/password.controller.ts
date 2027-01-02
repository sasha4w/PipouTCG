import {
  Body,
  Controller,
  Patch,
  Request,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import type { ChangePasswordResponse } from '@pipou/shared';
import type { SessionRequest } from './auth-user';
import { ChangePasswordDto } from './dto/change-password.dto';
import { JwtAuthGuard } from './jwt.authguard';
import { PasswordService } from './password.service';
import { setSessionCookie } from './session-cookie';

const isTest = process.env.NODE_ENV === 'test';

/** Changement de mot de passe, depuis les réglages. */
@UseGuards(JwtAuthGuard)
@Throttle({ default: { ttl: 60000, limit: isTest ? 999999 : 5 } })
@Controller('account')
export class PasswordController {
  constructor(private readonly passwordService: PasswordService) {}

  @Patch('password')
  async changePassword(
    @Request() req: SessionRequest,
    @Body() dto: ChangePasswordDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ChangePasswordResponse> {
    // Le nouveau jeton expire en même temps que celui qu'il remplace.
    const remaining = Math.max(1, req.user.exp - Math.floor(Date.now() / 1000));
    const access_token = await this.passwordService.changePassword(
      req.user.userId,
      dto,
      remaining,
    );
    setSessionCookie(res, access_token, remaining);
    return { message: 'Mot de passe mis à jour.', access_token };
  }
}
