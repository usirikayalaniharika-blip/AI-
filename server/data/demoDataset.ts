import type {
  AssessmentSkillRecord,
  CareerAssessmentEvidenceSummary,
  CareerEvidenceSnapshot,
  CareerProfileResponse,
  CareerRecommendationItem,
  CareerRecommendationRunDetail,
  CareerRecommendationRunSummary,
  CompanyFitContextResponse,
  CompanyFitEvidenceSnapshot,
  CompanyFitMatchItem,
  CompanyFitRunDetail,
  CompanyFitRunSummary,
  CompanyProfileRecord,
  CompanyRoleListingRecord,
  DemoSampleResumeDocument,
  LearningRoadmapRunDetail,
  LearningRoadmapRunSummary,
  MentorContextResponse,
  MentorContextSnapshot,
  MentorMessageRecord,
  MentorSessionDetail,
  MentorSessionSummary,
  MockInterviewContextResponse,
  MockInterviewContextSnapshot,
  MockInterviewReport,
  MockInterviewSessionDetail,
  MockInterviewSessionSummary,
  MockInterviewTurn,
  ResumeAnalysisRecord,
  ResumeDetail,
  ResumeSummary,
  ResumeVersion,
  RoadmapContextResponse,
  RoadmapEvidenceSnapshot,
  RoadmapMilestone,
  RoadmapTask,
  RoadmapTaskProgressRecord,
  SkillAssessmentDetail,
  SkillAssessmentSummary,
  StudentCareerPreferences,
  StudentProfile,
} from '../../shared/types.ts';
import {
  MOCK_INTERVIEW_DEFAULT_QUESTIONS,
  MOCK_INTERVIEW_DIFFICULTIES,
  MOCK_INTERVIEW_ROLES,
  MOCK_INTERVIEW_TYPES,
} from '../../shared/types.ts';
import {
  CAREER_ROLE_CATALOG,
  type CareerRoleCatalogEntry,
} from './careerRoleCatalog.ts';
import {
  COMPANY_CATALOG,
  COMPANY_DATA_SOURCE_NOTICE,
  COMPANY_PROVIDERS,
  COMPANY_ROLE_CATALOG,
  type CompanyCatalogEntry,
} from './companyCatalog.ts';
import { scoreCompanyRolesDeterministically } from '../utils/companyFitScoring.ts';
import { SCORING_VERSION as CAREER_SCORING_VERSION, CAREER_DISCLAIMER } from '../utils/careerScoring.ts';
import { ROADMAP_PLANNING_VERSION, ROADMAP_DISCLAIMER } from '../utils/roadmapPlanner.ts';
import { COMPANY_FIT_SCORING_VERSION, COMPANY_FIT_DISCLAIMER } from '../utils/companyFitScoring.ts';
import { MOCK_INTERVIEW_DISCLAIMER } from '../utils/mockInterviewSchema.ts';

/**
 * Fixed deterministic UUIDs for the isolated Judge Demo dataset.
 * Never collide with real student rows because demo requests never query live tables.
 */
export const DEMO_IDS = {
  student: 'd0000000-0000-4000-8000-000000000001',
  resume: 'd0000000-0000-4000-8000-000000000101',
  resumeVersion: 'd0000000-0000-4000-8000-000000000102',
  resumeAnalysis: 'd0000000-0000-4000-8000-000000000103',
  assessmentSql: 'd0000000-0000-4000-8000-000000000201',
  assessmentApi: 'd0000000-0000-4000-8000-000000000202',
  assessmentJs: 'd0000000-0000-4000-8000-000000000203',
  careerRun: 'd0000000-0000-4000-8000-000000000301',
  roadmapRun: 'd0000000-0000-4000-8000-000000000401',
  milestone1: 'd0000000-0000-4000-8000-000000000411',
  milestone2: 'd0000000-0000-4000-8000-000000000412',
  milestone3: 'd0000000-0000-4000-8000-000000000413',
  task1: 'd0000000-0000-4000-8000-000000000421',
  task2: 'd0000000-0000-4000-8000-000000000422',
  task3: 'd0000000-0000-4000-8000-000000000423',
  task4: 'd0000000-0000-4000-8000-000000000424',
  task5: 'd0000000-0000-4000-8000-000000000425',
  task6: 'd0000000-0000-4000-8000-000000000426',
  mentorSession1: 'd0000000-0000-4000-8000-000000000501',
  mentorSession2: 'd0000000-0000-4000-8000-000000000502',
  companyFitRun: 'd0000000-0000-4000-8000-000000000601',
  mockInterviewCompleted: 'd0000000-0000-4000-8000-000000000701',
  mockInterviewTurn1: 'd0000000-0000-4000-8000-000000000711',
  mockInterviewTurn2: 'd0000000-0000-4000-8000-000000000712',
  mockInterviewTurn3: 'd0000000-0000-4000-8000-000000000713',
  mockInterviewTurn4: 'd0000000-0000-4000-8000-000000000714',
} as const;

export const DEMO_EMAIL_PLACEHOLDER = 'demo@example.invalid';
const DEMO_MENTOR_DISCLAIMER =
  'Guidance distinguishes verified evidence (completed diagnostics and demonstrated resume artifacts) from claimed-only skills and suggestions. It provides no external URLs, accredited certifications, or job placement guarantees.';

const T = {
  base: '2026-02-10T09:00:00.000Z',
  resume: '2026-02-12T10:15:00.000Z',
  analysis: '2026-02-12T10:22:00.000Z',
  assessSql: '2026-02-14T14:30:00.000Z',
  assessApi: '2026-02-16T11:45:00.000Z',
  assessJs: '2026-02-18T16:10:00.000Z',
  careerRun: '2026-02-19T09:30:00.000Z',
  roadmapRun: '2026-02-20T08:45:00.000Z',
  mentor1: '2026-02-21T15:00:00.000Z',
  mentor2: '2026-02-22T11:20:00.000Z',
  companyFit: '2026-02-23T13:05:00.000Z',
  mockInterviewStart: '2026-02-24T16:00:00.000Z',
  mockInterviewEnd: '2026-02-24T16:28:00.000Z',
} as const;

export const DEMO_STUDENT_PROFILE: StudentProfile = {
  id: DEMO_IDS.student,
  full_name: 'Aarav Kulkarni',
  email: DEMO_EMAIL_PLACEHOLDER,
  college: 'Deccan Institute of Technology',
  branch: 'Computer Science & Engineering',
  academic_year: '4th Year',
  career_interest: 'Backend & Full-Stack Engineering',
  created_at: T.base,
  updated_at: T.companyFit,
};

export const DEMO_SAMPLE_RESUME_DOCUMENT: DemoSampleResumeDocument = {
  label: 'DEMO DATA',
  full_name: 'Aarav Kulkarni',
  headline: 'Final-Year B.Tech Computer Science Student · Backend & Full-Stack Focus',
  contact_line: 'demo@example.invalid · Pune, India · github.example.invalid/aarav-kulkarni',
  summary:
    'Final-year Computer Science undergraduate focused on REST API engineering, relational database design with PostgreSQL, and TypeScript full-stack development across coursework projects and a summer internship.',
  education: [
    {
      institution: 'Deccan Institute of Technology',
      degree: 'B.Tech in Computer Science & Engineering',
      timeframe: '2022 – 2026 (Expected)',
      highlights: [
        'CGPA: 8.6 / 10.0',
        'Relevant coursework: Database Management Systems, Operating Systems, Computer Networks, Data Structures & Algorithms, Software Engineering',
      ],
    },
  ],
  technical_skills: [
    { group: 'Languages', items: ['TypeScript', 'JavaScript', 'SQL', 'Python'] },
    { group: 'Backend & APIs', items: ['Node.js', 'Express', 'REST APIs', 'PostgreSQL', 'Input Validation (Zod)'] },
    { group: 'Frontend', items: ['React', 'Tailwind CSS', 'HTML5', 'CSS3'] },
    { group: 'Developer Tools', items: ['Git', 'GitHub Actions', 'Docker', 'Linux Basics'] },
  ],
  projects: [
    {
      title: 'Campus Library Reservation API',
      stack: 'TypeScript, Node.js, Express, PostgreSQL, Zod',
      timeframe: 'Aug 2025 – Nov 2025',
      bullets: [
        'Designed normalized PostgreSQL schema with foreign-key constraints and composite indexes for 1,200+ catalog records.',
        'Built REST endpoints with JWT authentication, pagination, and strict server-side Zod validation.',
        'Wrote automated integration tests covering booking conflicts and overdue calculation edge cases.',
      ],
    },
    {
      title: 'Course Planner & GPA Tracker',
      stack: 'React, TypeScript, Tailwind CSS, SQL',
      timeframe: 'Jan 2025 – Apr 2025',
      bullets: [
        'Implemented interactive semester planning interface with keyboard-accessible forms and responsive layout.',
        'Modeled prerequisite dependency validation to prevent invalid course sequencing across 8 semesters.',
      ],
    },
  ],
  experience: [
    {
      role: 'Software Engineering Intern',
      organization: 'Asterisk Systems Pvt. Ltd.',
      timeframe: 'May 2025 – Jul 2025',
      bullets: [
        'Optimized two slow reporting SQL queries by adding targeted indexes, reducing benchmark latency from 920 ms to 180 ms.',
        'Added structured error responses and request validation to three internal REST API routes.',
        'Participated in weekly Git pull-request reviews and documented endpoint contracts for teammates.',
      ],
    },
  ],
  certifications: [
    'Relational Database Foundations Certificate (2025)',
    'Web API Design & Testing Workshop (2024)',
  ],
  disclaimer:
    'Internal fixture record only. Zero real student personal information is used.',
};

const DEMO_RESUME_VERSION: ResumeVersion = {
  id: DEMO_IDS.resumeVersion,
  resume_id: DEMO_IDS.resume,
  version_number: 1,
  original_filename: 'Aarav_Kulkarni_Backend_Resume.pdf',
  file_type: 'application/pdf',
  file_size: 184_320,
  file_hash: 'd3m0000000000000000000000000000000000000000000000000000000000001',
  created_at: T.resume,
};

export const DEMO_RESUMES: ResumeSummary[] = [
  {
    id: DEMO_IDS.resume,
    student_id: DEMO_IDS.student,
    title: 'Backend & Full-Stack Resume',
    is_active: true,
    created_at: T.resume,
    updated_at: T.resume,
    version_count: 1,
    latest_version: DEMO_RESUME_VERSION,
  },
];

export const DEMO_RESUME_DETAIL: ResumeDetail = {
  id: DEMO_IDS.resume,
  student_id: DEMO_IDS.student,
  title: 'Backend & Full-Stack Resume',
  is_active: true,
  created_at: T.resume,
  updated_at: T.resume,
  versions: [DEMO_RESUME_VERSION],
};

