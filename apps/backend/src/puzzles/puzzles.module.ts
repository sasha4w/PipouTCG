import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SessionModule } from '../auth/session.module';
import { Card } from '../cards/card.entity';
import { FightsModule } from '../fights/fights.module';
import { UsersModule } from '../users/users.module';
import { DailyPuzzle } from './daily-puzzle.entity';
import { DailyPuzzleSchedule } from './daily-puzzle-schedule.entity';
import { UserPuzzleSolve } from './user-puzzle-solve.entity';
import { SandboxScenario } from '../sandbox/sandbox-scenario.entity';
import { PuzzlesController } from './puzzles.controller';
import { PuzzlesAdminController } from './puzzles-admin.controller';
import { PuzzlesAdminService } from './puzzles-admin.service';
import { PuzzlesService } from './puzzles.service';
import { PuzzleSessionService } from './puzzle-session.service';
import { PuzzleGateway } from './puzzle.gateway';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DailyPuzzle,
      DailyPuzzleSchedule,
      UserPuzzleSolve,
      Card,
      SandboxScenario,
    ]),
    FightsModule,
    UsersModule,
    SessionModule,
  ],
  providers: [
    PuzzlesService,
    PuzzlesAdminService,
    PuzzleSessionService,
    PuzzleGateway,
  ],
  controllers: [PuzzlesController, PuzzlesAdminController],
  exports: [PuzzlesService, PuzzlesAdminService],
})
export class PuzzlesModule {}
