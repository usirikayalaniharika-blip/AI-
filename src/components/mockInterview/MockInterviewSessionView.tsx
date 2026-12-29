import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flag,
  Loader2,
  MessageSquareText,
  Send,
  Sparkles,
} from 'lucide-react';
import {
  MOCK_INTERVIEW_MAX_ANSWER_CHARS,
  type MockInterviewSessionDetail,
  type MockInterviewTurn,
} from '../../../shared/types.ts';

interface MockInterviewSessionViewProps {
  session: MockInterviewSessionDetail;
  answerDraft: string;
  isSubmittingAnswer: boolean;
  isLoadingNext: boolean;
  isEnding: boolean;
  onChangeAnswerDraft: (value: string) => void;
  onSubmitAnswer: () => void;
  onNextQuestion: () => void;
  onEndInterview: () => void;
}

function ScoreChip({ label, value }: { label: string; value: number }) {
  const tone =
    value >= 75
      ? 'text-[#0F766E] dark:text-[#5EEAD4]'
      : value >= 50
      ? 'text-[#B45309] dark:text-[#FBBF24]'
      : 'text-rose-700 dark:text-rose-400';

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 px-3 py-2">
      <p className="text-[11px] font-medium text-[#334155] dark:text-slate-400 truncate">
        {label}
      </p>
      <p className={`font-mono text-sm font-semibold tabular-nums mt-0.5 ${tone}`}>
        {value}/100
      </p>
    </div>
  );
}

function PriorTurnItem({ turn }: { turn: MockInterviewTurn }) {
  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 p-4 space-y-2.5 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-[#172554] dark:text-white">
          Question {turn.question_number}
          {turn.is_follow_up ? ' · Follow-up' : ''}
          {turn.focus_skill ? ` · ${turn.focus_skill}` : ''}
        </span>
        {turn.feedback && (
          <span className="font-mono font-semibold text-[#0F766E] dark:text-[#5EEAD4] tabular-nums">
            {turn.feedback.score}/100
          </span>
        )}
      </div>
      <p className="text-[#172554] dark:text-slate-100 leading-relaxed">{turn.question_text}</p>
      {turn.answer_text && (
        <div className="pl-3 border-l-2 border-[#6D5AE6]/50 text-xs text-[#334155] dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
          {turn.answer_text}
        </div>
      )}
      {turn.feedback && (
        <p className="text-xs text-[#334155] dark:text-slate-400 leading-relaxed">
          <span className="font-semibold text-[#172554] dark:text-slate-200">Feedback:</span>{' '}
          {turn.feedback.summary}
        </p>
      )}
    </div>
  );
}

