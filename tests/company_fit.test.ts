import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import {
  COMPANY_CATALOG,
  COMPANY_ROLE_CATALOG,
} from '../server/data/companyCatalog.ts';
import {
  buildCompanyFitEvidenceSnapshot,
  COMPANY_FIT_SCORING_VERSION,
  scoreCompanyRolesDeterministically,
} from '../server/utils/companyFitScoring.ts';
import {
  parseAndValidateCompanyFitGeminiOutput,
} from '../server/utils/companyFitSchema.ts';
import {
  createCompanyFitService,
  type CompanyFitDbAdapter,
  type CompanyFitMatchInsertRow,
} from '../server/services/companyFitService.ts';
import { createCompanyFitRouter } from '../server/routes/companyFit.ts';
import { errorHandler } from '../server/middleware/errorHandler.ts';
import type { ServerEnvConfig } from '../server/config/env.ts';
import type {
  CompanyFitRunDetail,
  CompanyFitRunSummary,
  ResumeAnalysisRecord,
  SkillAssessmentSummary,
  StudentProfile,
} from '../shared/types.ts';
import {
  formatCompanyFitTrackerSummary,
  isSafeExternalSourceUrl,
} from '../src/lib/companyFitPresentation.ts';

const STUDENT_A = '11111111-1111-4111-8111-111111111111';
const STUDENT_B = '22222222-2222-4222-8222-222222222222';
const RUN_ID_1 = '33333333-3333-4333-8333-333333333333';

const DUMMY_ENV: ServerEnvConfig = {
  port: 3000,
  nodeEnv: 'test',
  appUrl: 'http://127.0.0.1:3000',
  allowedOrigins: ['http://127.0.0.1:3000'],
  geminiApiKey: null,
  geminiModel: 'gemini-helium',
  geminiTimeoutMs: 45_000,
  supabaseUrl: null,
  supabaseAnonKey: null,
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
};

function makeProfile(id = STUDENT_A): StudentProfile {
  return {
    id,
    full_name: 'Ananya Rao',
    email: 'ananya@example.edu',
    college: 'Sample Institute',
    branch: 'Computer Science',
    academic_year: '4th Year',
    career_interest: 'Backend APIs and SQL engineering',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  };
}

function makeResume(overrides: Partial<ResumeAnalysisRecord> = {}): ResumeAnalysisRecord {
  return {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    resume_version_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    version_number: 1,
    original_filename: 'resume.pdf',
    analysis_number: 1,
    career_role: 'Backend Developer',
    status: 'completed',
    quality_score: 82,
    alignment_score: 79,
    extracted_data: {
      technical_skills: [
        { skill: 'PostgreSQL', classification: 'demonstrated', evidence_snippet: 'Indexed joins', note: '' },
        { skill: 'Authentication', classification: 'claimed', evidence_snippet: null, note: '' },
      ],
      soft_skills: [],
      projects: [
        { title: 'API Service', description: 'Built REST API', technologies: ['TypeScript', 'Node.js'], evidence_snippet: null },
      ],
      internships: [
        { role: 'Intern', organization: 'Lab', timeframe: 'Summer', highlights: ['APIs'], kind: 'internship' },
      ],
      experience: [],
      prompt_injection_flagged: false,
    },
    suggestions: [],
    error_code: null,
    created_at: '2026-02-01T00:00:00.000Z',
    completed_at: '2026-02-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeAssessment(overrides: Partial<SkillAssessmentSummary> = {}): SkillAssessmentSummary {
  return {
    id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    student_id: STUDENT_A,
    skill_id: 'rest-apis-backend',
    skill_name: 'REST APIs & Backend Design',
    attempt_number: 1,
    question_bank_version: 'v1',
    assessment_type: 'internal_diagnostic',
    status: 'completed',
    total_questions: 10,
    max_score: 100,
    mcq_score: 40,
    descriptive_score: 45,
    total_score: 85,
    proficiency_band: 'Strong',
    result_summary: { strengths: ['Validation'], areas_for_improvement: ['Rate limiting'] },
    error_code: null,
    retry_count: 0,
    created_at: '2026-02-02T00:00:00.000Z',
    submitted_at: '2026-02-02T00:10:00.000Z',
    last_failed_at: null,
    completed_at: '2026-02-02T00:11:00.000Z',
    ...overrides,
  };
}

test('draft migration 007 enforces PG17 transaction safety, RLS, sample provenance, trigger guards, and catalog sync', () => {
  const sql = fs.readFileSync(path.resolve('supabase/migrations/007_company_fit.sql'), 'utf8');
  assert.match(sql, /^[\s\S]*\bBEGIN;/);
  assert.match(sql, /COMMIT;\s*$/);
  assert.match(sql, /NOTIFY pgrst,\s*'reload schema';/);

  for (const table of ['company_profiles', 'company_roles', 'company_fit_runs', 'company_fit_matches']) {
    assert.match(sql, new RegExp(`ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY;`));
    assert.match(sql, new RegExp(`REVOKE ALL ON TABLE public\\.${table} FROM PUBLIC, anon, authenticated, service_role;`));
  }

  // Matches visible ONLY for completed owning runs
  assert.match(sql, /company_fit_matches_select_own_completed/);
  assert.match(sql, /r\.status = 'completed'/);
  // Active-run partial unique index & composite FK
  assert.match(sql, /uq_company_fit_runs_one_active_per_student/);
  assert.match(sql, /FOREIGN KEY \(run_id, student_id\)/);
  // Cascade-safe delete guard with pg_trigger_depth()
  assert.match(sql, /pg_catalog\.pg_trigger_depth\(\) > 1/);
  // Sample provenance checks: no source_url or verified hiring status on sample rows
  assert.match(sql, /hiring_status = 'not_verified'/);
  assert.match(sql, /source_url IS NULL/);
  // Idempotent catalog seeding preserves customized rows
  assert.match(sql, /ON CONFLICT \(id\) DO NOTHING;/);

  // Catalog ID sync between TS and draft SQL
  for (const company of COMPANY_CATALOG) {
    assert.ok(sql.includes(`'${company.id}'`), `SQL missing company ${company.id}`);
    assert.equal(company.data_source, 'curated_sample');
    assert.equal(company.is_sample_data, true);
  }
  for (const role of COMPANY_ROLE_CATALOG) {
    assert.ok(sql.includes(`'${role.id}'`), `SQL missing role ${role.id}`);
    assert.equal(role.source_url, null);
    assert.equal(role.hiring_status, 'not_verified');
  }

  // All trigger functions pin search_path = pg_catalog, public and revoke execution
  const sqlNoComments = sql.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--.*$/gm, '');
  for (const block of sqlNoComments.split(/SECURITY DEFINER/).slice(1)) {
    assert.match(block.slice(0, 120), /SET search_path\s*=\s*pg_catalog,\s*public/i);
  }
  assert.equal(
    (sql.match(/REVOKE ALL ON FUNCTION public\.\w+\(\) FROM PUBLIC, anon, authenticated, service_role;/g) ?? []).length,
    6,
  );
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.enforce_company_fit_run_insert\(\) FROM PUBLIC, anon, authenticated, service_role;/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.enforce_company_fit_match_count_limit\(\) FROM PUBLIC, anon, authenticated, service_role;/);
});

