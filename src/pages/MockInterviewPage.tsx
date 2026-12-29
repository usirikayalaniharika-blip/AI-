import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Clock, Mic, Plus, Trash2 } from 'lucide-react';
import {
  MOCK_INTERVIEW_DEFAULT_QUESTIONS,
  type MockInterviewContextResponse,
  type MockInterviewDifficulty,
  type MockInterviewRole,
  type MockInterviewSessionDetail,
  type MockInterviewSessionSummary,
  type MockInterviewType,
} from '../../shared/types.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { ApiClientError } from '../lib/api.ts';
import {
  deleteMockInterview,
  endMockInterview,
  fetchMockInterviewContext,
  fetchMockInterviewDetail,
  listMockInterviews,
  requestNextMockInterviewQuestion,
  startMockInterview,
  submitMockInterviewAnswer,
} from '../lib/mockInterviewApi.ts';
import { DashboardShell } from '../components/DashboardShell.tsx';
import { MockInterviewSetupPanel } from '../components/mockInterview/MockInterviewSetupPanel.tsx';
import { MockInterviewSessionView } from '../components/mockInterview/MockInterviewSessionView.tsx';
import { MockInterviewReportView } from '../components/mockInterview/MockInterviewReportView.tsx';

type ViewMode = 'setup' | 'session' | 'report';

function toSummary(detail: MockInterviewSessionDetail): MockInterviewSessionSummary {
  return {
    id: detail.id,
    student_id: detail.student_id,
    target_role: detail.target_role,
    difficulty: detail.difficulty,
    interview_type: detail.interview_type,
    status: detail.status,
    total_questions: detail.total_questions,
    questions_asked: detail.questions_asked,
    answers_submitted: detail.answers_submitted,
    overall_score: detail.overall_score,
    model_name: detail.model_name,
    prompt_injection_flagged: detail.prompt_injection_flagged,
    started_at: detail.started_at,
    completed_at: detail.completed_at,
    updated_at: detail.updated_at,
  };
}

function formatShortDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function MockInterviewPage() {
  const { session: authSession, isDemoMode } = useAuth();
  const accessToken = authSession?.access_token ?? '';

  const [context, setContext] = useState<MockInterviewContextResponse | null>(null);
  const [sessions, setSessions] = useState<MockInterviewSessionSummary[]>([]);
  const [activeSession, setActiveSession] = useState<MockInterviewSessionDetail | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('setup');

  const [targetRole, setTargetRole] = useState<MockInterviewRole>('Backend Developer');
  const [difficulty, setDifficulty] = useState<MockInterviewDifficulty>('Intermediate');
  const [interviewType, setInterviewType] = useState<MockInterviewType>('Mixed');
  const [totalQuestions, setTotalQuestions] = useState<number>(MOCK_INTERVIEW_DEFAULT_QUESTIONS);
  const [answerDraft, setAnswerDraft] = useState('');

  const [isLoading, setIsLoading] = useState(true);
  const [schemaMissingMessage, setSchemaMissingMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [isSubmittingAnswer, setIsSubmittingAnswer] = useState(false);
  const [isLoadingNext, setIsLoadingNext] = useState(false);
  const [isEnding, setIsEnding] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const upsertSummary = useCallback((summary: MockInterviewSessionSummary) => {
    setSessions((prev) => [summary, ...prev.filter((item) => item.id !== summary.id)]);
  }, []);

  const handleApiError = useCallback((err: unknown, fallback: string) => {
    if (err instanceof ApiClientError) {
      if (err.code === 'SCHEMA_NOT_READY') {
        setSchemaMissingMessage(err.message);
        setErrorMessage(null);
        return;
      }
      setErrorMessage(err.message);
      return;
    }
    setErrorMessage(err instanceof Error ? err.message : fallback);
  }, []);

  useEffect(() => {
    setContext(null);
    setSessions([]);
    setActiveSession(null);
    setViewMode('setup');
    setAnswerDraft('');
    setSchemaMissingMessage(null);
    setErrorMessage(null);

    if (!accessToken) {
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    setIsLoading(true);

    Promise.allSettled([
      fetchMockInterviewContext(accessToken, controller.signal),
      listMockInterviews(accessToken, controller.signal),
    ]).then(async ([contextRes, listRes]) => {
      if (controller.signal.aborted) return;

      if (contextRes.status === 'fulfilled') {
        setContext(contextRes.value);
      } else {
        handleApiError(contextRes.reason, 'Failed to load mock interview context.');
      }

      if (listRes.status === 'fulfilled') {
        const loadedSessions = listRes.value.sessions ?? [];
        setSessions(loadedSessions);

        if (loadedSessions.length > 0 && isDemoMode) {
          const preferred =
            loadedSessions.find((s) => s.status === 'completed') ?? loadedSessions[0];
          try {
            const detailRes = await fetchMockInterviewDetail(
              accessToken,
              preferred.id,
              controller.signal,
            );
            if (!controller.signal.aborted) {
              setActiveSession(detailRes.session);
              setViewMode(detailRes.session.status === 'active' ? 'session' : 'report');
            }
          } catch {
            // Keep setup view visible if preloaded report cannot be opened
          }
        }
      } else if (listRes.reason instanceof ApiClientError && listRes.reason.code === 'SCHEMA_NOT_READY') {
        setSchemaMissingMessage(listRes.reason.message);
      } else {
        handleApiError(listRes.reason, 'Failed to load mock interview history.');
      }

      if (!controller.signal.aborted) {
        setIsLoading(false);
      }
    });

    return () => controller.abort();
  }, [accessToken, isDemoMode, handleApiError]);

  const handleSelectSession = async (summary: MockInterviewSessionSummary) => {
    if (!accessToken) return;
    setErrorMessage(null);
    try {
      const res = await fetchMockInterviewDetail(accessToken, summary.id);
      setActiveSession(res.session);
      setAnswerDraft('');
      setViewMode(res.session.status === 'active' ? 'session' : 'report');
    } catch (err) {
      handleApiError(err, 'Could not load interview session.');
    }
  };

  const handleStart = async () => {
    if (!accessToken) return;
    setErrorMessage(null);
    setIsStarting(true);
    try {
      const res = await startMockInterview(accessToken, {
        target_role: targetRole,
        difficulty,
        interview_type: interviewType,
        total_questions: totalQuestions,
      });
      setActiveSession(res.session);
      setAnswerDraft('');
      upsertSummary(toSummary(res.session));
      setViewMode('session');
    } catch (err) {
      handleApiError(err, 'Failed to start mock interview.');
    } finally {
      setIsStarting(false);
    }
  };

  const handleSubmitAnswer = async () => {
    if (!accessToken || !activeSession) return;
    const currentTurn = activeSession.turns[activeSession.turns.length - 1];
    if (!currentTurn || !answerDraft.trim()) return;

    setErrorMessage(null);
    setIsSubmittingAnswer(true);
    try {
      const res = await submitMockInterviewAnswer(accessToken, activeSession.id, {
        turn_id: currentTurn.id,
        answer: answerDraft.trim(),
      });
      setActiveSession(res.session);
      setAnswerDraft('');
      upsertSummary(toSummary(res.session));
    } catch (err) {
      handleApiError(err, 'Failed to evaluate answer.');
    } finally {
      setIsSubmittingAnswer(false);
    }
  };

  const handleNextQuestion = async () => {
    if (!accessToken || !activeSession) return;
    setErrorMessage(null);
    setIsLoadingNext(true);
    try {
      const res = await requestNextMockInterviewQuestion(accessToken, activeSession.id);
      setActiveSession(res.session);
      setAnswerDraft('');
      upsertSummary(toSummary(res.session));
    } catch (err) {
      handleApiError(err, 'Failed to load the next question.');
    } finally {
      setIsLoadingNext(false);
    }
  };

  const handleEndInterview = async () => {
    if (!accessToken || !activeSession) return;
    setErrorMessage(null);
    setIsEnding(true);
    try {
      const res = await endMockInterview(accessToken, activeSession.id);
      setActiveSession(res.session);
      setAnswerDraft('');
      upsertSummary(toSummary(res.session));
      setViewMode('report');
    } catch (err) {
      handleApiError(err, 'Failed to end interview and generate report.');
    } finally {
      setIsEnding(false);
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    if (!accessToken || isDemoMode) return;
    setErrorMessage(null);
    setDeletingId(sessionId);
    try {
      await deleteMockInterview(accessToken, sessionId);
      setSessions((prev) => prev.filter((item) => item.id !== sessionId));
      if (activeSession?.id === sessionId) {
        setActiveSession(null);
        setViewMode('setup');
      }
    } catch (err) {
      handleApiError(err, 'Failed to delete interview session.');
    } finally {
      setDeletingId(null);
    }
  };

  const startDisabledReason = schemaMissingMessage
    ? 'Interview history storage requires database migration 008_mock_interviews.sql before starting a new live session.'
    : isDemoMode
    ? 'This preloaded workspace provides read-only access to the completed interview report. Sign in with a student account to run new live interviews.'
    : null;

  return (
    <DashboardShell title="Mock Interview" breadcrumb="Mock Interview">
      <div className="space-y-6">
        {/* Top Action Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div className="space-y-1">
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#172554] dark:text-white flex items-center gap-2">
              <Mic className="w-5 h-5 text-[#6D5AE6] dark:text-[#C4BAFF]" aria-hidden="true" />
              AI Mock Interview Studio
            </h2>
            <p className="text-sm text-[#334155] dark:text-slate-400">
              Practice role-specific questions with turn-by-turn evaluation, follow-ups, and a structured report.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setErrorMessage(null);
              setAnswerDraft('');
              setViewMode('setup');
            }}
            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 rounded-lg bg-[#172554] dark:bg-[#6D5AE6] hover:bg-[#1E3A8A] dark:hover:bg-[#5B48D6] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            New Interview
          </button>
        </div>

        {/* Schema Setup Notice */}
        {schemaMissingMessage && (
          <div
            role="alert"
            className="p-4 rounded-xl border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/30 flex items-start gap-2.5 text-sm text-amber-950 dark:text-amber-200"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#B45309] dark:text-[#F59E0B]" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">Database table setup required</p>
              <p className="text-xs sm:text-sm leading-relaxed">{schemaMissingMessage}</p>
            </div>
          </div>
        )}

        {/* Runtime Error Notice */}
        {errorMessage && (
          <div
            role="alert"
            className="p-4 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 flex items-start gap-2.5 text-sm text-rose-900 dark:text-rose-200"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-relaxed">{errorMessage}</p>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* History Sidebar */}
          <aside className="lg:col-span-4 xl:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-[#172554] dark:text-white flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-[#6D5AE6] dark:text-[#C4BAFF]" aria-hidden="true" />
                Interview History
              </h3>
              <span className="text-xs font-mono text-[#334155] dark:text-slate-400 tabular-nums">
                {sessions.length}
              </span>
            </div>

            {isLoading ? (
              <div className="space-y-2 animate-pulse">
                <div className="h-14 rounded-lg bg-slate-100 dark:bg-slate-800" />
                <div className="h-14 rounded-lg bg-slate-100 dark:bg-slate-800" />
              </div>
            ) : sessions.length === 0 ? (
              <p className="text-xs text-[#334155] dark:text-slate-400 py-3 leading-relaxed">
                No mock interviews yet. Configure a target role to start your first practice session.
              </p>
            ) : (
              <ul className="space-y-2">
                {sessions.map((item) => {
                  const selected =
                    activeSession?.id === item.id && viewMode !== 'setup';
                  return (
                    <li key={item.id}>
                      <div
                        className={`rounded-lg border p-3 transition-colors ${
                          selected
                            ? 'border-[#6D5AE6] bg-[#6D5AE6]/10 dark:bg-[#6D5AE6]/20'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => void handleSelectSession(item)}
                            className="flex-1 text-left min-w-0 cursor-pointer"
                          >
                            <p className="text-xs font-semibold text-[#172554] dark:text-white truncate">
                              {item.target_role}
                            </p>
                            <p className="text-[11px] text-[#334155] dark:text-slate-400 mt-0.5 truncate">
                              {item.difficulty} · {item.interview_type} · {formatShortDate(item.started_at)}
                            </p>
                            <div className="flex items-center justify-between gap-2 mt-2 text-[11px]">
                              <span
                                className={`font-medium capitalize ${
                                  item.status === 'completed'
                                    ? 'text-[#0F766E] dark:text-[#5EEAD4]'
                                    : item.status === 'active'
                                    ? 'text-[#6D5AE6] dark:text-[#C4BAFF]'
                                    : 'text-[#334155] dark:text-slate-400'
                                }`}
                              >
                                {item.status}
                              </span>
                              {item.overall_score !== null && (
                                <span className="font-mono font-semibold text-[#172554] dark:text-white tabular-nums">
                                  {item.overall_score}/100
                                </span>
                              )}
                            </div>
                          </button>

                          {!isDemoMode && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteSession(item.id)}
                              disabled={deletingId === item.id}
                              aria-label={`Delete ${item.target_role} interview`}
                              className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-50 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>

          {/* Main Workspace Panel */}
          <div className="lg:col-span-8 xl:col-span-9 min-w-0">
            {isLoading ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-8 space-y-4 animate-pulse">
                <div className="h-6 bg-slate-200 dark:bg-slate-800 rounded w-1/3" />
                <div className="h-24 bg-slate-100 dark:bg-slate-800/70 rounded" />
                <div className="h-24 bg-slate-100 dark:bg-slate-800/70 rounded" />
              </div>
            ) : viewMode === 'session' && activeSession ? (
              <MockInterviewSessionView
                session={activeSession}
                answerDraft={answerDraft}
                isSubmittingAnswer={isSubmittingAnswer}
                isLoadingNext={isLoadingNext}
                isEnding={isEnding}
                onChangeAnswerDraft={setAnswerDraft}
                onSubmitAnswer={() => void handleSubmitAnswer()}
                onNextQuestion={() => void handleNextQuestion()}
                onEndInterview={() => void handleEndInterview()}
              />
            ) : viewMode === 'report' && activeSession ? (
              <MockInterviewReportView
                session={activeSession}
                onStartNew={() => {
                  setErrorMessage(null);
                  setAnswerDraft('');
                  setViewMode('setup');
                }}
              />
            ) : (
              <MockInterviewSetupPanel
                targetRole={targetRole}
                difficulty={difficulty}
                interviewType={interviewType}
                totalQuestions={totalQuestions}
                evidence={context?.evidence ?? null}
                disclaimer={context?.disclaimer ?? ''}
                isStarting={isStarting}
                startDisabledReason={startDisabledReason}
                onChangeRole={setTargetRole}
                onChangeDifficulty={setDifficulty}
                onChangeType={setInterviewType}
                onChangeTotalQuestions={setTotalQuestions}
                onStart={() => void handleStart()}
              />
            )}
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
