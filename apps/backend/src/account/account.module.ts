import { Module } from '@nestjs/common';
import { MailService } from '../auth/mail.service';
import { FightsModule } from '../fights/fights.module';
import { UsersModule } from '../users/users.module';
import { AccountController } from './account.controller';
import { AccountDeletionService } from './account-deletion.service';

@Module({
  imports: [UsersModule, FightsModule],
  controllers: [AccountController],
  // MailService est sans état (lit l'environnement) : une instance locale
  // évite d'importer AuthModule.
  providers: [AccountDeletionService, MailService],
})
export class AccountModule {}