function extractFunctionBody(sql: string, fnName: string): string {
  const re = new RegExp(
    `CREATE OR REPLACE FUNCTION public\\.${fnName}\\(\\)[\\s\\S]*?AS \\$\\$([\\s\\S]*?)\\$\\$;`,
  );
  const match = sql.match(re);
  assert.ok(match, `Missing SQL function public.${fnName}()`);
  return match[1];
}

function extractTableColumns(sql: string, tableName: string): string[] {
  const re = new RegExp(
    `CREATE TABLE IF NOT EXISTS public\\.${tableName} \\(([\\s\\S]*?)\\n\\);`,
  );
  const match = sql.match(re);
  assert.ok(match, `Missing table definition public.${tableName}`);
  const cols: string[] = [];
  for (const rawLine of match[1].split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('--') || /^(CONSTRAINT|PRIMARY|UNIQUE|FOREIGN|CHECK)\b/i.test(line)) {
      continue;
    }
    const colMatch = line.match(/^([a-z_][a-z0-9_]*)\s+(?:UUID|TEXT|INTEGER|NUMERIC|BOOLEAN|JSONB|TIMESTAMPTZ)\b/i);
    if (colMatch) cols.push(colMatch[1]);
  }
  return cols;
}

test('migration 007 allows linked_career_role_id and filter_company_id ON DELETE SET NULL strictly inside valid cascades and rejects direct updates', () => {
  const sql = fs.readFileSync(path.resolve('supabase/migrations/007_company_fit.sql'), 'utf8');

  // 1. company_fit_matches.linked_career_role_id cascade-safe guard covers every single other column
  assert.match(sql, /linked_career_role_id TEXT NULL REFERENCES public\.career_roles\(id\) ON DELETE SET NULL/);
  const matchFnDecl = sql.match(
    /CREATE OR REPLACE FUNCTION public\.prevent_company_fit_match_update\(\)[\s\S]*?\$\$;/,
  );
  assert.ok(matchFnDecl, 'Missing prevent_company_fit_match_update()');
  assert.match(matchFnDecl[0], /SECURITY DEFINER/);
  assert.match(matchFnDecl[0], /SET search_path = pg_catalog, public/);

  const matchBody = extractFunctionBody(sql, 'prevent_company_fit_match_update');
  const matchCols = extractTableColumns(sql, 'company_fit_matches');
  assert.equal(matchCols.length, 20);
  const [matchCascadeBlock, matchFallbackBlock] = matchBody.split('END IF;');
  assert.ok(matchCascadeBlock && matchFallbackBlock);
  assert.match(matchCascadeBlock, /pg_catalog\.pg_trigger_depth\(\) > 1/);
  assert.match(matchCascadeBlock, /OLD\.linked_career_role_id IS NOT NULL/);
  assert.match(matchCascadeBlock, /NEW\.linked_career_role_id IS NULL/);
  assert.match(
    matchCascadeBlock,
    /NOT EXISTS \(\s*SELECT 1 FROM public\.career_roles cr WHERE cr\.id = OLD\.linked_career_role_id\s*\)/,
  );
  for (const col of matchCols) {
    if (col === 'linked_career_role_id') continue;
    assert.match(
      matchCascadeBlock,
      new RegExp(`NEW\\.${col}\\s*(?:=|IS NOT DISTINCT FROM)\\s*OLD\\.${col}`),
      `Cascade guard in prevent_company_fit_match_update() must lock column ${col}`,
    );
  }
  assert.match(matchCascadeBlock, /RETURN NEW;/);
  // Direct non-cascade updates unconditionally raise 42501
  assert.match(matchFallbackBlock, /RAISE EXCEPTION 'Company fit match records are immutable and cannot be modified\.'/);
  assert.match(matchFallbackBlock, /USING ERRCODE = '42501';/);

  // 2. company_fit_runs.filter_company_id cascade-safe guard covers every single other column
  assert.match(sql, /filter_company_id TEXT NULL REFERENCES public\.company_profiles\(id\) ON DELETE SET NULL/);
  const runBody = extractFunctionBody(sql, 'enforce_company_fit_run_update');
  const runCols = extractTableColumns(sql, 'company_fit_runs');
  assert.equal(runCols.length, 17);
  const runCascadeBlock = runBody.split('END IF;')[0];
  assert.match(runCascadeBlock, /pg_catalog\.pg_trigger_depth\(\) > 1/);
  assert.match(runCascadeBlock, /OLD\.filter_company_id IS NOT NULL/);
  assert.match(runCascadeBlock, /NEW\.filter_company_id IS NULL/);
  assert.match(
    runCascadeBlock,
    /NOT EXISTS \(\s*SELECT 1 FROM public\.company_profiles cp WHERE cp\.id = OLD\.filter_company_id\s*\)/,
  );
  for (const col of runCols) {
    if (col === 'filter_company_id') continue;
    assert.match(
      runCascadeBlock,
      new RegExp(`NEW\\.${col}\\s*(?:=|IS NOT DISTINCT FROM)\\s*OLD\\.${col}`),
      `Cascade guard in enforce_company_fit_run_update() must lock column ${col}`,
    );
  }

  // 3. Direct update/delete grants remain denied on matches and runs
  assert.doesNotMatch(sql, /GRANT[^;]*UPDATE[^;]*ON TABLE public\.company_fit_matches/i);
  assert.doesNotMatch(sql, /GRANT[^;]*DELETE[^;]*ON TABLE public\.(?:company_profiles|company_roles|company_fit_runs|company_fit_matches)/i);
  // Direct delete trigger still allows parent-run cascade only
  const delBody = extractFunctionBody(sql, 'prevent_company_fit_match_direct_delete');
  assert.match(delBody, /pg_catalog\.pg_trigger_depth\(\) > 1/);
  assert.match(delBody, /NOT EXISTS \(\s*SELECT 1 FROM public\.company_fit_runs r WHERE r\.id = OLD\.run_id\s*\)/);
  assert.match(delBody, /USING ERRCODE = '42501';/);
});

