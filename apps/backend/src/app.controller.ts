import { Controller, Get, Header } from '@nestjs/common';
import type { VersionResponse } from '@pipou/shared';
import { AppService } from './app.service';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  /** Le front compare ce commit pour proposer de se mettre à jour. */
  @Get('version')
  @Header('Cache-Control', 'no-store')
  version(): VersionResponse {
    // Variable fournie par Render à chaque déploiement
    return { sha: process.env.RENDER_GIT_COMMIT || 'dev' };
  }

  @Get('health')
  async health() {
    await this.dataSource.query('SELECT 1');
    return { status: 'ok', db: 'connected' };
  }
}