export const DEMO_RESUME_ANALYSES: ResumeAnalysisRecord[] = [
  {
    id: DEMO_IDS.resumeAnalysis,
    resume_version_id: DEMO_IDS.resumeVersion,
    version_number: 1,
    original_filename: DEMO_RESUME_VERSION.original_filename,
    analysis_number: 1,
    career_role: 'Backend Developer',
    status: 'completed',
    quality_score: 84,
    alignment_score: 79,
    extracted_data: {
      summary:
        'Strong undergraduate backend profile with clear PostgreSQL, TypeScript, and REST API project evidence. One claimed skill (Docker) lacks project artifacts, and Data Structures & Algorithms depth is not yet backed by a completed diagnostic.',
      quality_assessment: {
        score: 84,
        explanation:
          'Well-structured sections, concrete technical bullets, and measurable internship latency improvement.',
        criteria: [
          {
            criterion: 'Project Evidence Depth',
            status: 'strong',
            explanation: 'Two structured projects list technologies, architecture decisions, and testing work.',
            evidence_snippet: 'Designed normalized PostgreSQL schema with foreign-key constraints and composite indexes',
          },
          {
            criterion: 'Quantified Impact',
            status: 'strong',
            explanation: 'Internship bullets cite before/after query latency results.',
            evidence_snippet: 'reducing benchmark latency from 920 ms to 180 ms',
          },
          {
            criterion: 'Claimed vs Demonstrated Balance',
            status: 'partial',
            explanation: 'Docker and System Design fundamentals appear without linked deployment evidence.',
            evidence_snippet: 'Docker',
          },
        ],
      },
      alignment_assessment: {
        target_role: 'Backend Developer',
        score: 79,
        disclaimer: 'Career alignment reflects resume evidence against the target role and is not a job selection probability.',
        explanation:
          'Strong match on REST APIs, SQL/PostgreSQL, and TypeScript; gaps remain in automated containerization, observability, and verified DSA assessment.',
        criteria: [
          {
            criterion: 'Core Backend Stack',
            status: 'strong',
            explanation: 'Node.js, Express, REST APIs, Zod validation, and JWT authentication appear in both project and internship sections.',
            evidence_snippet: 'Built REST endpoints with JWT authentication, pagination, and strict server-side Zod validation.',
          },
          {
            criterion: 'Database Engineering',
            status: 'strong',
            explanation: 'Normalization, constraints, and indexing are concretely evidenced.',
            evidence_snippet: 'Optimized two slow reporting SQL queries by adding targeted indexes',
          },
          {
            criterion: 'Deployment & Reliability',
            status: 'missing',
            explanation: 'No Dockerfile, CI pipeline config, or monitoring metrics documented in projects.',
            evidence_snippet: null,
          },
        ],
      },
      education: [
        {
          institution: 'Deccan Institute of Technology',
          degree: 'B.Tech',
          field_of_study: 'Computer Science & Engineering',
          timeframe: '2022 – 2026',
          details: 'CGPA: 8.6 / 10.0',
        },
      ],
      technical_skills: [
        {
          skill: 'TypeScript',
          classification: 'demonstrated',
          evidence_snippet: 'Campus Library Reservation API — TypeScript, Node.js, Express, PostgreSQL',
          note: 'Used across both projects.',
        },
        {
          skill: 'REST APIs',
          classification: 'demonstrated',
          evidence_snippet: 'Built REST endpoints with JWT authentication, pagination, and strict server-side Zod validation.',
          note: 'Evidenced in project and internship bullets.',
        },
        {
          skill: 'PostgreSQL',
          classification: 'demonstrated',
          evidence_snippet: 'Designed normalized PostgreSQL schema with foreign-key constraints and composite indexes',
          note: 'Back-end database schema and query optimization documented.',
        },
        {
          skill: 'React',
          classification: 'demonstrated',
          evidence_snippet: 'Course Planner & GPA Tracker — React, TypeScript, Tailwind CSS',
          note: 'Used in frontend coursework project.',
        },
        {
          skill: 'Git',
          classification: 'demonstrated',
          evidence_snippet: 'Participated in weekly Git pull-request reviews',
          note: 'Documented in internship workflow.',
        },
        {
          skill: 'Python',
          classification: 'claimed',
          evidence_snippet: 'Languages: TypeScript, JavaScript, SQL, Python',
          note: 'Listed in skills section without a linked project or diagnostic.',
        },
        {
          skill: 'Docker',
          classification: 'claimed',
          evidence_snippet: 'Developer Tools: Docker',
          note: 'Claimed only — no containerization artifact referenced.',
        },
      ],
      soft_skills: [
        {
          skill: 'Technical Documentation',
          classification: 'demonstrated',
          evidence_snippet: 'documented endpoint contracts for teammates',
          note: 'Evidenced during internship.',
        },
        {
          skill: 'Code Review Collaboration',
          classification: 'demonstrated',
          evidence_snippet: 'Participated in weekly Git pull-request reviews',
          note: 'Evidenced during internship.',
        },
      ],
      projects: [
        {
          title: 'Campus Library Reservation API',
          description: 'Normalized PostgreSQL booking backend with JWT auth, Zod validation, and integration tests.',
          technologies: ['TypeScript', 'Node.js', 'Express', 'PostgreSQL', 'Zod'],
          evidence_snippet: 'Built REST endpoints with JWT authentication, pagination, and strict server-side Zod validation.',
        },
        {
          title: 'Course Planner & GPA Tracker',
          description: 'Interactive React semester planner with prerequisite dependency checks.',
          technologies: ['React', 'TypeScript', 'Tailwind CSS', 'SQL'],
          evidence_snippet: 'Modeled prerequisite dependency validation to prevent invalid course sequencing.',
        },
      ],
      experience: [
        {
          role: 'Software Engineering Intern',
          organization: 'Asterisk Systems Pvt. Ltd.',
          timeframe: 'May 2025 – Jul 2025',
          kind: 'internship',
          highlights: [
            'Optimized two reporting SQL queries with targeted indexes (920 ms to 180 ms benchmark latency).',
            'Added structured validation and error handling to three internal REST endpoints.',
          ],
        },
      ],
      internships: [
        {
          role: 'Software Engineering Intern',
          organization: 'Asterisk Systems Pvt. Ltd.',
          timeframe: 'May 2025 – Jul 2025',
          kind: 'internship',
          highlights: [
            'Optimized two reporting SQL queries with targeted indexes (920 ms to 180 ms benchmark latency).',
            'Added structured validation and error handling to three internal REST endpoints.',
          ],
        },
      ],
      certifications: [
        'Relational Database Foundations Certificate (2025)',
        'Web API Design & Testing Workshop (2024)',
      ],
      achievements: [],
      relevant_activities: ['Peer code review group'],
      strengths: [
        'Clear distinction between schema design, API security, and automated testing in project bullets.',
        'Quantified SQL indexing improvement from internship work.',
      ],
      missing_sections: ['Deployment / CI-CD artifact links'],
      missing_role_skills: ['Data Structures & Algorithms', 'Docker', 'Observability & Logging'],
      evidence_policy_note:
        'Skills extracted from a resume are classified as Claimed or Demonstrated only. Verified requires independent trusted assessment.',
      prompt_injection_flagged: false,
      extraction_meta: {
        source_type: 'pdf',
        extracted_chars: 2480,
        truncated: false,
        page_count: 1,
      },
      model: 'demo-synthetic-fixture',
    },
    suggestions: [
      {
        category: 'projects',
        priority: 'high',
        title: 'Back Docker claim with a reproducible container setup',
        action: 'Add a Dockerfile and docker-compose setup to the Campus Library API project and document local startup checks.',
        evidence_gap: 'Docker is currently marked claimed-only.',
      },
      {
        category: 'alignment',
        priority: 'high',
        title: 'Complete Data Structures & Algorithms diagnostic',
        action: 'Run the internal DSA assessment to verify core algorithmic problem-solving alongside backend engineering evidence.',
        evidence_gap: 'No completed DSA assessment yet.',
      },
      {
        category: 'quality',
        priority: 'medium',
        title: 'Add observability & error-budget bullet',
        action: 'Document structured request logging or latency metrics added to your REST API endpoints.',
        evidence_gap: 'Missing production reliability details.',
      },
    ],
    error_code: null,
    created_at: T.analysis,
    completed_at: T.analysis,
  },
];

export const DEMO_ASSESSMENT_SKILLS: AssessmentSkillRecord[] = [
  {
    id: 'sql-databases',
    name: 'SQL & Databases',
    category: 'Data & Storage',
    description: 'Relational modeling, joins, indexing, transactions, and query optimization.',
    display_order: 1,
    attempts_count: 1,
    completed_count: 1,
    best_score: 86,
    latest_attempt_status: 'completed',
    latest_attempt_id: DEMO_IDS.assessmentSql,
  },
  {
    id: 'rest-apis-backend',
    name: 'REST APIs & Backend Design',
    category: 'Backend',
    description: 'HTTP semantics, authentication boundaries, validation, pagination, and error handling.',
    display_order: 2,
    attempts_count: 1,
    completed_count: 1,
    best_score: 82,
    latest_attempt_status: 'completed',
    latest_attempt_id: DEMO_IDS.assessmentApi,
  },
  {
    id: 'javascript-typescript',
    name: 'JavaScript & TypeScript',
    category: 'Programming',
    description: 'Async control flow, static typing, immutability, and runtime safety.',
    display_order: 3,
    attempts_count: 1,
    completed_count: 1,
    best_score: 78,
    latest_attempt_status: 'completed',
    latest_attempt_id: DEMO_IDS.assessmentJs,
  },
  {
    id: 'data-structures-algorithms',
    name: 'Data Structures & Algorithms',
    category: 'CS Core',
    description: 'Complexity analysis, trees, graphs, hashing, and dynamic programming.',
    display_order: 4,
    attempts_count: 0,
    completed_count: 0,
    best_score: null,
    latest_attempt_status: null,
    latest_attempt_id: null,
  },
  {
    id: 'git-software-engineering',
    name: 'Git & Software Engineering',
    category: 'Workflow',
    description: 'Branching workflows, testing strategies, code reviews, and release hygiene.',
    display_order: 5,
    attempts_count: 0,
    completed_count: 0,
    best_score: null,
    latest_attempt_status: null,
    latest_attempt_id: null,
  },
];