export function MockInterviewSessionView({
  session,
  answerDraft,
  isSubmittingAnswer,
  isLoadingNext,
  isEnding,
  onChangeAnswerDraft,
  onSubmitAnswer,
  onNextQuestion,
  onEndInterview,
}: MockInterviewSessionViewProps) {
  const [showTranscript, setShowTranscript] = useState(false);

  const turns = session.turns;
  const currentTurn = turns[turns.length - 1] ?? null;
  const priorTurns = turns.length > 1 ? turns.slice(0, -1) : [];
  const currentAnswered = Boolean(currentTurn?.answer_text && currentTurn?.feedback);
  const progressPercent = Math.min(
    100,
    Math.round(((currentTurn?.question_number ?? 1) / Math.max(1, session.total_questions)) * 100),
  );
  const isFinalCoreAnswered =
    currentAnswered &&
    currentTurn !== null &&
    currentTurn.question_number >= session.total_questions &&
    (currentTurn.is_follow_up || !currentTurn.feedback?.follow_up_question);
  const busy = isSubmittingAnswer || isLoadingNext || isEnding;

  if (!currentTurn) {
    return null;
  }

  return (
    <div className="space-y-6">
      {/* Progress & Session Meta */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-medium text-[#334155] dark:text-slate-400">
              {session.target_role} · {session.difficulty} · {session.interview_type}
            </p>
            <h2 className="font-display text-lg font-semibold text-[#172554] dark:text-white">
              Question {currentTurn.question_number} of {session.total_questions}
              {currentTurn.is_follow_up ? ' (Follow-up)' : ''}
            </h2>
          </div>

          <button
            type="button"
            onClick={onEndInterview}
            disabled={busy}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-[#172554] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-60 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
          >
            {isEnding ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Flag className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            End Interview
          </button>
        </div>

        <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full rounded-full bg-[#6D5AE6] transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
            aria-hidden="true"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#334155] dark:text-slate-400">
          <span>
            Category: <strong className="text-[#172554] dark:text-slate-200">{currentTurn.question_category}</strong>
            {currentTurn.focus_skill ? ` · Focus: ${currentTurn.focus_skill}` : ''}
          </span>
          <span className="font-mono tabular-nums">
            {session.answers_submitted} answered
          </span>
        </div>
      </div>

      {/* Active Question Card */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 space-y-5">
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#6D5AE6] dark:text-[#C4BAFF] flex items-center gap-1.5">
            <MessageSquareText className="w-3.5 h-3.5" aria-hidden="true" />
            {currentTurn.is_follow_up ? 'Follow-up Question' : 'Interviewer Question'}
          </p>
          <p className="text-base sm:text-lg font-medium text-[#172554] dark:text-white leading-relaxed">
            {currentTurn.question_text}
          </p>
        </div>

        {!currentAnswered ? (
          <div className="space-y-3">
            <label htmlFor="mock-interview-answer" className="sr-only">
              Your answer
            </label>
            <textarea
              id="mock-interview-answer"
              value={answerDraft}
              onChange={(event) => onChangeAnswerDraft(event.target.value)}
              maxLength={MOCK_INTERVIEW_MAX_ANSWER_CHARS}
              rows={6}
              disabled={busy}
              placeholder="Write a structured response covering your reasoning, concrete example, and key trade-offs..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3 text-sm text-[#172554] dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#6D5AE6] resize-y"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-mono text-[#334155] dark:text-slate-400 tabular-nums">
                {answerDraft.length} / {MOCK_INTERVIEW_MAX_ANSWER_CHARS}
              </span>
              <button
                type="button"
                onClick={onSubmitAnswer}
                disabled={busy || answerDraft.trim().length === 0}
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2 rounded-lg bg-[#6D5AE6] hover:bg-[#5B48D6] disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {isSubmittingAnswer ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    Evaluating Answer...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" aria-hidden="true" />
                    Submit Answer
                  </>
                )}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-1.5">
              <p className="text-xs font-semibold text-[#334155] dark:text-slate-400">
                Your Submitted Answer
              </p>
              <p className="text-sm text-[#172554] dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                {currentTurn.answer_text}
              </p>
            </div>

            {currentTurn.feedback && (
              <div className="rounded-xl border border-[#6D5AE6]/25 dark:border-[#6D5AE6]/40 bg-[#6D5AE6]/[0.04] dark:bg-[#6D5AE6]/10 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-semibold text-[#172554] dark:text-white flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[#6D5AE6] dark:text-[#C4BAFF]" aria-hidden="true" />
                    Constructive Feedback
                  </h3>
                  <span className="font-mono text-base font-bold text-[#6D5AE6] dark:text-[#C4BAFF] tabular-nums">
                    {currentTurn.feedback.score} / 100
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <ScoreChip label="Technical" value={currentTurn.feedback.technical_knowledge} />
                  <ScoreChip label="Communication" value={currentTurn.feedback.communication} />
                  <ScoreChip label="Problem Solving" value={currentTurn.feedback.problem_solving} />
                  <ScoreChip label="Relevance" value={currentTurn.feedback.relevance} />
                </div>

                <p className="text-sm text-[#334155] dark:text-slate-200 leading-relaxed">
                  {currentTurn.feedback.summary}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  {currentTurn.feedback.strengths.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="font-semibold text-[#0F766E] dark:text-[#5EEAD4]">
                        Strengths
                      </p>
                      <ul className="space-y-1 text-[#334155] dark:text-slate-300">
                        {currentTurn.feedback.strengths.map((item, idx) => (
                          <li key={idx} className="flex items-start gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#0F766E] dark:text-[#2DD4BF]" aria-hidden="true" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {currentTurn.feedback.improvements.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="font-semibold text-[#B45309] dark:text-[#FBBF24]">
                        To Strengthen This Answer
                      </p>
                      <ul className="space-y-1 list-disc list-inside text-[#334155] dark:text-slate-300">
                        {currentTurn.feedback.improvements.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {currentTurn.feedback.follow_up_question && !currentTurn.is_follow_up && (
                  <div className="pt-3 border-t border-slate-200/80 dark:border-slate-700/80 text-xs text-[#334155] dark:text-slate-300">
                    <span className="font-semibold text-[#172554] dark:text-white">
                      Suggested follow-up:
                    </span>{' '}
                    {currentTurn.feedback.follow_up_question}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={onEndInterview}
                disabled={busy}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-[#172554] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-60 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                {isEnding ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    Generating Report...
                  </>
                ) : (
                  <>
                    <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                    End &amp; View Report
                  </>
                )}
              </button>

              {!isFinalCoreAnswered && (
                <button
                  type="button"
                  onClick={onNextQuestion}
                  disabled={busy}
                  className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2 rounded-lg bg-[#6D5AE6] hover:bg-[#5B48D6] disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  {isLoadingNext ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      Loading Next Question...
                    </>
                  ) : (
                    <>
                      Next Question
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Collapsible Prior Turns Transcript */}
      {priorTurns.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3">
          <button
            type="button"
            onClick={() => setShowTranscript((prev) => !prev)}
            className="w-full flex items-center justify-between text-left text-sm font-semibold text-[#172554] dark:text-white cursor-pointer"
          >
            <span>Previous Questions &amp; Feedback ({priorTurns.length})</span>
            {showTranscript ? (
              <ChevronUp className="w-4 h-4 text-[#334155] dark:text-slate-400" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#334155] dark:text-slate-400" aria-hidden="true" />
            )}
          </button>
          {showTranscript && (
            <div className="space-y-3 pt-1">
              {priorTurns.map((turn) => (
                <PriorTurnItem key={turn.id} turn={turn} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
