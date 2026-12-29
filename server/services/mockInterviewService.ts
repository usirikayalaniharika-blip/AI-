import {
  MOCK_INTERVIEW_DEFAULT_QUESTIONS,
  MOCK_INTERVIEW_DIFFICULTIES,
  MOCK_INTERVIEW_MAX_TURNS,
  MOCK_INTERVIEW_ROLES,
  MOCK_INTERVIEW_TYPES,
  type MockInterviewContextResponse,
  type MockInterviewContextSnapshot,
  type MockInterviewDifficulty,
  type MockInterviewReport,
  type MockInterviewRole,
  type MockInterviewSessionDetail,
  type MockInterviewSessionSummary,
  type MockInterviewStatus,
  type MockInterviewTurn,
  type MockInterviewTurnFeedback,
  type MockInterviewType,
  type ProficiencyBand,
  type ResumeAnalysisRecord,
  type SkillAssessmentSummary,
  type StartMockInterviewRequest,
  type StudentProfile,
} from '../../shared/types.ts';
import type { ServerEnvConfig } from '../config/env.ts';
import { HttpError } from '../middleware/errorHandler.ts';
import { GeminiService, GeminiServiceError } from './geminiService.ts';
import {
  createScopedSupabaseClient,
  getSupabaseAdminClient,
} from './supabaseService.ts';
import {
  buildEvaluateAnswerPrompt,
  buildFinalReportPrompt,
  buildGenerateQuestionPrompt,
  detectInterviewPromptInjection,
  GEMINI_INTERVIEW_FEEDBACK_SCHEMA,
  GEMINI_INTERVIEW_QUESTION_SCHEMA,
  GEMINI_INTERVIEW_REPORT_SCHEMA,
  MOCK_INTERVIEW_DISCLAIMER,
  parseFeedbackOutput,
  parseQuestionOutput,
  parseReportOutput,
} from '../utils/mockInterviewSchema.ts';

const INTERVIEW_SCHEMA_ERROR_CODES = new Set([
  'GEMINI_OUTPUT_TOO_LARGE',
  'INVALID_GEMINI_JSON',
  'INVALID_GEMINI_SCHEMA',
  'PROHIBITED_RESOURCE_URL',
]);

function isMissingTableError(code: string | undefined): boolean {
  return code === 'PGRST205' || code === '42P01';
}

function mapDbError(error: { code?: string; message?: string }, label: string): HttpError {
  const code = error.code ?? 'DB_ERROR';
  if (isMissingTableError(code)) {
    return new HttpError(
      503,
      'SCHEMA_NOT_READY',
      `Database tables for ${label} are not set up yet. Apply supabase/migrations/008_mock_interviews.sql in Supabase SQL Editor, then retry.`,
    );
  }
  if (code === '42501') {
    return new HttpError(403, 'ACCESS_DENIED', `Permission denied while accessing ${label}.`);
  }
  if (code === '23505') {
    return new HttpError(409, 'CONFLICT', `Concurrent update conflict on ${label}. Please retry.`);
  }
  if (code === '23514' || code === '22P02') {
    return new HttpError(400, 'INVALID_DATA', `Invalid data rejected for ${label}.`);
  }
  console.error(`[VidyaGuide AI] Mock Interview DB error on ${label}: ${code}`);
  return new HttpError(500, 'DATABASE_ERROR', `Unable to process ${label}.`);
}

function normalizeSessionRow(row: Record<string, unknown>): MockInterviewSessionSummary {
  return {
    id: String(row.id ?? ''),
    student_id: String(row.student_id ?? ''),
    target_role: String(row.target_role ?? 'Backend Developer') as MockInterviewRole,
    difficulty: String(row.difficulty ?? 'Intermediate') as MockInterviewDifficulty,
    interview_type: String(row.interview_type ?? 'Mixed') as MockInterviewType,
    status: String(row.status ?? 'active') as MockInterviewStatus,
    total_questions: Number(row.total_questions ?? MOCK_INTERVIEW_DEFAULT_QUESTIONS),
    questions_asked: Number(row.questions_asked ?? 0),
    answers_submitted: Number(row.answers_submitted ?? 0),
    overall_score: typeof row.overall_score === 'number' ? row.overall_score : null,
    model_name: typeof row.model_name === 'string' ? row.model_name : null,
    prompt_injection_flagged: Boolean(row.prompt_injection_flagged),
    started_at: String(row.started_at ?? ''),
    completed_at: typeof row.completed_at === 'string' ? row.completed_at : null,
    updated_at: String(row.updated_at ?? ''),
  };
}

