import fs from 'node:fs';
import path from 'node:path';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import express from 'express';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database/database.service';

const envPath = path.resolve(__dirname, '../.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    if (!line || line.startsWith('#')) continue;
    const idx = line.indexOf('=');
    if (idx > 0) {
      const k = line.slice(0, idx).trim();
      const v = line.slice(idx + 1).trim();
      if (!process.env[k] && v) process.env[k] = v;
    }
  }
}

const DEFAULT_CODES: Record<string, string> = {
  'arjunkumar.wp2601@gmail.com': 'WP-001',
  'karthikraj.wp2602@gmail.com': 'WP-002',
  'divyakrishnan.wp2605@gmail.com': 'WP-011',
  'ajaymenon.wp2611@gmail.com': 'WP-101',
  'vigneshbabu.wp2613@gmail.com': 'WP-103',
};

const hasLiveAuth =
  Boolean(process.env.DATABASE_URL) &&
  Boolean(process.env.SUPABASE_URL) &&
  Boolean(process.env.SUPABASE_ANON_KEY) &&
  Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);

const describeIfLive = hasLiveAuth ? describe : describe.skip;

describeIfLive('WorkPulse Unmocked Full-Stack E2E (Real Supabase Auth + TLS PostgreSQL + Streamed Private Storage)', () => {
  let app: INestApplication;
  let db: DatabaseService;

  async function loginAs(email: string) {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password: DEFAULT_CODES[email] })
      .expect(201);
    return res.body as {
      accessToken: string;
      refreshToken: string;
      actor: { profileId: string; role: string; email: string };
    };
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.use(express.json({ limit: '15mb' }));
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

  it('rejects invalid credentials on POST /api/v1/auth/login', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'arjunkumar.wp2601@gmail.com', password: 'WrongPassword123!' })
      .expect(401);
  }, 15000);

  it('authenticates all 4 roles via real Supabase Auth and verifies /auth/me + /auth/refresh', async () => {
    const [cto, mgr, lead, memberA] = await Promise.all([
      loginAs('arjunkumar.wp2601@gmail.com'),
      loginAs('karthikraj.wp2602@gmail.com'),
      loginAs('divyakrishnan.wp2605@gmail.com'),
      loginAs('ajaymenon.wp2611@gmail.com'),
    ]);

    expect(cto.actor.role).toBe('cto');
    expect(mgr.actor.role).toBe('manager');
    expect(lead.actor.role).toBe('team_lead');
    expect(memberA.actor.role).toBe('member');

    const meRes = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${cto.accessToken}`)
      .expect(200);
    expect(meRes.body.email).toBe('arjunkumar.wp2601@gmail.com');

    const refreshRes = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: cto.refreshToken })
      .expect(201);
    expect(refreshRes.body.accessToken).toBeTruthy();
  }, 40000);

  it('blocks authenticated direct PostgREST Data API reads & mutations for all 4 roles', async () => {
    const sessions = await Promise.all([
      loginAs('arjunkumar.wp2601@gmail.com'),
      loginAs('karthikraj.wp2602@gmail.com'),
      loginAs('divyakrishnan.wp2605@gmail.com'),
      loginAs('ajaymenon.wp2611@gmail.com'),
    ]);

    for (const session of sessions) {
      for (const table of ['tasks', 'profiles', 'teams']) {
        const readRes = await fetch(
          `${process.env.SUPABASE_URL}/rest/v1/${table}?select=*`,
          {
            headers: {
              apikey: process.env.SUPABASE_ANON_KEY!,
              Authorization: `Bearer ${session.accessToken}`,
            },
          },
        );
        expect([401, 403]).toContain(readRes.status);
      }

      const writeRes = await fetch(
        `${process.env.SUPABASE_URL}/rest/v1/tasks`,
        {
          method: 'POST',
          headers: {
            apikey: process.env.SUPABASE_ANON_KEY!,
            Authorization: `Bearer ${session.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ title: 'Direct bypass attempt' }),
        },
      );
      expect([401, 403]).toContain(writeRes.status);
    }
  }, 40000);

  it('streams private Storage upload/download/delete through NestJS and rejects unauthorized MIME types & Team B access', async () => {
    const [leadA, memberA, memberB] = await Promise.all([
      loginAs('divyakrishnan.wp2605@gmail.com'),
      loginAs('ajaymenon.wp2611@gmail.com'),
      loginAs('vigneshbabu.wp2613@gmail.com'),
    ]);

    const taskRes = await request(app.getHttpServer())
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${leadA.accessToken}`)
      .send({
        title: 'Backend-Streamed Attachment Isolation Check',
        projectId: '40000000-0000-4000-8000-000000000001',
        category: 'assigned',
        teamId: '30000000-0000-4000-8000-000000000001',
        assigneeId: memberA.actor.profileId,
        visibility: 'team',
        priority: 'medium',
        startDate: '2026-12-14',
        dueDate: '2026-12-26',
        estimatedMinutes: 60,
      })
      .expect(201);

    // Reject unsupported content-type
    await request(app.getHttpServer())
      .post('/api/v1/attachments/upload')
      .set('Authorization', `Bearer ${memberA.accessToken}`)
      .send({
        taskId: taskRes.body.id,
        fileName: 'evil.exe',
        contentType: 'application/x-msdownload',
        contentBase64: Buffer.from('MZ').toString('base64'),
        attachmentType: 'archive',
      })
      .expect(400);

    // Reject invalid PNG magic bytes
    await request(app.getHttpServer())
      .post('/api/v1/attachments/upload')
      .set('Authorization', `Bearer ${memberA.accessToken}`)
      .send({
        taskId: taskRes.body.id,
        fileName: 'spoofed.png',
        contentType: 'image/png',
        contentBase64: Buffer.from('NOT_A_REAL_PNG').toString('base64'),
        attachmentType: 'image',
      })
      .expect(400);

    // Reject oversized (> 10 MB) upload
    const oversized = Buffer.alloc(10 * 1024 * 1024 + 64, 0x89);
    await request(app.getHttpServer())
      .post('/api/v1/attachments/upload')
      .set('Authorization', `Bearer ${memberA.accessToken}`)
      .send({
        taskId: taskRes.body.id,
        fileName: 'huge.png',
        contentType: 'image/png',
        contentBase64: oversized.toString('base64'),
        attachmentType: 'image',
      })
      .expect(400);

    // Upload valid PNG screenshot with description + Idempotency-Key
    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const attIdem = `att-idem-${Date.now()}`;
    const uploaded = await request(app.getHttpServer())
      .post('/api/v1/attachments/upload')
      .set('Authorization', `Bearer ${memberA.accessToken}`)
      .set('Idempotency-Key', attIdem)
      .send({
        taskId: taskRes.body.id,
        fileName: 'ui-bug.png',
        contentType: 'image/png',
        contentBase64: pngHeader.toString('base64'),
        attachmentType: 'image',
        description: 'Mobile header overlap on 360dp',
      })
      .expect(201);
    expect(uploaded.body.description).toBe('Mobile header overlap on 360dp');

    // Duplicate upload with same Idempotency-Key returns same attachment ID
    const dupUpload = await request(app.getHttpServer())
      .post('/api/v1/attachments/upload')
      .set('Authorization', `Bearer ${memberA.accessToken}`)
      .set('Idempotency-Key', attIdem)
      .send({
        taskId: taskRes.body.id,
        fileName: 'ui-bug.png',
        contentType: 'image/png',
        contentBase64: pngHeader.toString('base64'),
        attachmentType: 'image',
        description: 'Mobile header overlap on 360dp',
      })
      .expect(201);
    expect(dupUpload.body.id).toBe(uploaded.body.id);

    // Verify GET /tasks/:id returns attachment & description
    const taskDetail = await request(app.getHttpServer())
      .get(`/api/v1/tasks/${taskRes.body.id}`)
      .set('Authorization', `Bearer ${memberA.accessToken}`)
      .expect(200);
    expect(taskDetail.body.attachments.length).toBe(1);
    expect(taskDetail.body.attachments[0].description).toBe('Mobile header overlap on 360dp');

    // Team A Member downloads streamed image through NestJS
    const dlRes = await request(app.getHttpServer())
      .get(`/api/v1/attachments/${uploaded.body.id}/download`)
      .set('Authorization', `Bearer ${memberA.accessToken}`)
      .expect(200);
    expect(Buffer.compare(dlRes.body as Buffer, pngHeader)).toBe(0);

    // Team B Member cannot download Team A attachment (404 via RLS)
    await request(app.getHttpServer())
      .get(`/api/v1/attachments/${uploaded.body.id}/download`)
      .set('Authorization', `Bearer ${memberB.accessToken}`)
      .expect(404);

    // Delete attachment cleanly
    await request(app.getHttpServer())
      .delete(`/api/v1/attachments/${uploaded.body.id}`)
      .set('Authorization', `Bearer ${memberA.accessToken}`)
      .expect(200);

    // Cleanup synthetic task
    await db.withActorTransaction(
      {
        profileId: leadA.actor.profileId,
        authUserId: 'cleanup',
        organizationId: '11111111-1111-4111-8111-111111111111',
        email: leadA.actor.email,
        name: 'Cleanup',
        role: 'team_lead',
        teamId: '30000000-0000-4000-8000-000000000001',
        managedTeamIds: [],
        managerId: null,
        isActive: true,
      },
      async (client) => {
        await client.query('DELETE FROM tasks WHERE id = $1', [taskRes.body.id]);
      },
    );
  }, 45000);

  it('executes full unmocked 4-role delegation workflow (CTO -> Manager -> Lead -> Member -> Rework -> Approval -> Weekly Report)', async () => {
    const [cto, mgr, lead, memberA] = await Promise.all([
      loginAs('arjunkumar.wp2601@gmail.com'),
      loginAs('karthikraj.wp2602@gmail.com'),
      loginAs('divyakrishnan.wp2605@gmail.com'),
      loginAs('ajaymenon.wp2611@gmail.com'),
    ]);

    // 1. CTO creates OrderBridge parent task assigned to Manager 1
    const parent = await request(app.getHttpServer())
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${cto.accessToken}`)
      .send({
        title: 'Unmocked Phase 4.4 OrderBridge Deliverable',
        projectId: '40000000-0000-4000-8000-000000000001',
        category: 'parent',
        teamId: '30000000-0000-4000-8000-000000000001',
        assigneeId: mgr.actor.profileId,
        priority: 'high',
        startDate: '2026-12-14',
        dueDate: '2026-12-30',
        estimatedMinutes: 480,
        requiresReview: true,
      })
      .expect(201);

    // 2. Manager delegates implementation to Team Lead, Team Lead creates subtask for Member A
    const subtask = await request(app.getHttpServer())
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${lead.accessToken}`)
      .send({
        title: 'Unmocked Subtask Execution & Review',
        projectId: '40000000-0000-4000-8000-000000000001',
        category: 'subtask',
        teamId: '30000000-0000-4000-8000-000000000001',
        parentTaskId: parent.body.id,
        assigneeId: memberA.actor.profileId,
        priority: 'high',
        startDate: '2026-12-14',
        dueDate: '2026-12-26',
        estimatedMinutes: 120,
        requiresReview: true,
      })
      .expect(201);

    // 3. Member A starts task, updates progress via PATCH, starts -> pauses -> resumes -> stops timer, submits for review
    await request(app.getHttpServer())
      .post(`/api/v1/tasks/${subtask.body.id}/transition`)
      .set('Authorization', `Bearer ${memberA.accessToken}`)
      .send({ toStatus: 'in_progress', version: 1 })
      .expect(201);

    const patched = await request(app.getHttpServer())
      .patch(`/api/v1/tasks/${subtask.body.id}`)
      .set('Authorization', `Bearer ${memberA.accessToken}`)
      .send({ progressPercent: 80 })
      .expect(200);
    expect(patched.body.progress_percent).toBe(80);

    await request(app.getHttpServer())
      .post('/api/v1/work-logs/timer/start')
      .set('Authorization', `Bearer ${memberA.accessToken}`)
      .send({ taskId: subtask.body.id })
      .expect(201);

    const paused = await request(app.getHttpServer())
      .post('/api/v1/work-logs/timer/pause')
      .set('Authorization', `Bearer ${memberA.accessToken}`)
      .send({})
      .expect(201);
    expect(paused.body.status).toBe('paused');

    const resumed = await request(app.getHttpServer())
      .post('/api/v1/work-logs/timer/resume')
      .set('Authorization', `Bearer ${memberA.accessToken}`)
      .send({})
      .expect(201);
    expect(resumed.body.status).toBe('active');

    await request(app.getHttpServer())
      .post('/api/v1/work-logs/timer/stop')
      .set('Authorization', `Bearer ${memberA.accessToken}`)
      .send({ note: 'Unmocked timer log' })
      .expect(201);

    const inRev = await request(app.getHttpServer())
      .post(`/api/v1/tasks/${subtask.body.id}/transition`)
      .set('Authorization', `Bearer ${memberA.accessToken}`)
      .send({ toStatus: 'in_review', version: patched.body.version })
      .expect(201);

    // 4. Team Lead requests rework -> Member A resubmits -> Team Lead approves
    const rework = await request(app.getHttpServer())
      .post(`/api/v1/tasks/${subtask.body.id}/transition`)
      .set('Authorization', `Bearer ${lead.accessToken}`)
      .send({
        toStatus: 'rework_required',
        version: inRev.body.version,
        reviewFeedback: 'Verify edge cases',
      })
      .expect(201);

    const reProg = await request(app.getHttpServer())
      .post(`/api/v1/tasks/${subtask.body.id}/transition`)
      .set('Authorization', `Bearer ${memberA.accessToken}`)
      .send({ toStatus: 'in_progress', version: rework.body.version })
      .expect(201);

    const reRev = await request(app.getHttpServer())
      .post(`/api/v1/tasks/${subtask.body.id}/transition`)
      .set('Authorization', `Bearer ${memberA.accessToken}`)
      .send({ toStatus: 'in_review', version: reProg.body.version })
      .expect(201);

    const completed = await request(app.getHttpServer())
      .post(`/api/v1/tasks/${subtask.body.id}/transition`)
      .set('Authorization', `Bearer ${lead.accessToken}`)
      .send({
        toStatus: 'completed',
        version: reRev.body.version,
        reviewFeedback: 'Approved after verification',
      })
      .expect(201);
    expect(completed.body.status).toBe('completed');

    // 5. CTO verifies analytics overview & Member submits weekly report
    const analytics = await request(app.getHttpServer())
      .get('/api/v1/analytics/overview')
      .set('Authorization', `Bearer ${cto.accessToken}`)
      .expect(200);
    expect(analytics.body.totalCountableTasks).toBeGreaterThanOrEqual(2);

    const report = await request(app.getHttpServer())
      .post('/api/v1/reports/weekly')
      .set('Authorization', `Bearer ${memberA.accessToken}`)
      .send({
        weekLabel: '2026-W50-UNMOCKED',
        summaryText: 'Completed unmocked OrderBridge subtask.',
        status: 'submitted',
      })
      .expect(201);
    expect(report.body.status).toBe('submitted');

    // Cleanup synthetic records
    await db.withActorTransaction(
      {
        profileId: cto.actor.profileId,
        authUserId: 'cleanup',
        organizationId: '11111111-1111-4111-8111-111111111111',
        email: cto.actor.email,
        name: 'Cleanup',
        role: 'cto',
        teamId: null,
        managedTeamIds: [],
        managerId: null,
        isActive: true,
      },
      async (client) => {
        await client.query('DELETE FROM weekly_reports WHERE id = $1', [report.body.id]);
        await client.query('DELETE FROM tasks WHERE id IN ($1, $2)', [
          subtask.body.id,
          parent.body.id,
        ]);
      },
    );
  }, 60000);
});
