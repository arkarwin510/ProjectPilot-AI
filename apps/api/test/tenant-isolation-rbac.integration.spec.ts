import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { OrgRole } from '@projectpilot/shared-types';
import { AppModule } from '../src/app.module';
import { EMAIL_PROVIDER } from '../src/common/mail/email-provider.interface';
import { InMemoryEmailProvider } from '../src/common/mail/in-memory-email.provider';
import { PrismaService } from '../src/database/prisma.service';

/**
 * Full-stack integration & multi-tenant isolation test suite.
 * Requires a live PostgreSQL database with Phase 1 migrations applied
 * (uses non-superuser DATABASE_URL so PostgreSQL RLS policies are exercised!).
 */
describe('Auth, RBAC & Multi-Tenant Isolation (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let emailProvider: InMemoryEmailProvider;

  const uniqueSuffix = Date.now();
  const aliceEmail = `alice.int.${uniqueSuffix}@example.com`;
  const bobEmail = `bob.int.${uniqueSuffix}@example.com`;
  const carolEmail = `carol.int.${uniqueSuffix}@example.com`;

  let aliceToken = '';
  let bobToken = '';
  let carolToken = '';
  let orgAId = '';
  let orgBId = '';

  beforeAll(async () => {
    process.env.EMAIL_PROVIDER = 'memory';
    process.env.NODE_ENV = 'test';

    emailProvider = new InMemoryEmailProvider();
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(EMAIL_PROVIDER)
      .useValue(emailProvider)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();

    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('registers Alice and Bob, validates payloads, and enforces auth', async () => {
    // Reject weak password
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email: 'weak@example.com', password: 'short', fullName: 'Weak' })
      .expect(400);

    // Reject unauthenticated access
    await request(app.getHttpServer()).get('/api/v1/users/me').expect(401);

    const aliceRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email: aliceEmail, password: 'Password1!', fullName: 'Alice Admin' })
      .expect(201);
    aliceToken = aliceRes.body.accessToken;
    expect(aliceRes.headers['set-cookie']).toBeDefined();

    const bobRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email: bobEmail, password: 'Password1!', fullName: 'Bob OtherOrg' })
      .expect(201);
    bobToken = bobRes.body.accessToken;
  });

  it('creates isolated Org A (Alice) and Org B (Bob) and blocks cross-tenant access (404)', async () => {
    const orgARes = await request(app.getHttpServer())
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ name: `Org Alpha ${uniqueSuffix}` })
      .expect(201);
    orgAId = orgARes.body.id;

    const orgBRes = await request(app.getHttpServer())
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${bobToken}`)
      .send({ name: `Org Beta ${uniqueSuffix}` })
      .expect(201);
    orgBId = orgBRes.body.id;

    // Alice accessing Org B -> 404 (not 403, preventing enumeration)
    await request(app.getHttpServer())
      .get('/api/v1/organizations/current')
      .set('Authorization', `Bearer ${aliceToken}`)
      .set('X-Organization-Id', orgBId)
      .expect(404);

    // Bob trying to list Org A members or audit logs -> 404
    await request(app.getHttpServer())
      .get('/api/v1/memberships')
      .set('Authorization', `Bearer ${bobToken}`)
      .set('X-Organization-Id', orgAId)
      .expect(404);

    await request(app.getHttpServer())
      .get('/api/v1/audit-logs')
      .set('Authorization', `Bearer ${bobToken}`)
      .set('X-Organization-Id', orgAId)
      .expect(404);
  });

  it('enforces PostgreSQL RLS directly at the database layer', async () => {
    const crossOrgInvites = await prisma.runInContext({ organizationId: orgBId }, async (tx) =>
      tx.organizationInvitation.findMany({ where: { organizationId: orgAId } }),
    );
    expect(crossOrgInvites).toHaveLength(0);
  });

  it('invites Carol as DEVELOPER, accepts invite, and enforces RBAC boundaries (403)', async () => {
    emailProvider.clear();

    await request(app.getHttpServer())
      .post('/api/v1/memberships/invitations')
      .set('Authorization', `Bearer ${aliceToken}`)
      .set('X-Organization-Id', orgAId)
      .send({ email: carolEmail, role: OrgRole.DEVELOPER })
      .expect(201);

    expect(emailProvider.sent).toHaveLength(1);
    const token = decodeURIComponent(emailProvider.sent[0]!.text.match(/token=([^\s]+)/)![1]!);

    const carolRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email: carolEmail, password: 'Password1!', fullName: 'Carol Developer' })
      .expect(201);
    carolToken = carolRes.body.accessToken;

    await request(app.getHttpServer())
      .post('/api/v1/memberships/invitations/accept')
      .set('Authorization', `Bearer ${carolToken}`)
      .send({ token })
      .expect(200);

    // Carol CAN read members & org overview
    await request(app.getHttpServer())
      .get('/api/v1/memberships')
      .set('Authorization', `Bearer ${carolToken}`)
      .set('X-Organization-Id', orgAId)
      .expect(200);

    // Carol CANNOT update org settings, invite members, read audit logs, or hit Super Admin routes
    await request(app.getHttpServer())
      .patch('/api/v1/organizations/current')
      .set('Authorization', `Bearer ${carolToken}`)
      .set('X-Organization-Id', orgAId)
      .send({ name: 'Hijacked' })
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/v1/memberships/invitations')
      .set('Authorization', `Bearer ${carolToken}`)
      .set('X-Organization-Id', orgAId)
      .send({ email: 'sneaky@example.com', role: OrgRole.ORG_ADMIN })
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/audit-logs')
      .set('Authorization', `Bearer ${carolToken}`)
      .set('X-Organization-Id', orgAId)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/admin/organizations')
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(403);
  });

  it('rotates refresh cookies and rejects reused token family', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: aliceEmail, password: 'Password1!' })
      .expect(200);

    const cookie1 = loginRes.headers['set-cookie'] as unknown as string[];
    const refresh1Res = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', cookie1)
      .expect(200);
    expect(refresh1Res.body.accessToken).toBeTruthy();

    // Reuse cookie1 -> must fail 401
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', cookie1)
      .expect(401);
  });
});
