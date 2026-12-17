import fs from 'node:fs';
import path from 'node:path';
import { Injectable, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { AuthenticatedActor } from '../common/types/domain.types';

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);
  private readonly pool: Pool;

  constructor(private readonly configService: ConfigService) {
    const connectionString = this.configService.get<string>('databaseUrl');
    const ssl = this.configService.get<boolean>('databaseSsl');
    const rejectUnauthorized =
      this.configService.get<boolean>('databaseSslRejectUnauthorized') ?? true;
    const caPath = this.configService.get<string>('databaseSslCaPath');
    const ca =
      caPath && fs.existsSync(path.resolve(caPath))
        ? fs.readFileSync(path.resolve(caPath), 'utf8')
        : undefined;

    this.pool = new Pool({
      connectionString,
      ssl: ssl ? { rejectUnauthorized, ...(ca ? { ca } : {}) } : false,
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });

    this.pool.on('error', (err) => {
      this.logger.error('Unexpected PostgreSQL pool error', err.stack);
    });
  }

  async query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params: unknown[] = [],
  ): Promise<QueryResult<T>> {
    return this.pool.query<T>(text, params);
  }

  async withActorTransaction<T>(
    actor: AuthenticatedActor,
    fn: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SET LOCAL ROLE workpulse_app');
      await client.query(
        `SELECT
          set_config('app.current_org_id', $1, true),
          set_config('app.current_profile_id', $2, true),
          set_config('app.current_role', $3, true)`,
        [actor.organizationId, actor.profileId, actor.role],
      );
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async healthCheck(): Promise<boolean> {
    try {
      await this.pool.query('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
