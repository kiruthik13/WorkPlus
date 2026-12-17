import fs from 'node:fs';
import path from 'node:path';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createClient } from '@supabase/supabase-js';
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

describeIfLive('Phase 6 Enterprise Administration & Employee Lifecycle (Unmocked Live E2E)', () => {
  let app: INestApplication;
  let db: DatabaseService;

  async function loginAs(email: string, password?: string) {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password: password ?? DEFAULT_CODES[email] })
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

  it('enforces revised onboarding hierarchy, 8-digit Work ID validation, and full employee lifecycle', async () => {
    const [cto, manager, teamLead, member] = await Promise.all([
      loginAs('arjunkumar.wp2601@gmail.com'),
      loginAs('karthikraj.wp2602@gmail.com'),
      loginAs('divyakrishnan.wp2605@gmail.com'),
      loginAs('ajaymenon.wp2611@gmail.com'),
    ]);

    const suffix = Date.now().toString().slice(-6);
    const mgrCode = `00${suffix}`; // 8-digit Work ID with leading zeros preserved
    const mgrEmail = `phase6.mgr.${suffix}@workpulse.io`;
    const memberCode = `99${suffix}`;
    const memberEmail = `phase6.mem.${suffix}@workpulse.io`;

    // 1. Member cannot provision employees or access audit logs; Team Lead cannot provision privileged roles or unrelated teams
    await request(app.getHttpServer())
      .post('/api/v1/users/provision')
      .set('Authorization', `Bearer ${member.accessToken}`)
      .send({
        employeeCode: memberCode,
        name: 'Unauthorized Attempt',
        email: memberEmail,
        title: 'Engineer',
        role: 'member',
      })
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/v1/users/provision')
      .set('Authorization', `Bearer ${teamLead.accessToken}`)
      .send({
        employeeCode: memberCode,
        name: 'Lead Forbidden Role',
        email: memberEmail,
        title: 'Lead',
        role: 'team_lead',
      })
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/v1/users/provision')
      .set('Authorization', `Bearer ${teamLead.accessToken}`)
      .send({
        employeeCode: memberCode,
        name: 'Lead Cross Team Attempt',
        email: memberEmail,
        title: 'Engineer',
        role: 'member',
        teamId: '30000000-0000-4000-8000-000000000002',
      })
      .expect(403);

    // 1b. Team Lead CAN provision a Team Member into their own led team
    const leadMemCode = `77${suffix}`;
    const leadMemEmail = `phase6.leadmem.${suffix}@workpulse.io`;
    const leadProvisioned = await request(app.getHttpServer())
      .post('/api/v1/users/provision')
      .set('Authorization', `Bearer ${teamLead.accessToken}`)
      .send({
        employeeCode: leadMemCode,
        name: 'Lead Provisioned Member',
        email: leadMemEmail,
        title: 'Backend Engineer',
        role: 'member',
      })
      .expect(201);
    const createdLeadMemProfileId = leadProvisioned.body.id as string;
    const createdLeadMemAuthUserId = leadProvisioned.body.authUserId as string;
    expect(leadProvisioned.body.employeeCode).toBe(leadMemCode);

    await request(app.getHttpServer())
      .get('/api/v1/audit')
      .set('Authorization', `Bearer ${member.accessToken}`)
      .expect(403);

    // 2. CTO cannot provision CTO, Team Lead, or Member directly (Manager only)
    for (const forbiddenRole of ['cto', 'team_lead', 'member'] as const) {
      await request(app.getHttpServer())
        .post('/api/v1/users/provision')
        .set('Authorization', `Bearer ${cto.accessToken}`)
        .send({
          employeeCode: mgrCode,
          name: 'CTO Forbidden Role',
          email: mgrEmail,
          title: 'Engineer',
          role: forbiddenRole,
        })
        .expect(403);
    }

    // 3. Manager cannot provision CTO, Manager, or Member in unrelated team
    for (const forbiddenRole of ['cto', 'manager'] as const) {
      await request(app.getHttpServer())
        .post('/api/v1/users/provision')
        .set('Authorization', `Bearer ${manager.accessToken}`)
        .send({
          employeeCode: memberCode,
          name: 'Manager Forbidden Role',
          email: memberEmail,
          title: 'Manager',
          role: forbiddenRole,
        })
        .expect(403);
    }

    await request(app.getHttpServer())
      .post('/api/v1/users/provision')
      .set('Authorization', `Bearer ${manager.accessToken}`)
      .send({
        employeeCode: memberCode,
        name: 'Cross-Manager Attempt',
        email: memberEmail,
        title: 'QA Engineer',
        role: 'member',
        teamId: '30000000-0000-4000-8000-000000000005',
      })
      .expect(403);

    // 4. Invalid 8-digit Work ID formats rejected with 400
    for (const badCode of ['1234567', '123456789', '2026ABCD', 'WP-12345', '2026 099']) {
      await request(app.getHttpServer())
        .post('/api/v1/users/provision')
        .set('Authorization', `Bearer ${cto.accessToken}`)
        .send({
          employeeCode: badCode,
          name: 'Bad Work ID',
          email: mgrEmail,
          title: 'Engineering Manager',
          role: 'manager',
        })
        .expect(400);
    }

    // 5. CTO cannot deactivate the last active CTO
    await request(app.getHttpServer())
      .post(`/api/v1/users/${cto.actor.profileId}/deactivate`)
      .set('Authorization', `Bearer ${cto.accessToken}`)
      .send({ reason: 'Attempt to remove last CTO' })
      .expect(400);

    // 6. CTO provisions Manager with 8-digit Work ID (leading zero preserved)
    const provisionedMgr = await request(app.getHttpServer())
      .post('/api/v1/users/provision')
      .set('Authorization', `Bearer ${cto.accessToken}`)
      .send({
        employeeCode: mgrCode,
        name: 'Phase6 Test Manager',
        email: mgrEmail,
        title: 'Engineering Manager',
        role: 'manager',
        weeklyCapacityMinutes: 2400,
      })
      .expect(201);

    const createdMgrProfileId = provisionedMgr.body.id as string;
    const createdMgrAuthUserId = provisionedMgr.body.authUserId as string;
    expect(provisionedMgr.body.employeeCode).toBe(mgrCode);

    // 7. Manager provisions Member into Manager's own Backend Engineering team
    const provisioned = await request(app.getHttpServer())
      .post('/api/v1/users/provision')
      .set('Authorization', `Bearer ${manager.accessToken}`)
      .send({
        employeeCode: memberCode,
        name: 'Phase6 Lifecycle Engineer',
        email: memberEmail,
        title: 'Platform Engineer',
        role: 'member',
        teamId: '30000000-0000-4000-8000-000000000001',
        weeklyCapacityMinutes: 2400,
        skills: ['TypeScript', 'PostgreSQL'],
      })
      .expect(201);

    const createdProfileId = provisioned.body.id as string;
    const createdAuthUserId = provisioned.body.authUserId as string;
    expect(createdProfileId).toBeTruthy();

    // 8. Duplicate provisioning rejected with 409
    await request(app.getHttpServer())
      .post('/api/v1/users/provision')
      .set('Authorization', `Bearer ${manager.accessToken}`)
      .send({
        employeeCode: memberCode,
        name: 'Duplicate',
        email: memberEmail,
        title: 'Platform Engineer',
        role: 'member',
      })
      .expect(409);

    // 9. Newly provisioned employee logs in using Work ID (= memberCode), changes password, old Work ID rejected
    const newEmpSession = await loginAs(memberEmail, memberCode);
    expect(newEmpSession.actor.profileId).toBe(createdProfileId);

    const changedPass = `NewPass#${suffix}!`;
    await request(app.getHttpServer())
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${newEmpSession.accessToken}`)
      .send({ currentPassword: memberCode, newPassword: changedPass })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: memberEmail, password: memberCode })
      .expect(401);

    const changedSession = await loginAs(memberEmail, changedPass);

    // 10. Updating Work ID preserves the user's changed password (never auto-resets)
    const updatedMemberCode = `88${suffix}`;
    await request(app.getHttpServer())
      .patch(`/api/v1/users/${createdProfileId}`)
      .set('Authorization', `Bearer ${cto.accessToken}`)
      .send({ title: 'Staff Platform Engineer', employeeCode: updatedMemberCode })
      .expect(200);

    await loginAs(memberEmail, changedPass);

    // 10b. User can change own email up to 2 times, 3rd attempt rejected with 403
    const email1 = `phase6.email1.${suffix}@workpulse.io`;
    const email2 = `phase6.email2.${suffix}@workpulse.io`;
    const email3 = `phase6.email3.${suffix}@workpulse.io`;

    const em1Res = await request(app.getHttpServer())
      .post('/api/v1/users/me/change-email')
      .set('Authorization', `Bearer ${changedSession.accessToken}`)
      .send({ newEmail: email1 })
      .expect(201);
    expect(em1Res.body.emailChangeCount).toBe(1);
    expect(em1Res.body.remainingChanges).toBe(1);

    const em2Res = await request(app.getHttpServer())
      .post('/api/v1/users/me/change-email')
      .set('Authorization', `Bearer ${changedSession.accessToken}`)
      .send({ newEmail: email2 })
      .expect(201);
    expect(em2Res.body.emailChangeCount).toBe(2);
    expect(em2Res.body.remainingChanges).toBe(0);

    await request(app.getHttpServer())
      .post('/api/v1/users/me/change-email')
      .set('Authorization', `Bearer ${changedSession.accessToken}`)
      .send({ newEmail: email3 })
      .expect(403);

    const reLoggedEmail2 = await loginAs(email2, changedPass);
    expect(reLoggedEmail2.actor.email).toBe(email2);

    const teamsRes = await request(app.getHttpServer())
      .get('/api/v1/teams')
      .set('Authorization', `Bearer ${changedSession.accessToken}`)
      .expect(200);
    expect(teamsRes.body.length).toBe(1);

    // 6. Impact preview + organization settings read/update + audit log check
    const impact = await request(app.getHttpServer())
      .post(`/api/v1/users/${createdProfileId}/role-change/preview`)
      .set('Authorization', `Bearer ${cto.accessToken}`)
      .send({})
      .expect(201);
    expect(impact.body.employeeId).toBe(createdProfileId);

    await request(app.getHttpServer())
      .get('/api/v1/organization/settings')
      .set('Authorization', `Bearer ${cto.accessToken}`)
      .expect(200);

    const auditRes = await request(app.getHttpServer())
      .get('/api/v1/audit?action=EMPLOYEE_PROVISIONED')
      .set('Authorization', `Bearer ${cto.accessToken}`)
      .expect(200);
    expect(auditRes.body.some((a: { entity_id: string }) => a.entity_id === createdProfileId)).toBe(true);

    // 7. CTO deactivates employee -> existing valid JWT is IMMEDIATELY denied (401)
    await request(app.getHttpServer())
      .post(`/api/v1/users/${createdProfileId}/deactivate`)
      .set('Authorization', `Bearer ${cto.accessToken}`)
      .send({ reason: 'Completed Phase 6 offboarding test' })
      .expect(201);

    await request(app.getHttpServer())
      .get('/api/v1/tasks')
      .set('Authorization', `Bearer ${changedSession.accessToken}`)
      .expect(401);

    // 8. CTO reactivates employee & initiates recovery
    await request(app.getHttpServer())
      .post(`/api/v1/users/${createdProfileId}/activate`)
      .set('Authorization', `Bearer ${cto.accessToken}`)
      .send({})
      .expect(201);

    const recovery = await request(app.getHttpServer())
      .post(`/api/v1/users/${createdProfileId}/recovery`)
      .set('Authorization', `Bearer ${cto.accessToken}`)
      .send({})
      .expect(201);
    expect(recovery.body.initiated).toBe(true);

    // Cleanup synthetic test profile & auth user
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
        await client.query('DELETE FROM audit_logs WHERE entity_id = ANY($1::text[])', [[createdProfileId, createdMgrProfileId, createdLeadMemProfileId]]);
        await client.query('DELETE FROM profiles WHERE id = ANY($1::uuid[])', [[createdProfileId, createdMgrProfileId, createdLeadMemProfileId]]);
      },
    );

    const adminSupabase = createClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    await adminSupabase.auth.admin.deleteUser(createdAuthUserId);
    await adminSupabase.auth.admin.deleteUser(createdMgrAuthUserId);
    await adminSupabase.auth.admin.deleteUser(createdLeadMemAuthUserId);
  }, 120000);

  it('supports multi-member project creation by Manager and member add/remove by assigned Team Lead', async () => {
    const [manager, teamLead, member] = await Promise.all([
      loginAs('karthikraj.wp2602@gmail.com'),
      loginAs('divyakrishnan.wp2605@gmail.com'),
      loginAs('ajaymenon.wp2611@gmail.com'),
    ]);

    const code = `P${Date.now().toString().slice(-6)}`;
    const createdProj = await request(app.getHttpServer())
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${manager.accessToken}`)
      .send({
        code,
        name: 'Multi-Member Test Project',
        memberIds: [teamLead.actor.profileId, manager.actor.profileId],
      })
      .expect(201);

    const projectId = createdProj.body.id as string;

    // Assigned Team Lead adds & removes their own team member
    const added = await request(app.getHttpServer())
      .patch(`/api/v1/projects/${projectId}/members`)
      .set('Authorization', `Bearer ${teamLead.accessToken}`)
      .send({ addMemberIds: [member.actor.profileId] })
      .expect(200);
    expect(added.body.memberIds).toContain(member.actor.profileId);

    const removed = await request(app.getHttpServer())
      .patch(`/api/v1/projects/${projectId}/members`)
      .set('Authorization', `Bearer ${teamLead.accessToken}`)
      .send({ removeMemberIds: [member.actor.profileId] })
      .expect(200);
    expect(removed.body.memberIds).not.toContain(member.actor.profileId);

    // Team Lead cannot add an employee from an unrelated team
    await request(app.getHttpServer())
      .patch(`/api/v1/projects/${projectId}/members`)
      .set('Authorization', `Bearer ${teamLead.accessToken}`)
      .send({ addMemberIds: ['20000000-0000-4000-8000-000000000109'] })
      .expect(403);

    // Cleanup synthetic project
    await db.withActorTransaction(
      {
        profileId: manager.actor.profileId,
        authUserId: 'cleanup',
        organizationId: '11111111-1111-4111-8111-111111111111',
        email: manager.actor.email,
        name: 'Cleanup',
        role: 'manager',
        teamId: null,
        managedTeamIds: [],
        managerId: null,
        isActive: true,
      },
      async (client) => {
        await client.query('DELETE FROM audit_logs WHERE entity_id = $1', [projectId]);
        await client.query('DELETE FROM projects WHERE id = $1', [projectId]);
      },
    );
  }, 60000);
});
