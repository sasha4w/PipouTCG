import { IsEmail, IsString, MinLength } from 'class-validator';
import type { RegisterRequest } from '@pipou/shared';
import { IsNotReservedUsername } from '../../account/reserved-username';

export class RegisterDto implements RegisterRequest {
  @IsString()
  @IsNotReservedUsername()
  username!: string;

  @IsEmail()
  email!: string;

  @MinLength(6)
  password!: string;
}