function normalizeTurnRow(row: Record<string, unknown>): MockInterviewTurn {
  return {
    id: String(row.id ?? ''),
    session_id: String(row.session_id ?? ''),
    student_id: String(row.student_id ?? ''),
    turn_number: Number(row.turn_number ?? 1),
    question_number: Number(row.question_number ?? 1),
    is_follow_up: Boolean(row.is_follow_up),
    question_category: String(row.question_category ?? 'General'),
    focus_skill: typeof row.focus_skill === 'string' ? row.focus_skill : null,
    question_text: String(row.question_text ?? ''),
    answer_text: typeof row.answer_text === 'string' ? row.answer_text : null,
    feedback:
      row.feedback && typeof row.feedback === 'object'
        ? (row.feedback as MockInterviewTurnFeedback)
        : null,
    answered_at: typeof row.answered_at === 'string' ? row.answered_at : null,
    created_at: String(row.created_at ?? ''),
  };
}

export function buildMockInterviewContextSnapshot(params: {
  studentId: string;
  profile: StudentProfile | null;
  completedResumeAnalyses: ResumeAnalysisRecord[];
  completedAssessments: SkillAssessmentSummary[];
  skillNameById: Map<string, string>;
}): MockInterviewContextSnapshot {
  const latestResume =
    params.completedResumeAnalyses
      .filter((a) => a.status === 'completed')
      .sort((a, b) => (b.completed_at ?? b.created_at).localeCompare(a.completed_at ?? a.created_at))[0] ??
    null;

  const demonstratedSet = new Set<string>();
  const claimedSet = new Set<string>();
  if (latestResume?.extracted_data) {
    for (const s of latestResume.extracted_data.technical_skills ?? []) {
      if (s.classification === 'demonstrated' || s.classification === 'verified') {
        demonstratedSet.add(s.skill);
      } else {
        claimedSet.add(s.skill);
      }
    }
    for (const s of latestResume.extracted_data.soft_skills ?? []) {
      if (s.classification === 'demonstrated' || s.classification === 'verified') {
        demonstratedSet.add(s.skill);
      }
    }
  }

  const ownedAssessments = params.completedAssessments.filter(
    (a) => a.status === 'completed' && a.student_id === params.studentId && typeof a.total_score === 'number',
  );

  // Deduplicate keeping highest-scoring attempt per skill
  const bestBySkill = new Map<string, SkillAssessmentSummary>();
  for (const a of ownedAssessments) {
    const existing = bestBySkill.get(a.skill_id);
    if (!existing || (a.total_score ?? 0) > (existing.total_score ?? 0)) {
      bestBySkill.set(a.skill_id, a);
    }
  }

  const completedAssessmentSummaries = Array.from(bestBySkill.values()).map((a) => ({
    skill_id: a.skill_id,
    skill_name: params.skillNameById.get(a.skill_id) ?? a.skill_name ?? a.skill_id,
    total_score: a.total_score ?? 0,
    proficiency_band: (a.proficiency_band ?? 'Developing') as ProficiencyBand,
    areas_for_improvement: (a.result_summary?.areas_for_improvement ?? []).slice(0, 3),
  }));

  const missingEvidence: string[] = [];
  if (!params.profile) {
    missingEvidence.push('Complete your student profile for branch and career goal personalization.');
  }
  if (!latestResume) {
    missingEvidence.push('No completed resume analysis yet; questions will focus on your selected role.');
  }
  if (completedAssessmentSummaries.length === 0) {
    missingEvidence.push('No completed skill assessments yet.');
  }

  return {
    profile_available: Boolean(params.profile),
    branch: params.profile?.branch ?? null,
    academic_year: params.profile?.academic_year ?? null,
    primary_career_interest: params.profile?.career_interest ?? null,
    has_resume_evidence: Boolean(latestResume),
    resume_career_role: latestResume?.career_role ?? null,
    resume_quality_score: latestResume?.quality_score ?? null,
    demonstrated_skills: Array.from(demonstratedSet).slice(0, 15),
    claimed_skills: Array.from(claimedSet).slice(0, 10),
    completed_assessments: completedAssessmentSummaries,
    missing_evidence: missingEvidence,
    generated_from_completed_only: true,
    captured_at: new Date().toISOString(),
  };
}