test('migration 007 enforces run insert defaults, strict state transitions, completion timestamps, count matching, and terminal immutability', () => {
  const sql = fs.readFileSync(path.resolve('supabase/migrations/007_company_fit.sql'), 'utf8');

  // Table CHECK constraint covers pending null expected_matches_count & completed_at >= created_at
  const chkMatch = sql.match(/CONSTRAINT chk_company_fit_runs_state_integrity CHECK \(([\s\S]*?)\n  \)/);
  assert.ok(chkMatch, 'Missing chk_company_fit_runs_state_integrity');
  const chk = chkMatch[1];
  assert.match(chk, /status = 'pending' AND expected_matches_count IS NULL AND completed_at IS NULL AND error_code IS NULL AND model_name IS NULL/);
  assert.match(chk, /status = 'processing' AND completed_at IS NULL AND error_code IS NULL AND expected_matches_count IS NOT NULL/);
  assert.match(chk, /status = 'completed' AND completed_at IS NOT NULL AND completed_at >= created_at AND error_code IS NULL AND model_name IS NOT NULL AND expected_matches_count IS NOT NULL/);
  assert.match(chk, /status = 'failed' AND completed_at IS NOT NULL AND completed_at >= created_at AND error_code IS NOT NULL/);

  // BEFORE INSERT trigger prevents bypassing initial pending state
  assert.match(sql, /CREATE TRIGGER trg_company_fit_runs_before_insert[\s\S]*?BEFORE INSERT ON public\.company_fit_runs[\s\S]*?EXECUTE FUNCTION public\.enforce_company_fit_run_insert\(\);/);
  const insertBody = extractFunctionBody(sql, 'enforce_company_fit_run_insert');
  assert.match(insertBody, /IF NEW\.status <> 'pending' THEN/);
  for (const col of ['expected_matches_count', 'model_name', 'error_code', 'completed_at']) {
    assert.match(insertBody, new RegExp(`NEW\\.${col} IS NOT NULL`));
  }
  assert.match(insertBody, /NEW\.created_at := pg_catalog\.clock_timestamp\(\);/);

  // BEFORE UPDATE trigger locks all 11 provenance columns outside cascade
  const updateBody = extractFunctionBody(sql, 'enforce_company_fit_run_update');
  const provenanceBlock = updateBody.split("Immutable company fit run provenance fields")[0];
  for (const col of [
    'id',
    'student_id',
    'run_number',
    'filter_domain',
    'filter_experience_level',
    'filter_company_id',
    'scoring_version',
    'data_source_summary',
    'evidence_snapshot',
    'disclaimer',
    'created_at',
  ]) {
    assert.match(
      provenanceBlock,
      new RegExp(`NEW\\.${col}\\s*(?:<>|IS DISTINCT FROM)\\s*OLD\\.${col}`),
      `enforce_company_fit_run_update() must lock provenance column ${col}`,
    );
  }

  // Terminal immutability, strict transition rules, DB-authoritative timestamps, and exact match count verification
  assert.match(updateBody, /IF OLD\.status IN \('completed', 'failed'\) THEN\s*RAISE EXCEPTION 'Terminal company fit runs cannot be modified\.'/);
  assert.match(updateBody, /IF OLD\.status = 'pending' AND NEW\.status = 'processing' THEN/);
  assert.match(updateBody, /NEW\.expected_matches_count IS NULL/);
  assert.match(updateBody, /NEW\.model_name IS NOT NULL OR NEW\.error_code IS NOT NULL OR NEW\.completed_at IS NOT NULL/);
  assert.match(updateBody, /IF OLD\.status IN \('pending', 'processing'\) AND NEW\.status = 'failed' THEN/);
  assert.match(updateBody, /NEW\.expected_matches_count IS DISTINCT FROM OLD\.expected_matches_count/);
  assert.match(updateBody, /IF OLD\.status = 'processing' AND NEW\.status = 'completed' THEN/);
  assert.match(updateBody, /NEW\.expected_matches_count <> OLD\.expected_matches_count/);
  assert.equal(
    (updateBody.match(/NEW\.completed_at := GREATEST\(OLD\.created_at, pg_catalog\.clock_timestamp\(\)\);/g) ?? []).length,
    2,
  );
  assert.doesNotMatch(updateBody, /OR NEW\.completed_at IS NULL/);
  assert.match(
    updateBody,
    /SELECT count\(\*\)::int\s+INTO v_match_count\s+FROM public\.company_fit_matches m\s+WHERE m\.run_id = NEW\.id\s+AND m\.student_id = NEW\.student_id;/,
  );
  assert.match(updateBody, /IF v_match_count < 1 OR v_match_count <> NEW\.expected_matches_count THEN/);
  assert.match(updateBody, /RAISE EXCEPTION 'Invalid company fit run status transition from % to %\.'/);

  // Service adapter no longer depends on Node.js wall clock for completed_at
  const serviceSrc = fs.readFileSync(path.resolve('server/services/companyFitService.ts'), 'utf8');
  assert.doesNotMatch(serviceSrc, /completed_at:\s*new Date\(\)\.toISOString\(\)/);
});