function buildDemoAssessmentDetail(params: {
  id: string;
  skill_id: string;
  skill_name: string;
  total_score: number;
  mcq_score: number;
  descriptive_score: number;
  proficiency_band: 'Intermediate' | 'Strong';
  completed_at: string;
  strengths: string[];
  areas_for_improvement: string[];
  samplePrompt: string;
  sampleAnswer: string;
  sampleFeedback: string;
}): SkillAssessmentDetail {
  const q1 = `${params.id.slice(0, -2)}a1`;
  const q2 = `${params.id.slice(0, -2)}a2`;
  return {
    id: params.id,
    student_id: DEMO_IDS.student,
    skill_id: params.skill_id,
    skill_name: params.skill_name,
    attempt_number: 1,
    question_bank_version: 'v1.0.0',
    assessment_type: 'internal_diagnostic',
    status: 'completed',
    total_questions: 2,
    max_score: 100,
    mcq_score: params.mcq_score,
    descriptive_score: params.descriptive_score,
    total_score: params.total_score,
    proficiency_band: params.proficiency_band,
    result_summary: {
      assessment_type: 'internal_diagnostic',
      disclaimer:
        'Internal diagnostic record representing a completed VidyaGuide AI skill evaluation.',
      mcq_correct_count: 6,
      mcq_total_count: 7,
      descriptive_total_count: 3,
      difficulty_breakdown: [
        { difficulty: 'easy', questions: 2, score: 20, max_score: 20 },
        { difficulty: 'medium', questions: 3, score: 25, max_score: 30 },
        { difficulty: 'hard', questions: 3, score: 24, max_score: 30 },
        { difficulty: 'advanced', questions: 2, score: Math.max(0, params.total_score - 69), max_score: 20 },
      ],
      strengths: params.strengths,
      areas_for_improvement: params.areas_for_improvement,
      model: 'demo-synthetic-fixture',
    },
    error_code: null,
    retry_count: 0,
    created_at: params.completed_at,
    submitted_at: params.completed_at,
    last_failed_at: null,
    completed_at: params.completed_at,
    questions: [
      {
        id: q1,
        question_number: 1,
        difficulty: 'medium',
        question_type: 'mcq',
        prompt: `Which practice best strengthens security and input reliability for ${params.skill_name}?`,
        options: [
          { id: 'a', text: 'Apply parameterized queries / strict validation boundaries.' },
          { id: 'b', text: 'Concatenate untrusted input directly into commands.' },
          { id: 'c', text: 'Skip verification checks for authenticated callers.' },
          { id: 'd', text: 'Store sensitive credentials in client source code.' },
        ],
        max_marks: 10,
      },
      {
        id: q2,
        question_number: 2,
        difficulty: 'hard',
        question_type: 'descriptive',
        prompt: params.samplePrompt,
        options: null,
        max_marks: 10,
      },
    ],
    answers: [
      {
        id: `${params.id.slice(0, -2)}b1`,
        question_id: q1,
        selected_option_id: 'a',
        response_text: null,
        marks_awarded: 10,
        evaluation_source: 'deterministic_mcq',
        criterion_scores: [],
        feedback: 'Correct choice selected.',
        submitted_at: params.completed_at,
        evaluated_at: params.completed_at,
      },
      {
        id: `${params.id.slice(0, -2)}b2`,
        question_id: q2,
        selected_option_id: null,
        response_text: params.sampleAnswer,
        marks_awarded: 8,
        evaluation_source: 'gemini_rubric',
        criterion_scores: [
          {
            criterion: 'Technical Accuracy',
            max_points: 5,
            points_awarded: 4,
            rationale: 'Clear core trade-off analysis using realistic backend constraints.',
          },
          {
            criterion: 'Edge Cases & Reliability',
            max_points: 5,
            points_awarded: 4,
            rationale: 'Addresses failure modes and mentions verification strategy.',
          },
        ],
        feedback: params.sampleFeedback,
        submitted_at: params.completed_at,
        evaluated_at: params.completed_at,
      },
    ],
    review: [
      {
        question_id: q1,
        correct_option_id: 'a',
        reference_answer: 'Always validate inputs and enforce server-side safety boundaries.',
      },
      {
        question_id: q2,
        correct_option_id: null,
        reference_answer: 'Explain the mechanism, concrete trade-offs, and how to verify correctness under load.',
      },
    ],
  };
}

export const DEMO_ASSESSMENT_DETAILS: SkillAssessmentDetail[] = [
  buildDemoAssessmentDetail({
    id: DEMO_IDS.assessmentSql,
    skill_id: 'sql-databases',
    skill_name: 'SQL & Databases',
    total_score: 86,
    mcq_score: 60,
    descriptive_score: 26,
    proficiency_band: 'Strong',
    completed_at: T.assessSql,
    strengths: [
      'Accurate composite index column ordering for equality + range predicates.',
      'Solid grasp of foreign-key integrity and transaction isolation.',
    ],
    areas_for_improvement: ['Practice PostgreSQL EXPLAIN ANALYZE plan interpretation for complex joins.'],
    samplePrompt:
      'Explain when to use a composite B-tree index (a, b) vs two single-column indexes.',
    sampleAnswer:
      'A composite index (a, b) serves queries filtering on both columns or only the leftmost prefix (a), avoiding bitmap index combine overhead.',
    sampleFeedback:
      'Concise and accurate explanation of the leftmost-prefix rule. Mention write-amplification trade-offs to earn full marks.',
  }),
  buildDemoAssessmentDetail({
    id: DEMO_IDS.assessmentApi,
    skill_id: 'rest-apis-backend',
    skill_name: 'REST APIs & Backend Design',
    total_score: 82,
    mcq_score: 60,
    descriptive_score: 22,
    proficiency_band: 'Strong',
    completed_at: T.assessApi,
    strengths: [
      'Consistent use of HTTP status codes, idempotency, and server-side validation.',
      'Clear separation between auth verification and resource ownership checks.',
    ],
    areas_for_improvement: ['Deepen cursor-based pagination and rate-limiting strategies for burst traffic.'],
    samplePrompt:
      'Describe how you prevent IDOR (broken object level authorization) on a GET /orders/:id endpoint.',
    sampleAnswer:
      'Derive the authenticated user ID from the verified token on the server and filter every database query by both order ID and owner ID.',
    sampleFeedback:
      'Strong security boundary answer. Consider noting uniform 404 responses to avoid leaking whether another user owns an ID.',
  }),
  buildDemoAssessmentDetail({
    id: DEMO_IDS.assessmentJs,
    skill_id: 'javascript-typescript',
    skill_name: 'JavaScript & TypeScript',
    total_score: 78,
    mcq_score: 56,
    descriptive_score: 22,
    proficiency_band: 'Intermediate',
    completed_at: T.assessJs,
    strengths: [
      'Strong narrowing with discriminated unions and strict async error handling.',
      'Clean understanding of Promise.allSettled vs Promise.all.',
    ],
    areas_for_improvement: ['Review runtime schema validation with generics and AbortController cancellation cleanup.'],
    samplePrompt:
      'Why does TypeScript not protect against malformed JSON returned from an API at runtime?',
    sampleAnswer:
      'TypeScript types are erased during compilation, so external JSON payloads must be validated at runtime with a schema library like Zod.',
    sampleFeedback:
      'Clear explanation of compile-time type erasure and runtime validation boundaries.',
  }),
];

export const DEMO_ASSESSMENT_SUMMARIES: SkillAssessmentSummary[] = DEMO_ASSESSMENT_DETAILS.map(
  ({ questions: _q, answers: _a, review: _r, ...summary }) => summary,
);

const DEMO_ASSESSMENT_EVIDENCE: CareerAssessmentEvidenceSummary[] = DEMO_ASSESSMENT_DETAILS.map(
  (a) => ({
    assessment_id: a.id,
    skill_id: a.skill_id,
    skill_name: a.skill_name ?? a.skill_id,
    attempt_number: a.attempt_number,
    total_score: a.total_score ?? 0,
    proficiency_band: a.proficiency_band ?? 'Intermediate',
    assessment_type: 'internal_diagnostic',
    completed_at: a.completed_at ?? T.assessSql,
    strengths: a.result_summary.strengths ?? [],
    areas_for_improvement: a.result_summary.areas_for_improvement ?? [],
  }),
);

export const DEMO_CAREER_ROLES: CareerRoleCatalogEntry[] = [...CAREER_ROLE_CATALOG];

export const DEMO_CAREER_PREFERENCES: StudentCareerPreferences = {
  student_id: DEMO_IDS.student,
  career_interests: ['Backend APIs', 'Distributed Systems', 'Full-Stack Web Apps'],
  preferred_domains: ['Software Engineering', 'Cloud & Infrastructure'],
  target_role_ids: ['backend-developer', 'full-stack-developer', 'software-developer'],
  updated_at: T.careerRun,
};

const DEMO_CAREER_EVIDENCE: CareerEvidenceSnapshot = {
  profile_available: true,
  branch: DEMO_STUDENT_PROFILE.branch,
  academic_year: DEMO_STUDENT_PROFILE.academic_year,
  primary_career_interest: DEMO_STUDENT_PROFILE.career_interest,
  preferences: {
    career_interests: DEMO_CAREER_PREFERENCES.career_interests,
    preferred_domains: DEMO_CAREER_PREFERENCES.preferred_domains,
    target_role_ids: DEMO_CAREER_PREFERENCES.target_role_ids,
  },
  resume_analysis: {
    analysis_id: DEMO_IDS.resumeAnalysis,
    resume_version_id: DEMO_IDS.resumeVersion,
    career_role: 'Backend Developer',
    quality_score: 84,
    alignment_score: 79,
    completed_at: T.analysis,
    demonstrated_skills: ['TypeScript', 'REST APIs', 'PostgreSQL', 'React', 'Git'],
    claimed_skills: ['Python', 'Docker'],
    project_count: 2,
    internship_count: 1,
    experience_count: 1,
    prompt_injection_flagged: false,
  },
  completed_assessments: DEMO_ASSESSMENT_EVIDENCE,
  missing_evidence: [
    'Data Structures & Algorithms assessment not completed yet.',
    'Git & Software Engineering assessment not completed yet.',
    'Docker claim lacks verified project artifact.',
  ],
  generated_from_completed_only: true,
};

export const DEMO_CAREER_PROFILE_RESPONSE: CareerProfileResponse = {
  profile: DEMO_STUDENT_PROFILE,
  preferences: DEMO_CAREER_PREFERENCES,
  evidence: DEMO_CAREER_EVIDENCE,
  scoring_version: CAREER_SCORING_VERSION,
  disclaimer: CAREER_DISCLAIMER,
};

function findCareerRole(id: string) {
  return CAREER_ROLE_CATALOG.find((r) => r.id === id) ?? CAREER_ROLE_CATALOG[0];
}

