import { Briefcase, CheckCircle2, ClipboardCheck, FileText, Loader2, Play, Sparkles } from 'lucide-react';
import {
  MOCK_INTERVIEW_DIFFICULTIES,
  MOCK_INTERVIEW_MAX_QUESTIONS,
  MOCK_INTERVIEW_MIN_QUESTIONS,
  MOCK_INTERVIEW_ROLES,
  MOCK_INTERVIEW_TYPES,
  type MockInterviewContextSnapshot,
  type MockInterviewDifficulty,
  type MockInterviewRole,
  type MockInterviewType,
} from '../../../shared/types.ts';

interface MockInterviewSetupPanelProps {
  targetRole: MockInterviewRole;
  difficulty: MockInterviewDifficulty;
  interviewType: MockInterviewType;
  totalQuestions: number;
  evidence: MockInterviewContextSnapshot | null;
  disclaimer: string;
  isStarting: boolean;
  startDisabledReason: string | null;
  onChangeRole: (role: MockInterviewRole) => void;
  onChangeDifficulty: (difficulty: MockInterviewDifficulty) => void;
  onChangeType: (type: MockInterviewType) => void;
  onChangeTotalQuestions: (count: number) => void;
  onStart: () => void;
}

const DIFFICULTY_META: Record<MockInterviewDifficulty, string> = {
  Beginner: 'Foundational concepts and clear communication',
  Intermediate: 'Applied scenarios, trade-offs, and debugging',
  Advanced: 'System design depth, edge cases, and architecture',
};

const TYPE_META: Record<MockInterviewType, string> = {
  Technical: 'Core engineering, coding concepts, and problem solving',
  HR: 'Behavioral stories, collaboration, and career goals',
  Mixed: 'Balanced technical depth and behavioral scenarios',
};

