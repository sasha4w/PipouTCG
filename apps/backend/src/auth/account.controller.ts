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
import type { AuthenticatedRequest } from './auth-user';
import { ChangePasswordDto } from './dto/change-password.dto';
import { DeleteAccountDto } from './dto/delete-account.dto';
import { JwtAuthGuard } from './jwt.authguard';

const isTest = process.env.NODE_ENV === 'test';

/** Gestion de son propre compte, depuis les réglages. */
@UseGuards(JwtAuthGuard)
@Throttle({ default: { ttl: 60000, limit: isTest ? 999999 : 5 } })
@Controller('account')
export class AccountController {
  constructor(private readonly accountService: AccountService) {}

  @Patch('password')
  changePassword(
    @Request() req: AuthenticatedRequest,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.accountService.changePassword(req.user.userId, dto);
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
    res.clearCookie('token', {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
    });
    return result;
  }
}
