import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { Public } from '../../common/decorators/auth.decorators';
import { DatabaseService } from '../../database/database.service';

@ApiTags('Network')
@Controller('network')
export class NetworkController {
  constructor(
    private readonly configService: ConfigService,
    private readonly db: DatabaseService,
  ) {}

  @Public()
  @Get('verify')
  @ApiOperation({ summary: 'Verify company intranet connectivity and server identity' })
  async verify() {
    const dbReachable = await this.db.healthCheck();
    return {
      status: dbReachable ? 'AUTHORIZED_NETWORK' : 'SERVER_UNREACHABLE',
      serverIdentity: this.configService.get<string>('serverIdentity'),
      databaseReachable: dbReachable,
      timestamp: new Date().toISOString(),
    };
  }

  @Public()
  @Get('health')
  @ApiOperation({ summary: 'Liveness health check' })
  health() {
    return {
      ok: true,
      service: 'workpulse-backend',
      timestamp: new Date().toISOString(),
    };
  }
}