const DEMO_CAREER_RECOMMENDATIONS: CareerRecommendationItem[] = [
  {
    id: 'd0000000-0000-4000-8000-000000000311',
    run_id: DEMO_IDS.careerRun,
    role_id: 'backend-developer',
    role_title: findCareerRole('backend-developer').title,
    role_domain: findCareerRole('backend-developer').domain,
    role_overview: findCareerRole('backend-developer').overview,
    required_skills: findCareerRole('backend-developer').required_skills,
    rank_order: 1,
    suitability_score: 85,
    evidence_score: 83,
    interest_alignment_score: 92,
    confidence_level: 'high',
    rationale:
      'Strongest evidence alignment across completed SQL (86/100) and REST APIs (82/100) diagnostics, reinforced by PostgreSQL/Express project and internship bullets.',
    matching_skills: [
      {
        skill: 'SQL & Databases',
        evidence_status: 'demonstrated',
        source: 'skill_assessment',
        evidence_note: 'Verified internal diagnostic: 86/100 (Strong).',
      },
      {
        skill: 'REST APIs & Backend Design',
        evidence_status: 'demonstrated',
        source: 'skill_assessment',
        evidence_note: 'Verified internal diagnostic: 82/100 (Strong).',
      },
      {
        skill: 'JavaScript / TypeScript',
        evidence_status: 'demonstrated',
        source: 'skill_assessment',
        evidence_note: 'Verified internal diagnostic: 78/100 (Intermediate).',
      },
    ],
    missing_skills: [
      {
        skill: 'Docker & Containers',
        importance: 'supporting',
        assessment_available: false,
        mapped_assessment_skill_id: null,
      },
    ],
    not_yet_assessed_skills: [
      {
        skill: 'Data Structures & Algorithms',
        reason: 'No completed DSA diagnostic yet.',
        mapped_assessment_skill_id: 'data-structures-algorithms',
      },
    ],
    development_priorities: [
      {
        priority: 'high',
        title: 'Verify Data Structures & Algorithms readiness',
        action: 'Complete the internal DSA diagnostic to strengthen technical interview evidence.',
        linked_skill_id: 'data-structures-algorithms',
      },
      {
        priority: 'medium',
        title: 'Add containerization proof to Campus Library API',
        action: 'Containerize the Node.js + PostgreSQL API with health checks and compose scripts.',
        linked_skill_id: null,
      },
    ],
    recommended_next_steps: [
      'Complete the Data Structures & Algorithms diagnostic.',
      'Follow the 6-week Backend Developer roadmap.',
    ],
    roadmap_entry_key: 'backend-developer',
    created_at: T.careerRun,
  },
  {
    id: 'd0000000-0000-4000-8000-000000000312',
    run_id: DEMO_IDS.careerRun,
    role_id: 'full-stack-developer',
    role_title: findCareerRole('full-stack-developer').title,
    role_domain: findCareerRole('full-stack-developer').domain,
    role_overview: findCareerRole('full-stack-developer').overview,
    required_skills: findCareerRole('full-stack-developer').required_skills,
    rank_order: 2,
    suitability_score: 81,
    evidence_score: 79,
    interest_alignment_score: 88,
    confidence_level: 'medium',
    rationale:
      'Solid end-to-end coverage combining backend diagnostics with a React/TypeScript frontend project. Completing the Git workflow diagnostic increases confidence.',
    matching_skills: [
      {
        skill: 'JavaScript / TypeScript',
        evidence_status: 'demonstrated',
        source: 'skill_assessment',
        evidence_note: 'Verified internal diagnostic: 78/100 (Intermediate).',
      },
      {
        skill: 'React',
        evidence_status: 'demonstrated',
        source: 'resume_project',
        evidence_note: 'Demonstrated in Course Planner & GPA Tracker.',
      },
      {
        skill: 'SQL & Databases',
        evidence_status: 'demonstrated',
        source: 'skill_assessment',
        evidence_note: 'Verified internal diagnostic: 86/100 (Strong).',
      },
    ],
    missing_skills: [
      {
        skill: 'End-to-End Automated Testing',
        importance: 'supporting',
        assessment_available: false,
        mapped_assessment_skill_id: null,
      },
    ],
    not_yet_assessed_skills: [
      {
        skill: 'Git & Software Engineering',
        reason: 'Listed in internship bullets but not yet verified via diagnostic.',
        mapped_assessment_skill_id: 'git-software-engineering',
      },
    ],
    development_priorities: [
      {
        priority: 'medium',
        title: 'Verify Git & Software Engineering practices',
        action: 'Take the internal Git & Software Engineering diagnostic.',
        linked_skill_id: 'git-software-engineering',
      },
    ],
    recommended_next_steps: [
      'Connect the React Course Planner UI to a tested REST API endpoint.',
      'Complete the Git & Software Engineering assessment.',
    ],
    roadmap_entry_key: 'full-stack-developer',
    created_at: T.careerRun,
  },
  {
    id: 'd0000000-0000-4000-8000-000000000313',
    run_id: DEMO_IDS.careerRun,
    role_id: 'software-developer',
    role_title: findCareerRole('software-developer').title,
    role_domain: findCareerRole('software-developer').domain,
    role_overview: findCareerRole('software-developer').overview,
    required_skills: findCareerRole('software-developer').required_skills,
    rank_order: 3,
    suitability_score: 76,
    evidence_score: 74,
    interest_alignment_score: 82,
    confidence_level: 'medium',
    rationale:
      'Balanced generalist engineering foundation backed by database, API, and TypeScript evidence; DSA assessment is the primary remaining gap.',
    matching_skills: [
      {
        skill: 'REST APIs & Backend Design',
        evidence_status: 'demonstrated',
        source: 'skill_assessment',
        evidence_note: 'Verified internal diagnostic: 82/100 (Strong).',
      },
      {
        skill: 'SQL & Databases',
        evidence_status: 'demonstrated',
        source: 'skill_assessment',
        evidence_note: 'Verified internal diagnostic: 86/100 (Strong).',
      },
    ],
    missing_skills: [],
    not_yet_assessed_skills: [
      {
        skill: 'Data Structures & Algorithms',
        reason: 'Required core competency with no completed diagnostic yet.',
        mapped_assessment_skill_id: 'data-structures-algorithms',
      },
    ],
    development_priorities: [
      {
        priority: 'high',
        title: 'Build timed DSA practice consistency',
        action: 'Practice graph/tree patterns and take the internal DSA assessment.',
        linked_skill_id: 'data-structures-algorithms',
      },
    ],
    recommended_next_steps: ['Schedule 4 focused DSA practice sessions per week.'],
    roadmap_entry_key: 'software-developer',
    created_at: T.careerRun,
  },
];

export const DEMO_CAREER_RUN_SUMMARY: CareerRecommendationRunSummary = {
  id: DEMO_IDS.careerRun,
  student_id: DEMO_IDS.student,
  run_number: 1,
  status: 'completed',
  expected_recommendations_count: DEMO_CAREER_RECOMMENDATIONS.length,
  scoring_version: CAREER_SCORING_VERSION,
  model_name: 'demo-synthetic-fixture',
  disclaimer: CAREER_DISCLAIMER,
  prompt_injection_flagged: false,
  error_code: null,
  created_at: T.careerRun,
  completed_at: T.careerRun,
};

export const DEMO_CAREER_RUN_DETAIL: CareerRecommendationRunDetail = {
  ...DEMO_CAREER_RUN_SUMMARY,
  evidence_snapshot: DEMO_CAREER_EVIDENCE,
  recommendations: DEMO_CAREER_RECOMMENDATIONS,
};

const DEMO_MILESTONES: RoadmapMilestone[] = [
  {
    id: DEMO_IDS.milestone1,
    roadmap_id: DEMO_IDS.roadmapRun,
    milestone_number: 1,
    title: 'Core Algorithms & Complexity Baseline',
    objective: 'Close the missing Data Structures & Algorithms evidence gap for backend technical interviews.',
    week_start: 1,
    week_end: 2,
    focus_skills: ['Data Structures & Algorithms', 'Hash Maps & Trees'],
    practical_project: {
      title: 'Rate-Limiter Token Bucket Utility',
      summary: 'Implement and benchmark an in-memory sliding-window and token-bucket limiter in TypeScript.',
      deliverable: 'Typed module with unit tests covering burst and boundary cases.',
      verification_method: 'All automated edge-case tests pass with documented O(1) time complexity.',
    },
    checkpoint: {
      title: 'DSA Diagnostic Checkpoint',
      verification_prompt: 'Complete the Data Structures & Algorithms internal assessment.',
      pass_criteria: 'Score >= 70/100 to verify intermediate readiness.',
      linked_assessment_skill_id: 'data-structures-algorithms',
    },
    completion_criteria: ['Implement core sliding-window algorithm', 'Pass unit test suite', 'Complete DSA diagnostic'],
    linked_assessment_skill_id: 'data-structures-algorithms',
    created_at: T.roadmapRun,
  },
  {
    id: DEMO_IDS.milestone2,
    roadmap_id: DEMO_IDS.roadmapRun,
    milestone_number: 2,
    title: 'Containerization & Reproducible API Delivery',
    objective: 'Convert the claimed-only Docker skill into verified deployment evidence.',
    week_start: 3,
    week_end: 4,
    focus_skills: ['Docker', 'CI/CD', 'Git & Software Engineering'],
    practical_project: {
      title: 'Containerized Campus Library API',
      summary: 'Package the API and PostgreSQL database with multi-stage Dockerfile and health checks.',
      deliverable: 'Working Dockerfile, compose setup, and README runbook.',
      verification_method: 'Fresh container stack boots cleanly and passes integration tests.',
    },
    checkpoint: {
      title: 'Engineering Workflow Checkpoint',
      verification_prompt: 'Complete the Git & Software Engineering diagnostic.',
      pass_criteria: 'Score >= 70/100 on branching, testing, and review hygiene.',
      linked_assessment_skill_id: 'git-software-engineering',
    },
    completion_criteria: ['Add multi-stage Dockerfile', 'Verify CI test workflow', 'Document startup commands'],
    linked_assessment_skill_id: 'git-software-engineering',
    created_at: T.roadmapRun,
  },
  {
    id: DEMO_IDS.milestone3,
    roadmap_id: DEMO_IDS.roadmapRun,
    milestone_number: 3,
    title: 'Observability & Interview Readiness',
    objective: 'Add structured logging, latency metrics, and mock backend interview prep.',
    week_start: 5,
    week_end: 6,
    focus_skills: ['Observability', 'API Security', 'System Design Basics'],
    practical_project: {
      title: 'Structured API Diagnostics Layer',
      summary: 'Add correlation IDs, latency timing, and safe error envelopes to the REST API.',
      deliverable: 'Instrumentation middleware + updated architecture notes.',
      verification_method: 'Zero sensitive fields logged during negative-case tests.',
    },
    checkpoint: {
      title: 'Mock Architecture Walkthrough',
      verification_prompt: 'Run an AI Mentor interview prep walkthrough covering indexing and API authorization.',
      pass_criteria: 'Clear explanation of schema trade-offs, auth checks, and failure modes.',
      linked_assessment_skill_id: null,
    },
    completion_criteria: ['Implement correlation ID logging', 'Complete mock walkthrough'],
    linked_assessment_skill_id: null,
    created_at: T.roadmapRun,
  },
];

