import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database/database.service';
import { AuthService } from '../src/modules/auth/auth.service';
import { AuthenticatedActor } from '../src/common/types/domain.types';

const ORG_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ORG_ID = '99999999-9999-4999-8999-999999999999';

const ctoActor: AuthenticatedActor = {
  profileId: '20000000-0000-4000-8000-000000000001',
  authUserId: 'auth-cto',
  organizationId: ORG_ID,
  email: 'elena.vance@workpulse.io',
  name: 'Elena Vance',
  role: 'cto',
  teamId: null,
  managedTeamIds: [],
  managerId: null,
  isActive: true,
};

const manager1Actor: AuthenticatedActor = {
  profileId: '20000000-0000-4000-8000-000000000002',
  authUserId: 'auth-mgr1',
  organizationId: ORG_ID,
  email: 'marcus.chen@workpulse.io',
  name: 'Marcus Chen',
  role: 'manager',
  teamId: null,
  managedTeamIds: [
    '30000000-0000-4000-8000-000000000001',
    '30000000-0000-4000-8000-000000000002',
  ],
  managerId: ctoActor.profileId,
  isActive: true,
};

const backendMemberActor: AuthenticatedActor = {
  profileId: '20000000-0000-4000-8000-000000000101',
  authUserId: 'auth-member1',
  organizationId: ORG_ID,
  email: 'rohan.verma@workpulse.io',
  name: 'Rohan Verma',
  role: 'member',
  teamId: '30000000-0000-4000-8000-000000000001',
  managedTeamIds: [],
  managerId: '20000000-0000-4000-8000-000000000011',
  isActive: true,
};

const lead1Actor: AuthenticatedActor = {
  profileId: '20000000-0000-4000-8000-000000000011',
  authUserId: 'auth-lead1',
  organizationId: ORG_ID,
  email: 'arjun.mehta@workpulse.io',
  name: 'Arjun Mehta',
  role: 'team_lead',
  teamId: '30000000-0000-4000-8000-000000000001',
  managedTeamIds: ['30000000-0000-4000-8000-000000000001'],
  managerId: manager1Actor.profileId,
  isActive: true,
};

const frontendMemberActor: AuthenticatedActor = {
  profileId: '20000000-0000-4000-8000-000000000103',
  authUserId: 'auth-member-fe',
  organizationId: ORG_ID,
  email: 'chloe.martin@workpulse.io',
  name: 'Chloe Martin',
  role: 'member',
  teamId: '30000000-0000-4000-8000-000000000002',
  managedTeamIds: [],
  managerId: '20000000-0000-4000-8000-000000000012',
  isActive: true,
};

const describeIfDb = process.env.DATABASE_URL ? describe : describe.skip;

