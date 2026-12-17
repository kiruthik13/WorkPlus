import { Injectable } from '@nestjs/common';
import { PoolClient } from 'pg';
import { DatabaseService } from '../../database/database.service';
import { AuthenticatedActor } from '../../common/types/domain.types';

export interface CreateNotificationInput {
  organizationId: string;
  recipientId: string;
  actorId?: string;
  category: string;
  priority?: 'normal' | 'high' | 'critical';
  title: string;
  message: string;
  relatedTaskId?: string;
  relatedTeamId?: string;
  relatedProjectId?: string;
}

@Injectable()
export class NotificationsService {
  constructor(private readonly db: DatabaseService) {}

  async listForActor(actor: AuthenticatedActor) {
    return this.db.withActorTransaction(actor, async (client) => {
      const res = await client.query(
        `SELECT id, recipient_id, actor_id, category, priority, title, message,
                is_read, related_task_id, related_team_id, related_project_id, created_at
         FROM notifications
         WHERE organization_id = $1 AND recipient_id = $2
         ORDER BY created_at DESC
         LIMIT 100`,
        [actor.organizationId, actor.profileId],
      );
      return res.rows;
    });
  }

  async markRead(actor: AuthenticatedActor, notificationId: string) {
    return this.db.withActorTransaction(actor, async (client) => {
      const res = await client.query(
        `UPDATE notifications
         SET is_read = true
         WHERE id = $1 AND organization_id = $2 AND recipient_id = $3
         RETURNING id, is_read`,
        [notificationId, actor.organizationId, actor.profileId],
      );
      return { updated: (res.rowCount ?? 0) > 0 };
    });
  }

  async markAllRead(actor: AuthenticatedActor) {
    return this.db.withActorTransaction(actor, async (client) => {
      const res = await client.query(
        `UPDATE notifications
         SET is_read = true
         WHERE organization_id = $1 AND recipient_id = $2 AND is_read = false`,
        [actor.organizationId, actor.profileId],
      );
      return { updatedCount: res.rowCount ?? 0 };
    });
  }

  async createInTransaction(
    client: PoolClient,
    input: CreateNotificationInput,
  ): Promise<void> {
    await client.query(
      `INSERT INTO notifications (
         organization_id, recipient_id, actor_id, category, priority,
         title, message, related_task_id, related_team_id, related_project_id
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        input.organizationId,
        input.recipientId,
        input.actorId ?? null,
        input.category,
        input.priority ?? 'normal',
        input.title,
        input.message,
        input.relatedTaskId ?? null,
        input.relatedTeamId ?? null,
        input.relatedProjectId ?? null,
      ],
    );
  }
}