test('migration 007 prevents match over-insertion using row locking and AFTER INSERT batch enforcement', () => {
  const sql = fs.readFileSync(path.resolve('supabase/migrations/007_company_fit.sql'), 'utf8');

  const beforeInsertBody = extractFunctionBody(sql, 'enforce_company_fit_match_insert');
  assert.match(beforeInsertBody, /SELECT r\.status, r\.expected_matches_count, r\.created_at/);
  assert.match(beforeInsertBody, /WHERE r\.id = NEW\.run_id\s+AND r\.student_id = NEW\.student_id\s+FOR UPDATE;/);
  assert.match(beforeInsertBody, /USING ERRCODE = '23503';/);
  assert.match(beforeInsertBody, /IF v_status <> 'processing' OR v_expected_count IS NULL THEN/);
  assert.match(beforeInsertBody, /IF NEW\.rank_order > v_expected_count THEN/);
  assert.match(beforeInsertBody, /NEW\.created_at := GREATEST\(v_run_created_at, pg_catalog\.clock_timestamp\(\)\);/);

  const afterFnDecl = sql.match(
    /CREATE OR REPLACE FUNCTION public\.enforce_company_fit_match_count_limit\(\)[\s\S]*?\$\$;/,
  );
  assert.ok(afterFnDecl, 'Missing enforce_company_fit_match_count_limit()');
  assert.match(afterFnDecl[0], /SECURITY DEFINER/);
  assert.match(afterFnDecl[0], /SET search_path = pg_catalog, public/);

  const afterInsertBody = extractFunctionBody(sql, 'enforce_company_fit_match_count_limit');
  assert.match(afterInsertBody, /WHERE r\.id = NEW\.run_id\s+AND r\.student_id = NEW\.student_id\s+FOR UPDATE;/);
  assert.match(afterInsertBody, /IF v_status <> 'processing' OR v_expected_count IS NULL THEN/);
  assert.match(
    afterInsertBody,
    /SELECT count\(\*\)::int\s+INTO v_total_count\s+FROM public\.company_fit_matches m\s+WHERE m\.run_id = NEW\.run_id\s+AND m\.student_id = NEW\.student_id;/,
  );
  assert.match(afterInsertBody, /IF v_total_count > v_expected_count THEN/);
  assert.match(afterInsertBody, /USING ERRCODE = '23514';/);

  assert.match(
    sql,
    /CREATE TRIGGER trg_company_fit_matches_after_insert[\s\S]*?AFTER INSERT ON public\.company_fit_matches[\s\S]*?FOR EACH ROW[\s\S]*?EXECUTE FUNCTION public\.enforce_company_fit_match_count_limit\(\);/,
  );
});

test('migration 007 preserves historical matches by restricting company and role deletion', () => {
  const sql = fs.readFileSync(path.resolve('supabase/migrations/007_company_fit.sql'), 'utf8');

  // company_roles.company_id must be RESTRICT (never CASCADE) so deleting a company cannot conflict-wipe role history
  assert.match(sql, /company_id TEXT NOT NULL REFERENCES public\.company_profiles\(id\) ON DELETE RESTRICT/);
  assert.doesNotMatch(sql, /company_id TEXT NOT NULL REFERENCES public\.company_profiles\(id\) ON DELETE CASCADE/);
  // company_fit_matches.company_role_id remains RESTRICT to preserve immutable historical matches
  assert.match(sql, /company_role_id TEXT NOT NULL REFERENCES public\.company_roles\(id\) ON DELETE RESTRICT/);
  // Soft retirement via is_active remains available on both catalog tables
  assert.match(sql, /company_profiles[\s\S]*?is_active BOOLEAN NOT NULL DEFAULT true/);
  assert.match(sql, /company_roles[\s\S]*?is_active BOOLEAN NOT NULL DEFAULT true/);
});

