import {
  Body,
  Controller,
  HttpCode,
  Patch,
  Post,
  Request,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { AccountService } from './account.service';
import type { ChangePasswordResponse } from '@pipou/shared';
import type { AuthenticatedRequest, SessionRequest } from './auth-user';
import { ChangePasswordDto } from './dto/change-password.dto';
import { DeleteAccountDto } from './dto/delete-account.dto';
import { JwtAuthGuard } from './jwt.authguard';
import { clearSessionCookie, setSessionCookie } from './session-cookie';

const isTest = process.env.NODE_ENV === 'test';

/** Gestion de son propre compte, depuis les réglages. */
@UseGuards(JwtAuthGuard)
@Throttle({ default: { ttl: 60000, limit: isTest ? 999999 : 5 } })
@Controller('account')
export class AccountController {
  constructor(private readonly accountService: AccountService) {}

  @Patch('password')
  async changePassword(
    @Request() req: SessionRequest,
    @Body() dto: ChangePasswordDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ChangePasswordResponse> {
    // Le nouveau jeton expire en même temps que celui qu'il remplace.
    const remaining = Math.max(1, req.user.exp - Math.floor(Date.now() / 1000));
    const access_token = await this.accountService.changePassword(
      req.user.userId,
      dto,
      remaining,
    );
    setSessionCookie(res, access_token, remaining);
    return { message: 'Mot de passe mis à jour.', access_token };
  }

  // POST et non DELETE : le mot de passe de confirmation voyage dans le corps.
  @HttpCode(200)
  @Post('delete')
  async deleteAccount(
    @Request() req: AuthenticatedRequest,
    @Body() dto: DeleteAccountDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.accountService.deleteAccount(
      req.user.userId,
      dto.password,
    );
    clearSessionCookie(res);
    return result;
  }
}