export interface MockInterviewDbAdapter {
  hasAdminClient(): boolean;
  getStudentProfile(accessToken: string, studentId: string): Promise<StudentProfile | null>;
  listCompletedResumeAnalyses(
    accessToken: string,
    studentId: string,
  ): Promise<ResumeAnalysisRecord[]>;
  listCompletedAssessments(
    accessToken: string,
    studentId: string,
  ): Promise<SkillAssessmentSummary[]>;
  listSkillNames(accessToken: string): Promise<Map<string, string>>;
  listSessions(accessToken: string, studentId: string): Promise<MockInterviewSessionSummary[]>;
  getSessionRow(
    accessToken: string,
    studentId: string,
    sessionId: string,
  ): Promise<
    | (MockInterviewSessionSummary & {
        context_snapshot: MockInterviewContextSnapshot;
        report: MockInterviewReport | null;
      })
    | null
  >;
  listTurns(
    accessToken: string,
    studentId: string,
    sessionId: string,
  ): Promise<MockInterviewTurn[]>;
  createSessionWithFirstTurnAdmin(params: {
    studentId: string;
    targetRole: MockInterviewRole;
    difficulty: MockInterviewDifficulty;
    interviewType: MockInterviewType;
    totalQuestions: number;
    contextSnapshot: MockInterviewContextSnapshot;
    modelName: string;
    firstQuestion: {
      question_text: string;
      question_category: string;
      focus_skill: string | null;
    };
  }): Promise<MockInterviewSessionDetail>;
  saveTurnAnswerAdmin(params: {
    sessionId: string;
    studentId: string;
    turnId: string;
    answerText: string;
    feedback: MockInterviewTurnFeedback;
    nextAnswersCount: number;
    injectionFlagged: boolean;
  }): Promise<MockInterviewTurn>;
  appendTurnAdmin(params: {
    sessionId: string;
    studentId: string;
    turnNumber: number;
    questionNumber: number;
    isFollowUp: boolean;
    questionCategory: string;
    focusSkill: string | null;
    questionText: string;
    nextQuestionsAsked: number;
  }): Promise<MockInterviewTurn>;
  finalizeSessionAdmin(params: {
    sessionId: string;
    studentId: string;
    status: 'completed' | 'ended';
    overallScore: number | null;
    report: MockInterviewReport | null;
    modelName: string | null;
  }): Promise<MockInterviewSessionSummary>;
  deleteSession(accessToken: string, studentId: string, sessionId: string): Promise<boolean>;
}

export interface MockInterviewAiGenerator {
  generateQuestion(params: {
    targetRole: MockInterviewRole;
    difficulty: MockInterviewDifficulty;
    interviewType: MockInterviewType;
    questionNumber: number;
    totalQuestions: number;
    context: MockInterviewContextSnapshot;
    previousTurns: MockInterviewTurn[];
  }): Promise<{
    question_text: string;
    question_category: string;
    focus_skill: string | null;
    model: string;
  }>;
  evaluateAnswer(params: {
    targetRole: MockInterviewRole;
    difficulty: MockInterviewDifficulty;
    interviewType: MockInterviewType;
    turn: MockInterviewTurn;
    answer: string;
    allowFollowUp: boolean;
    context: MockInterviewContextSnapshot;
  }): Promise<{
    feedback: MockInterviewTurnFeedback;
    model: string;
    injectionFlagged: boolean;
  }>;
  generateReport(params: {
    targetRole: MockInterviewRole;
    difficulty: MockInterviewDifficulty;
    interviewType: MockInterviewType;
    turns: MockInterviewTurn[];
    context: MockInterviewContextSnapshot;
  }): Promise<{
    report: MockInterviewReport;
    model: string;
  }>;
}

export interface MockInterviewService {
  getContext(accessToken: string, studentId: string): Promise<MockInterviewContextResponse>;
  listSessions(accessToken: string, studentId: string): Promise<MockInterviewSessionSummary[]>;
  getSessionDetail(
    accessToken: string,
    studentId: string,
    sessionId: string,
  ): Promise<MockInterviewSessionDetail>;
  startSession(
    accessToken: string,
    studentId: string,
    input: StartMockInterviewRequest,
  ): Promise<MockInterviewSessionDetail>;
  submitAnswer(
    accessToken: string,
    studentId: string,
    sessionId: string,
    turnId: string,
    answer: string,
  ): Promise<MockInterviewSessionDetail>;
  nextQuestion(
    accessToken: string,
    studentId: string,
    sessionId: string,
  ): Promise<MockInterviewSessionDetail>;
  endSession(
    accessToken: string,
    studentId: string,
    sessionId: string,
  ): Promise<MockInterviewSessionDetail>;
  deleteSession(accessToken: string, studentId: string, sessionId: string): Promise<void>;
}