test('reference lifecycle verifier handles clock skew, concurrent/batch match over-insertion, valid completion, invalid transitions, and cascade rules', () => {
  type Status = 'pending' | 'processing' | 'completed' | 'failed';
  interface RunRow {
    id: string;
    student_id: string;
    status: Status;
    filter_company_id: string | null;
    expected_matches_count: number | null;
    model_name: string | null;
    error_code: string | null;
    created_at: number;
    completed_at: number | null;
    scoring_version: string;
  }
  interface MatchRow {
    run_id: string;
    student_id: string;
    rank_order: number;
    linked_career_role_id: string | null;
    fit_score: number;
    created_at: number;
  }

  function validateMatchUpdate(
    oldRow: MatchRow,
    newRow: MatchRow,
    ctx: { triggerDepth: number; careerRoleExists: boolean },
  ) {
    const onlyLinkedNulled =
      oldRow.linked_career_role_id !== null &&
      newRow.linked_career_role_id === null &&
      oldRow.fit_score === newRow.fit_score;
    if (ctx.triggerDepth > 1 && onlyLinkedNulled && !ctx.careerRoleExists) {
      return;
    }
    throw new Error('42501: Company fit match records are immutable and cannot be modified.');
  }

  function validateRunUpdate(
    oldRow: RunRow,
    newRow: RunRow,
    ctx: { triggerDepth: number; companyExists: boolean; matchCount: number; dbClockNow: number },
  ): RunRow {
    const onlyFilterNulled =
      oldRow.filter_company_id !== null &&
      newRow.filter_company_id === null &&
      oldRow.status === newRow.status &&
      oldRow.expected_matches_count === newRow.expected_matches_count &&
      oldRow.model_name === newRow.model_name &&
      oldRow.error_code === newRow.error_code &&
      oldRow.created_at === newRow.created_at &&
      oldRow.completed_at === newRow.completed_at &&
      oldRow.scoring_version === newRow.scoring_version;
    if (ctx.triggerDepth > 1 && onlyFilterNulled && !ctx.companyExists) {
      return { ...newRow };
    }
    if (oldRow.filter_company_id !== newRow.filter_company_id || oldRow.scoring_version !== newRow.scoring_version) {
      throw new Error('23514: Immutable company fit run provenance fields cannot be modified.');
    }
    if (oldRow.status === 'completed' || oldRow.status === 'failed') {
      throw new Error('23514: Terminal company fit runs cannot be modified.');
    }
    if (oldRow.status === 'pending' && newRow.status === 'processing') {
      if (newRow.expected_matches_count === null || newRow.model_name !== null || newRow.error_code !== null || newRow.completed_at !== null) {
        throw new Error('23514: Invalid processing metadata.');
      }
      return { ...newRow };
    }
    if ((oldRow.status === 'pending' || oldRow.status === 'processing') && newRow.status === 'failed') {
      if (!newRow.error_code || newRow.expected_matches_count !== oldRow.expected_matches_count) {
        throw new Error('23514: Invalid failed transition.');
      }
      return { ...newRow, completed_at: Math.max(oldRow.created_at, ctx.dbClockNow) };
    }
    if (oldRow.status === 'processing' && newRow.status === 'completed') {
      if (
        newRow.expected_matches_count === null ||
        newRow.expected_matches_count !== oldRow.expected_matches_count ||
        !newRow.model_name ||
        newRow.error_code !== null ||
        ctx.matchCount < 1 ||
        ctx.matchCount !== newRow.expected_matches_count
      ) {
        throw new Error('23514: Invalid completed transition or match count mismatch.');
      }
      return { ...newRow, completed_at: Math.max(oldRow.created_at, ctx.dbClockNow) };
    }
    throw new Error(`23514: Invalid transition ${oldRow.status} -> ${newRow.status}.`);
  }

  // Serialized FOR UPDATE match insert simulator covering both single-row concurrency and multi-row batches
  function insertMatchBatch(
    runs: Map<string, RunRow>,
    matches: MatchRow[],
    batch: Array<Pick<MatchRow, 'run_id' | 'student_id' | 'rank_order' | 'linked_career_role_id' | 'fit_score'>>,
    dbClockNow: number,
  ): MatchRow[] {
    const staged = [...matches];
    for (const row of batch) {
      const parent = runs.get(row.run_id);
      if (!parent || parent.student_id !== row.student_id) {
        throw new Error('23503: Owning company fit run not found for student.');
      }
      if (parent.status !== 'processing' || parent.expected_matches_count === null) {
        throw new Error('23514: Company fit matches can only be inserted while run status is processing.');
      }
      if (row.rank_order > parent.expected_matches_count) {
        throw new Error('23514: Company fit match rank_order exceeds expected count.');
      }
      staged.push({ ...row, created_at: Math.max(parent.created_at, dbClockNow) });
    }
    // AFTER INSERT sees the full statement snapshot
    for (const row of batch) {
      const parent = runs.get(row.run_id)!;
      const total = staged.filter((m) => m.run_id === row.run_id && m.student_id === row.student_id).length;
      if (total > parent.expected_matches_count!) {
        throw new Error('23514: Company fit match count exceeds expected count.');
      }
    }
    return staged;
  }

  // Match cascade allowed only on deleted career role at depth > 1 with all other fields unchanged
  const baseMatch: MatchRow = {
    run_id: RUN_ID_1,
    student_id: STUDENT_A,
    rank_order: 1,
    linked_career_role_id: 'backend-developer',
    fit_score: 82,
    created_at: 1050,
  };
  assert.doesNotThrow(() =>
    validateMatchUpdate(baseMatch, { ...baseMatch, linked_career_role_id: null }, { triggerDepth: 2, careerRoleExists: false }),
  );
  assert.throws(
    () => validateMatchUpdate(baseMatch, { ...baseMatch, linked_career_role_id: null }, { triggerDepth: 1, careerRoleExists: false }),
    /42501/,
  );
  assert.throws(
    () => validateMatchUpdate(baseMatch, { ...baseMatch, linked_career_role_id: null }, { triggerDepth: 2, careerRoleExists: true }),
    /42501/,
  );
  assert.throws(
    () => validateMatchUpdate(baseMatch, { ...baseMatch, linked_career_role_id: null, fit_score: 99 }, { triggerDepth: 2, careerRoleExists: false }),
    /42501/,
  );

  // Clock skew tests: omitted, skewed past, or backward DB clock all normalize to >= created_at
  const pending: RunRow = {
    id: RUN_ID_1,
    student_id: STUDENT_A,
    status: 'pending',
    filter_company_id: 'sample-deccan-fintech',
    expected_matches_count: null,
    model_name: null,
    error_code: null,
    created_at: 1000,
    completed_at: null,
    scoring_version: COMPANY_FIT_SCORING_VERSION,
  };
  const processing = validateRunUpdate(
    pending,
    { ...pending, status: 'processing', expected_matches_count: 2 },
    { triggerDepth: 1, companyExists: true, matchCount: 0, dbClockNow: 1010 },
  );
  const completedFromOmitted = validateRunUpdate(
    processing,
    { ...processing, status: 'completed', model_name: 'gemini-helium', completed_at: null },
    { triggerDepth: 1, companyExists: true, matchCount: 2, dbClockNow: 1200 },
  );
  assert.equal(completedFromOmitted.completed_at, 1200);

  const completedFromPastNodeClock = validateRunUpdate(
    processing,
    { ...processing, status: 'completed', model_name: 'gemini-helium', completed_at: 500 },
    { triggerDepth: 1, companyExists: true, matchCount: 2, dbClockNow: 1250 },
  );
  assert.equal(completedFromPastNodeClock.completed_at, 1250);

  const failedBackwardDbClock = validateRunUpdate(
    pending,
    { ...pending, status: 'failed', error_code: 'TIMEOUT', completed_at: 100 },
    { triggerDepth: 1, companyExists: true, matchCount: 0, dbClockNow: 995 },
  );
  assert.equal(failedBackwardDbClock.completed_at, 1000);

  // Valid cascade on terminal run preserves DB-assigned completed_at
  assert.doesNotThrow(() =>
    validateRunUpdate(
      completedFromOmitted,
      { ...completedFromOmitted, filter_company_id: null },
      { triggerDepth: 2, companyExists: false, matchCount: 2, dbClockNow: 2000 },
    ),
  );

  // Rejected transitions & invariants
  assert.throws(() => validateRunUpdate(pending, { ...pending, status: 'completed', model_name: 'gemini-helium', expected_matches_count: 2 }, { triggerDepth: 1, companyExists: true, matchCount: 2, dbClockNow: 1200 }), /23514/);
  assert.throws(() => validateRunUpdate(processing, { ...processing, status: 'pending', expected_matches_count: null }, { triggerDepth: 1, companyExists: true, matchCount: 0, dbClockNow: 1200 }), /23514/);
  assert.throws(() => validateRunUpdate(processing, { ...processing, status: 'completed', model_name: 'gemini-helium' }, { triggerDepth: 1, companyExists: true, matchCount: 1, dbClockNow: 1200 }), /23514/);
  assert.throws(() => validateRunUpdate(processing, { ...processing, status: 'completed', model_name: 'gemini-helium' }, { triggerDepth: 1, companyExists: true, matchCount: 0, dbClockNow: 1200 }), /23514/);
  assert.throws(() => validateRunUpdate(processing, { ...processing, status: 'completed', model_name: 'gemini-helium', expected_matches_count: 1 }, { triggerDepth: 1, companyExists: true, matchCount: 1, dbClockNow: 1200 }), /23514/);
  assert.throws(() => validateRunUpdate(completedFromOmitted, { ...completedFromOmitted, status: 'failed', error_code: 'LATE' }, { triggerDepth: 1, companyExists: true, matchCount: 2, dbClockNow: 1500 }), /23514/);
  assert.throws(() => validateRunUpdate(completedFromOmitted, { ...completedFromOmitted, filter_company_id: null }, { triggerDepth: 1, companyExists: false, matchCount: 2, dbClockNow: 1500 }), /23514/);
  assert.throws(
    () => validateRunUpdate(completedFromOmitted, { ...completedFromOmitted, filter_company_id: null, scoring_version: 'v999' }, { triggerDepth: 2, companyExists: false, matchCount: 2, dbClockNow: 1500 }),
    /23514/,
  );

  // Over-insertion, rank bounds, foreign ownership, non-processing insert, and serialized concurrent inserts
  const runMap = new Map<string, RunRow>([[RUN_ID_1, pending]]);
  // Reject while pending
  assert.throws(
    () => insertMatchBatch(runMap, [], [{ run_id: RUN_ID_1, student_id: STUDENT_A, rank_order: 1, linked_career_role_id: null, fit_score: 70 }], 1010),
    /23514/,
  );
  // Move to processing with expected_matches_count = 1
  const procOne = validateRunUpdate(
    pending,
    { ...pending, status: 'processing', expected_matches_count: 1 },
    { triggerDepth: 1, companyExists: true, matchCount: 0, dbClockNow: 1010 },
  );
  runMap.set(RUN_ID_1, procOne);

  // Reject foreign student ownership
  assert.throws(
    () => insertMatchBatch(runMap, [], [{ run_id: RUN_ID_1, student_id: STUDENT_B, rank_order: 1, linked_career_role_id: null, fit_score: 70 }], 1020),
    /23503/,
  );
  // Reject rank_order exceeding expected count
  assert.throws(
    () => insertMatchBatch(runMap, [], [{ run_id: RUN_ID_1, student_id: STUDENT_A, rank_order: 2, linked_career_role_id: null, fit_score: 70 }], 1020),
    /23514/,
  );
  // Reject multi-row batch over-insertion atomically
  assert.throws(
    () =>
      insertMatchBatch(
        runMap,
        [],
        [
          { run_id: RUN_ID_1, student_id: STUDENT_A, rank_order: 1, linked_career_role_id: null, fit_score: 80 },
          { run_id: RUN_ID_1, student_id: STUDENT_A, rank_order: 1, linked_career_role_id: null, fit_score: 75 },
        ],
        1020,
      ),
    /23514/,
  );

  // Simulated concurrent inserts serialized on FOR UPDATE: first succeeds, second rejected
  const afterTxA = insertMatchBatch(
    runMap,
    [],
    [{ run_id: RUN_ID_1, student_id: STUDENT_A, rank_order: 1, linked_career_role_id: null, fit_score: 84 }],
    1020,
  );
  assert.equal(afterTxA.length, 1);
  assert.throws(
    () =>
      insertMatchBatch(
        runMap,
        afterTxA,
        [{ run_id: RUN_ID_1, student_id: STUDENT_A, rank_order: 1, linked_career_role_id: null, fit_score: 60 }],
        1021,
      ),
    /23514/,
  );
  // Complete run cleanly with DB-authoritative timestamp, then reject late insert
  const doneOne = validateRunUpdate(
    procOne,
    { ...procOne, status: 'completed', model_name: 'gemini-helium' },
    { triggerDepth: 1, companyExists: true, matchCount: afterTxA.length, dbClockNow: 1100 },
  );
  runMap.set(RUN_ID_1, doneOne);
  assert.equal(doneOne.completed_at, 1100);
  assert.throws(
    () =>
      insertMatchBatch(
        runMap,
        afterTxA,
        [{ run_id: RUN_ID_1, student_id: STUDENT_A, rank_order: 1, linked_career_role_id: null, fit_score: 50 }],
        1105,
      ),
    /23514/,
  );
});

