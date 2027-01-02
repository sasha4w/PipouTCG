import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { UsersModule } from '../users/users.module';
import { SessionService } from './session.service';

/** À part d'AuthModule, qui dépend de FightsModule : les gateways l'importent aussi. */
@Module({
  imports: [UsersModule, ConfigModule, JwtModule.register({})],
  providers: [SessionService],
  exports: [SessionService],
})
export class SessionModule {}
