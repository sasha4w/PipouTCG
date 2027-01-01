import { IsString, MinLength } from 'class-validator';
import { PASSWORD_MIN_LENGTH } from '@pipou/shared';
import type { ChangePasswordRequest } from '@pipou/shared';

export class ChangePasswordDto implements ChangePasswordRequest {
  @IsString()
  currentPassword!: string;

  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH)
  newPassword!: string;
}
