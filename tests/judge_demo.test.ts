import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import type { Session, User } from '@supabase/supabase-js';
import type { ServerEnvConfig } from '../server/config/env.ts';
import { createApiRouter, type ApiRouterOptions } from '../server/routes/api.ts';
import { errorHandler, notFoundApiHandler } from '../server/middleware/errorHandler.ts';
import { isDemoAuthUser } from '../server/middleware/auth.ts';
import {
  DEMO_ASSESSMENT_SKILLS,
  DEMO_CAREER_ROLES,
  DEMO_COMPANIES,
  DEMO_COMPANY_FIT_RUN_DETAIL,
  DEMO_COMPANY_ROLES,
  DEMO_EMAIL_PLACEHOLDER,
  DEMO_IDS,
  DEMO_SAMPLE_RESUME_DOCUMENT,
  DEMO_STUDENT_PROFILE,
} from '../server/data/demoDataset.ts';

const DEMO_TOKEN = 'demo-valid-jwt-token-0123456789abcdef';
const REAL_TOKEN = 'real-valid-jwt-token-0123456789abcdef';
const FOREIGN_UUID = '99999999-9999-4999-8999-999999999999';
const TEST_DEMO_PASSWORD = 'Test-Only-Demo-Password-Not-Real-!99';

function makeEnv(overrides?: Partial<ServerEnvConfig>): ServerEnvConfig {
  return {
    nodeEnv: 'test',
    port: 3000,
    appUrl: 'http://localhost:3000',
    allowedOrigins: ['http://localhost:3000'],
    geminiApiKey: null,
    geminiModel: 'gemini-helium',
    geminiTimeoutMs: 10_000,
    supabaseUrl: 'https://test-project.supabase.co',
    supabaseAnonKey: 'test-anon-key-placeholder',
    supabaseServiceRoleKey: null,
    rlsTestRouteEnabled: false,
    rlsTestAdminEmail: null,
    rlsTestCredentials: {
      emailA: '',
      passwordA: '',
      emailB: '',
      passwordB: '',
      confirmIsolatedTest: false,
    },
    demoUserEmail: 'judge-demo@example.invalid',
    demoUserPassword: TEST_DEMO_PASSWORD,
    ...overrides,
  };
}

function makeUser(overrides?: Partial<User>): User {
  return {
    id: DEMO_IDS.student,
    app_metadata: { is_demo: true },
    user_metadata: {},
    aud: 'authenticated',
    created_at: '2026-02-01T00:00:00.000Z',
    email: 'judge-demo@example.invalid',
    ...overrides,
  } as User;
}

function makeSession(): Session {
  return {
    access_token: DEMO_TOKEN,
    refresh_token: 'demo-refresh-token-placeholder',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    token_type: 'bearer',
    user: makeUser(),
  } as Session;
}

