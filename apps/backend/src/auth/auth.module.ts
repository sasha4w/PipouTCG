import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule } from '@nestjs/config';
import { MailService } from './mail.service';
import { AccountController } from './account.controller';
import { AccountService } from './account.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy } from './jwt.strategy';
import { SessionModule } from './session.module';
import { UsersModule } from '../users/users.module';
import { FightsModule } from '../fights/fights.module';
import { QuestModule } from '../quests/quests.module';

@Module({
  imports: [
    UsersModule,
    QuestModule,
    FightsModule,
    PassportModule,
    ConfigModule,
    SessionModule,
  ],
  controllers: [AuthController, AccountController],
  providers: [AuthService, AccountService, JwtStrategy, MailService],
})
export class AuthModule {}