test('deterministic scoring separates claimed vs demonstrated, rejects foreign/incomplete assessments, and honors weights', () => {
  const companiesById = new Map(COMPANY_CATALOG.map((c) => [c.id, c]));
  const backendRole = COMPANY_ROLE_CATALOG.find((r) => r.id === 'sample-deccan-backend-entry')!;

  const { snapshot, resumeProjectTechs } = buildCompanyFitEvidenceSnapshot({
    studentId: STUDENT_A,
    profile: makeProfile(),
    preferences: {
      student_id: STUDENT_A,
      career_interests: ['Backend APIs'],
      preferred_domains: ['Software Engineering'],
      target_role_ids: ['backend-developer'],
      updated_at: null,
    },
    completedResumeAnalyses: [
      makeResume(),
      makeResume({ id: 'incomplete-id', status: 'processing', completed_at: null, quality_score: 100 }),
    ],
    completedAssessments: [
      makeAssessment(),
      makeAssessment({ id: 'foreign-id', student_id: STUDENT_B, skill_id: 'data-structures-algorithms', total_score: 100 }),
      makeAssessment({ id: 'failed-id', status: 'failed', skill_id: 'git-software-engineering', total_score: 100 }),
    ],
    filters: { domain: 'Software Engineering', experience_level: null, company_id: null, data_source: null },
  });

  // Only Student A completed assessment accepted
  assert.equal(snapshot.completed_assessments.length, 1);
  assert.equal(snapshot.completed_assessments[0]?.skill_id, 'rest-apis-backend');

  const [scored] = scoreCompanyRolesDeterministically(
    [backendRole],
    companiesById,
    snapshot,
    resumeProjectTechs,
    1,
  );

  // Claimed skill stays strictly in claimed_skills, NOT matching_skills
  assert.ok(scored.claimed_skills.some((s) => s.skill === 'Authentication & Security'));
  assert.ok(!scored.matching_skills.some((s) => s.skill === 'Authentication & Security'));
  // Verified assessment + resume demonstrated + project tech populate matching_skills
  assert.ok(scored.matching_skills.some((s) => s.source === 'skill_assessment' && s.skill === 'REST APIs & Backend Design'));
  assert.ok(scored.matching_skills.some((s) => s.skill === 'SQL & Databases'));
  assert.ok(scored.matching_skills.some((s) => s.skill === 'JavaScript & TypeScript'));
  // Missing skills remain explicit
  assert.ok(scored.missing_skills.some((s) => s.skill === 'Data Structures & Algorithms'));

  // Exact formula check: round(skill*0.60 + exp*0.20 + goal*0.20)
  const expectedOverall = Math.round(
    scored.skill_evidence_score * 0.6 +
      scored.experience_fit_score * 0.2 +
      scored.goal_alignment_score * 0.2,
  );
  assert.equal(scored.fit_score, expectedOverall);
  assert.equal(scored.goal_alignment_score, 95); // target(50) + domain(25) + 2 keywords('backend','sql')(20)
  assert.equal(scored.confidence_level, 'medium');

  // With zero completed resume & zero assessments, band MUST be Limited Evidence
  const emptySnap = buildCompanyFitEvidenceSnapshot({
    studentId: STUDENT_A,
    profile: makeProfile(),
    preferences: { student_id: STUDENT_A, career_interests: [], preferred_domains: [], target_role_ids: [], updated_at: null },
    completedResumeAnalyses: [],
    completedAssessments: [],
    filters: { domain: null, experience_level: null, company_id: null, data_source: null },
  });
  const [emptyScored] = scoreCompanyRolesDeterministically([backendRole], companiesById, emptySnap.snapshot, [], 1);
  assert.equal(emptyScored.confidence_level, 'low');
  assert.equal(emptyScored.fit_band, 'Limited Evidence');
  assert.equal(emptyScored.experience_fit_score, 0);
});

