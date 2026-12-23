import { IsNotEmpty, IsString } from 'class-validator';
import type { DeleteAccountRequest } from '@pipou/shared';

export class DeleteAccountDto implements DeleteAccountRequest {
  @IsString()
  @IsNotEmpty()
  password!: string;
}
