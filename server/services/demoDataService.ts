import type { Request, Response } from 'express';
import {
  DEMO_ASSESSMENT_DETAILS,
  DEMO_ASSESSMENT_SKILLS,
  DEMO_ASSESSMENT_SUMMARIES,
  DEMO_CAREER_PROFILE_RESPONSE,
  DEMO_CAREER_ROLES,
  DEMO_CAREER_RUN_DETAIL,
  DEMO_CAREER_RUN_SUMMARY,
  DEMO_COMPANIES,
  DEMO_COMPANY_FIT_CONTEXT,
  DEMO_COMPANY_FIT_RUN_DETAIL,
  DEMO_COMPANY_FIT_RUN_SUMMARY,
  DEMO_COMPANY_ROLES,
  DEMO_IDS,
  DEMO_MENTOR_CONTEXT_RESPONSE,
  DEMO_MENTOR_SESSION_DETAILS,
  DEMO_MENTOR_SESSION_SUMMARIES,
  DEMO_MOCK_INTERVIEW_CONTEXT,
  DEMO_MOCK_INTERVIEW_DETAIL,
  DEMO_MOCK_INTERVIEW_SUMMARY,
  DEMO_RESUME_ANALYSES,
  DEMO_RESUME_DETAIL,
  DEMO_RESUMES,
  DEMO_ROADMAP_CONTEXT,
  DEMO_ROADMAP_DETAIL,
  DEMO_ROADMAP_SUMMARY,
  DEMO_SAMPLE_RESUME_DOCUMENT,
  DEMO_STUDENT_PROFILE,
} from '../data/demoDataset.ts';
import { COMPANY_DATA_SOURCE_NOTICE, COMPANY_PROVIDERS } from '../data/companyCatalog.ts';
import type { CompanyCatalogFiltersResponse, CompanyProfileRecord, CompanyRoleListingRecord } from '../../shared/types.ts';
import type { ServerEnvConfig } from '../config/env.ts';

function normalizePath(reqPath: string): string {
  // Strip trailing slashes except root
  const trimmed = reqPath.replace(/\/+$/, '');
  return trimmed || '/';
}

function getStringQuery(req: Request, key: string): string {
  const raw = req.query[key];
  return typeof raw === 'string' ? raw.trim() : '';
}

function sendNotFound(res: Response, code: string, message: string): void {
  res.status(404).json({ error: { code, message } });
}

function filterDemoCatalog(req: Request): CompanyCatalogFiltersResponse {
  const domain = getStringQuery(req, 'domain').toLowerCase();
  const companyId = getStringQuery(req, 'company_id');
  const roleId = getStringQuery(req, 'role_id');
  const skill = getStringQuery(req, 'skill').toLowerCase();
  const experienceLevel = getStringQuery(req, 'experience_level').toLowerCase();
  const dataSource = getStringQuery(req, 'data_source').toLowerCase();
  const search = getStringQuery(req, 'search').toLowerCase();

  let roles: CompanyRoleListingRecord[] = [...DEMO_COMPANY_ROLES];

  if (domain) {
    roles = roles.filter((r) => r.domain.toLowerCase() === domain);
  }
  if (companyId) {
    roles = roles.filter((r) => r.company_id === companyId);
  }
  if (roleId) {
    roles = roles.filter((r) => r.career_role_id === roleId || r.id === roleId);
  }
  if (experienceLevel) {
    roles = roles.filter((r) => r.experience_level.toLowerCase() === experienceLevel);
  }
  if (dataSource) {
    roles = roles.filter((r) => r.data_source.toLowerCase() === dataSource);
  }
  if (skill) {
    roles = roles.filter(
      (r) =>
        r.required_skills.some(
          (reqSkill) =>
            reqSkill.name.toLowerCase().includes(skill) ||
            (reqSkill.aliases ?? []).some((alias) => alias.toLowerCase().includes(skill)),
        ) || r.preferred_skills.some((ps) => ps.toLowerCase().includes(skill)),
    );
  }
  if (search) {
    roles = roles.filter(
      (r) =>
        r.title.toLowerCase().includes(search) ||
        r.company_name.toLowerCase().includes(search) ||
        r.domain.toLowerCase().includes(search) ||
        r.overview.toLowerCase().includes(search) ||
        r.required_skills.some((reqSkill) => reqSkill.name.toLowerCase().includes(search)),
    );
  }

  let companies: CompanyProfileRecord[] = [...DEMO_COMPANIES];
  if (companyId) {
    companies = companies.filter((c) => c.id === companyId);
  }
  if (dataSource) {
    companies = companies.filter((c) => c.data_source.toLowerCase() === dataSource);
  }
  if (domain || roleId || skill || experienceLevel || search) {
    const matchedCompanyIds = new Set(roles.map((r) => r.company_id));
    companies = companies.filter((c) => matchedCompanyIds.has(c.id));
  }

  return {
    companies,
    roles,
    providers: [...COMPANY_PROVIDERS],
    data_source_notice: COMPANY_DATA_SOURCE_NOTICE,
  };
}

