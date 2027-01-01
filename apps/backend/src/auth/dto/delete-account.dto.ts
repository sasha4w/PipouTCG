import { IsString } from 'class-validator';
import type { DeleteAccountRequest } from '@pipou/shared';

export class DeleteAccountDto implements DeleteAccountRequest {
  @IsString()
  password!: string;
}
