import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';

import { UsersModule } from './users/users.module';
import { AuthModule } from './auth/auth.module';
import { AccountModule } from './account/account.module';
import { CardSetsModule } from './card-sets/card-sets.module';
import { ImagesModule } from './images/images.module';
import { CardsModule } from './cards/cards.module';
import { QuestModule } from './quests/quests.module';
import { AchievementsModule } from './achievements/achievements.module';
import { BoostersModule } from './boosters/boosters.module';
import { TransactionsModule } from './transactions/transactions.module';
import { BundlesModule } from './bundles/bundles.module';
import { BannersModule } from './banners/banners.module';
import { ShopModule } from './shop/shop.module';
import { DailyRewardModule } from './daily-reward/daily-reward.module';
import { StarterDecksModule } from './starter-decks/starter-decks.module';
import { AdventureModule } from './adventure/adventure.module';
import { CustomNamingStrategy } from './database/naming.strategy';
import { validateEnv } from './config/env.validation';
import { Buffer } from 'buffer';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { DecksModule } from './decks/decks.module';
import { ForgeModule } from './forge/forge.module';
import { FightsModule } from './fights/fights.module';
import { SandboxModule } from './sandbox/sandbox.module';
import { PuzzlesModule } from './puzzles/puzzles.module';
import { NotificationsModule } from './notifications/notifications.module';
import { ForeignKeyViolationFilter } from './common/filters/foreign-key.filter';
import { shouldSynchronize } from './database/synchronize';
@Module({
  imports: [
    EventEmitterModule.forRoot(),
    ConfigModule.forRoot({
      isGlobal: true,
      // ENV_FILE permet de lancer l'API sur une autre config (ex. .env.e2e)
      envFilePath: process.env.ENV_FILE ?? '.env',
      validate: validateEnv,
    }),
    ThrottlerModule.forRoot([
      {
        ttl: process.env.NODE_ENV === 'test' ? 0 : 60000,
        limit: process.env.NODE_ENV === 'test' ? 999999 : 100,
      },
    ]),
    TypeOrmModule.forRoot({
      type: 'mysql',
      host: process.env.DB_HOST,
      port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 3306,
      username: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      entities: [__dirname + '/**/*.entity{.ts,.js}'],
      synchronize: shouldSynchronize(process.env),
      namingStrategy: new CustomNamingStrategy(),
      ssl: process.env.DB_SSL_CA_BASE64
        ? {
            ca: Buffer.from(process.env.DB_SSL_CA_BASE64, 'base64'),
            rejectUnauthorized: true,
          }
        : undefined,
      extra: {
        connectionLimit: 20,
        connectTimeout: 60000,
        queueLimit: 0,
        waitForConnections: true,
      },
    }),

    UsersModule,
    AuthModule,
    AccountModule,
    CardSetsModule,
    CardsModule,
    QuestModule,
    AchievementsModule,
    BoostersModule,
    TransactionsModule,
    BundlesModule,
    ImagesModule,
    BannersModule,
    ShopModule,
    DailyRewardModule,
    StarterDecksModule,
    DecksModule,
    ForgeModule,
    FightsModule,
    SandboxModule,
    PuzzlesModule,
    NotificationsModule,
    AdventureModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_FILTER, useClass: ForeignKeyViolationFilter },
  ],
})
export class AppModule {}