async function withServer(
  env: ServerEnvConfig,
  options: ApiRouterOptions,
  fn: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const app = express();
  app.use(express.json());
  app.use('/api', createApiRouter(env, options));
  app.use('/api', notFoundApiHandler);
  app.use(errorHandler);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') {
    server.close();
    throw new Error('Failed to bind test server');
  }
  const baseUrl = `http://127.0.0.1:${address.port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
}

test('isDemoAuthUser trusts app_metadata.is_demo and exact DEMO_USER_EMAIL only (never user_metadata)', () => {
  const env = makeEnv();

  assert.equal(isDemoAuthUser(makeUser({ email: 'other@example.invalid', app_metadata: { is_demo: true } }), env), true);
  assert.equal(isDemoAuthUser(makeUser({ email: 'JUDGE-DEMO@example.invalid', app_metadata: {} }), env), true);
  // Editable user_metadata MUST NOT trigger demo mode or allow bypass
  assert.equal(
    isDemoAuthUser(
      makeUser({
        email: 'real-student@university.edu',
        app_metadata: {},
        user_metadata: { is_demo: true },
      }),
      env,
    ),
    false,
  );
  assert.equal(
    isDemoAuthUser(makeUser({ email: 'real-student@university.edu', app_metadata: {} }), env),
    false,
  );
});

test('POST /api/auth/demo-session returns 503 when unconfigured, rejects non-empty body, and never leaks password', async () => {
  // Unconfigured
  await withServer(
    makeEnv({ demoUserEmail: null, demoUserPassword: null }),
    {},
    async (baseUrl) => {
      const cfgRes = await fetch(`${baseUrl}/api/config/public`);
      assert.equal(cfgRes.status, 200);
      const cfg = (await cfgRes.json()) as { demoEnabled: boolean };
      assert.equal(cfg.demoEnabled, false);

      const res = await fetch(`${baseUrl}/api/auth/demo-session`, { method: 'POST' });
      assert.equal(res.status, 503);
      const body = (await res.json()) as { error: { code: string } };
      assert.equal(body.error.code, 'DEMO_NOT_CONFIGURED');
    },
  );

  // Configured
  let receivedEmail = '';
  let receivedPassword = '';
  await withServer(
    makeEnv(),
    {
      demoSignIn: async (email, password) => {
        receivedEmail = email;
        receivedPassword = password;
        return { user: makeUser(), session: makeSession() };
      },
    },
    async (baseUrl) => {
      const cfgRes = await fetch(`${baseUrl}/api/config/public`);
      const cfgRaw = await cfgRes.text();
      assert.equal(cfgRaw.includes(TEST_DEMO_PASSWORD), false);
      const cfg = JSON.parse(cfgRaw) as { demoEnabled: boolean };
      assert.equal(cfg.demoEnabled, true);

      // Reject client-supplied body / student_id / credentials
      const badRes = await fetch(`${baseUrl}/api/auth/demo-session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ student_id: FOREIGN_UUID }),
      });
      assert.equal(badRes.status, 400);
      const badBody = (await badRes.json()) as { error: { code: string } };
      assert.equal(badBody.error.code, 'INVALID_REQUEST');

      // Valid one-click session
      const okRes = await fetch(`${baseUrl}/api/auth/demo-session`, { method: 'POST' });
      assert.equal(okRes.status, 200);
      assert.equal(okRes.headers.get('cache-control'), 'no-store');
      const okText = await okRes.text();
      assert.equal(okText.includes(TEST_DEMO_PASSWORD), false);
      const okBody = JSON.parse(okText) as { isDemo: boolean; session: { access_token: string } };
      assert.equal(okBody.isDemo, true);
      assert.equal(okBody.session.access_token, DEMO_TOKEN);
      assert.equal(receivedEmail, 'judge-demo@example.invalid');
      assert.equal(receivedPassword, TEST_DEMO_PASSWORD);
    },
  );

  // Misconfigured account lacking is_demo and mismatched email must fail closed
  await withServer(
    makeEnv(),
    {
      demoSignIn: async () => ({
        user: makeUser({ email: 'normal@university.edu', app_metadata: {} }),
        session: makeSession(),
      }),
    },
    async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/auth/demo-session`, { method: 'POST' });
      assert.equal(res.status, 503);
      const body = (await res.json()) as { error: { code: string } };
      assert.equal(body.error.code, 'DEMO_AUTH_FAILED');
    },
  );
});

test('demo isolation middleware enforces JWT auth, serves all 6 modules read-only, blocks mutations, and rejects foreign IDs', async () => {
  const env = makeEnv();
  const verifyDemoToken = async (token: string): Promise<User | null> => {
    if (token === DEMO_TOKEN) return makeUser();
    if (token === REAL_TOKEN) {
      return makeUser({
        id: FOREIGN_UUID,
        email: 'real@university.edu',
        app_metadata: {},
      });
    }
    return null;
  };

  await withServer(env, { verifyDemoToken }, async (baseUrl) => {
    const demoHeaders = { Authorization: `Bearer ${DEMO_TOKEN}` };
    const realHeaders = { Authorization: `Bearer ${REAL_TOKEN}` };

    // Unauthenticated requests are never bypassed
    const noAuthRes = await fetch(`${baseUrl}/api/demo/sample-resume`);
    assert.equal(noAuthRes.status, 404);
    const noAuthResumes = await fetch(`${baseUrl}/api/resumes`);
    assert.equal(noAuthResumes.status, 401);

    // Invalid token rejected
    const invalidTokenRes = await fetch(`${baseUrl}/api/resumes`, {
      headers: { Authorization: 'Bearer invalid-token-value-123456789' },
    });
    assert.equal(invalidTokenRes.status, 401);

    // Real user cannot access demo-only sample resume endpoint
    const realDemoRes = await fetch(`${baseUrl}/api/demo/sample-resume`, { headers: realHeaders });
    assert.equal(realDemoRes.status, 404);

    // Demo user reads succeed across profile, sample resume, diagnostics, and all 6 modules
    const getPaths = [
      '/api/student/profile',
      '/api/diagnostics/status',
      '/api/demo/sample-resume',
      '/api/resumes',
      `/api/resumes/${DEMO_IDS.resume}`,
      `/api/resumes/${DEMO_IDS.resume}/analyses`,
      '/api/assessments/skills',
      '/api/assessments',
      `/api/assessments/${DEMO_IDS.assessmentSql}`,
      '/api/careers/roles',
      '/api/careers/profile',
      '/api/careers/recommendations',
      `/api/careers/recommendations/${DEMO_IDS.careerRun}`,
      '/api/roadmaps/context',
      '/api/roadmaps',
      `/api/roadmaps/${DEMO_IDS.roadmapRun}`,
      '/api/mentor/context',
      '/api/mentor/sessions',
      `/api/mentor/sessions/${DEMO_IDS.mentorSession1}`,
      '/api/company-fit/companies',
      '/api/company-fit/roles',
      '/api/company-fit/context',
      '/api/company-fit/matches',
      `/api/company-fit/matches/${DEMO_IDS.companyFitRun}`,
    ];

    for (const p of getPaths) {
      const res = await fetch(`${baseUrl}${p}`, { headers: demoHeaders });
      assert.equal(res.status, 200, `Expected 200 for demo GET ${p}, got ${res.status}`);
      assert.equal(res.headers.get('x-vidyaguide-demo-mode'), 'true');
      assert.equal(res.headers.get('cache-control'), 'no-store');
    }

    // Company Fit catalog filtering works cleanly
    const filteredRes = await fetch(
      `${baseUrl}/api/company-fit/roles?experience_level=entry&search=SQL`,
      { headers: demoHeaders },
    );
    assert.equal(filteredRes.status, 200);
    const filtered = (await filteredRes.json()) as {
      roles: Array<{ experience_level: string; is_sample_data: boolean; hiring_status: string }>;
    };
    assert.ok(filtered.roles.length > 0);
    for (const role of filtered.roles) {
      assert.equal(role.experience_level, 'entry');
      assert.equal(role.is_sample_data, true);
      assert.equal(role.hiring_status, 'not_verified');
    }

    // Foreign/real UUIDs always return 404 (never fall through to Supabase)
    const foreignPaths = [
      `/api/resumes/${FOREIGN_UUID}`,
      `/api/resumes/${FOREIGN_UUID}/analyses`,
      `/api/assessments/${FOREIGN_UUID}`,
      `/api/careers/recommendations/${FOREIGN_UUID}`,
      `/api/roadmaps/${FOREIGN_UUID}`,
      `/api/mentor/sessions/${FOREIGN_UUID}`,
      `/api/company-fit/matches/${FOREIGN_UUID}`,
    ];
    for (const p of foreignPaths) {
      const res = await fetch(`${baseUrl}${p}`, { headers: demoHeaders });
      assert.equal(res.status, 404, `Expected 404 for foreign ID ${p}, got ${res.status}`);
    }

    // All mutations blocked with 403 DEMO_READ_ONLY
    const mutations: Array<{ method: string; path: string }> = [
      { method: 'POST', path: '/api/student/profile' },
      { method: 'PUT', path: '/api/student/profile' },
      { method: 'POST', path: '/api/resumes' },
      { method: 'DELETE', path: `/api/resumes/${DEMO_IDS.resume}` },
      { method: 'POST', path: `/api/resumes/${DEMO_IDS.resume}/analyze` },
      { method: 'POST', path: '/api/assessments' },
      { method: 'POST', path: `/api/assessments/${DEMO_IDS.assessmentSql}/submit` },
      { method: 'PUT', path: '/api/careers/preferences' },
      { method: 'POST', path: '/api/careers/recommendations/generate' },
      { method: 'POST', path: '/api/roadmaps/generate' },
      { method: 'PUT', path: `/api/roadmaps/${DEMO_IDS.roadmapRun}/tasks/${DEMO_IDS.task1}/progress` },
      { method: 'POST', path: '/api/mentor/sessions' },
      { method: 'PATCH', path: `/api/mentor/sessions/${DEMO_IDS.mentorSession1}` },
      { method: 'DELETE', path: `/api/mentor/sessions/${DEMO_IDS.mentorSession1}` },
      { method: 'POST', path: `/api/mentor/sessions/${DEMO_IDS.mentorSession1}/messages` },
      { method: 'POST', path: '/api/company-fit/matches/generate' },
      { method: 'POST', path: '/api/gemini/test' },
      { method: 'POST', path: '/api/diagnostics/rls-isolation' },
    ];

    for (const m of mutations) {
      const res = await fetch(`${baseUrl}${m.path}`, {
        method: m.method,
        headers: { ...demoHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      assert.equal(res.status, 403, `Expected 403 for demo ${m.method} ${m.path}, got ${res.status}`);
      const body = (await res.json()) as { error: { code: string } };
      assert.equal(body.error.code, 'DEMO_READ_ONLY');
    }
  });
});

test('demo dataset keeps internal synthetic markers and unverified sample company benchmarks without user-visible demo labels', () => {
  assert.equal(DEMO_STUDENT_PROFILE.email, DEMO_EMAIL_PLACEHOLDER);
  assert.ok(DEMO_STUDENT_PROFILE.email.endsWith('.invalid'));
  assert.doesNotMatch(DEMO_STUDENT_PROFILE.full_name, /demo/i);
  assert.doesNotMatch(DEMO_SAMPLE_RESUME_DOCUMENT.full_name, /demo/i);
  assert.equal(DEMO_SAMPLE_RESUME_DOCUMENT.label, 'DEMO DATA');
  assert.ok(DEMO_SAMPLE_RESUME_DOCUMENT.education.length > 0);
  assert.ok(DEMO_SAMPLE_RESUME_DOCUMENT.technical_skills.length > 0);
  assert.ok(DEMO_SAMPLE_RESUME_DOCUMENT.projects.length > 0);
  assert.ok(DEMO_SAMPLE_RESUME_DOCUMENT.experience.length > 0);
  assert.ok(DEMO_SAMPLE_RESUME_DOCUMENT.certifications.length > 0);

  assert.equal(DEMO_ASSESSMENT_SKILLS.length, 5);
  assert.equal(DEMO_CAREER_ROLES.length, 10);
  assert.ok(DEMO_COMPANIES.length >= 6);
  assert.ok(DEMO_COMPANY_ROLES.length >= 6);
  assert.ok(DEMO_COMPANY_FIT_RUN_DETAIL.matches.length > 0);

  for (const company of DEMO_COMPANIES) {
    assert.equal(company.data_source, 'curated_sample');
    assert.equal(company.is_sample_data, true);
  }
  for (const role of DEMO_COMPANY_ROLES) {
    assert.equal(role.data_source, 'curated_sample');
    assert.equal(role.is_sample_data, true);
    assert.equal(role.hiring_status, 'not_verified');
    assert.equal(role.source_url, null);
  }
});

test('frontend src/ and shared/ never reference server-only demo credentials', () => {
  const roots = ['src', 'shared'];
  const forbidden = ['DEMO_USER_PASSWORD', 'DEMO_USER_EMAIL', 'VITE_DEMO_'];

  function walk(dir: string): string[] {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...walk(full));
      else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) out.push(full);
    }
    return out;
  }

  for (const root of roots) {
    for (const file of walk(root)) {
      const content = fs.readFileSync(file, 'utf8');
      for (const pattern of forbidden) {
        assert.equal(
          content.includes(pattern),
          false,
          `Forbidden server secret reference "${pattern}" found in ${file}`,
        );
      }
    }
  }
});