function handleAiError(err: unknown): HttpError {
  if (err instanceof HttpError) return err;
  if (err instanceof GeminiServiceError) {
    return new HttpError(err.httpStatus, err.code, err.message);
  }
  if (err instanceof Error && INTERVIEW_SCHEMA_ERROR_CODES.has(err.message)) {
    return new HttpError(
      502,
      err.message,
      'The AI interviewer returned an unexpected response format. Please try again.',
    );
  }
  return new HttpError(
    502,
    'MOCK_INTERVIEW_AI_ERROR',
    'Unable to generate AI interview response right now. Please try again.',
  );
}

export function createMockInterviewService(
  db: MockInterviewDbAdapter,
  ai: MockInterviewAiGenerator,
): MockInterviewService {
  const buildEvidence = async (
    accessToken: string,
    studentId: string,
  ): Promise<MockInterviewContextSnapshot> => {
    const [profile, completedResumeAnalyses, completedAssessments, skillNameById] =
      await Promise.all([
        db.getStudentProfile(accessToken, studentId).catch(() => null),
        db.listCompletedResumeAnalyses(accessToken, studentId).catch(() => []),
        db.listCompletedAssessments(accessToken, studentId).catch(() => []),
        db.listSkillNames(accessToken).catch(() => new Map<string, string>()),
      ]);

    return buildMockInterviewContextSnapshot({
      studentId,
      profile,
      completedResumeAnalyses,
      completedAssessments,
      skillNameById,
    });
  };

  const requireAdminDb = () => {
    if (!db.hasAdminClient()) {
      throw new HttpError(
        503,
        'SERVICE_ROLE_NOT_CONFIGURED',
        'SUPABASE_SERVICE_ROLE_KEY is required on the server to persist mock interview sessions.',
      );
    }
  };

  const getOwnedDetail = async (
    accessToken: string,
    studentId: string,
    sessionId: string,
  ): Promise<MockInterviewSessionDetail> => {
    const row = await db.getSessionRow(accessToken, studentId, sessionId);
    if (!row || row.student_id !== studentId) {
      throw new HttpError(404, 'INTERVIEW_NOT_FOUND', 'Mock interview session not found.');
    }
    const turns = await db.listTurns(accessToken, studentId, sessionId);
    return {
      ...row,
      turns,
    };
  };

  return {
    async getContext(accessToken, studentId) {
      const evidence = await buildEvidence(accessToken, studentId);
      let sessions: MockInterviewSessionSummary[] = [];
      try {
        sessions = await db.listSessions(accessToken, studentId);
      } catch (err) {
        if (!(err instanceof HttpError && err.code === 'SCHEMA_NOT_READY')) {
          throw err;
        }
      }

      const latestCompleted = sessions.find(
        (s) => s.status === 'completed' && typeof s.overall_score === 'number' && s.completed_at,
      );

      return {
        available_roles: MOCK_INTERVIEW_ROLES,
        available_difficulties: MOCK_INTERVIEW_DIFFICULTIES,
        available_types: MOCK_INTERVIEW_TYPES,
        default_total_questions: MOCK_INTERVIEW_DEFAULT_QUESTIONS,
        evidence,
        session_count: sessions.length,
        latest_completed_summary: latestCompleted
          ? {
              session_id: latestCompleted.id,
              target_role: latestCompleted.target_role,
              difficulty: latestCompleted.difficulty,
              interview_type: latestCompleted.interview_type,
              overall_score: latestCompleted.overall_score ?? 0,
              completed_at: latestCompleted.completed_at ?? latestCompleted.updated_at,
            }
          : null,
        disclaimer: MOCK_INTERVIEW_DISCLAIMER,
      };
    },

    async listSessions(accessToken, studentId) {
      return db.listSessions(accessToken, studentId);
    },

    async getSessionDetail(accessToken, studentId, sessionId) {
      return getOwnedDetail(accessToken, studentId, sessionId);
    },

    async startSession(accessToken, studentId, input) {
      requireAdminDb();
      const totalQuestions = input.total_questions ?? MOCK_INTERVIEW_DEFAULT_QUESTIONS;
      const context = await buildEvidence(accessToken, studentId);

      let firstQuestion: {
        question_text: string;
        question_category: string;
        focus_skill: string | null;
        model: string;
      };
      try {
        firstQuestion = await ai.generateQuestion({
          targetRole: input.target_role,
          difficulty: input.difficulty,
          interviewType: input.interview_type,
          questionNumber: 1,
          totalQuestions,
          context,
          previousTurns: [],
        });
      } catch (err) {
        throw handleAiError(err);
      }

      return db.createSessionWithFirstTurnAdmin({
        studentId,
        targetRole: input.target_role,
        difficulty: input.difficulty,
        interviewType: input.interview_type,
        totalQuestions,
        contextSnapshot: context,
        modelName: firstQuestion.model,
        firstQuestion: {
          question_text: firstQuestion.question_text,
          question_category: firstQuestion.question_category,
          focus_skill: firstQuestion.focus_skill,
        },
      });
    },

    async submitAnswer(accessToken, studentId, sessionId, turnId, answer) {
      requireAdminDb();
      const detail = await getOwnedDetail(accessToken, studentId, sessionId);
      if (detail.status !== 'active') {
        throw new HttpError(
          409,
          'INTERVIEW_NOT_ACTIVE',
          'This mock interview has already ended.',
        );
      }
      const turn = detail.turns.find((t) => t.id === turnId);
      if (!turn) {
        throw new HttpError(404, 'TURN_NOT_FOUND', 'Interview question not found in this session.');
      }
      if (turn.answer_text !== null) {
        throw new HttpError(
          409,
          'TURN_ALREADY_ANSWERED',
          'An answer has already been submitted for this question.',
        );
      }

      const allowFollowUp =
        !turn.is_follow_up && detail.turns.length < MOCK_INTERVIEW_MAX_TURNS - 1;
      const clientInjection = detectInterviewPromptInjection(answer);

      let evalResult: {
        feedback: MockInterviewTurnFeedback;
        model: string;
        injectionFlagged: boolean;
      };
      try {
        evalResult = await ai.evaluateAnswer({
          targetRole: detail.target_role,
          difficulty: detail.difficulty,
          interviewType: detail.interview_type,
          turn,
          answer,
          allowFollowUp,
          context: detail.context_snapshot,
        });
      } catch (err) {
        throw handleAiError(err);
      }

      await db.saveTurnAnswerAdmin({
        sessionId: detail.id,
        studentId,
        turnId: turn.id,
        answerText: answer,
        feedback: evalResult.feedback,
        nextAnswersCount: detail.answers_submitted + 1,
        injectionFlagged:
          detail.prompt_injection_flagged || clientInjection || evalResult.injectionFlagged,
      });

      return getOwnedDetail(accessToken, studentId, sessionId);
    },

    async nextQuestion(accessToken, studentId, sessionId) {
      requireAdminDb();
      const detail = await getOwnedDetail(accessToken, studentId, sessionId);
      if (detail.status !== 'active') {
        throw new HttpError(
          409,
          'INTERVIEW_NOT_ACTIVE',
          'This mock interview has already ended.',
        );
      }

      const lastTurn = detail.turns[detail.turns.length - 1];
      if (!lastTurn || lastTurn.answer_text === null) {
        throw new HttpError(
          409,
          'ANSWER_REQUIRED',
          'Submit an answer to the current question before moving to the next question.',
        );
      }

      if (detail.turns.length >= MOCK_INTERVIEW_MAX_TURNS) {
        throw new HttpError(
          409,
          'MAX_TURNS_REACHED',
          'You have reached the maximum number of turns. Click End Interview to view your final report.',
        );
      }

      const proposedFollowUp =
        !lastTurn.is_follow_up &&
        lastTurn.feedback?.follow_up_question &&
        lastTurn.feedback.follow_up_question.trim().length >= 10
          ? lastTurn.feedback.follow_up_question.trim()
          : null;

      if (proposedFollowUp) {
        await db.appendTurnAdmin({
          sessionId: detail.id,
          studentId,
          turnNumber: detail.turns.length + 1,
          questionNumber: lastTurn.question_number,
          isFollowUp: true,
          questionCategory: `${lastTurn.question_category} (Follow-up)`,
          focusSkill: lastTurn.focus_skill,
          questionText: proposedFollowUp,
          nextQuestionsAsked: detail.questions_asked,
        });
        return getOwnedDetail(accessToken, studentId, sessionId);
      }

      if (detail.questions_asked >= detail.total_questions) {
        throw new HttpError(
          409,
          'INTERVIEW_QUESTIONS_COMPLETE',
          'All planned questions are complete. Click End Interview to generate your final report.',
        );
      }

      const nextQuestionNumber = detail.questions_asked + 1;
      let generated: {
        question_text: string;
        question_category: string;
        focus_skill: string | null;
        model: string;
      };
      try {
        generated = await ai.generateQuestion({
          targetRole: detail.target_role,
          difficulty: detail.difficulty,
          interviewType: detail.interview_type,
          questionNumber: nextQuestionNumber,
          totalQuestions: detail.total_questions,
          context: detail.context_snapshot,
          previousTurns: detail.turns,
        });
      } catch (err) {
        throw handleAiError(err);
      }

      await db.appendTurnAdmin({
        sessionId: detail.id,
        studentId,
        turnNumber: detail.turns.length + 1,
        questionNumber: nextQuestionNumber,
        isFollowUp: false,
        questionCategory: generated.question_category,
        focusSkill: generated.focus_skill,
        questionText: generated.question_text,
        nextQuestionsAsked: nextQuestionNumber,
      });

      return getOwnedDetail(accessToken, studentId, sessionId);
    },

    async endSession(accessToken, studentId, sessionId) {
      requireAdminDb();
      const detail = await getOwnedDetail(accessToken, studentId, sessionId);
      if (detail.status !== 'active') {
        return detail;
      }

      const answeredTurns = detail.turns.filter((t) => t.answer_text !== null);
      if (answeredTurns.length === 0) {
        await db.finalizeSessionAdmin({
          sessionId: detail.id,
          studentId,
          status: 'ended',
          overallScore: null,
          report: null,
          modelName: null,
        });
        return getOwnedDetail(accessToken, studentId, sessionId);
      }

      let generatedReport: { report: MockInterviewReport; model: string };
      try {
        generatedReport = await ai.generateReport({
          targetRole: detail.target_role,
          difficulty: detail.difficulty,
          interviewType: detail.interview_type,
          turns: answeredTurns,
          context: detail.context_snapshot,
        });
      } catch (err) {
        throw handleAiError(err);
      }

      await db.finalizeSessionAdmin({
        sessionId: detail.id,
        studentId,
        status: 'completed',
        overallScore: generatedReport.report.overall_score,
        report: generatedReport.report,
        modelName: generatedReport.model,
      });

      return getOwnedDetail(accessToken, studentId, sessionId);
    },

    async deleteSession(accessToken, studentId, sessionId) {
      const deleted = await db.deleteSession(accessToken, studentId, sessionId);
      if (!deleted) {
        throw new HttpError(404, 'INTERVIEW_NOT_FOUND', 'Mock interview session not found.');
      }
    },
  };
}

