import { BadRequestException, Injectable } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import type { PasswordErrorResponse } from '@pipou/shared';
import { UsersService } from '../users/users.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { SessionService } from './session.service';

@Injectable()
export class PasswordService {
  constructor(
    private readonly usersService: UsersService,
    private readonly sessions: SessionService,
  ) {}

  /**
   * Ferme toutes les sessions du joueur et rend le jeton qui garde connecté
   * l'appareil courant, valable `sessionSeconds`.
   */
  async changePassword(
    userId: number,
    dto: ChangePasswordDto,
    sessionSeconds: number,
  ): Promise<string> {
    const user = await this.checkPassword(userId, dto.currentPassword);
    const hash = await bcrypt.hash(
      dto.newPassword,
      process.env.NODE_ENV === 'test' ? 1 : 10,
    );
    await this.usersService.updatePassword(userId, hash);
    return this.sessions.sign({ ...user, password: hash }, sessionSeconds);
  }

  /**
   * 400 et non 401 : pour le front, un 401 veut dire « session expirée » et
   * renvoie à la connexion.
   */
  private async checkPassword(userId: number, password: string) {
    const user = await this.usersService.findByIdWithPassword(userId);
    if (!user || !(await bcrypt.compare(password, user.password))) {
      const body: PasswordErrorResponse = {
        statusCode: 400,
        error: 'Bad Request',
        message: 'Mot de passe actuel incorrect.',
        field: 'password',
      };
      throw new BadRequestException(body);
    }
    return user;
  }
}
