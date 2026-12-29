import { useState } from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Lightbulb,
  RotateCcw,
} from 'lucide-react';
import type { MockInterviewSessionDetail } from '../../../shared/types.ts';

interface MockInterviewReportViewProps {
  session: MockInterviewSessionDetail;
  onStartNew: () => void;
}

function getScoreTone(score: number): { bar: string; text: string } {
  if (score >= 75) {
    return {
      bar: 'bg-[#14B8A6]',
      text: 'text-[#0F766E] dark:text-[#5EEAD4]',
    };
  }
  if (score >= 50) {
    return {
      bar: 'bg-[#F59E0B]',
      text: 'text-[#B45309] dark:text-[#FBBF24]',
    };
  }
  return {
    bar: 'bg-rose-500',
    text: 'text-rose-700 dark:text-rose-400',
  };
}

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function MockInterviewReportView({ session, onStartNew }: MockInterviewReportViewProps) {
  const [expandedTurnId, setExpandedTurnId] = useState<string | null>(
    session.turns[0]?.id ?? null,
  );
  const report = session.report;

  if (!report) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-8 text-center space-y-4">
        <h2 className="font-display text-xl font-bold text-[#172554] dark:text-white">
          Interview Ended Early
        </h2>
        <p className="text-sm text-[#334155] dark:text-slate-400 max-w-md mx-auto">
          No answers were submitted during this {session.target_role} session, so no performance report was generated.
        </p>
        <button
          type="button"
          onClick={onStartNew}
          className="inline-flex items-center gap-2 min-h-[42px] px-5 py-2 rounded-lg bg-[#6D5AE6] hover:bg-[#5B48D6] text-white text-sm font-semibold transition-colors cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" aria-hidden="true" />
          Start New Interview
        </button>
      </div>
    );
  }

  const overallTone = getScoreTone(report.overall_score);
  const dimensions = [
    {
      label: 'Technical Knowledge',
      score: report.technical_knowledge_score,
      feedback: report.technical_knowledge_feedback,
    },
    {
      label: 'Communication',
      score: report.communication_score,
      feedback: report.communication_feedback,
    },
    {
      label: 'Problem Solving',
      score: report.problem_solving_score,
      feedback: report.problem_solving_feedback,
    },
    {
      label: 'Answer Relevance',
      score: report.answer_relevance_score,
      feedback: report.answer_relevance_feedback,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Overall Performance Hero */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[#334155] dark:text-slate-400">
              Final Interview Report · {session.target_role} · {session.difficulty} ·{' '}
              {session.interview_type} · {formatDate(session.completed_at)}
            </p>
            <h2 className="font-display text-2xl font-bold text-[#172554] dark:text-white flex items-center gap-2">
              <Award className="w-6 h-6 text-[#6D5AE6] dark:text-[#C4BAFF]" aria-hidden="true" />
              Overall Performance
            </h2>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className={`font-mono text-3xl font-bold tabular-nums ${overallTone.text}`}>
                {report.overall_score}
                <span className="text-base font-medium text-[#334155] dark:text-slate-400">
                  {' '}/ 100
                </span>
              </p>
              <p className="text-xs text-[#334155] dark:text-slate-400">
                {session.answers_submitted} answer{session.answers_submitted === 1 ? '' : 's'} evaluated
              </p>
            </div>
            <button
              type="button"
              onClick={onStartNew}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-[#172554] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              New Interview
            </button>
          </div>
        </div>

        <p className="text-sm text-[#334155] dark:text-slate-300 leading-relaxed">
          {report.overall_summary}
        </p>
      </div>

      {/* 4 Dimension Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {dimensions.map((dim) => {
          const tone = getScoreTone(dim.score);
          return (
            <div
              key={dim.label}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-semibold text-[#172554] dark:text-white">
                  {dim.label}
                </h3>
                <span className={`font-mono text-sm font-bold tabular-nums ${tone.text}`}>
                  {dim.score}/100
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full ${tone.bar}`}
                  style={{ width: `${Math.min(100, Math.max(0, dim.score))}%` }}
                  aria-hidden="true"
                />
              </div>
              <p className="text-xs text-[#334155] dark:text-slate-300 leading-relaxed">
                {dim.feedback}
              </p>
            </div>
          );
        })}
      </div>

      {/* Strengths & Areas to Improve */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-[#0F766E] dark:text-[#5EEAD4] flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            Strengths
          </h3>
          <ul className="space-y-2 text-sm text-[#334155] dark:text-slate-300">
            {report.strengths.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#14B8A6] shrink-0" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-[#B45309] dark:text-[#FBBF24] flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4" aria-hidden="true" />
            Areas to Improve
          </h3>
          <ul className="space-y-2 text-sm text-[#334155] dark:text-slate-300">
            {report.areas_to_improve.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#F59E0B] shrink-0" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Study Topics & Personalized Recommendations */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-[#172554] dark:text-white flex items-center gap-1.5">
            <BookOpen className="w-4 h-4 text-[#6D5AE6] dark:text-[#C4BAFF]" aria-hidden="true" />
            Suggested Topics to Study
          </h3>
          <ul className="space-y-2 text-sm text-[#334155] dark:text-slate-300">
            {report.suggested_topics.map((topic, idx) => (
              <li
                key={idx}
                className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 px-3 py-2 text-xs font-medium text-[#172554] dark:text-slate-200"
              >
                {topic}
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-[#172554] dark:text-white flex items-center gap-1.5">
            <Lightbulb className="w-4 h-4 text-[#6D5AE6] dark:text-[#C4BAFF]" aria-hidden="true" />
            Personalized Improvement Recommendations
          </h3>
          <ol className="space-y-2 text-sm text-[#334155] dark:text-slate-300 list-decimal list-inside">
            {report.recommendations.map((rec, idx) => (
              <li key={idx} className="leading-relaxed">
                {rec}
              </li>
            ))}
          </ol>
        </div>
      </div>

      {/* Q&A Transcript Review */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3">
        <h3 className="font-display text-base font-semibold text-[#172554] dark:text-white">
          Question-by-Question Review
        </h3>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {session.turns.map((turn) => {
            const open = expandedTurnId === turn.id;
            return (
              <div key={turn.id} className="py-3 first:pt-1 last:pb-1">
                <button
                  type="button"
                  onClick={() => setExpandedTurnId(open ? null : turn.id)}
                  className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#6D5AE6] dark:text-[#C4BAFF]">
                      Q{turn.question_number}
                      {turn.is_follow_up ? ' · Follow-up' : ''} · {turn.question_category}
                      {turn.focus_skill ? ` · ${turn.focus_skill}` : ''}
                    </p>
                    <p className="text-sm font-medium text-[#172554] dark:text-white truncate mt-0.5">
                      {turn.question_text}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {turn.feedback && (
                      <span
                        className={`font-mono text-xs font-bold tabular-nums ${
                          getScoreTone(turn.feedback.score).text
                        }`}
                      >
                        {turn.feedback.score}/100
                      </span>
                    )}
                    {open ? (
                      <ChevronUp className="w-4 h-4 text-[#334155] dark:text-slate-400" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#334155] dark:text-slate-400" aria-hidden="true" />
                    )}
                  </div>
                </button>

                {open && (
                  <div className="mt-3 space-y-3 pl-3 border-l-2 border-[#6D5AE6]/40 text-sm">
                    <p className="text-[#172554] dark:text-slate-100 leading-relaxed">
                      {turn.question_text}
                    </p>
                    {turn.answer_text ? (
                      <div className="rounded-lg bg-slate-50 dark:bg-slate-900/60 p-3 text-xs text-[#334155] dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                        <p className="font-semibold text-[#172554] dark:text-slate-200 mb-1">
                          Submitted answer
                        </p>
                        {turn.answer_text}
                      </div>
                    ) : (
                      <p className="text-xs italic text-[#334155] dark:text-slate-400">
                        Not answered before the session ended.
                      </p>
                    )}
                    {turn.feedback && (
                      <div className="space-y-2 text-xs text-[#334155] dark:text-slate-300">
                        <p className="leading-relaxed">
                          <span className="font-semibold text-[#172554] dark:text-slate-200">
                            Feedback:
                          </span>{' '}
                          {turn.feedback.summary}
                        </p>
                        <p className="font-mono text-[11px] text-[#334155] dark:text-slate-400 tabular-nums">
                          Technical {turn.feedback.technical_knowledge} · Communication{' '}
                          {turn.feedback.communication} · Problem Solving{' '}
                          {turn.feedback.problem_solving} · Relevance {turn.feedback.relevance}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
