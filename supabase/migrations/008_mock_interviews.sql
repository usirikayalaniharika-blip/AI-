-- =============================================================================
-- VidyaGuide AI — Mock Interview Module & RLS (Draft)
-- Target: Supabase PostgreSQL 17+
-- Non-destructive & idempotent: does NOT modify migrations 001–007.
-- Wrapped in BEGIN ... COMMIT so any failure rolls back cleanly.
--
-- DRAFT ONLY — DO NOT EXECUTE AGAINST LIVE SUPABASE WITHOUT EXPLICIT APPROVAL.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. public.mock_interview_sessions
-- Stores student-owned interactive mock interview sessions, completed-only
-- context snapshots, progress counters, and the generated final report JSONB.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.mock_interview_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  target_role TEXT NOT NULL CHECK (
    target_role IN (
      'Frontend Developer',
      'Backend Developer',
      'Java Developer',
      'Python Developer',
      'AI/ML Engineer',
      'Data Analyst'
    )
  ),
  difficulty TEXT NOT NULL CHECK (difficulty IN ('Beginner', 'Intermediate', 'Advanced')),
  interview_type TEXT NOT NULL CHECK (interview_type IN ('Technical', 'HR', 'Mixed')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'ended')),
  total_questions INTEGER NOT NULL DEFAULT 5 CHECK (total_questions BETWEEN 3 AND 8),
  questions_asked INTEGER NOT NULL DEFAULT 0 CHECK (questions_asked BETWEEN 0 AND 8),
  answers_submitted INTEGER NOT NULL DEFAULT 0 CHECK (answers_submitted BETWEEN 0 AND 14),
  overall_score INTEGER NULL CHECK (overall_score IS NULL OR overall_score BETWEEN 0 AND 100),
  context_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (
    jsonb_typeof(context_snapshot) = 'object'
    AND pg_column_size(context_snapshot) <= 65536
  ),
  report JSONB NULL CHECK (
    report IS NULL
    OR (jsonb_typeof(report) = 'object' AND pg_column_size(report) <= 65536)
  ),
  model_name TEXT NULL CHECK (
    model_name IS NULL OR char_length(trim(model_name)) BETWEEN 1 AND 100
  ),
  prompt_injection_flagged BOOLEAN NOT NULL DEFAULT false,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_mock_interview_sessions_id_student UNIQUE (id, student_id),
  CONSTRAINT chk_mock_interview_terminal_state CHECK (
    (status = 'active' AND completed_at IS NULL)
    OR (status IN ('completed', 'ended') AND completed_at IS NOT NULL)
  ),
  CONSTRAINT chk_mock_interview_completed_report CHECK (
    status <> 'completed' OR (report IS NOT NULL AND overall_score IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_mock_interview_sessions_student_recent
  ON public.mock_interview_sessions(student_id, started_at DESC);

CREATE INDEX IF NOT EXISTS idx_mock_interview_sessions_student_status
  ON public.mock_interview_sessions(student_id, status);

-- -----------------------------------------------------------------------------
-- 2. public.mock_interview_turns
-- Stores each generated question (main or follow-up), student response, and
-- structured Gemini evaluation feedback. Composite FK enforces same-student
-- ownership with the parent session.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.mock_interview_turns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  turn_number INTEGER NOT NULL CHECK (turn_number BETWEEN 1 AND 14),
  question_number INTEGER NOT NULL CHECK (question_number BETWEEN 1 AND 8),
  is_follow_up BOOLEAN NOT NULL DEFAULT false,
  question_category TEXT NOT NULL CHECK (char_length(trim(question_category)) BETWEEN 2 AND 60),
  focus_skill TEXT NULL CHECK (focus_skill IS NULL OR char_length(trim(focus_skill)) BETWEEN 1 AND 80),
  question_text TEXT NOT NULL CHECK (char_length(trim(question_text)) BETWEEN 10 AND 2000),
  answer_text TEXT NULL CHECK (answer_text IS NULL OR char_length(answer_text) BETWEEN 1 AND 4000),
  feedback JSONB NULL CHECK (
    feedback IS NULL
    OR (jsonb_typeof(feedback) = 'object' AND pg_column_size(feedback) <= 32768)
  ),
  answered_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT fk_mock_interview_turns_session_same_student
    FOREIGN KEY (session_id, student_id)
    REFERENCES public.mock_interview_sessions(id, student_id)
    ON DELETE CASCADE,
  CONSTRAINT uq_mock_interview_turns_session_turn UNIQUE (session_id, turn_number),
  CONSTRAINT chk_mock_interview_turns_answer_pair CHECK (
    (answer_text IS NULL AND answered_at IS NULL AND feedback IS NULL)
    OR (answer_text IS NOT NULL AND answered_at IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_mock_interview_turns_session_seq
  ON public.mock_interview_turns(session_id, turn_number ASC);

CREATE INDEX IF NOT EXISTS idx_mock_interview_turns_student_created
  ON public.mock_interview_turns(student_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 3. Timestamp / Integrity Trigger
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.touch_mock_interview_session()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF OLD.status IN ('completed', 'ended') THEN
    RAISE EXCEPTION 'Completed or ended mock interview sessions are immutable.'
      USING ERRCODE = '23514';
  END IF;
  IF NEW.status IN ('completed', 'ended') AND NEW.completed_at IS NULL THEN
    NEW.completed_at := now();
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_mock_interview_sessions_before_update ON public.mock_interview_sessions;
CREATE TRIGGER trg_mock_interview_sessions_before_update
  BEFORE UPDATE ON public.mock_interview_sessions
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_mock_interview_session();

-- -----------------------------------------------------------------------------
-- 4. Row Level Security & Least-Privilege Grants
-- Authenticated students may read and delete only their own sessions (and read
-- their own turns). Direct client INSERT/UPDATE are denied so scores, feedback,
-- and final reports can only be written by the authenticated backend.
-- -----------------------------------------------------------------------------
ALTER TABLE public.mock_interview_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mock_interview_turns ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS mock_interview_sessions_select_own ON public.mock_interview_sessions;
CREATE POLICY mock_interview_sessions_select_own
  ON public.mock_interview_sessions
  FOR SELECT
  TO authenticated
  USING (student_id = auth.uid());

DROP POLICY IF EXISTS mock_interview_sessions_delete_own ON public.mock_interview_sessions;
CREATE POLICY mock_interview_sessions_delete_own
  ON public.mock_interview_sessions
  FOR DELETE
  TO authenticated
  USING (student_id = auth.uid());

DROP POLICY IF EXISTS mock_interview_turns_select_own ON public.mock_interview_turns;
CREATE POLICY mock_interview_turns_select_own
  ON public.mock_interview_turns
  FOR SELECT
  TO authenticated
  USING (student_id = auth.uid());

REVOKE ALL ON public.mock_interview_sessions FROM anon, authenticated;
REVOKE ALL ON public.mock_interview_turns FROM anon, authenticated;

GRANT SELECT, DELETE ON public.mock_interview_sessions TO authenticated;
GRANT SELECT ON public.mock_interview_turns TO authenticated;

GRANT ALL ON public.mock_interview_sessions TO service_role;
GRANT ALL ON public.mock_interview_turns TO service_role;

COMMIT;

NOTIFY pgrst, 'reload schema';
