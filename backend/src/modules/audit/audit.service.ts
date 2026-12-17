import { ForbiddenException, Injectable } from '@nestjs/common';
import { PoolClient } from 'pg';
import { DatabaseService } from '../../database/database.service';
import { AuthenticatedActor } from '../../common/types/domain.types';

export interface AuditEntryInput {
  organizationId: string;
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
}

export interface AuditQueryFilter {
  action?: string;
  entityType?: string;
  actorId?: string;
  limit?: number;
}

@Injectable()
export class AuditService {
  constructor(private readonly db: DatabaseService) {}

  async record(client: PoolClient, entry: AuditEntryInput): Promise<void> {
    await client.query(
      `INSERT INTO audit_logs (organization_id, actor_id, action, entity_type, entity_id, metadata)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
      [
        entry.organizationId,
        entry.actorId,
        entry.action,
        entry.entityType,
        entry.entityId,
        JSON.stringify(entry.metadata ?? {}),
      ],
    );
  }

  async list(actor: AuthenticatedActor, filter: AuditQueryFilter = {}) {
    if (actor.role !== 'cto' && actor.role !== 'manager') {
      throw new ForbiddenException('Only CTO or Managers can access audit logs.');
    }

    const limit = Math.min(200, Math.max(1, filter.limit ?? 50));

    return this.db.withActorTransaction(actor, async (client) => {
      const params: unknown[] = [actor.organizationId];
      const clauses: string[] = ['a.organization_id = $1'];

      if (filter.action) {
        params.push(filter.action);
        clauses.push(`a.action = $${params.length}`);
      }
      if (filter.entityType) {
        params.push(filter.entityType);
        clauses.push(`a.entity_type = $${params.length}`);
      }
      if (filter.actorId) {
        params.push(filter.actorId);
        clauses.push(`a.actor_id = $${params.length}`);
      }

      // Managers only see audit events triggered by themselves or their reporting hierarchy
      if (actor.role === 'manager') {
        params.push(actor.profileId);
        clauses.push(
          `(a.actor_id = $${params.length} OR a.actor_id IN (SELECT id FROM profiles WHERE manager_id = $${params.length}))`,
        );
      }

      params.push(limit);
      const res = await client.query(
        `SELECT a.id, a.actor_id, p.name AS actor_name, a.action, a.entity_type, a.entity_id, a.metadata, a.created_at
         FROM audit_logs a
         LEFT JOIN profiles p ON p.id = a.actor_id
         WHERE ${clauses.join(' AND ')}
         ORDER BY a.created_at DESC
         LIMIT $${params.length}`,
        params,
      );
      return res.rows;
    });
  }
}