const DEMO_TASKS: RoadmapTask[] = [
  {
    id: DEMO_IDS.task1,
    roadmap_id: DEMO_IDS.roadmapRun,
    milestone_id: DEMO_IDS.milestone1,
    task_key: 'w1-dsa-patterns',
    week_number: 1,
    sequence_order: 1,
    title: 'Review arrays, hashing, and two-pointer complexity',
    description: 'Solve 6 targeted problems focusing on hash-map lookups and edge-case invariants.',
    task_type: 'study',
    estimated_hours: 3,
    measurable_criteria: 'Written time/space complexity notes for 6 solved exercises.',
    resource_search_terms: ['hash map interview patterns', 'big o time complexity practice'],
    linked_assessment_skill_id: 'data-structures-algorithms',
    created_at: T.roadmapRun,
  },
  {
    id: DEMO_IDS.task2,
    roadmap_id: DEMO_IDS.roadmapRun,
    milestone_id: DEMO_IDS.milestone1,
    task_key: 'w2-rate-limiter',
    week_number: 2,
    sequence_order: 2,
    title: 'Build and test a token-bucket rate limiter',
    description: 'Implement deterministic clock-injected tests for refill and burst exhaustion.',
    task_type: 'project',
    estimated_hours: 4,
    measurable_criteria: '100% passing unit tests covering refill, burst, and reset scenarios.',
    resource_search_terms: ['token bucket rate limiter typescript'],
    linked_assessment_skill_id: 'data-structures-algorithms',
    created_at: T.roadmapRun,
  },
  {
    id: DEMO_IDS.task3,
    roadmap_id: DEMO_IDS.roadmapRun,
    milestone_id: DEMO_IDS.milestone2,
    task_key: 'w3-dockerfile',
    week_number: 3,
    sequence_order: 3,
    title: 'Author multi-stage Dockerfile for Campus Library API',
    description: 'Use non-root runtime user and minimal image layers.',
    task_type: 'project',
    estimated_hours: 3,
    measurable_criteria: 'Container image builds cleanly and responds on /health.',
    resource_search_terms: ['nodejs multi stage dockerfile non root'],
    linked_assessment_skill_id: null,
    created_at: T.roadmapRun,
  },
  {
    id: DEMO_IDS.task4,
    roadmap_id: DEMO_IDS.roadmapRun,
    milestone_id: DEMO_IDS.milestone2,
    task_key: 'w4-git-assessment',
    week_number: 4,
    sequence_order: 4,
    title: 'Complete Git & Software Engineering diagnostic',
    description: 'Verify branching, code review, and automated testing knowledge.',
    task_type: 'assessment',
    estimated_hours: 1.5,
    measurable_criteria: 'Completed attempt recorded in Skill Assessments.',
    resource_search_terms: ['git rebase vs merge workflow'],
    linked_assessment_skill_id: 'git-software-engineering',
    created_at: T.roadmapRun,
  },
  {
    id: DEMO_IDS.task5,
    roadmap_id: DEMO_IDS.roadmapRun,
    milestone_id: DEMO_IDS.milestone3,
    task_key: 'w5-logging-middleware',
    week_number: 5,
    sequence_order: 5,
    title: 'Add correlation IDs and safe error logging',
    description: 'Emit request ID, status code, and latency without logging secrets or tokens.',
    task_type: 'practice',
    estimated_hours: 2.5,
    measurable_criteria: 'Verified middleware output excludes Authorization headers.',
    resource_search_terms: ['express structured logging correlation id'],
    linked_assessment_skill_id: 'rest-apis-backend',
    created_at: T.roadmapRun,
  },
  {
    id: DEMO_IDS.task6,
    roadmap_id: DEMO_IDS.roadmapRun,
    milestone_id: DEMO_IDS.milestone3,
    task_key: 'w6-mock-review',
    week_number: 6,
    sequence_order: 6,
    title: 'Run backend architecture mock interview review',
    description: 'Practice explaining SQL indexing and IDOR prevention concisely.',
    task_type: 'review',
    estimated_hours: 2,
    measurable_criteria: 'Completed structured Q&A notes in AI Mentor.',
    resource_search_terms: ['backend interview sql indexing security'],
    linked_assessment_skill_id: null,
    created_at: T.roadmapRun,
  },
];

const DEMO_TASK_PROGRESS: RoadmapTaskProgressRecord[] = [
  {
    id: 'd0000000-0000-4000-8000-000000000431',
    student_id: DEMO_IDS.student,
    roadmap_id: DEMO_IDS.roadmapRun,
    task_id: DEMO_IDS.task1,
    status: 'completed',
    evidence_note: 'Completed 6 hash-map & two-pointer exercises with complexity notes.',
    started_at: '2026-02-20T10:00:00.000Z',
    completed_at: '2026-02-21T18:00:00.000Z',
    updated_at: '2026-02-21T18:00:00.000Z',
  },
  {
    id: 'd0000000-0000-4000-8000-000000000432',
    student_id: DEMO_IDS.student,
    roadmap_id: DEMO_IDS.roadmapRun,
    task_id: DEMO_IDS.task2,
    status: 'in_progress',
    evidence_note: 'Implementing clock-injected burst tests.',
    started_at: '2026-02-22T09:00:00.000Z',
    completed_at: null,
    updated_at: '2026-02-22T09:00:00.000Z',
  },
];

const DEMO_ROADMAP_PROGRESS = {
  total_tasks: DEMO_TASKS.length,
  completed_tasks: 1,
  in_progress_tasks: 1,
  pending_tasks: DEMO_TASKS.length - 2,
  completion_percent: Math.round((1 / DEMO_TASKS.length) * 100),
  completed_milestones: 0,
  total_milestones: DEMO_MILESTONES.length,
};

const DEMO_ROADMAP_EVIDENCE: RoadmapEvidenceSnapshot = {
  target_role_id: 'backend-developer',
  target_role_title: 'Backend Developer',
  target_role_domain: 'Software Engineering',
  weekly_hours: 8,
  duration_weeks: 6,
  profile_available: true,
  branch: DEMO_STUDENT_PROFILE.branch,
  academic_year: DEMO_STUDENT_PROFILE.academic_year,
  primary_career_interest: DEMO_STUDENT_PROFILE.career_interest,
  source_recommendation_run_id: DEMO_IDS.careerRun,
  source_recommendation_rank: 1,
  resume_analysis: {
    analysis_id: DEMO_IDS.resumeAnalysis,
    career_role: 'Backend Developer',
    quality_score: 84,
    alignment_score: 79,
    completed_at: T.analysis,
    demonstrated_skills: ['TypeScript', 'REST APIs', 'PostgreSQL', 'React', 'Git'],
    claimed_skills: ['Python', 'Docker'],
    prompt_injection_flagged: false,
  },
  completed_assessments: DEMO_ASSESSMENT_EVIDENCE,
  demonstrated_skills: [
    {
      skill: 'SQL & Databases',
      importance: 'core',
      evidence_status: 'demonstrated',
      source: 'skill_assessment',
      mapped_assessment_skill_id: 'sql-databases',
      detail: '86/100 (Strong)',
    },
    {
      skill: 'REST APIs & Backend Design',
      importance: 'core',
      evidence_status: 'demonstrated',
      source: 'skill_assessment',
      mapped_assessment_skill_id: 'rest-apis-backend',
      detail: '82/100 (Strong)',
    },
    {
      skill: 'JavaScript & TypeScript',
      importance: 'supporting',
      evidence_status: 'demonstrated',
      source: 'skill_assessment',
      mapped_assessment_skill_id: 'javascript-typescript',
      detail: '78/100 (Intermediate)',
    },
  ],
  claimed_skills: [
    {
      skill: 'Docker',
      importance: 'supporting',
      evidence_status: 'claimed',
      source: 'resume_analysis',
      mapped_assessment_skill_id: null,
      detail: 'Listed on resume without containerization artifact.',
    },
  ],
  missing_skills: [
    {
      skill: 'Observability & Structured Logging',
      importance: 'supporting',
      evidence_status: 'missing',
      source: 'role_requirement',
      mapped_assessment_skill_id: null,
      detail: 'Not yet evidenced in resume or assessments.',
    },
  ],
  not_yet_assessed_skills: [
    {
      skill: 'Data Structures & Algorithms',
      importance: 'core',
      evidence_status: 'not_yet_assessed',
      source: 'role_requirement',
      mapped_assessment_skill_id: 'data-structures-algorithms',
      detail: 'Diagnostic attempt pending.',
    },
  ],
  role_required_skills: findCareerRole('backend-developer').required_skills.map((s) => s.name),
  missing_evidence: ['Data Structures & Algorithms assessment', 'Git & Software Engineering assessment'],
  generated_from_completed_only: true,
};

export const DEMO_ROADMAP_SUMMARY: LearningRoadmapRunSummary = {
  id: DEMO_IDS.roadmapRun,
  student_id: DEMO_IDS.student,
  roadmap_number: 1,
  target_role_id: 'backend-developer',
  target_role_title: 'Backend Developer',
  target_role_domain: 'Software Engineering',
  source_recommendation_run_id: DEMO_IDS.careerRun,
  weekly_hours: 8,
  duration_weeks: 6,
  status: 'completed',
  expected_milestones_count: DEMO_MILESTONES.length,
  expected_tasks_count: DEMO_TASKS.length,
  planning_version: ROADMAP_PLANNING_VERSION,
  model_name: 'demo-synthetic-fixture',
  disclaimer: ROADMAP_DISCLAIMER,
  prompt_injection_flagged: false,
  error_code: null,
  created_at: T.roadmapRun,
  completed_at: T.roadmapRun,
  progress: DEMO_ROADMAP_PROGRESS,
};

export const DEMO_ROADMAP_DETAIL: LearningRoadmapRunDetail = {
  ...DEMO_ROADMAP_SUMMARY,
  evidence_snapshot: DEMO_ROADMAP_EVIDENCE,
  milestones: DEMO_MILESTONES,
  tasks: DEMO_TASKS,
  task_progress: DEMO_TASK_PROGRESS,
};

export const DEMO_ROADMAP_CONTEXT: RoadmapContextResponse = {
  roles: DEMO_CAREER_ROLES,
  recommended_role_ids: ['backend-developer', 'full-stack-developer', 'software-developer'],
  latest_completed_recommendation_run_id: DEMO_IDS.careerRun,
  latest_completed_recommendation_summary: {
    run_id: DEMO_IDS.careerRun,
    run_number: 1,
    completed_at: T.careerRun,
    top_roles: DEMO_CAREER_RECOMMENDATIONS.map((r) => ({
      role_id: r.role_id,
      role_title: r.role_title ?? r.role_id,
      rank_order: r.rank_order,
      suitability_score: r.suitability_score,
    })),
  },
  completed_evidence_summary: {
    profile_available: true,
    has_completed_resume_analysis: true,
    completed_resume_career_role: 'Backend Developer',
    completed_assessments_count: DEMO_ASSESSMENT_EVIDENCE.length,
    assessed_skill_ids: DEMO_ASSESSMENT_EVIDENCE.map((a) => a.skill_id),
    missing_evidence: ['Data Structures & Algorithms', 'Git & Software Engineering'],
    generated_from_completed_only: true,
  },
  default_target_role_id: 'backend-developer',
  weekly_hours_options: [4, 6, 8, 10, 12, 16, 20],
  planning_version: ROADMAP_PLANNING_VERSION,
  disclaimer: ROADMAP_DISCLAIMER,
  latest_roadmap: DEMO_ROADMAP_SUMMARY,
};