test('Gemini output validator blocks fabricated hiring claims, URLs, numeric score smuggling, and claimed-skill promotion', () => {
  const validPayload = JSON.stringify({
    matches: [
      {
        company_role_id: 'sample-deccan-backend-entry',
        qualitative_explanation:
          'Your completed assessment shows strong backend API evidence, while authentication remains claimed-only without project proof.',
        improvement_areas: [
          {
            priority: 'high',
            area: 'Data Structures & Algorithms',
            suggestion: 'Complete the internal DSA diagnostic to add verified evidence.',
            linked_assessment_skill_id: 'data-structures-algorithms',
          },
        ],
        suggested_next_steps: ['Practice medium array and graph problems before retrying diagnostics.'],
      },
    ],
  });

  const claimedMap = new Map([['sample-deccan-backend-entry', ['Authentication & Security']]]);
  const parsed = parseAndValidateCompanyFitGeminiOutput(validPayload, ['sample-deccan-backend-entry'], claimedMap);
  assert.equal(parsed.size, 1);

  // Reject extra numeric score smuggling
  const smuggled = JSON.stringify({
    matches: [
      {
        ...JSON.parse(validPayload).matches[0],
        fit_score: 99,
      },
    ],
  });
  assert.throws(
    () => parseAndValidateCompanyFitGeminiOutput(smuggled, ['sample-deccan-backend-entry']),
    /INVALID_GEMINI_SCHEMA/,
  );

  // Reject external links / fabricated application URLs
  const withUrl = validPayload.replace(
    'before retrying diagnostics.',
    'and apply at https://fake-careers.example.com/job',
  );
  assert.throws(
    () => parseAndValidateCompanyFitGeminiOutput(withUrl, ['sample-deccan-backend-entry']),
    /UNSAFE_EXTERNAL_URL_REJECTED/,
  );

  // Reject fabricated hiring claim
  const withHiring = validPayload.replace(
    'strong backend API evidence',
    'that this company is actively hiring now',
  );
  assert.throws(
    () => parseAndValidateCompanyFitGeminiOutput(withHiring, ['sample-deccan-backend-entry']),
    /PROHIBITED_FABRICATION_CLAIM/,
  );

  // Reject claimed-skill promotion
  const promoted = validPayload.replace(
    'authentication remains claimed-only without project proof',
    'verified proficiency in Authentication & Security is established',
  );
  assert.throws(
    () => parseAndValidateCompanyFitGeminiOutput(promoted, ['sample-deccan-backend-entry'], claimedMap),
    /CLAIMED_SKILL_PROMOTED/,
  );
});

