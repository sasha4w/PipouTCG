import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';

import { Match } from './entities/match.entity';
import { PlayerStats } from './entities/player-stats.entity';
import { Card } from '../cards/card.entity';
import { DecksModule } from '../decks/decks.module';
import { AdventureModule } from '../adventure/adventure.module';
import { TutorialModule } from '../tutorial/tutorial.module';
import { AiReviewModule } from '../ai-review/ai-review.module';
import { GameRecordsModule } from '../game-records/game-records.module';
import { UsersModule } from '../users/users.module';

// Gateway / Controller
import { FightsGateway } from './fights.gateway';
import { FightsController } from './fights.controller';

// Orchestrator
import { FightsService } from './fights.service';

// Sub-services
import { MatchmakingService } from './services/matchmaking.service';
import { DeckSubmissionService } from './services/deck-submission.service';
import { PhaseService } from './services/phase.service';
import { SummonService } from './services/summon.service';
import { EvolutionService } from './services/evolution.service';
import { EvolutionCatalogLoader } from './services/evolution-catalog.loader';
import { SupportService } from './services/support.service';
import { BattleService } from './services/battle.service';
import { PickService } from './services/pick.service';
import { GameEndService } from './services/game-end.service';
import { TurnTimeoutService } from './services/turn-timeout.service';

// Shared engine services
import { GameEngine } from './engine/game-engine';
import { RNG, mathRandomRng } from './engine/rng';
import { EffectsResolverService } from './effects-resolver.service';
import { BuffsCalculatorService } from './buffs-calculator.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Match, PlayerStats, Card]),
    DecksModule,
    AdventureModule,
    TutorialModule,
    AiReviewModule,
    GameRecordsModule,
    UsersModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
      }),
    }),
  ],
  controllers: [FightsController],
  providers: [
    // Orchestrator
    FightsService,

    // Sub-services
    MatchmakingService,
    DeckSubmissionService,
    PhaseService,
    SummonService,
    EvolutionService,
    EvolutionCatalogLoader,
    SupportService,
    BattleService,
    PickService,
    GameEndService,
    TurnTimeoutService,

    // Engine
    GameEngine,
    { provide: RNG, useValue: mathRandomRng },
    EffectsResolverService,
    BuffsCalculatorService,

    // Gateway
    FightsGateway,
  ],
  exports: [GameEngine, FightsService],
})
export class FightsModule {}