export function MockInterviewSetupPanel({
  targetRole,
  difficulty,
  interviewType,
  totalQuestions,
  evidence,
  disclaimer,
  isStarting,
  startDisabledReason,
  onChangeRole,
  onChangeDifficulty,
  onChangeType,
  onChangeTotalQuestions,
  onStart,
}: MockInterviewSetupPanelProps) {
  const questionOptions: number[] = [];
  for (let i = MOCK_INTERVIEW_MIN_QUESTIONS; i <= MOCK_INTERVIEW_MAX_QUESTIONS; i += 1) {
    questionOptions.push(i);
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 space-y-6">
        <div className="space-y-1.5">
          <h2 className="font-display text-xl font-bold text-[#172554] dark:text-white">
            Configure Your Practice Interview
          </h2>
          <p className="text-sm text-[#334155] dark:text-slate-400">
            Questions adapt one at a time to your target role, difficulty level, and completed profile evidence.
          </p>
        </div>

        {/* Target Role Selection */}
        <div className="space-y-2.5">
          <label className="text-xs font-semibold uppercase tracking-wide text-[#334155] dark:text-slate-400 flex items-center gap-1.5">
            <Briefcase className="w-3.5 h-3.5 text-[#6D5AE6]" aria-hidden="true" />
            Target Role
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {MOCK_INTERVIEW_ROLES.map((role) => {
              const selected = targetRole === role;
              return (
                <button
                  key={role}
                  type="button"
                  onClick={() => onChangeRole(role)}
                  aria-pressed={selected}
                  className={`min-h-[44px] px-4 py-2.5 rounded-lg border text-left text-sm font-medium transition-colors cursor-pointer ${
                    selected
                      ? 'border-[#6D5AE6] bg-[#6D5AE6]/10 text-[#172554] dark:bg-[#6D5AE6]/20 dark:text-white'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/60 text-[#334155] dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  {role}
                </button>
              );
            })}
          </div>
        </div>

        {/* Difficulty & Interview Type */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2.5">
            <label className="text-xs font-semibold uppercase tracking-wide text-[#334155] dark:text-slate-400 block">
              Difficulty Level
            </label>
            <div className="space-y-2">
              {MOCK_INTERVIEW_DIFFICULTIES.map((level) => {
                const selected = difficulty === level;
                return (
                  <button
                    key={level}
                    type="button"
                    onClick={() => onChangeDifficulty(level)}
                    aria-pressed={selected}
                    className={`w-full px-4 py-3 rounded-lg border text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#6D5AE6] bg-[#6D5AE6]/10 dark:bg-[#6D5AE6]/20'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                  >
                    <p className="text-sm font-semibold text-[#172554] dark:text-white">
                      {level}
                    </p>
                    <p className="text-xs text-[#334155] dark:text-slate-400 mt-0.5">
                      {DIFFICULTY_META[level]}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5">
            <label className="text-xs font-semibold uppercase tracking-wide text-[#334155] dark:text-slate-400 block">
              Interview Type
            </label>
            <div className="space-y-2">
              {MOCK_INTERVIEW_TYPES.map((type) => {
                const selected = interviewType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => onChangeType(type)}
                    aria-pressed={selected}
                    className={`w-full px-4 py-3 rounded-lg border text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#6D5AE6] bg-[#6D5AE6]/10 dark:bg-[#6D5AE6]/20'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                  >
                    <p className="text-sm font-semibold text-[#172554] dark:text-white">
                      {type}
                    </p>
                    <p className="text-xs text-[#334155] dark:text-slate-400 mt-0.5">
                      {TYPE_META[type]}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Question Count + Start CTA */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <label
              htmlFor="mock-interview-question-count"
              className="text-xs font-semibold text-[#334155] dark:text-slate-400 whitespace-nowrap"
            >
              Core questions
            </label>
            <select
              id="mock-interview-question-count"
              value={totalQuestions}
              onChange={(event) => onChangeTotalQuestions(Number(event.target.value))}
              className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-[#172554] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#6D5AE6]"
            >
              {questionOptions.map((count) => (
                <option key={count} value={count}>
                  {count} questions
                </option>
              ))}
            </select>
            <span className="text-xs text-[#334155] dark:text-slate-400 hidden sm:inline">
              (plus contextual follow-ups)
            </span>
          </div>

          <button
            type="button"
            onClick={onStart}
            disabled={isStarting || Boolean(startDisabledReason)}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-2.5 rounded-lg bg-[#6D5AE6] hover:bg-[#5B48D6] disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            {isStarting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                Preparing Question 1...
              </>
            ) : (
              <>
                <Play className="w-4 h-4" aria-hidden="true" />
                Start Mock Interview
              </>
            )}
          </button>
        </div>

        {startDisabledReason && (
          <p className="text-xs text-[#334155] dark:text-slate-400 bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-lg px-3.5 py-2.5">
            {startDisabledReason}
          </p>
        )}
      </div>

      {/* Grounding Evidence Summary */}
      {evidence && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" aria-hidden="true" />
              <h3 className="font-display text-sm font-semibold text-[#172554] dark:text-white">
                Completed Profile Evidence Used for Personalization
              </h3>
            </div>
            <span className="text-[11px] font-mono text-[#334155] dark:text-slate-400">
              {evidence.completed_assessments.length} assessment
              {evidence.completed_assessments.length === 1 ? '' : 's'} ·{' '}
              {evidence.demonstrated_skills.length} demonstrated skill
              {evidence.demonstrated_skills.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3 space-y-1">
              <p className="font-semibold text-[#172554] dark:text-white flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" aria-hidden="true" />
                Academic Profile
              </p>
              <p className="text-[#334155] dark:text-slate-400">
                {evidence.profile_available
                  ? `${evidence.branch ?? 'Branch not set'} · ${evidence.academic_year ?? 'Year not set'}`
                  : 'Complete your profile for tailored questions.'}
              </p>
            </div>

            <div className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3 space-y-1">
              <p className="font-semibold text-[#172554] dark:text-white flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-[#6D5AE6] dark:text-[#C4BAFF]" aria-hidden="true" />
                Resume Evidence
              </p>
              <p className="text-[#334155] dark:text-slate-400">
                {evidence.has_resume_evidence
                  ? `Score ${evidence.resume_quality_score ?? '—'}/100 · ${evidence.demonstrated_skills.length} demonstrated`
                  : 'No completed resume analysis yet (optional).'}
              </p>
            </div>

            <div className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3 space-y-1">
              <p className="font-semibold text-[#172554] dark:text-white flex items-center gap-1.5">
                <ClipboardCheck className="w-3.5 h-3.5 text-[#B45309] dark:text-[#F59E0B]" aria-hidden="true" />
                Skill Diagnostics
              </p>
              <p className="text-[#334155] dark:text-slate-400">
                {evidence.completed_assessments.length > 0
                  ? evidence.completed_assessments
                      .slice(0, 3)
                      .map((a) => `${a.skill_name} (${a.total_score}%)`)
                      .join(', ')
                  : 'No completed assessments yet (optional).'}
              </p>
            </div>
          </div>

          {disclaimer && (
            <p className="text-xs text-[#334155] dark:text-slate-400 leading-relaxed">
              {disclaimer}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