test('CompanyFitService handles JWT ownership, concurrency conflict, partial failure marking, and HTTP routes', async () => {
  let activeRun = false;
  let markedFailedCode: string | null = null;
  let insertedRows: CompanyFitMatchInsertRow[] = [];
  let storedDetail: CompanyFitRunDetail | null = null;

  const mockDb: CompanyFitDbAdapter = {
    hasAdminClient: () => true,
    listActiveCompanies: async () => [...COMPANY_CATALOG],
    listActiveRoles: async () => [...COMPANY_ROLE_CATALOG],
    getStudentProfile: async (_t, id) => (id === STUDENT_A ? makeProfile(STUDENT_A) : null),
    getPreferences: async () => null,
    listCompletedResumeAnalyses: async () => [makeResume()],
    listCompletedSkillAssessments: async () => [makeAssessment()],
    listAssessmentSkillNames: async () => new Map([['rest-apis-backend', 'REST APIs & Backend Design']]),
    listRuns: async (_t, id) => (id === STUDENT_A && storedDetail ? [storedDetail] : []),
    getRunDetail: async (_t, id, runId) => (id === STUDENT_A && storedDetail?.id === runId ? storedDetail : null),
    getMaxRunNumberAdmin: async () => 0,
    recoverStaleActiveRunsAdmin: async () => 0,
    hasRecentProcessingRunAdmin: async () => activeRun,
    createPendingRunAdmin: async (params) => {
      const summary: CompanyFitRunSummary = {
        id: RUN_ID_1,
        student_id: params.studentId,
        run_number: params.runNumber,
        status: 'pending',
        filter_domain: params.filterDomain,
        filter_experience_level: params.filterExperienceLevel,
        filter_company_id: params.filterCompanyId,
        expected_matches_count: null,
        scoring_version: params.scoringVersion,
        data_source_summary: params.dataSourceSummary,
        model_name: null,
        disclaimer: params.disclaimer,
        prompt_injection_flagged: false,
        error_code: null,
        created_at: new Date().toISOString(),
        completed_at: null,
      };
      storedDetail = { ...summary, evidence_snapshot: params.evidenceSnapshot, matches: [] };
      return summary;
    },
    markRunProcessingAdmin: async (params) => {
      if (storedDetail) {
        storedDetail.status = 'processing';
        storedDetail.expected_matches_count = params.expectedMatchesCount;
      }
    },
    insertMatchesAdmin: async (rows) => {
      insertedRows = rows;
      return rows.length;
    },
    markRunCompletedAdmin: async (params) => {
      if (storedDetail) {
        storedDetail.status = 'completed';
        storedDetail.model_name = params.modelName;
        storedDetail.completed_at = new Date().toISOString();
        storedDetail.matches = insertedRows.map((r, i) => ({
          id: `match-${i}`,
          run_id: r.run_id,
          company_role_id: r.company_role_id,
          linked_career_role_id: r.linked_career_role_id,
          rank_order: r.rank_order,
          fit_score: r.fit_score,
          skill_evidence_score: r.skill_evidence_score,
          experience_fit_score: r.experience_fit_score,
          goal_alignment_score: r.goal_alignment_score,
          fit_band: r.fit_band,
          confidence_level: r.confidence_level,
          matching_skills: r.matching_skills,
          claimed_skills: r.claimed_skills,
          missing_skills: r.missing_skills,
          experience_evidence: r.experience_evidence,
          qualitative_explanation: r.qualitative_explanation,
          improvement_areas: r.improvement_areas,
          suggested_next_steps: r.suggested_next_steps,
          company_role: null,
          created_at: new Date().toISOString(),
        }));
      }
    },
    markRunFailedAdmin: async (params) => {
      markedFailedCode = params.errorCode;
      if (storedDetail) {
        storedDetail.status = 'failed';
        storedDetail.error_code = params.errorCode;
        storedDetail.completed_at = new Date().toISOString();
      }
      return true;
    },
  };

  // Active run concurrency block
  activeRun = true;
  const serviceConflict = createCompanyFitService(mockDb, {
    generateQualitativeNarrative: async () => ({ text: '{}', model: 'gemini-helium', injectionFlagged: false }),
  });
  await assert.rejects(
    () => serviceConflict.generateMatches('tok', STUDENT_A, { max_matches: 1 }),
    /already in progress/i,
  );
  activeRun = false;

  // Partial/invalid Gemini output marks run failed cleanly
  const serviceBadAi = createCompanyFitService(mockDb, {
    generateQualitativeNarrative: async () => ({ text: 'not json', model: 'gemini-helium', injectionFlagged: false }),
  });
  await assert.rejects(
    () => serviceBadAi.generateMatches('tok', STUDENT_A, { company_id: 'sample-deccan-fintech', max_matches: 1 }),
    /invalid or policy-rejected/i,
  );
  assert.equal(markedFailedCode, 'INVALID_GEMINI_OUTPUT');

  // Happy path generates deterministic score + qualitative narrative
  const serviceOk = createCompanyFitService(mockDb, {
    generateQualitativeNarrative: async () => ({
      text: JSON.stringify({
        matches: [
          {
            company_role_id: 'sample-deccan-backend-entry',
            qualitative_explanation:
              'Backend API evidence is verified via diagnostic assessment, while authentication requires practical proof.',
            improvement_areas: [
              {
                priority: 'high',
                area: 'Algorithms',
                suggestion: 'Complete the DSA diagnostic next.',
                linked_assessment_skill_id: 'data-structures-algorithms',
              },
            ],
            suggested_next_steps: ['Build a small auth-protected API project.'],
          },
        ],
      }),
      model: 'gemini-helium',
      injectionFlagged: false,
    }),
  });
  const okRun = await serviceOk.generateMatches('tok', STUDENT_A, {
    domain: 'Software Engineering',
    company_id: 'sample-deccan-fintech',
    max_matches: 1,
  });
  assert.equal(okRun.status, 'completed');
  assert.equal(okRun.scoring_version, COMPANY_FIT_SCORING_VERSION);
  assert.equal(okRun.matches.length, 1);

  // HTTP router tests: auth, validation, cross-student 404, no-store
  const app = express();
  app.use(express.json());
  app.use(
    '/api/company-fit',
    createCompanyFitRouter(DUMMY_ENV, undefined, {
      service: serviceOk,
      requireAuth: (req, res, next) => {
        const hdr = req.header('authorization');
        if (!hdr) {
          res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Missing auth' } });
          return;
        }
        const uid = hdr.includes('student-b') ? STUDENT_B : STUDENT_A;
        (req as express.Request & { accessToken: string; authUser: { id: string } }).accessToken = hdr;
        (req as express.Request & { accessToken: string; authUser: { id: string } }).authUser = { id: uid };
        next();
      },
    }),
  );
  app.use(errorHandler);

  const server = app.listen(0);
  const { port } = server.address() as { port: number };
  const base = `http://127.0.0.1:${port}/api/company-fit`;

  try {
    const unauth = await fetch(`${base}/roles`);
    assert.equal(unauth.status, 401);

    const rolesRes = await fetch(`${base}/roles?domain=Security&skill=OWASP`, {
      headers: { Authorization: 'Bearer student-a' },
    });
    assert.equal(rolesRes.status, 200);
    assert.equal(rolesRes.headers.get('cache-control'), 'no-store');
    const rolesBody = (await rolesRes.json()) as { roles: Array<{ domain: string }> };
    assert.ok(rolesBody.roles.length >= 1);
    assert.ok(rolesBody.roles.every((r) => r.domain === 'Security'));

    const badRunId = await fetch(`${base}/matches/not-a-uuid`, {
      headers: { Authorization: 'Bearer student-a' },
    });
    assert.equal(badRunId.status, 400);

    const crossStudent = await fetch(`${base}/matches/${RUN_ID_1}`, {
      headers: { Authorization: 'Bearer student-b' },
    });
    assert.equal(crossStudent.status, 404);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Company Fit frontend helpers and components enforce safe URLs, zero popups, and honest tracker formatting', () => {
  assert.equal(isSafeExternalSourceUrl('https://jobs.example.org/listing'), true);
  assert.equal(isSafeExternalSourceUrl('http://insecure.example.org'), false);
  assert.equal(isSafeExternalSourceUrl('javascript:alert(1)'), false);
  assert.equal(isSafeExternalSourceUrl(null), false);

  assert.equal(formatCompanyFitTrackerSummary(null, null), 'Not evaluated yet');
  assert.equal(formatCompanyFitTrackerSummary(null, 'processing'), 'Matching in progress');
  assert.equal(
    formatCompanyFitTrackerSummary(
      {
        run_id: RUN_ID_1,
        run_number: 2,
        completed_at: '2026-02-01T00:00:00.000Z',
        scoring_version: COMPANY_FIT_SCORING_VERSION,
        top_match_title: 'Backend Software Engineer I (Sample)',
        top_company_name: 'Deccan FinTech Systems (Sample)',
        top_fit_score: 78,
        top_fit_band: 'Strong Fit',
        data_source_summary: 'curated_sample_only',
        matches_count: 4,
      },
      'completed',
    ),
    'Run #2 · 78/100 (Strong Fit)',
  );

  for (const file of [
    'src/pages/CompanyFitPage.tsx',
    'src/components/companyFit/CompanyFitDetailPanel.tsx',
    'src/components/companyFit/CompanyRoleCatalogPanel.tsx',
    'src/components/companyFit/CompanyFitHistoryPanel.tsx',
  ]) {
    const content = fs.readFileSync(path.resolve(file), 'utf8');
    assert.doesNotMatch(content, /dangerouslySetInnerHTML|innerHTML|window\.alert|window\.confirm|window\.open/);
  }
});