describeIfDb('WorkPulse Real Supabase PostgreSQL & RLS Integration', () => {
  let app: INestApplication;
  let db: DatabaseService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      // Keep DatabaseService REAL against Supabase PostgreSQL; only map bearer tokens to seeded actors if Supabase Auth keys are not yet configured
      .overrideProvider(AuthService)
      .useValue({
        verifyAccessToken: async (token: string) => {
          if (token === 'real-db-cto') return ctoActor;
          if (token === 'real-db-mgr1') return manager1Actor;
          if (token === 'real-db-lead1') return lead1Actor;
          if (token === 'real-db-member') return backendMemberActor;
          if (token === 'real-db-member-fe') return frontendMemberActor;
          throw new Error('Unauthorized');
        },
      })
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    db = app.get(DatabaseService);
  }, 30000);

  afterAll(async () => {
    if (app) await app.close();
  });

  it('connects to live Supabase PostgreSQL and passes /api/v1/network/verify', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/network/verify')
      .expect(200);
    expect(res.body.status).toBe('AUTHORIZED_NETWORK');
    expect(res.body.databaseReachable).toBe(true);
  });

  it('executes actor transactions as least-privileged workpulse_app without BYPASSRLS or auth.users access', async () => {
    const roleCheck = await db.withActorTransaction(backendMemberActor, async (client) => {
      const r = await client.query<{ current_user: string }>('SELECT current_user');
      return r.rows[0].current_user;
    });
    expect(roleCheck).toBe('workpulse_app');

    await expect(
      db.withActorTransaction(backendMemberActor, async (client) => {
        await client.query('SELECT id FROM auth.users LIMIT 1');
      }),
    ).rejects.toThrow();
  });

  it('fails closed when actor context is missing or belongs to another organization', async () => {
    const emptyCtxRows = await db.withActorTransaction(
      { ...backendMemberActor, organizationId: OTHER_ORG_ID },
      async (client) => {
        const res = await client.query('SELECT id FROM tasks');
        return res.rowCount;
      },
    );
    expect(emptyCtxRows).toBe(0);
  });

  it('enforces team isolation via RLS: member only sees own team, CTO sees all 6 teams', async () => {
    const ctoTeams = await request(app.getHttpServer())
      .get('/api/v1/teams')
      .set('Authorization', 'Bearer real-db-cto')
      .expect(200);
    expect(ctoTeams.body.length).toBeGreaterThanOrEqual(6);

    const memberTeams = await request(app.getHttpServer())
      .get('/api/v1/teams')
      .set('Authorization', 'Bearer real-db-member')
      .expect(200);
    expect(memberTeams.body.length).toBe(1);
    expect(memberTeams.body[0].id).toBe('30000000-0000-4000-8000-000000000001');
  });

  it('blocks Manager 1 from adding members to an unrelated Manager team', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/teams/30000000-0000-4000-8000-000000000003/members')
      .set('Authorization', 'Bearer real-db-mgr1')
      .send({ employeeIds: ['20000000-0000-4000-8000-000000000104'] })
      .expect(403);
  });

  it('generates strictly unique task codes under concurrent requests', async () => {
    const codes = await Promise.all(
      Array.from({ length: 5 }).map(() =>
        db.withActorTransaction(ctoActor, async (client) => {
          const r = await client.query<{ code: string }>(
            'SELECT next_task_code($1) AS code',
            [ORG_ID],
          );
          return r.rows[0].code;
        }),
      ),
    );
    expect(new Set(codes).size).toBe(5);
  });

  it('prevents circular reporting hierarchy via PostgreSQL trigger', async () => {
    await expect(
      db.withActorTransaction(ctoActor, async (client) => {
        await client.query(
          'UPDATE profiles SET manager_id = $1 WHERE id = $2',
          ['20000000-0000-4000-8000-000000000011', ctoActor.profileId],
        );
      }),
    ).rejects.toThrow(/Circular reporting hierarchy/);
  });

  it('creates, transitions, and cleans up a real task with idempotency & optimistic concurrency', async () => {
    const idemKey = `test-idem-${Date.now()}`;
    const createPayload = {
      title: 'Real DB Integration Verification Task',
      description: 'Verifies end-to-end PostgreSQL persistence and lifecycle.',
      projectId: '40000000-0000-4000-8000-000000000001',
      category: 'assigned',
      teamId: '30000000-0000-4000-8000-000000000001',
      assigneeId: backendMemberActor.profileId,
      priority: 'high',
      startDate: '2026-12-14',
      dueDate: '2026-12-28',
      estimatedMinutes: 240,
      requiresReview: true,
    };

    const res1 = await request(app.getHttpServer())
      .post('/api/v1/tasks')
      .set('Authorization', 'Bearer real-db-cto')
      .set('Idempotency-Key', idemKey)
      .send(createPayload)
      .expect(201);

    // Duplicate submission with same Idempotency-Key returns same task ID
    const res2 = await request(app.getHttpServer())
      .post('/api/v1/tasks')
      .set('Authorization', 'Bearer real-db-cto')
      .set('Idempotency-Key', idemKey)
      .send(createPayload)
      .expect(201);

    expect(res2.body.id).toBe(res1.body.id);

    // Member starts task (version 1 -> 2)
    const started = await request(app.getHttpServer())
      .post(`/api/v1/tasks/${res1.body.id}/transition`)
      .set('Authorization', 'Bearer real-db-member')
      .send({ toStatus: 'in_progress', version: 1 })
      .expect(201);
    expect(started.body.status).toBe('in_progress');
    expect(started.body.version).toBe(2);

    // Stale version conflict rejected with 409
    await request(app.getHttpServer())
      .post(`/api/v1/tasks/${res1.body.id}/transition`)
      .set('Authorization', 'Bearer real-db-member')
      .send({ toStatus: 'in_review', version: 1 })
      .expect(409);

    // Clean up synthetic test task
    await db.withActorTransaction(ctoActor, async (client) => {
      await client.query('DELETE FROM tasks WHERE id = $1', [res1.body.id]);
      await client.query('DELETE FROM idempotency_keys WHERE idempotency_key = $1', [idemKey]);
    });
  }, 30000);

  it('maintains connection pool isolation across concurrent alternating roles', async () => {
    const [ctoRes, memberRes] = await Promise.all([
      db.withActorTransaction(ctoActor, async (client) => {
        const r = await client.query('SELECT id FROM teams');
        return r.rowCount ?? 0;
      }),
      db.withActorTransaction(backendMemberActor, async (client) => {
        const r = await client.query('SELECT id FROM teams');
        return r.rowCount ?? 0;
      }),
    ]);

    expect(ctoRes).toBeGreaterThanOrEqual(6);
    expect(memberRes).toBe(1);
  });

  it('executes full multi-user workflow: delegation -> timer -> review/rework -> approval -> Team B isolation -> weekly report', async () => {
    // 1. CTO creates OrderBridge parent task for Manager 1
    const parentTask = await request(app.getHttpServer())
      .post('/api/v1/tasks')
      .set('Authorization', 'Bearer real-db-cto')
      .send({
        title: 'OrderBridge Phase 5 Live DB Verification',
        projectId: '40000000-0000-4000-8000-000000000001',
        category: 'parent',
        teamId: '30000000-0000-4000-8000-000000000001',
        assigneeId: manager1Actor.profileId,
        priority: 'high',
        startDate: '2026-12-14',
        dueDate: '2026-12-30',
        estimatedMinutes: 480,
        requiresReview: true,
      })
      .expect(201);

    // 2. Team Lead delegates subtask to Backend Member
    const childTask = await request(app.getHttpServer())
      .post('/api/v1/tasks')
      .set('Authorization', 'Bearer real-db-lead1')
      .send({
        title: 'Backend RLS Verification Subtask',
        projectId: '40000000-0000-4000-8000-000000000001',
        category: 'subtask',
        teamId: '30000000-0000-4000-8000-000000000001',
        parentTaskId: parentTask.body.id,
        assigneeId: backendMemberActor.profileId,
        priority: 'high',
        startDate: '2026-12-14',
        dueDate: '2026-12-25',
        estimatedMinutes: 120,
        requiresReview: true,
      })
      .expect(201);

    // 3. Team B (Frontend) member cannot view Team A (Backend) subtask
    await request(app.getHttpServer())
      .get(`/api/v1/tasks/${childTask.body.id}`)
      .set('Authorization', 'Bearer real-db-member-fe')
      .expect(404);

    // 4. Member starts task & server-authoritative work timer, then stops timer
    const inProg = await request(app.getHttpServer())
      .post(`/api/v1/tasks/${childTask.body.id}/transition`)
      .set('Authorization', 'Bearer real-db-member')
      .send({ toStatus: 'in_progress', version: 1 })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/work-logs/timer/start')
      .set('Authorization', 'Bearer real-db-member')
      .send({ taskId: childTask.body.id })
      .expect(201);

    const stopRes = await request(app.getHttpServer())
      .post('/api/v1/work-logs/timer/stop')
      .set('Authorization', 'Bearer real-db-member')
      .send({ note: 'Completed integration check' })
      .expect(201);
    expect(stopRes.body.stopped).toBe(true);

    // 5. Member submits for review, cannot self-approve
    const inRev = await request(app.getHttpServer())
      .post(`/api/v1/tasks/${childTask.body.id}/transition`)
      .set('Authorization', 'Bearer real-db-member')
      .send({ toStatus: 'in_review', version: inProg.body.version })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/tasks/${childTask.body.id}/transition`)
      .set('Authorization', 'Bearer real-db-member')
      .send({ toStatus: 'completed', version: inRev.body.version })
      .expect(403);

    // 6. Team Lead requests rework, Member resubmits, Team Lead approves
    const rework = await request(app.getHttpServer())
      .post(`/api/v1/tasks/${childTask.body.id}/transition`)
      .set('Authorization', 'Bearer real-db-lead1')
      .send({
        toStatus: 'rework_required',
        version: inRev.body.version,
        reviewFeedback: 'Add negative test assertion',
      })
      .expect(201);

    const reProg = await request(app.getHttpServer())
      .post(`/api/v1/tasks/${childTask.body.id}/transition`)
      .set('Authorization', 'Bearer real-db-member')
      .send({ toStatus: 'in_progress', version: rework.body.version })
      .expect(201);

    const reRev = await request(app.getHttpServer())
      .post(`/api/v1/tasks/${childTask.body.id}/transition`)
      .set('Authorization', 'Bearer real-db-member')
      .send({ toStatus: 'in_review', version: reProg.body.version })
      .expect(201);

    const approved = await request(app.getHttpServer())
      .post(`/api/v1/tasks/${childTask.body.id}/transition`)
      .set('Authorization', 'Bearer real-db-lead1')
      .send({
        toStatus: 'completed',
        version: reRev.body.version,
        reviewFeedback: 'Approved after rework',
      })
      .expect(201);
    expect(approved.body.status).toBe('completed');
    expect(approved.body.progress_percent).toBe(100);

    // 7. Member generates weekly report
    const report = await request(app.getHttpServer())
      .post('/api/v1/reports/weekly')
      .set('Authorization', 'Bearer real-db-member')
      .send({
        weekLabel: '2026-W50-TEST',
        summaryText: 'Completed OrderBridge RLS verification subtask.',
        status: 'submitted',
      })
      .expect(201);
    expect(report.body.status).toBe('submitted');

    // Cleanup synthetic test records
    await db.withActorTransaction(ctoActor, async (client) => {
      await client.query('DELETE FROM weekly_reports WHERE id = $1', [report.body.id]);
      await client.query('DELETE FROM tasks WHERE id IN ($1, $2)', [
        childTask.body.id,
        parentTask.body.id,
      ]);
    });
  }, 30000);
});
