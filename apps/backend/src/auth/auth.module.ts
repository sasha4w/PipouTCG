import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule } from '@nestjs/config';
import { MailService } from './mail.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy } from './jwt.strategy';
import { PasswordController } from './password.controller';
import { PasswordService } from './password.service';
import { SessionModule } from './session.module';
import { UsersModule } from '../users/users.module';
import { QuestModule } from '../quests/quests.module';

@Module({
  imports: [
    UsersModule,
    QuestModule,
    PassportModule,
    ConfigModule,
    SessionModule,
  ],
  controllers: [AuthController, PasswordController],
  providers: [AuthService, PasswordService, JwtStrategy, MailService],
})
export class AuthModule {}
