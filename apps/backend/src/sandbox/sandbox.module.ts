import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SessionModule } from '../auth/session.module';
import { Card } from '../cards/card.entity';
import { FightsModule } from '../fights/fights.module';
import { TurnTimeoutService } from '../fights/services/turn-timeout.service';
import { PuzzlesModule } from '../puzzles/puzzles.module';
import { UsersModule } from '../users/users.module';
import { SandboxScenario } from './sandbox-scenario.entity';
import { SandboxGateway } from './sandbox.gateway';
import { SandboxService } from './sandbox.service';
import { ScenariosService } from './scenarios.service';
import { ScenariosController } from './scenarios.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([Card, SandboxScenario]),
    FightsModule,
    PuzzlesModule,
    SessionModule,
    UsersModule,
  ],
  controllers: [ScenariosController],
  providers: [
    SandboxService,
    ScenariosService,
    SandboxGateway,
    // Timer propre au sandbox, distinct de celui des matchs classés
    TurnTimeoutService,
  ],
})
export class SandboxModule {}