export const DEMO_MENTOR_CONTEXT_SNAPSHOT: MentorContextSnapshot = {
  profile_available: true,
  branch: DEMO_STUDENT_PROFILE.branch,
  academic_year: DEMO_STUDENT_PROFILE.academic_year,
  primary_career_interest: DEMO_STUDENT_PROFILE.career_interest,
  target_role_id: 'backend-developer',
  target_role_title: 'Backend Developer',
  resume_analysis: {
    analysis_id: DEMO_IDS.resumeAnalysis,
    career_role: 'Backend Developer',
    quality_score: 84,
    alignment_score: 79,
    completed_at: T.analysis,
    demonstrated_skills: ['TypeScript', 'REST APIs', 'PostgreSQL', 'React', 'Git'],
    claimed_skills: ['Python', 'Docker'],
    prompt_injection_flagged: false,
  },
  completed_assessments: DEMO_ASSESSMENT_EVIDENCE.map((a) => ({
    assessment_id: a.assessment_id,
    skill_id: a.skill_id,
    skill_name: a.skill_name,
    total_score: a.total_score,
    proficiency_band: a.proficiency_band,
    completed_at: a.completed_at,
    areas_for_improvement: a.areas_for_improvement,
  })),
  latest_recommendation: {
    run_id: DEMO_IDS.careerRun,
    run_number: 1,
    completed_at: T.careerRun,
    top_roles: DEMO_CAREER_RECOMMENDATIONS.map((r) => ({
      role_id: r.role_id,
      role_title: r.role_title ?? r.role_id,
      rank_order: r.rank_order,
      suitability_score: r.suitability_score,
      missing_skills: r.missing_skills.map((m) => m.skill),
    })),
  },
  active_roadmap: {
    roadmap_id: DEMO_IDS.roadmapRun,
    roadmap_number: 1,
    target_role_id: 'backend-developer',
    target_role_title: 'Backend Developer',
    weekly_hours: 8,
    duration_weeks: 6,
    completion_percent: DEMO_ROADMAP_PROGRESS.completion_percent,
    completed_tasks: DEMO_ROADMAP_PROGRESS.completed_tasks,
    total_tasks: DEMO_ROADMAP_PROGRESS.total_tasks,
    demonstrated_skills: ['SQL & Databases', 'REST APIs & Backend Design', 'JavaScript & TypeScript'],
    claimed_skills: ['Docker'],
    missing_skills: ['Observability & Structured Logging'],
  },
  next_recommended_tasks: [
    {
      task_id: DEMO_IDS.task2,
      roadmap_id: DEMO_IDS.roadmapRun,
      title: DEMO_TASKS[1].title,
      week_number: DEMO_TASKS[1].week_number,
      sequence_order: DEMO_TASKS[1].sequence_order,
      task_type: DEMO_TASKS[1].task_type,
      status: 'in_progress',
      estimated_hours: DEMO_TASKS[1].estimated_hours,
      focus_skill: 'Data Structures & Algorithms',
      measurable_criteria: DEMO_TASKS[1].measurable_criteria,
    },
    {
      task_id: DEMO_IDS.task3,
      roadmap_id: DEMO_IDS.roadmapRun,
      title: DEMO_TASKS[2].title,
      week_number: DEMO_TASKS[2].week_number,
      sequence_order: DEMO_TASKS[2].sequence_order,
      task_type: DEMO_TASKS[2].task_type,
      status: 'pending',
      estimated_hours: DEMO_TASKS[2].estimated_hours,
      focus_skill: 'Docker',
      measurable_criteria: DEMO_TASKS[2].measurable_criteria,
    },
  ],
  missing_evidence: [
    'Data Structures & Algorithms assessment not completed yet.',
    'Git & Software Engineering assessment not completed yet.',
    'Docker is claimed-only without deployment artifact.',
  ],
  generated_from_completed_only: true,
  captured_at: T.mentor1,
};

const DEMO_MENTOR_MESSAGES_1: MentorMessageRecord[] = [
  {
    id: 'd0000000-0000-4000-8000-000000000511',
    session_id: DEMO_IDS.mentorSession1,
    student_id: DEMO_IDS.student,
    sequence_number: 1,
    role: 'user',
    content: 'Based on my completed resume analysis and assessments, what should I prioritize before backend interviews?',
    status: 'completed',
    evidence_facts: [],
    suggestions: [],
    referenced_tasks: [],
    follow_up_prompts: [],
    model_name: null,
    disclaimer: null,
    prompt_injection_flagged: false,
    error_code: null,
    created_at: T.mentor1,
  },
  {
    id: 'd0000000-0000-4000-8000-000000000512',
    session_id: DEMO_IDS.mentorSession1,
    student_id: DEMO_IDS.student,
    sequence_number: 2,
    role: 'assistant',
    content:
      'Your strongest verified foundations are SQL & Databases (86/100) and REST APIs & Backend Design (82/100), backed by TypeScript (78/100) and your Campus Library API project. Before backend interviews, focus on two concrete gaps: (1) complete the Data Structures & Algorithms diagnostic so algorithmic problem-solving is evidenced rather than unassessed, and (2) turn Docker from a claimed-only skill into a working multi-stage Dockerfile attached to your existing API project.',
    status: 'completed',
    evidence_facts: [
      {
        statement: 'SQL & Databases diagnostic scored 86/100 (Strong).',
        source_type: 'skill_assessment',
        certainty: 'verified_evidence',
      },
      {
        statement: 'Docker appears in the resume skills list without a project artifact.',
        source_type: 'resume_analysis',
        certainty: 'claimed_only',
      },
      {
        statement: 'Data Structures & Algorithms diagnostic has not been completed yet.',
        source_type: 'missing_evidence',
        certainty: 'missing_evidence',
      },
    ],
    suggestions: [
      {
        title: 'Finish your in-progress rate limiter project',
        recommendation: 'Complete the clock-injected burst tests for your token-bucket limiter before starting the DSA diagnostic.',
        rationale: 'Connects backend API design directly to algorithmic invariants.',
        category: 'project',
      },
      {
        title: 'Containerize your existing API',
        recommendation: 'Add a non-root multi-stage Dockerfile and document health checks in the README.',
        rationale: 'Upgrades Docker from claimed-only to demonstrated project evidence.',
        category: 'technical',
      },
    ],
    referenced_tasks: [
      {
        task_id: DEMO_IDS.task2,
        roadmap_id: DEMO_IDS.roadmapRun,
        title: DEMO_TASKS[1].title,
        week_number: 2,
        task_type: 'project',
        status: 'in_progress',
        reason: 'Directly prepares for algorithmic coding rounds.',
      },
    ],
    follow_up_prompts: [
      'Quiz me on composite B-tree indexes vs bitmap scans.',
      'How should I explain IDOR prevention in a 60-second interview answer?',
    ],
    model_name: 'demo-synthetic-fixture',
    disclaimer: DEMO_MENTOR_DISCLAIMER,
    prompt_injection_flagged: false,
    error_code: null,
    created_at: T.mentor1,
  },
];

const DEMO_MENTOR_MESSAGES_2: MentorMessageRecord[] = [
  {
    id: 'd0000000-0000-4000-8000-000000000521',
    session_id: DEMO_IDS.mentorSession2,
    student_id: DEMO_IDS.student,
    sequence_number: 1,
    role: 'user',
    content: 'How should I explain my SQL query optimization internship bullet in an interview?',
    status: 'completed',
    evidence_facts: [],
    suggestions: [],
    referenced_tasks: [],
    follow_up_prompts: [],
    model_name: null,
    disclaimer: null,
    prompt_injection_flagged: false,
    error_code: null,
    created_at: T.mentor2,
  },
  {
    id: 'd0000000-0000-4000-8000-000000000522',
    session_id: DEMO_IDS.mentorSession2,
    student_id: DEMO_IDS.student,
    sequence_number: 2,
    role: 'assistant',
    content:
      'Frame the story in three crisp parts: (1) Problem & baseline — identify why the reporting query did a sequential scan under the 920 ms benchmark; (2) Decision — explain the exact composite index column order based on equality vs range filters and mention the write-overhead trade-off; (3) Verification — show how EXPLAIN ANALYZE confirmed the index scan and brought benchmark latency to 180 ms.',
    status: 'completed',
    evidence_facts: [
      {
        statement: 'Internship notes reducing reporting query latency from 920 ms to 180 ms.',
        source_type: 'resume_analysis',
        certainty: 'verified_evidence',
      },
    ],
    suggestions: [
      {
        title: 'Mention write-amplification trade-offs',
        recommendation: 'Proactively note that extra indexes slow down INSERT/UPDATE workloads and consume storage.',
        rationale: 'Signals production-minded database reasoning.',
        category: 'interview',
      },
    ],
    referenced_tasks: [],
    follow_up_prompts: [
      'Give me a follow-up question about covering indexes.',
    ],
    model_name: 'demo-synthetic-fixture',
    disclaimer: DEMO_MENTOR_DISCLAIMER,
    prompt_injection_flagged: false,
    error_code: null,
    created_at: T.mentor2,
  },
];

export const DEMO_MENTOR_SESSION_DETAILS: MentorSessionDetail[] = [
  {
    id: DEMO_IDS.mentorSession1,
    student_id: DEMO_IDS.student,
    title: 'Backend Interview Gap Plan',
    focus_topic: 'roadmap_guidance',
    target_role_id: 'backend-developer',
    target_role_title: 'Backend Developer',
    linked_roadmap_id: DEMO_IDS.roadmapRun,
    linked_recommendation_run_id: DEMO_IDS.careerRun,
    status: 'active',
    is_responding: false,
    message_count: DEMO_MENTOR_MESSAGES_1.length,
    prompt_injection_flagged: false,
    last_message_at: T.mentor1,
    created_at: T.mentor1,
    updated_at: T.mentor1,
    context_snapshot: DEMO_MENTOR_CONTEXT_SNAPSHOT,
    messages: DEMO_MENTOR_MESSAGES_1,
    live_context: DEMO_MENTOR_CONTEXT_SNAPSHOT,
  },
  {
    id: DEMO_IDS.mentorSession2,
    student_id: DEMO_IDS.student,
    title: 'SQL Optimization Story Prep',
    focus_topic: 'interview_prep',
    target_role_id: 'backend-developer',
    target_role_title: 'Backend Developer',
    linked_roadmap_id: DEMO_IDS.roadmapRun,
    linked_recommendation_run_id: DEMO_IDS.careerRun,
    status: 'active',
    is_responding: false,
    message_count: DEMO_MENTOR_MESSAGES_2.length,
    prompt_injection_flagged: false,
    last_message_at: T.mentor2,
    created_at: T.mentor2,
    updated_at: T.mentor2,
    context_snapshot: DEMO_MENTOR_CONTEXT_SNAPSHOT,
    messages: DEMO_MENTOR_MESSAGES_2,
    live_context: DEMO_MENTOR_CONTEXT_SNAPSHOT,
  },
];

export const DEMO_MENTOR_SESSION_SUMMARIES: MentorSessionSummary[] =
  DEMO_MENTOR_SESSION_DETAILS.map(
    ({ context_snapshot: _c, messages: _m, live_context: _l, ...summary }) => summary,
  );

