import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database/database.service';
import { AuthService } from '../src/modules/auth/auth.service';
import { AuthenticatedActor } from '../src/common/types/domain.types';

const ctoActor: AuthenticatedActor = {
  profileId: '20000000-0000-4000-8000-000000000001',
  authUserId: 'auth-cto',
  organizationId: '11111111-1111-4111-8111-111111111111',
  email: 'elena.vance@workpulse.io',
  name: 'Elena Vance',
  role: 'cto',
  teamId: null,
  managedTeamIds: [],
  managerId: null,
  isActive: true,
};

const memberActor: AuthenticatedActor = {
  profileId: '20000000-0000-4000-8000-000000000101',
  authUserId: 'auth-member',
  organizationId: '11111111-1111-4111-8111-111111111111',
  email: 'rohan.verma@workpulse.io',
  name: 'Rohan Verma',
  role: 'member',
  teamId: '30000000-0000-4000-8000-000000000001',
  managedTeamIds: [],
  managerId: '20000000-0000-4000-8000-000000000011',
  isActive: true,
};

describe('WorkPulse Backend API (e2e)', () => {
  let app: INestApplication;

  const mockDb = {
    healthCheck: jest.fn().mockResolvedValue(true),
    query: jest.fn().mockResolvedValue({ rows: [], rowCount: 0 }),
    withActorTransaction: jest.fn(async (_actor, fn) => {
      const fakeClient = {
        query: jest.fn().mockResolvedValue({ rows: [], rowCount: 0 }),
      };
      return fn(fakeClient);
    }),
  };

  const mockAuth = {
    verifyAccessToken: jest.fn(async (token: string) => {
      if (token === 'cto-token') return ctoActor;
      if (token === 'member-token') return memberActor;
      throw new Error('Unauthorized');
    }),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(DatabaseService)
      .useValue(mockDb)
      .overrideProvider(AuthService)
      .useValue(mockAuth)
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
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/network/verify returns AUTHORIZED_NETWORK when DB is reachable', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/network/verify')
      .expect(200);
    expect(res.body.status).toBe('AUTHORIZED_NETWORK');
    expect(res.body.databaseReachable).toBe(true);
  });

  it('rejects unauthenticated access to protected routes', async () => {
    await request(app.getHttpServer()).get('/api/v1/tasks').expect(401);
  });

  it('allows authenticated CTO to inspect /api/v1/auth/me', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer cto-token')
      .expect(200);
    expect(res.body.role).toBe('cto');
    expect(res.body.email).toBe('elena.vance@workpulse.io');
  });

  it('blocks member role from CTO-only strategic approval decisions', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/strategic-approvals/50000000-0000-4000-8000-000000000001/decide')
      .set('Authorization', 'Bearer member-token')
      .send({ decision: 'approved' })
      .expect(403);
  });

  it('validates DTOs and rejects malformed task creation payloads', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/tasks')
      .set('Authorization', 'Bearer cto-token')
      .send({ title: 'ab', estimatedMinutes: -10 })
      .expect(400);
  });
});
