import { createHash } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PoolClient } from 'pg';
import { DatabaseService } from '../../database/database.service';
import { AuthenticatedActor, ROLE_RANK, TaskStatus } from '../../common/types/domain.types';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  AddCommentDto,
  AddWorkLogDto,
  CreateTaskDto,
  ReassignTaskDto,
  TransitionTaskDto,
  UpdateTaskDto,
} from './dto/task.dto';
import { validateTaskTransition } from './task-lifecycle.engine';

export interface TaskRow {
  id: string;
  organization_id: string;
  task_code: string;
  project_id: string;
  team_id: string | null;
  parent_task_id: string | null;
  title: string;
  description: string;
  category: string;
  visibility: string;
  created_by: string;
  owner_id: string;
  assignee_id: string;
  status: TaskStatus;
  priority: string;
  estimated_minutes: number | null;
  actual_minutes: number;
  progress_percent: number;
  progress_reassessment_required: boolean;
  start_date: string;
  due_date: string;
  original_due_date: string;
  requires_review: boolean;
  version: number;
  is_archived: boolean;
  completed_at?: string | null;
}

@Injectable()
export class TasksService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(actor: AuthenticatedActor, page?: { limit: number; after?: string; known?: string }) {
    return this.db.withActorTransaction(actor, async (client) => {
      const res = await client.query(
        `WITH visible AS MATERIALIZED (
          SELECT * FROM tasks
          WHERE organization_id = $1 AND is_archived = false
          ${page ? 'AND id > $2::uuid ORDER BY id LIMIT $3' : ''}
        )
        SELECT t.*,
                COALESCE(ARRAY(SELECT tc.employee_id FROM task_collaborators tc WHERE tc.task_id = t.id ORDER BY tc.employee_id), '{}') AS collaborator_ids,
                COALESCE(ARRAY(SELECT td.depends_on_task_id FROM task_dependencies td WHERE td.task_id = t.id ORDER BY td.depends_on_task_id), '{}') AS dependency_ids,
                COALESCE(ARRAY(SELECT tt.tag FROM task_tags tt WHERE tt.task_id = t.id ORDER BY tt.tag), '{}') AS tags,
                COALESCE(
                  (SELECT json_agg(json_build_object(
                    'id', ta.id, 'file_name', ta.file_name, 'size_bytes', ta.size_bytes,
                    'attachment_type', ta.attachment_type, 'description', ta.description,
                    'uploaded_by', ta.uploaded_by, 'created_at', ta.created_at
                  ) ORDER BY ta.created_at, ta.id)
                  FROM task_attachments ta WHERE ta.task_id = t.id),
                  '[]'::json
                ) AS attachments
         FROM visible t
         ORDER BY ${page ? 't.id' : 't.due_date ASC, t.created_at DESC, t.id'}`,
        page
          ? [actor.organizationId, page.after ?? '00000000-0000-0000-0000-000000000000', page.limit + 1]
          : [actor.organizationId],
      );
      if (!page) return res.rows;
      const items = res.rows.slice(0, page.limit);
      const next = res.rows.length > page.limit ? items[items.length - 1].id : null;
      // Include all projected relationships so attachment-only changes invalidate the page.
      const fingerprint = createHash('sha256').update(JSON.stringify(items)).digest('hex');
      return { next, fingerprint, items: fingerprint === page.known ? null : items };
    });
  }

  async getById(actor: AuthenticatedActor, taskId: string) {
    return this.db.withActorTransaction(actor, async (client) => {
      const result = await client.query(
        `SELECT t.*,
          COALESCE((SELECT json_agg(entry) FROM (SELECT id, title, completed, sort_order FROM task_checklists WHERE task_id = t.id ORDER BY sort_order, id) entry), '[]'::json) AS "checklist",
          COALESCE((SELECT json_agg(entry) FROM (SELECT id, author_id, body, mentions, created_at FROM task_comments WHERE task_id = t.id ORDER BY created_at, id) entry), '[]'::json) AS "comments",
          COALESCE((SELECT json_agg(entry) FROM (SELECT id, employee_id, logged_minutes, note, logged_at FROM work_logs WHERE task_id = t.id ORDER BY logged_at DESC, id) entry), '[]'::json) AS "workLogs",
          COALESCE((SELECT json_agg(entry) FROM (SELECT id, reviewer_id, decision, feedback, submitted_at, reviewed_at FROM task_reviews WHERE task_id = t.id ORDER BY reviewed_at DESC, id) entry), '[]'::json) AS "reviewHistory",
          COALESCE((SELECT json_agg(entry) FROM (SELECT id, actor_id, from_status, to_status, reason, detail, created_at FROM task_status_history WHERE task_id = t.id ORDER BY created_at DESC, id) entry), '[]'::json) AS "activityHistory",
          COALESCE((SELECT json_agg(entry) FROM (SELECT id, file_name, size_bytes, attachment_type, description, uploaded_by, created_at FROM task_attachments WHERE task_id = t.id ORDER BY created_at, id) entry), '[]'::json) AS "attachments"
         FROM tasks t WHERE t.id = $1 AND t.organization_id = $2`,
        [taskId, actor.organizationId],
      );
      if (!result.rows.length) throw new NotFoundException('Task not found or not accessible.');
      return result.rows[0];
    });
  }

  async create(
    actor: AuthenticatedActor,
    dto: CreateTaskDto,
    idempotencyKey?: string,
  ) {
    if (new Date(dto.dueDate) < new Date(dto.startDate)) {
      throw new BadRequestException('dueDate cannot be earlier than startDate.');
    }

    return this.db.withActorTransaction(actor, async (client) => {
      if (idempotencyKey) {
        const cached = await client.query<{ response_body: unknown }>(
          `SELECT response_body FROM idempotency_keys
           WHERE actor_id = $1 AND endpoint = 'POST /tasks' AND idempotency_key = $2`,
          [actor.profileId, idempotencyKey],
        );
        if ((cached.rowCount ?? 0) > 0) {
          return cached.rows[0].response_body;
        }
      }

      // Verify assignee eligibility and resolve team from either team_memberships or teams.lead_id
      const assigneeRes = await client.query<{
        id: string;
        role: string;
        is_active: boolean;
        team_id: string | null;
      }>(
        `SELECT p.id, p.role, p.is_active,
                COALESCE(
                  (SELECT tm.team_id FROM team_memberships tm WHERE tm.employee_id = p.id AND tm.left_at IS NULL LIMIT 1),
                  (SELECT t.id FROM teams t WHERE t.lead_id = p.id AND t.organization_id = p.organization_id LIMIT 1)
                ) AS team_id
         FROM profiles p
         WHERE p.id = $1 AND p.organization_id = $2`,
        [dto.assigneeId, actor.organizationId],
      );
      const assignee = assigneeRes.rows[0];
      if (!assignee || !assignee.is_active) {
        throw new BadRequestException('Assignee must be an active employee.');
      }

      if (
        actor.role === 'member' &&
        dto.assigneeId !== actor.profileId
      ) {
        throw new ForbiddenException('Members can only create tasks assigned to themselves.');
      }

      const codeRes = await client.query<{ next_task_code: string }>(
        `SELECT next_task_code($1) AS next_task_code`,
        [actor.organizationId],
      );
      const taskCode = codeRes.rows[0].next_task_code;
      const effectiveTeamId = dto.teamId ?? assignee.team_id ?? actor.teamId ?? null;
      const ownerId = dto.ownerId ?? actor.profileId;

      const insertRes = await client.query<TaskRow>(
        `INSERT INTO tasks (
           organization_id, task_code, project_id, team_id, parent_task_id,
           title, description, acceptance_criteria, category, visibility,
           created_by, owner_id, assignee_id, status, priority,
           estimated_minutes, start_date, due_date, original_due_date,
           requires_review, is_recurring, recurrence_rule
         ) VALUES (
           $1, $2, $3, $4, $5,
           $6, $7, $8, $9::task_category, $10::task_visibility,
           $11, $12, $13, 'todo', $14::task_priority,
           $15, $16::date, $17::date, $17::date,
           $18, $19, $20
         ) RETURNING *`,
        [
          actor.organizationId,
          taskCode,
          dto.projectId,
          effectiveTeamId,
          dto.parentTaskId ?? null,
          dto.title.trim(),
          dto.description?.trim() ?? '',
          dto.acceptanceCriteria ?? [],
          dto.category,
          dto.visibility ?? 'team',
          actor.profileId,
          ownerId,
          dto.assigneeId,
          dto.priority,
          dto.estimatedMinutes ?? null,
          dto.startDate,
          dto.dueDate,
          dto.requiresReview ?? true,
          dto.isRecurring ?? false,
          dto.recurrenceRule ?? null,
        ],
      );
      const task = insertRes.rows[0];

      if (dto.checklistTitles?.length) {
        for (let i = 0; i < dto.checklistTitles.length; i++) {
          await client.query(
            `INSERT INTO task_checklists (task_id, title, sort_order) VALUES ($1, $2, $3)`,
            [task.id, dto.checklistTitles[i], i],
          );
        }
      }

      if (dto.dependencyIds?.length) {
        for (const depId of dto.dependencyIds) {
          await client.query(
            `INSERT INTO task_dependencies (task_id, depends_on_task_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [task.id, depId],
          );
        }
      }

      await client.query(
        `INSERT INTO task_status_history (organization_id, task_id, actor_id, from_status, to_status, detail)
         VALUES ($1, $2, $3, NULL, 'todo', 'Task created')`,
        [actor.organizationId, task.id, actor.profileId],
      );

      if (dto.assigneeId !== actor.profileId) {
        await this.notifications.createInTransaction(client, {
          organizationId: actor.organizationId,
          recipientId: dto.assigneeId,
          actorId: actor.profileId,
          category: 'assignment',
          title: `New Task Assigned: ${task.task_code}`,
          message: task.title,
          relatedTaskId: task.id,
          relatedProjectId: task.project_id,
        });
      }

      await this.audit.record(client, {
        organizationId: actor.organizationId,
        actorId: actor.profileId,
        action: 'TASK_CREATED',
        entityType: 'task',
        entityId: task.id,
        metadata: { taskCode: task.task_code, assigneeId: task.assignee_id },
      });

      if (idempotencyKey) {
        await client.query(
          `INSERT INTO idempotency_keys (organization_id, actor_id, idempotency_key, endpoint, response_status, response_body)
           VALUES ($1, $2, $3, 'POST /tasks', 201, $4::jsonb)
           ON CONFLICT DO NOTHING`,
          [actor.organizationId, actor.profileId, idempotencyKey, JSON.stringify(task)],
        );
      }

      return task;
    });
  }

  async transition(
    actor: AuthenticatedActor,
    taskId: string,
    dto: TransitionTaskDto,
  ) {
    return this.db.withActorTransaction(actor, async (client) => {
      const taskRes = await client.query<TaskRow>(
        `SELECT * FROM tasks WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
        [taskId, actor.organizationId],
      );
      const task = taskRes.rows[0];
      if (!task) {
        throw new NotFoundException('Task not found.');
      }
      if (task.version !== dto.version) {
        throw new ConflictException(
          'Task was modified by another request. Refresh and retry.',
        );
      }

      const [subtasksRes, depsRes, checklistRes] = await Promise.all([
        client.query<{ count: string }>(
          `SELECT COUNT(*)::text AS count FROM tasks
           WHERE parent_task_id = $1 AND status NOT IN ('completed', 'cancelled')`,
          [taskId],
        ),
        client.query<{ count: string }>(
          `SELECT COUNT(*)::text AS count FROM task_dependencies td
           JOIN tasks dep ON dep.id = td.depends_on_task_id
           WHERE td.task_id = $1 AND dep.status <> 'completed'`,
          [taskId],
        ),
        client.query<{ total: string; done: string }>(
          `SELECT COUNT(*)::text AS total,
                  COUNT(*) FILTER (WHERE completed = true)::text AS done
           FROM task_checklists WHERE task_id = $1`,
          [taskId],
        ),
      ]);

      const validation = validateTaskTransition({
        fromStatus: task.status,
        toStatus: dto.toStatus,
        requiresReview: task.requires_review,
        assigneeId: task.assignee_id,
        ownerId: task.owner_id,
        actor,
        reason: dto.reason,
        reviewFeedback: dto.reviewFeedback,
        hasIncompleteSubtasks: Number(subtasksRes.rows[0].count) > 0,
        hasIncompleteDependencies: Number(depsRes.rows[0].count) > 0,
        revisedProgressPercent: dto.revisedProgressPercent,
        checklistTotal: Number(checklistRes.rows[0].total),
        checklistDone: Number(checklistRes.rows[0].done),
      });

      const nextProgress =
        validation.progressPercent !== undefined
          ? validation.progressPercent
          : task.progress_percent;

      const updated = await client.query<TaskRow>(
        `UPDATE tasks
         SET status = $1::task_status,
             progress_percent = $2,
             progress_reassessment_required = $3,
             blocker_reason = CASE WHEN $1 = 'blocked' THEN $4 ELSE NULL END,
             reopened_reason = CASE WHEN $5 = 'completed' AND $1 = 'in_progress' THEN $4 ELSE reopened_reason END,
             submitted_for_review_at = CASE WHEN $1 = 'in_review' THEN now() ELSE submitted_for_review_at END,
             completed_at = CASE WHEN $1 = 'completed' THEN now() ELSE NULL END,
             version = version + 1
         WHERE id = $6
         RETURNING *`,
        [
          dto.toStatus,
          nextProgress,
          validation.progressReassessmentRequired,
          dto.reason ?? null,
          task.status,
          taskId,
        ],
      );

      await client.query(
        `INSERT INTO task_status_history (organization_id, task_id, actor_id, from_status, to_status, reason, detail)
         VALUES ($1, $2, $3, $4::task_status, $5::task_status, $6, $7)`,
        [
          actor.organizationId,
          taskId,
          actor.profileId,
          task.status,
          dto.toStatus,
          dto.reason ?? null,
          dto.reviewFeedback ?? `Transitioned to ${dto.toStatus}`,
        ],
      );

      if (dto.toStatus === 'in_review') {
        const reviewerId = await this.resolveAuthorizedReviewerInTx(client, task);
        if (reviewerId) {
          await this.notifications.createInTransaction(client, {
            organizationId: actor.organizationId,
            recipientId: reviewerId,
            actorId: actor.profileId,
            category: 'review_request',
            priority: 'high',
            title: `Review Requested: ${task.task_code}`,
            message: `${task.title} is ready for review.`,
            relatedTaskId: task.id,
          });
        }
      }

      if (task.status === 'in_review' && (dto.toStatus === 'completed' || dto.toStatus === 'rework_required')) {
        await client.query(
          `INSERT INTO task_reviews (organization_id, task_id, reviewer_id, decision, feedback, submitted_at)
           VALUES ($1, $2, $3, $4::review_decision, $5, COALESCE($6, now()))`,
          [
            actor.organizationId,
            taskId,
            actor.profileId,
            dto.toStatus === 'completed' ? 'approved' : 'rework_required',
            dto.reviewFeedback ?? 'Approved',
            updated.rows[0].completed_at,
          ],
        );
      }

      if (dto.toStatus === 'in_review' || dto.toStatus === 'completed') {
        const stoppedSessions = await client.query<{
          id: string;
          employee_id: string;
          accumulated_seconds: number;
        }>(
          `UPDATE work_sessions
           SET status = 'stopped',
               ended_at = now(),
               accumulated_seconds = accumulated_seconds + CASE
                 WHEN status = 'active' THEN GREATEST(0, EXTRACT(EPOCH FROM (now() - started_at))::integer)
                 ELSE 0
               END
           WHERE organization_id = $1
             AND task_id = $2
             AND employee_id = $3
             AND status IN ('active', 'paused')
           RETURNING id, employee_id, accumulated_seconds`,
          [actor.organizationId, taskId, actor.profileId],
        );

        let autoLoggedMinutes = 0;
        for (const sess of stoppedSessions.rows) {
          const minutes = Math.max(1, Math.round(Number(sess.accumulated_seconds ?? 0) / 60));
          autoLoggedMinutes += minutes;
          await client.query(
            `INSERT INTO work_logs (organization_id, task_id, employee_id, logged_minutes, note)
             VALUES ($1, $2, $3, $4, $5)`,
            [
              actor.organizationId,
              taskId,
              sess.employee_id,
              minutes,
              dto.toStatus === 'in_review'
                ? 'Auto-logged on review submission'
                : 'Auto-logged on task completion',
            ],
          );
        }
        if (autoLoggedMinutes > 0) {
          const minutesUpdated = await client.query<{ actual_minutes: number }>(
            `UPDATE tasks SET actual_minutes = actual_minutes + $1 WHERE id = $2 RETURNING actual_minutes`,
            [autoLoggedMinutes, taskId],
          );
          if (minutesUpdated.rows[0]) {
            updated.rows[0].actual_minutes = minutesUpdated.rows[0].actual_minutes;
          }
        }
      }

      await this.audit.record(client, {
        organizationId: actor.organizationId,
        actorId: actor.profileId,
        action: 'TASK_STATUS_CHANGED',
        entityType: 'task',
        entityId: taskId,
        metadata: { from: task.status, to: dto.toStatus, reason: dto.reason },
      });

      if (task.parent_task_id) {
        await client.query(
          `UPDATE tasks
           SET progress_percent = COALESCE(
             (SELECT ROUND(AVG(c.progress_percent))::integer
              FROM tasks c
              WHERE c.parent_task_id = $1
                AND c.organization_id = $2
                AND c.is_archived = false),
             progress_percent
           )
           WHERE id = $1 AND organization_id = $2`,
          [task.parent_task_id, actor.organizationId],
        );
      }

      return updated.rows[0];
    });
  }

  async reassign(
    actor: AuthenticatedActor,
    taskId: string,
    dto: ReassignTaskDto,
  ) {
    if (ROLE_RANK[actor.role] < ROLE_RANK.team_lead) {
      throw new ForbiddenException('Only Team Leads, Managers, or CTO can reassign tasks.');
    }

    return this.db.withActorTransaction(actor, async (client) => {
      const taskRes = await client.query<TaskRow>(
        `SELECT * FROM tasks WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
        [taskId, actor.organizationId],
      );
      const task = taskRes.rows[0];
      if (!task) throw new NotFoundException('Task not found.');
      if (task.version !== dto.version) {
        throw new ConflictException('Task version conflict.');
      }

      const empRes = await client.query<{ id: string; is_active: boolean }>(
        `SELECT id, is_active FROM profiles WHERE id = $1 AND organization_id = $2`,
        [dto.assigneeId, actor.organizationId],
      );
      if (!empRes.rows[0] || !empRes.rows[0].is_active) {
        throw new BadRequestException('Target assignee is inactive or does not exist.');
      }

      const updated = await client.query<TaskRow>(
        `UPDATE tasks SET assignee_id = $1, version = version + 1 WHERE id = $2 RETURNING *`,
        [dto.assigneeId, taskId],
      );

      await client.query(
        `INSERT INTO task_assignment_history (organization_id, task_id, actor_id, from_assignee_id, to_assignee_id, reason)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          actor.organizationId,
          taskId,
          actor.profileId,
          task.assignee_id,
          dto.assigneeId,
          dto.reason ?? null,
        ],
      );

      await this.notifications.createInTransaction(client, {
        organizationId: actor.organizationId,
        recipientId: dto.assigneeId,
        actorId: actor.profileId,
        category: 'reassignment',
        title: `Task Reassigned: ${task.task_code}`,
        message: task.title,
        relatedTaskId: task.id,
      });

      return updated.rows[0];
    });
  }

  async updateTask(
    actor: AuthenticatedActor,
    taskId: string,
    dto: UpdateTaskDto,
  ) {
    return this.db.withActorTransaction(actor, async (client) => {
      const existing = await client.query<TaskRow>(
        `SELECT tasks.*, due_date::text AS due_date FROM tasks WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
        [taskId, actor.organizationId],
      );
      const task = existing.rows[0];
      if (!task) throw new NotFoundException('Task not found.');

      if (dto.version !== undefined && task.version !== dto.version) {
        // A response may have been lost after commit. Acknowledge only the exact
        // requested state at the immediately following version, without a second write.
        const expected = [
          [dto.title?.trim(), task.title],
          [dto.description?.trim(), task.description],
          [dto.priority, task.priority],
          [dto.dueDate, task.due_date],
          [dto.estimatedMinutes, task.estimated_minutes],
          [dto.progressPercent, task.progress_percent],
          [dto.visibility, task.visibility],
          [dto.isArchived, task.is_archived],
        ].filter(([value]) => value != null);
        if (task.version === dto.version + 1 && expected.length && expected.every(([value, actual]) => value === actual)) {
          return task;
        }
        throw new ConflictException('This task changed. Refresh and review your edits before saving.');
      }
      const updated = await client.query<TaskRow>(
        `UPDATE tasks
         SET title = COALESCE($1, title),
             description = COALESCE($2, description),
             priority = COALESCE($3::task_priority, priority),
             due_date = COALESCE($4::date, due_date),
             estimated_minutes = COALESCE($5, estimated_minutes),
             progress_percent = COALESCE($6, progress_percent),
             progress_reassessment_required = CASE WHEN $6 IS NOT NULL THEN false ELSE progress_reassessment_required END,
             visibility = COALESCE($7::task_visibility, visibility),
             is_archived = COALESCE($8, is_archived),
             version = version + 1
         WHERE id = $9
         RETURNING *`,
        [
          dto.title?.trim() ?? null,
          dto.description?.trim() ?? null,
          dto.priority ?? null,
          dto.dueDate ?? null,
          dto.estimatedMinutes ?? null,
          dto.progressPercent ?? null,
          dto.visibility ?? null,
          dto.isArchived ?? null,
          taskId,
        ],
      );
      await this.audit.record(client, {
        organizationId: actor.organizationId,
        actorId: actor.profileId,
        action: 'TASK_UPDATED',
        entityType: 'task',
        entityId: taskId,
      });
      return updated.rows[0];
    });
  }

  async addComment(actor: AuthenticatedActor, taskId: string, dto: AddCommentDto) {
    return this.db.withActorTransaction(actor, async (client) => {
      const res = await client.query(
        `INSERT INTO task_comments (organization_id, task_id, author_id, body)
         VALUES ($1, $2, $3, $4)
         RETURNING id, author_id, body, created_at`,
        [actor.organizationId, taskId, actor.profileId, dto.body.trim()],
      );
      return res.rows[0];
    });
  }

  async addWorkLog(actor: AuthenticatedActor, taskId: string, dto: AddWorkLogDto) {
    return this.db.withActorTransaction(actor, async (client) => {
      const logRes = await client.query(
        `INSERT INTO work_logs (organization_id, task_id, employee_id, logged_minutes, note)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, employee_id, logged_minutes, note, logged_at`,
        [
          actor.organizationId,
          taskId,
          actor.profileId,
          dto.loggedMinutes,
          dto.note?.trim() ?? '',
        ],
      );
      await client.query(
        `UPDATE tasks SET actual_minutes = actual_minutes + $1 WHERE id = $2`,
        [dto.loggedMinutes, taskId],
      );
      return logRes.rows[0];
    });
  }

  private async resolveAuthorizedReviewerInTx(
    client: PoolClient,
    task: TaskRow,
  ): Promise<string | null> {
    const candidates: string[] = [];
    if (task.owner_id && task.owner_id !== task.assignee_id) {
      candidates.push(task.owner_id);
    }
    if (task.team_id) {
      const teamRes = await client.query<{ lead_id: string; manager_id: string }>(
        `SELECT lead_id, manager_id FROM teams WHERE id = $1`,
        [task.team_id],
      );
      if (teamRes.rows[0]) {
        candidates.push(teamRes.rows[0].lead_id, teamRes.rows[0].manager_id);
      }
    }
    const assigneeRes = await client.query<{ manager_id: string | null }>(
      `SELECT manager_id FROM profiles WHERE id = $1`,
      [task.assignee_id],
    );
    if (assigneeRes.rows[0]?.manager_id) {
      candidates.push(assigneeRes.rows[0].manager_id);
    }

    for (const candidateId of candidates) {
      if (!candidateId || candidateId === task.assignee_id) continue;
      const check = await client.query<{ id: string; role: string; is_active: boolean }>(
        `SELECT id, role, is_active FROM profiles WHERE id = $1 AND organization_id = $2`,
        [candidateId, task.organization_id],
      );
      const row = check.rows[0];
      if (row && row.is_active && ROLE_RANK[row.role as keyof typeof ROLE_RANK] >= ROLE_RANK.team_lead) {
        return row.id;
      }
    }
    return null;
  }
}