export const DEMO_MENTOR_CONTEXT_RESPONSE: MentorContextResponse = {
  roles: DEMO_CAREER_ROLES,
  focus_topics: [
    'general',
    'career_goal',
    'technical_concept',
    'programming_doubt',
    'interview_prep',
    'project_guidance',
    'roadmap_guidance',
  ],
  context: DEMO_MENTOR_CONTEXT_SNAPSHOT,
  session_count: DEMO_MENTOR_SESSION_SUMMARIES.length,
  active_roadmap_id: DEMO_IDS.roadmapRun,
  latest_recommendation_run_id: DEMO_IDS.careerRun,
  disclaimer: DEMO_MENTOR_DISCLAIMER,
};

// =============================================================================
// Company Fit Demo Data (reusing COMPANY_CATALOG + deterministic scorer)
// =============================================================================

const companiesById = new Map<string, CompanyCatalogEntry>();
for (const c of COMPANY_CATALOG) {
  companiesById.set(c.id, c);
}

export const DEMO_COMPANIES: CompanyProfileRecord[] = COMPANY_CATALOG.filter((c) => c.is_active).map(
  ({ is_active: _active, ...rest }) => rest,
);

export const DEMO_COMPANY_ROLES: CompanyRoleListingRecord[] = COMPANY_ROLE_CATALOG.filter(
  (r) => r.is_active,
).map((r) => {
  const company = companiesById.get(r.company_id);
  return {
    id: r.id,
    company_id: r.company_id,
    company_name: company?.name ?? 'Sample Organization',
    company_industry: company?.industry ?? 'Technology',
    company_type: company?.company_type ?? 'product',
    headquarters_region: company?.headquarters_region ?? 'Sample Region',
    career_role_id: r.career_role_id,
    title: r.title,
    domain: r.domain,
    experience_level: r.experience_level,
    min_years_experience: r.min_years_experience,
    work_mode: r.work_mode,
    location_label: r.location_label,
    overview: r.overview,
    required_skills: r.required_skills,
    preferred_skills: r.preferred_skills,
    responsibilities: r.responsibilities,
    data_source: r.data_source,
    is_sample_data: r.is_sample_data,
    hiring_status: r.hiring_status,
    external_provider_name: r.external_provider_name,
    source_url: r.source_url,
    display_order: r.display_order,
  };
});

const DEMO_COMPANY_FIT_EVIDENCE: CompanyFitEvidenceSnapshot = {
  profile_available: true,
  branch: DEMO_STUDENT_PROFILE.branch,
  academic_year: DEMO_STUDENT_PROFILE.academic_year,
  primary_career_interest: DEMO_STUDENT_PROFILE.career_interest,
  preferences: {
    career_interests: DEMO_CAREER_PREFERENCES.career_interests,
    preferred_domains: DEMO_CAREER_PREFERENCES.preferred_domains,
    target_role_ids: DEMO_CAREER_PREFERENCES.target_role_ids,
  },
  resume_analysis: DEMO_CAREER_EVIDENCE.resume_analysis,
  completed_assessments: DEMO_ASSESSMENT_EVIDENCE,
  missing_evidence: [
    'Data Structures & Algorithms assessment not completed yet.',
    'Git & Software Engineering assessment not completed yet.',
    'Docker claimed on resume without project evidence.',
  ],
  filters_applied: {
    domain: null,
    experience_level: null,
    company_id: null,
    data_source: 'curated_sample',
  },
  generated_from_completed_only: true,
};

const demoResumeProjectTechs = ['TypeScript', 'Node.js', 'Express', 'PostgreSQL', 'Zod', 'React', 'Tailwind CSS', 'SQL'];

const scoredDemoMatches = scoreCompanyRolesDeterministically(
  COMPANY_ROLE_CATALOG,
  companiesById,
  DEMO_COMPANY_FIT_EVIDENCE,
  demoResumeProjectTechs,
  6,
);

const DEMO_COMPANY_FIT_MATCHES: CompanyFitMatchItem[] = scoredDemoMatches.map((m, idx) => {
  const roleListing = DEMO_COMPANY_ROLES.find((r) => r.id === m.role.id) ?? null;
  const suffix = String(11 + idx).padStart(2, '0');
  const topMissing = m.missing_skills.slice(0, 2).map((s) => s.skill);
  return {
    id: `d0000000-0000-4000-8000-0000000006${suffix}`,
    run_id: DEMO_IDS.companyFitRun,
    company_role_id: m.role.id,
    linked_career_role_id: m.role.career_role_id,
    rank_order: m.rank_order,
    fit_score: m.fit_score,
    skill_evidence_score: m.skill_evidence_score,
    experience_fit_score: m.experience_fit_score,
    goal_alignment_score: m.goal_alignment_score,
    fit_band: m.fit_band,
    confidence_level: m.confidence_level,
    matching_skills: m.matching_skills,
    claimed_skills: m.claimed_skills,
    missing_skills: m.missing_skills,
    experience_evidence: m.experience_evidence,
    qualitative_explanation:
      `Scored ${m.fit_score}/100 (${m.fit_band}) against ${roleListing?.company_name ?? 'illustrative benchmark'} criteria using deterministic completed-evidence weights.` +
      (topMissing.length > 0 ? ` Primary unverified gaps: ${topMissing.join(', ')}.` : ''),
    improvement_areas: topMissing.map((skill) => ({
      priority: 'high' as const,
      area: skill,
      suggestion: `Build a documented project artifact or complete the matching diagnostic to verify ${skill}.`,
      linked_assessment_skill_id:
        m.missing_skills.find((x) => x.skill === skill)?.mapped_assessment_skill_id ?? null,
    })),
    suggested_next_steps:
      topMissing.length > 0
        ? [`Prioritize verified evidence for ${topMissing[0]}.`]
        : ['Maintain project documentation and prepare architecture walkthrough notes.'],
    company_role: roleListing,
    created_at: T.companyFit,
  };
});

export const DEMO_COMPANY_FIT_RUN_SUMMARY: CompanyFitRunSummary = {
  id: DEMO_IDS.companyFitRun,
  student_id: DEMO_IDS.student,
  run_number: 1,
  status: 'completed',
  filter_domain: null,
  filter_experience_level: null,
  filter_company_id: null,
  expected_matches_count: DEMO_COMPANY_FIT_MATCHES.length,
  scoring_version: COMPANY_FIT_SCORING_VERSION,
  data_source_summary: 'curated_sample_only',
  model_name: 'deterministic-demo-fixture',
  disclaimer: COMPANY_FIT_DISCLAIMER,
  prompt_injection_flagged: false,
  error_code: null,
  created_at: T.companyFit,
  completed_at: T.companyFit,
};

export const DEMO_COMPANY_FIT_RUN_DETAIL: CompanyFitRunDetail = {
  ...DEMO_COMPANY_FIT_RUN_SUMMARY,
  evidence_snapshot: DEMO_COMPANY_FIT_EVIDENCE,
  matches: DEMO_COMPANY_FIT_MATCHES,
};

const topMatch = DEMO_COMPANY_FIT_MATCHES[0] ?? null;

export const DEMO_COMPANY_FIT_CONTEXT: CompanyFitContextResponse = {
  evidence: DEMO_COMPANY_FIT_EVIDENCE,
  scoring_version: COMPANY_FIT_SCORING_VERSION,
  disclaimer: COMPANY_FIT_DISCLAIMER,
  data_source_notice: COMPANY_DATA_SOURCE_NOTICE,
  providers: [...COMPANY_PROVIDERS],
  latest_run: DEMO_COMPANY_FIT_RUN_SUMMARY,
  latest_completed_summary: topMatch
    ? {
        run_id: DEMO_IDS.companyFitRun,
        run_number: 1,
        completed_at: T.companyFit,
        scoring_version: COMPANY_FIT_SCORING_VERSION,
        top_match_title: topMatch.company_role?.title ?? null,
        top_company_name: topMatch.company_role?.company_name ?? null,
        top_fit_score: topMatch.fit_score,
        top_fit_band: topMatch.fit_band,
        data_source_summary: 'curated_sample_only',
        matches_count: DEMO_COMPANY_FIT_MATCHES.length,
      }
    : null,
  available_domains: Array.from(new Set(DEMO_COMPANY_ROLES.map((r) => r.domain))).sort(),
  available_experience_levels: ['internship', 'entry', 'junior', 'associate'],
};

// =============================================================================
// Mock Interview Preloaded Session & Report (isolated synthetic workspace)
// =============================================================================

const DEMO_MOCK_INTERVIEW_EVIDENCE: MockInterviewContextSnapshot = {
  profile_available: true,
  branch: DEMO_STUDENT_PROFILE.branch,
  academic_year: DEMO_STUDENT_PROFILE.academic_year,
  primary_career_interest: DEMO_STUDENT_PROFILE.career_interest,
  has_resume_evidence: true,
  resume_career_role: 'Backend Developer',
  resume_quality_score: DEMO_RESUME_ANALYSES[0]?.quality_score ?? 82,
  demonstrated_skills: ['PostgreSQL', 'REST APIs', 'TypeScript', 'Node.js', 'SQL Indexing'],
  claimed_skills: ['Docker', 'Redis', 'CI/CD'],
  completed_assessments: [
    {
      skill_id: DEMO_ASSESSMENT_SKILLS[0]?.id ?? 'skill-sql',
      skill_name: 'SQL & Relational Databases',
      total_score: 84,
      proficiency_band: 'Strong',
      areas_for_improvement: ['Partitioning strategies', 'Partial indexes for skewed filters'],
    },
    {
      skill_id: DEMO_ASSESSMENT_SKILLS[1]?.id ?? 'skill-rest',
      skill_name: 'REST API Design',
      total_score: 76,
      proficiency_band: 'Strong',
      areas_for_improvement: ['Idempotency key storage', 'Rate-limit retry headers'],
    },
    {
      skill_id: DEMO_ASSESSMENT_SKILLS[2]?.id ?? 'skill-js',
      skill_name: 'JavaScript & TypeScript',
      total_score: 68,
      proficiency_band: 'Developing',
      areas_for_improvement: ['Event loop microtask ordering', 'Strict async error boundaries'],
    },
  ],
  missing_evidence: [],
  generated_from_completed_only: true,
  captured_at: T.mockInterviewStart,
};