export function createSupabaseMockInterviewService(
  env: ServerEnvConfig,
  geminiService?: GeminiService,
): MockInterviewService {
  const aiClient = geminiService ?? new GeminiService(env);

  const requireAdmin = () => {
    const admin = getSupabaseAdminClient(env);
    if (!admin) {
      throw new HttpError(
        503,
        'SERVICE_ROLE_NOT_CONFIGURED',
        'SUPABASE_SERVICE_ROLE_KEY is required on the server to persist mock interview sessions.',
      );
    }
    return admin;
  };

  const db: MockInterviewDbAdapter = {
    hasAdminClient: () => Boolean(getSupabaseAdminClient(env)),

    async getStudentProfile(accessToken, studentId) {
      const supabase = createScopedSupabaseClient(env, accessToken);
      const { data, error } = await supabase
        .from('students')
        .select('id, full_name, email, college, branch, academic_year, career_interest, created_at, updated_at')
        .eq('id', studentId)
        .maybeSingle();
      if (error) return null;
      return (data as StudentProfile | null) ?? null;
    },

    async listCompletedResumeAnalyses(accessToken, studentId) {
      const supabase = createScopedSupabaseClient(env, accessToken);
      const { data, error } = await supabase
        .from('resume_analyses')
        .select(
          'id, resume_version_id, analysis_number, career_role, status, quality_score, alignment_score, extracted_data, suggestions, error_code, created_at, completed_at',
        )
        .eq('student_id', studentId)
        .eq('status', 'completed')
        .order('completed_at', { ascending: false })
        .limit(5);
      if (error || !Array.isArray(data)) return [];
      return data as unknown as ResumeAnalysisRecord[];
    },

    async listCompletedAssessments(accessToken, studentId) {
      const supabase = createScopedSupabaseClient(env, accessToken);
      const { data, error } = await supabase
        .from('skill_assessments')
        .select(
          'id, student_id, skill_id, attempt_number, question_bank_version, assessment_type, status, total_questions, max_score, mcq_score, descriptive_score, total_score, proficiency_band, result_summary, error_code, retry_count, created_at, submitted_at, last_failed_at, completed_at',
        )
        .eq('student_id', studentId)
        .eq('status', 'completed')
        .order('completed_at', { ascending: false })
        .limit(20);
      if (error || !Array.isArray(data)) return [];
      return data as unknown as SkillAssessmentSummary[];
    },

    async listSkillNames(accessToken) {
      const supabase = createScopedSupabaseClient(env, accessToken);
      const { data, error } = await supabase.from('assessment_skills').select('id, name');
      const map = new Map<string, string>();
      if (!error && Array.isArray(data)) {
        for (const row of data as Array<{ id: string; name: string }>) {
          map.set(row.id, row.name);
        }
      }
      return map;
    },

    async listSessions(accessToken, studentId) {
      const supabase = createScopedSupabaseClient(env, accessToken);
      const { data, error } = await supabase
        .from('mock_interview_sessions')
        .select(
          'id, student_id, target_role, difficulty, interview_type, status, total_questions, questions_asked, answers_submitted, overall_score, model_name, prompt_injection_flagged, started_at, completed_at, updated_at',
        )
        .eq('student_id', studentId)
        .order('started_at', { ascending: false })
        .limit(30);
      if (error) {
        throw mapDbError(error, 'mock interview sessions');
      }
      return (data ?? []).map((row) => normalizeSessionRow(row as Record<string, unknown>));
    },

    async getSessionRow(accessToken, studentId, sessionId) {
      const supabase = createScopedSupabaseClient(env, accessToken);
      const { data, error } = await supabase
        .from('mock_interview_sessions')
        .select(
          'id, student_id, target_role, difficulty, interview_type, status, total_questions, questions_asked, answers_submitted, overall_score, context_snapshot, report, model_name, prompt_injection_flagged, started_at, completed_at, updated_at',
        )
        .eq('id', sessionId)
        .eq('student_id', studentId)
        .maybeSingle();
      if (error) {
        throw mapDbError(error, 'mock interview session');
      }
      if (!data) return null;
      const row = data as Record<string, unknown>;
      return {
        ...normalizeSessionRow(row),
        context_snapshot: (row.context_snapshot ?? {}) as MockInterviewContextSnapshot,
        report:
          row.report && typeof row.report === 'object'
            ? (row.report as MockInterviewReport)
            : null,
      };
    },

    async listTurns(accessToken, studentId, sessionId) {
      const supabase = createScopedSupabaseClient(env, accessToken);
      const { data, error } = await supabase
        .from('mock_interview_turns')
        .select(
          'id, session_id, student_id, turn_number, question_number, is_follow_up, question_category, focus_skill, question_text, answer_text, feedback, answered_at, created_at',
        )
        .eq('session_id', sessionId)
        .eq('student_id', studentId)
        .order('turn_number', { ascending: true });
      if (error) {
        throw mapDbError(error, 'mock interview turns');
      }
      return (data ?? []).map((row) => normalizeTurnRow(row as Record<string, unknown>));
    },

    async createSessionWithFirstTurnAdmin(params) {
      const admin = requireAdmin();
      const { data: sessionData, error: sessionErr } = await admin
        .from('mock_interview_sessions')
        .insert({
          student_id: params.studentId,
          target_role: params.targetRole,
          difficulty: params.difficulty,
          interview_type: params.interviewType,
          status: 'active',
          total_questions: params.totalQuestions,
          questions_asked: 1,
          answers_submitted: 0,
          context_snapshot: params.contextSnapshot,
          model_name: params.modelName,
        })
        .select('*')
        .single();
      if (sessionErr || !sessionData) {
        throw mapDbError(sessionErr ?? { code: 'INSERT_FAILED' }, 'mock interview session');
      }

      const sessionRow = sessionData as Record<string, unknown>;
      const sessionId = String(sessionRow.id);

      const { data: turnData, error: turnErr } = await admin
        .from('mock_interview_turns')
        .insert({
          session_id: sessionId,
          student_id: params.studentId,
          turn_number: 1,
          question_number: 1,
          is_follow_up: false,
          question_category: params.firstQuestion.question_category,
          focus_skill: params.firstQuestion.focus_skill,
          question_text: params.firstQuestion.question_text,
        })
        .select('*')
        .single();

      if (turnErr || !turnData) {
        await admin.from('mock_interview_sessions').delete().eq('id', sessionId);
        throw mapDbError(turnErr ?? { code: 'INSERT_FAILED' }, 'mock interview turn');
      }

      return {
        ...normalizeSessionRow(sessionRow),
        context_snapshot: params.contextSnapshot,
        turns: [normalizeTurnRow(turnData as Record<string, unknown>)],
        report: null,
      };
    },

    async saveTurnAnswerAdmin(params) {
      const admin = requireAdmin();
      const nowIso = new Date().toISOString();
      const { data: turnData, error: turnErr } = await admin
        .from('mock_interview_turns')
        .update({
          answer_text: params.answerText,
          feedback: params.feedback,
          answered_at: nowIso,
        })
        .eq('id', params.turnId)
        .eq('session_id', params.sessionId)
        .eq('student_id', params.studentId)
        .is('answer_text', null)
        .select('*')
        .single();

      if (turnErr || !turnData) {
        throw mapDbError(turnErr ?? { code: 'UPDATE_FAILED' }, 'mock interview answer');
      }

      const { error: sessErr } = await admin
        .from('mock_interview_sessions')
        .update({
          answers_submitted: params.nextAnswersCount,
          prompt_injection_flagged: params.injectionFlagged,
        })
        .eq('id', params.sessionId)
        .eq('student_id', params.studentId)
        .eq('status', 'active');

      if (sessErr) {
        throw mapDbError(sessErr, 'mock interview session');
      }

      return normalizeTurnRow(turnData as Record<string, unknown>);
    },

    async appendTurnAdmin(params) {
      const admin = requireAdmin();
      const { data: turnData, error: turnErr } = await admin
        .from('mock_interview_turns')
        .insert({
          session_id: params.sessionId,
          student_id: params.studentId,
          turn_number: params.turnNumber,
          question_number: params.questionNumber,
          is_follow_up: params.isFollowUp,
          question_category: params.questionCategory,
          focus_skill: params.focusSkill,
          question_text: params.questionText,
        })
        .select('*')
        .single();

      if (turnErr || !turnData) {
        throw mapDbError(turnErr ?? { code: 'INSERT_FAILED' }, 'mock interview question');
      }

      const { error: sessErr } = await admin
        .from('mock_interview_sessions')
        .update({ questions_asked: params.nextQuestionsAsked })
        .eq('id', params.sessionId)
        .eq('student_id', params.studentId)
        .eq('status', 'active');

      if (sessErr) {
        throw mapDbError(sessErr, 'mock interview session');
      }

      return normalizeTurnRow(turnData as Record<string, unknown>);
    },

    async finalizeSessionAdmin(params) {
      const admin = requireAdmin();
      const { data, error } = await admin
        .from('mock_interview_sessions')
        .update({
          status: params.status,
          overall_score: params.overallScore,
          report: params.report,
          model_name: params.modelName,
          completed_at: new Date().toISOString(),
        })
        .eq('id', params.sessionId)
        .eq('student_id', params.studentId)
        .eq('status', 'active')
        .select('*')
        .single();

      if (error || !data) {
        throw mapDbError(error ?? { code: 'UPDATE_FAILED' }, 'mock interview report');
      }
      return normalizeSessionRow(data as Record<string, unknown>);
    },

    async deleteSession(accessToken, studentId, sessionId) {
      const supabase = createScopedSupabaseClient(env, accessToken);
      const { data, error } = await supabase
        .from('mock_interview_sessions')
        .delete()
        .eq('id', sessionId)
        .eq('student_id', studentId)
        .select('id');
      if (error) {
        throw mapDbError(error, 'mock interview session');
      }
      return Array.isArray(data) && data.length > 0;
    },
  };

  const ai: MockInterviewAiGenerator = {
    async generateQuestion(params) {
      const prompt = buildGenerateQuestionPrompt(params);
      const output = await aiClient.generateStructured({
        taskInstruction: prompt.taskInstruction,
        userInput: prompt.userInput,
        inputLabel: 'mock_interview_question_context',
        responseSchema: GEMINI_INTERVIEW_QUESTION_SCHEMA,
        thinkingLevel: 'low',
      });
      const parsed = parseQuestionOutput(output.text);
      return { ...parsed, model: output.model };
    },

    async evaluateAnswer(params) {
      const prompt = buildEvaluateAnswerPrompt(params);
      const output = await aiClient.generateStructured({
        taskInstruction: prompt.taskInstruction,
        userInput: prompt.userInput,
        inputLabel: 'mock_interview_answer',
        responseSchema: GEMINI_INTERVIEW_FEEDBACK_SCHEMA,
        thinkingLevel: 'low',
      });
      return {
        feedback: parseFeedbackOutput(output.text),
        model: output.model,
        injectionFlagged: output.injectionFlagged,
      };
    },

    async generateReport(params) {
      const prompt = buildFinalReportPrompt(params);
      const output = await aiClient.generateStructured({
        taskInstruction: prompt.taskInstruction,
        userInput: prompt.userInput,
        inputLabel: 'mock_interview_transcript',
        responseSchema: GEMINI_INTERVIEW_REPORT_SCHEMA,
        thinkingLevel: 'medium',
      });
      return {
        report: parseReportOutput(output.text, output.model),
        model: output.model,
      };
    },
  };

  return createMockInterviewService(db, ai);
}