/**
 * Serves strictly isolated synthetic GET responses for verified Judge Demo sessions.
 * Never accesses Supabase database tables, storage buckets, or Gemini.
 * Unknown IDs always return 404 to guarantee zero cross-student record exposure.
 */
export function serveDemoGetRequest(req: Request, res: Response, env: ServerEnvConfig): void {
  const path = normalizePath(req.path);

  // Sample Resume Document (demo-only read endpoint)
  if (path === '/demo/sample-resume') {
    res.json({ sample_resume: DEMO_SAMPLE_RESUME_DOCUMENT });
    return;
  }

  // Student Profile & Diagnostics
  if (path === '/student/profile') {
    res.json({ profile: DEMO_STUDENT_PROFILE });
    return;
  }

  if (path === '/diagnostics/status') {
    res.json({
      timestamp: new Date().toISOString(),
      supabase: {
        configured: Boolean(env.supabaseUrl && env.supabaseAnonKey),
        reachable: true,
        profileFound: true,
        latencyMs: 1,
        errorCode: null,
      },
      gemini: {
        configured: Boolean(env.geminiApiKey),
        model: env.geminiModel,
      },
    });
    return;
  }

  // Module 1: Resumes
  if (path === '/resumes') {
    res.json({ resumes: DEMO_RESUMES });
    return;
  }

  const resumeAnalysesMatch = path.match(/^\/resumes\/([^/]+)\/analyses$/);
  if (resumeAnalysesMatch) {
    const id = decodeURIComponent(resumeAnalysesMatch[1]);
    if (id !== DEMO_IDS.resume) {
      sendNotFound(res, 'RESUME_NOT_FOUND', 'Resume not found in demo workspace.');
      return;
    }
    res.json({ analyses: DEMO_RESUME_ANALYSES });
    return;
  }

  const resumeDetailMatch = path.match(/^\/resumes\/([^/]+)$/);
  if (resumeDetailMatch) {
    const id = decodeURIComponent(resumeDetailMatch[1]);
    if (id !== DEMO_IDS.resume) {
      sendNotFound(res, 'RESUME_NOT_FOUND', 'Resume not found in demo workspace.');
      return;
    }
    res.json({ resume: DEMO_RESUME_DETAIL });
    return;
  }

  // Module 2: Skill Assessments
  if (path === '/assessments/skills') {
    res.json({ skills: DEMO_ASSESSMENT_SKILLS });
    return;
  }

  if (path === '/assessments') {
    const skillId = getStringQuery(req, 'skill_id');
    const assessments = skillId
      ? DEMO_ASSESSMENT_SUMMARIES.filter((a) => a.skill_id === skillId)
      : DEMO_ASSESSMENT_SUMMARIES;
    res.json({ assessments });
    return;
  }

  const assessmentDetailMatch = path.match(/^\/assessments\/([^/]+)$/);
  if (assessmentDetailMatch) {
    const id = decodeURIComponent(assessmentDetailMatch[1]);
    const found = DEMO_ASSESSMENT_DETAILS.find((a) => a.id === id);
    if (!found) {
      sendNotFound(res, 'ASSESSMENT_NOT_FOUND', 'Assessment attempt not found in demo workspace.');
      return;
    }
    res.json({ assessment: found });
    return;
  }

  // Module 3: Career Recommendations
  if (path === '/careers/roles') {
    res.json({ roles: DEMO_CAREER_ROLES });
    return;
  }

  if (path === '/careers/profile') {
    res.json(DEMO_CAREER_PROFILE_RESPONSE);
    return;
  }

  if (path === '/careers/recommendations') {
    res.json({ runs: [DEMO_CAREER_RUN_SUMMARY] });
    return;
  }

  const careerRunMatch = path.match(/^\/careers\/recommendations\/([^/]+)$/);
  if (careerRunMatch) {
    const runId = decodeURIComponent(careerRunMatch[1]);
    if (runId !== DEMO_IDS.careerRun) {
      sendNotFound(res, 'RUN_NOT_FOUND', 'Career recommendation run not found in demo workspace.');
      return;
    }
    res.json({ run: DEMO_CAREER_RUN_DETAIL });
    return;
  }

  // Module 4: Learning Roadmap
  if (path === '/roadmaps/context') {
    res.json(DEMO_ROADMAP_CONTEXT);
    return;
  }

  if (path === '/roadmaps') {
    res.json({ roadmaps: [DEMO_ROADMAP_SUMMARY] });
    return;
  }

  const roadmapDetailMatch = path.match(/^\/roadmaps\/([^/]+)$/);
  if (roadmapDetailMatch) {
    const roadmapId = decodeURIComponent(roadmapDetailMatch[1]);
    if (roadmapId !== DEMO_IDS.roadmapRun) {
      sendNotFound(res, 'ROADMAP_NOT_FOUND', 'Learning roadmap not found in demo workspace.');
      return;
    }
    res.json({ roadmap: DEMO_ROADMAP_DETAIL });
    return;
  }

  // Module 5: AI Mentor
  if (path === '/mentor/context') {
    res.json(DEMO_MENTOR_CONTEXT_RESPONSE);
    return;
  }

  if (path === '/mentor/sessions') {
    const statusFilter = getStringQuery(req, 'status');
    const sessions = statusFilter
      ? DEMO_MENTOR_SESSION_SUMMARIES.filter((s) => s.status === statusFilter)
      : DEMO_MENTOR_SESSION_SUMMARIES;
    res.json({ sessions });
    return;
  }

  const mentorSessionMatch = path.match(/^\/mentor\/sessions\/([^/]+)$/);
  if (mentorSessionMatch) {
    const sessionId = decodeURIComponent(mentorSessionMatch[1]);
    const found = DEMO_MENTOR_SESSION_DETAILS.find((s) => s.id === sessionId);
    if (!found) {
      sendNotFound(res, 'SESSION_NOT_FOUND', 'Mentor session not found in demo workspace.');
      return;
    }
    res.json({ session: found });
    return;
  }

  // Module 6: Company Fit & Candidate Matching
  if (path === '/company-fit/companies' || path === '/company-fit/roles') {
    res.json(filterDemoCatalog(req));
    return;
  }

  if (path === '/company-fit/context') {
    res.json(DEMO_COMPANY_FIT_CONTEXT);
    return;
  }

  if (path === '/company-fit/matches') {
    res.json({ runs: [DEMO_COMPANY_FIT_RUN_SUMMARY] });
    return;
  }

  const companyFitRunMatch = path.match(/^\/company-fit\/matches\/([^/]+)$/);
  if (companyFitRunMatch) {
    const runId = decodeURIComponent(companyFitRunMatch[1]);
    if (runId !== DEMO_IDS.companyFitRun) {
      sendNotFound(res, 'RUN_NOT_FOUND', 'Company Fit run not found in demo workspace.');
      return;
    }
    res.json({ run: DEMO_COMPANY_FIT_RUN_DETAIL });
    return;
  }

  // Mock Interview Module
  if (path === '/mock-interviews/context') {
    res.json(DEMO_MOCK_INTERVIEW_CONTEXT);
    return;
  }

  if (path === '/mock-interviews') {
    res.json({ sessions: [DEMO_MOCK_INTERVIEW_SUMMARY] });
    return;
  }

  const mockInterviewDetailMatch = path.match(/^\/mock-interviews\/([^/]+)$/);
  if (mockInterviewDetailMatch) {
    const sessionId = decodeURIComponent(mockInterviewDetailMatch[1]);
    if (sessionId !== DEMO_IDS.mockInterviewCompleted) {
      sendNotFound(res, 'INTERVIEW_NOT_FOUND', 'Mock interview session not found.');
      return;
    }
    res.json({ session: DEMO_MOCK_INTERVIEW_DETAIL });
    return;
  }

  sendNotFound(res, 'NOT_FOUND', 'Resource not found in demo workspace.');
}