const DEMO_MOCK_INTERVIEW_TURNS: MockInterviewTurn[] = [
  {
    id: DEMO_IDS.mockInterviewTurn1,
    session_id: DEMO_IDS.mockInterviewCompleted,
    student_id: DEMO_IDS.student,
    turn_number: 1,
    question_number: 1,
    is_follow_up: false,
    question_category: 'Technical',
    focus_skill: 'SQL & Relational Databases',
    question_text:
      'In a PostgreSQL-backed student placement portal, a dashboard query filtering applications by status and sorting by created_at is slowing down past 100k rows. How would you diagnose and optimize it?',
    answer_text:
      'I would start by running EXPLAIN (ANALYZE, BUFFERS) on the exact query to check whether PostgreSQL is doing a sequential scan, sorting on disk, or estimating row counts poorly. Then I would add a composite B-tree index on (status, created_at DESC) matching the equality filter followed by the sort column, and confirm the query plan switches to an index scan. If most rows are historical closed applications, a partial index for active statuses keeps index memory smaller. Finally, I would re-check write overhead on inserts/updates and verify pagination uses keyset cursors instead of large OFFSET values.',
    feedback: {
      score: 86,
      technical_knowledge: 88,
      communication: 84,
      problem_solving: 87,
      relevance: 85,
      summary:
        'Strong diagnostic workflow moving from EXPLAIN (ANALYZE, BUFFERS) to composite and partial indexing, with clear awareness of write trade-offs and keyset pagination.',
      strengths: [
        'Measured the execution plan before modifying indexes',
        'Correctly ordered composite index columns (equality before sort)',
        'Mentioned keyset pagination to avoid slow OFFSET scans',
      ],
      improvements: [
        'Briefly note statistics maintenance (ANALYZE / autovacuum) when selectivity estimates drift',
        'Quantify expected latency or buffer-read verification targets',
      ],
      follow_up_question:
        'What happens to your composite index if a user also frequently filters by college_id before status?',
    },
    answered_at: '2026-02-24T16:05:00.000Z',
    created_at: T.mockInterviewStart,
  },
  {
    id: DEMO_IDS.mockInterviewTurn2,
    session_id: DEMO_IDS.mockInterviewCompleted,
    student_id: DEMO_IDS.student,
    turn_number: 2,
    question_number: 1,
    is_follow_up: true,
    question_category: 'Technical',
    focus_skill: 'SQL & Relational Databases',
    question_text:
      'What happens to your composite index if a user also frequently filters by college_id before status?',
    answer_text:
      'Because B-tree indexes obey the leftmost prefix rule, an index on (status, created_at DESC) cannot efficiently narrow by college_id alone. If college_id is selective and almost always present, I would place it first as (college_id, status, created_at DESC). If queries vary independently, I would compare two targeted indexes against Bitmap Index Scan costs using real query distribution logs rather than indexing every column combination blindly.',
    feedback: {
      score: 83,
      technical_knowledge: 85,
      communication: 82,
      problem_solving: 82,
      relevance: 84,
      summary:
        'Accurate explanation of the B-tree leftmost prefix rule and pragmatic guidance on balancing Bitmap Index Scans against write amplification.',
      strengths: [
        'Clearly applied leftmost prefix rule to column ordering',
        'Referenced query distribution logs instead of speculative indexing',
      ],
      improvements: [
        'Mention pg_stat_statements for identifying the dominant filter predicates in production',
      ],
      follow_up_question: null,
    },
    answered_at: '2026-02-24T16:10:00.000Z',
    created_at: '2026-02-24T16:06:00.000Z',
  },
  {
    id: DEMO_IDS.mockInterviewTurn3,
    session_id: DEMO_IDS.mockInterviewCompleted,
    student_id: DEMO_IDS.student,
    turn_number: 3,
    question_number: 2,
    is_follow_up: false,
    question_category: 'Technical',
    focus_skill: 'REST API Design',
    question_text:
      'How would you design a POST endpoint that submits a student application so accidental double-clicks or mobile network retries never create duplicate records?',
    answer_text:
      'I would require an Idempotency-Key header generated by the client per submission attempt and store it alongside the student_id with a unique constraint in PostgreSQL. On the first request, inside one transaction, I persist the application and save the serialized response tied to that key. On a retry with the same key, the API detects the conflict and returns the original stored response with the same status code rather than inserting a second row. I would also add a domain unique constraint on (student_id, role_id) as a second safety net and disable the submit button client-side while the request is in flight.',
    feedback: {
      score: 80,
      technical_knowledge: 82,
      communication: 79,
      problem_solving: 81,
      relevance: 79,
      summary:
        'Well-structured defense-in-depth design combining database idempotency keys, a domain unique constraint, and UX protection.',
      strengths: [
        'Handled retries inside a single transaction and returned the original response',
        'Layered a domain uniqueness constraint behind the idempotency key',
      ],
      improvements: [
        'Address payload mismatch handling when the same Idempotency-Key arrives with a different body (409/422)',
        'Specify TTL/retention cleanup policy for stored idempotency records',
      ],
      follow_up_question: null,
    },
    answered_at: '2026-02-24T16:17:00.000Z',
    created_at: '2026-02-24T16:11:00.000Z',
  },
  {
    id: DEMO_IDS.mockInterviewTurn4,
    session_id: DEMO_IDS.mockInterviewCompleted,
    student_id: DEMO_IDS.student,
    turn_number: 4,
    question_number: 3,
    is_follow_up: false,
    question_category: 'HR',
    focus_skill: 'Communication & Collaboration',
    question_text:
      'Tell me about a time during a team project when a technical decision you favored was challenged. How did you handle it and what was the outcome?',
    answer_text:
      'During our semester project API service, I pushed for normalized PostgreSQL tables while a teammate wanted a single JSON blob to move faster on the frontend. Instead of debating abstractly, I spent 30 minutes prototyping the two queries we actually needed—filtering by skill and aggregating counts—and showed how typed columns prevented malformed updates and kept pagination predictable. My teammate asked for a quick nested response shape so the UI stayed simple, so we agreed on normalized storage plus a clean API DTO serializer. That let both teams ship on time and avoided a rewrite before the demo.',
    feedback: {
      score: 75,
      technical_knowledge: 76,
      communication: 78,
      problem_solving: 74,
      relevance: 73,
      summary:
        'Clear collaborative story demonstrating evidence-based trade-off resolution and compromise through clean API contracts.',
      strengths: [
        'Resolved disagreement with a small prototype instead of opinion',
        'Incorporated the teammate’s constraint using a DTO layer',
      ],
      improvements: [
        'Tighten the STAR structure by opening with a one-sentence situation summary',
        'Mention a concrete post-change metric or defect avoided to sharpen the result',
      ],
      follow_up_question: null,
    },
    answered_at: '2026-02-24T16:25:00.000Z',
    created_at: '2026-02-24T16:18:00.000Z',
  },
];

const DEMO_MOCK_INTERVIEW_REPORT: MockInterviewReport = {
  overall_score: 81,
  technical_knowledge_score: 83,
  communication_score: 81,
  problem_solving_score: 81,
  answer_relevance_score: 80,
  technical_knowledge_feedback:
    'Demonstrates strong command of PostgreSQL indexing fundamentals, transaction safety, and REST API idempotency patterns—consistent with completed SQL (84%) and REST API (76%) diagnostics.',
  communication_feedback:
    'Responses are logically ordered and grounded in concrete examples. Behavioral answers can be even crisper by opening with a brief context sentence before diving into technical trade-offs.',
  problem_solving_feedback:
    'Consistently diagnoses root causes before proposing optimizations (EXPLAIN ANALYZE before adding indexes; transactional constraints before client debouncing). Watch for edge cases such as mismatched retry payloads.',
  answer_relevance_feedback:
    'Answers stayed focused on the prompt and connected cleanly to realistic backend engineering constraints. Adding measurable outcomes will make senior-level interviews stand out further.',
  overall_summary:
    'Strong intermediate backend performance overall (81/100). Your database optimization and API reliability fundamentals are interview-ready, while edge-case articulation (idempotency payload mismatches, key retention, and behavioral outcome metrics) offers the fastest gain.',
  strengths: [
    'Evidence-first PostgreSQL debugging workflow using EXPLAIN (ANALYZE, BUFFERS) and leftmost-prefix indexing',
    'Defense-in-depth REST API design pairing transactional idempotency keys with database uniqueness constraints',
    'Constructive collaboration style resolving schema disagreements via small prototypes and DTO contracts',
  ],
  areas_to_improve: [
    'Cover edge cases proactively during API design answers (payload mismatch status codes, key expiry policies)',
    'Strengthen behavioral answers with concise STAR framing and measurable results',
    'Deepen production observability vocabulary (pg_stat_statements, autovacuum tuning, slow-query budgets)',
  ],
  suggested_topics: [
    'PostgreSQL Partial & Covering Indexes (INCLUDE) and pg_stat_statements',
    'Idempotency Key Semantics, Concurrency Races & TTL Cleanup Jobs',
    'Node.js Event Loop Microtasks & Structured Async Error Boundaries',
    'Behavioral STAR Storytelling with Quantified Engineering Outcomes',
  ],
  recommendations: [
    'Practice describing one recent API endpoint end-to-end including retry handling, rate limiting, and failure modes in under 2 minutes.',
    'Review the TypeScript async error-boundary gap from your JavaScript & TypeScript assessment (68%) before your next technical round.',
    'Run a follow-up System Design or Advanced Backend mock session once you add Docker and Redis deployment evidence to a project.',
  ],
  model_name: 'structured-evaluation',
  generated_at: T.mockInterviewEnd,
};

export const DEMO_MOCK_INTERVIEW_SUMMARY: MockInterviewSessionSummary = {
  id: DEMO_IDS.mockInterviewCompleted,
  student_id: DEMO_IDS.student,
  target_role: 'Backend Developer',
  difficulty: 'Intermediate',
  interview_type: 'Mixed',
  status: 'completed',
  total_questions: 3,
  questions_asked: DEMO_MOCK_INTERVIEW_TURNS.length,
  answers_submitted: DEMO_MOCK_INTERVIEW_TURNS.length,
  overall_score: DEMO_MOCK_INTERVIEW_REPORT.overall_score,
  model_name: 'structured-evaluation',
  prompt_injection_flagged: false,
  started_at: T.mockInterviewStart,
  completed_at: T.mockInterviewEnd,
  updated_at: T.mockInterviewEnd,
};

export const DEMO_MOCK_INTERVIEW_DETAIL: MockInterviewSessionDetail = {
  ...DEMO_MOCK_INTERVIEW_SUMMARY,
  context_snapshot: DEMO_MOCK_INTERVIEW_EVIDENCE,
  turns: DEMO_MOCK_INTERVIEW_TURNS,
  report: DEMO_MOCK_INTERVIEW_REPORT,
};

export const DEMO_MOCK_INTERVIEW_CONTEXT: MockInterviewContextResponse = {
  available_roles: MOCK_INTERVIEW_ROLES,
  available_difficulties: MOCK_INTERVIEW_DIFFICULTIES,
  available_types: MOCK_INTERVIEW_TYPES,
  default_total_questions: MOCK_INTERVIEW_DEFAULT_QUESTIONS,
  evidence: DEMO_MOCK_INTERVIEW_EVIDENCE,
  session_count: 1,
  latest_completed_summary: {
    session_id: DEMO_MOCK_INTERVIEW_SUMMARY.id,
    target_role: DEMO_MOCK_INTERVIEW_SUMMARY.target_role,
    difficulty: DEMO_MOCK_INTERVIEW_SUMMARY.difficulty,
    interview_type: DEMO_MOCK_INTERVIEW_SUMMARY.interview_type,
    overall_score: DEMO_MOCK_INTERVIEW_REPORT.overall_score,
    completed_at: T.mockInterviewEnd,
  },
  disclaimer: MOCK_INTERVIEW_DISCLAIMER,
};

