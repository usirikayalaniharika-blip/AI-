import { Router, type Request, type Response, type NextFunction } from 'express';
import type { ServerEnvConfig } from '../config/env.ts';
import { createRequireAuth, type AuthenticatedRequest } from '../middleware/auth.ts';
import { createRateLimiter } from '../middleware/rateLimit.ts';
import { HttpError } from '../middleware/errorHandler.ts';
import type { GeminiService } from '../services/geminiService.ts';
import {
  createSupabaseMockInterviewService,
  type MockInterviewService,
} from '../services/mockInterviewService.ts';
import {
  isValidUuid,
  nextMockInterviewQuestionSchema,
  startMockInterviewSchema,
  submitMockInterviewAnswerSchema,
} from '../utils/mockInterviewSchema.ts';
import { formatZodErrors } from '../utils/validation.ts';

export interface MockInterviewRouterOptions {
  requireAuth?: (req: Request, res: Response, next: NextFunction) => void | Promise<void>;
  service?: MockInterviewService;
  aiLimitMax?: number;
}

function parseSessionIdParam(rawParam: string | string[] | undefined): string {
  const value = Array.isArray(rawParam) ? rawParam[0] : rawParam;
  if (!value || !isValidUuid(value)) {
    throw new HttpError(400, 'INVALID_SESSION_ID', 'Invalid mock interview session ID.');
  }
  return value;
}

export function createMockInterviewsRouter(
  env: ServerEnvConfig,
  geminiService?: GeminiService,
  options?: MockInterviewRouterOptions,
): Router {
  const router = Router();
  const requireAuth = options?.requireAuth ?? createRequireAuth(env);
  const service = options?.service ?? createSupabaseMockInterviewService(env, geminiService);

  const aiActionLimiter = createRateLimiter({
    windowMs: 2 * 60_000,
    maxRequests: options?.aiLimitMax ?? 20,
    keyPrefix: 'mock-interview-ai',
  });

  const writeLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 20,
    keyPrefix: 'mock-interview-write',
  });

  router.use(requireAuth);
  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  /**
   * GET /api/mock-interviews/context
   * Returns role/difficulty/type options, student evidence snapshot, and latest completed report summary.
   */
  router.get('/context', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authReq = req as AuthenticatedRequest;
      const context = await service.getContext(authReq.accessToken, authReq.authUser.id);
      res.json(context);
    } catch (err) {
      next(err);
    }
  });

  /**
   * GET /api/mock-interviews
   * Lists the authenticated student's mock interview sessions.
   */
  router.get('/', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authReq = req as AuthenticatedRequest;
      const sessions = await service.listSessions(authReq.accessToken, authReq.authUser.id);
      res.json({ sessions });
    } catch (err) {
      next(err);
    }
  });

  /**
   * POST /api/mock-interviews
   * Starts a new mock interview immediately and returns Question #1.
   */
  router.post(
    '/',
    (req, res, next) => aiActionLimiter.middleware(req, res, next),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = startMockInterviewSchema.safeParse(req.body ?? {});
        if (!parsed.success) {
          next(
            new HttpError(
              400,
              'VALIDATION_ERROR',
              'Please select a valid target role, difficulty, and interview type.',
              formatZodErrors(parsed.error),
            ),
          );
          return;
        }
        const authReq = req as AuthenticatedRequest;
        const session = await service.startSession(
          authReq.accessToken,
          authReq.authUser.id,
          parsed.data,
        );
        res.status(201).json({ session });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * GET /api/mock-interviews/:sessionId
   * Fetches an owned mock interview session with turns and optional final report.
   */
  router.get('/:sessionId', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const sessionId = parseSessionIdParam(req.params.sessionId);
      const authReq = req as AuthenticatedRequest;
      const session = await service.getSessionDetail(
        authReq.accessToken,
        authReq.authUser.id,
        sessionId,
      );
      res.json({ session });
    } catch (err) {
      next(err);
    }
  });

  /**
   * POST /api/mock-interviews/:sessionId/answer
   * Evaluates the student's answer for the current turn and returns constructive feedback + optional follow-up.
   */
  router.post(
    '/:sessionId/answer',
    (req, res, next) => aiActionLimiter.middleware(req, res, next),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const sessionId = parseSessionIdParam(req.params.sessionId);
        const parsed = submitMockInterviewAnswerSchema.safeParse(req.body ?? {});
        if (!parsed.success) {
          next(
            new HttpError(
              400,
              'VALIDATION_ERROR',
              'Please enter a valid answer before submitting.',
              formatZodErrors(parsed.error),
            ),
          );
          return;
        }
        const authReq = req as AuthenticatedRequest;
        const session = await service.submitAnswer(
          authReq.accessToken,
          authReq.authUser.id,
          sessionId,
          parsed.data.turn_id,
          parsed.data.answer,
        );
        res.json({ session });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * POST /api/mock-interviews/:sessionId/next
   * Advances to a follow-up question or the next main question.
   */
  router.post(
    '/:sessionId/next',
    (req, res, next) => aiActionLimiter.middleware(req, res, next),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const sessionId = parseSessionIdParam(req.params.sessionId);
        const parsed = nextMockInterviewQuestionSchema.safeParse(req.body ?? {});
        if (!parsed.success) {
          next(
            new HttpError(
              400,
              'VALIDATION_ERROR',
              'Invalid request payload.',
              formatZodErrors(parsed.error),
            ),
          );
          return;
        }
        const authReq = req as AuthenticatedRequest;
        const session = await service.nextQuestion(
          authReq.accessToken,
          authReq.authUser.id,
          sessionId,
        );
        res.json({ session });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * POST /api/mock-interviews/:sessionId/end
   * Ends the interview and generates the comprehensive final interview report.
   */
  router.post(
    '/:sessionId/end',
    (req, res, next) => aiActionLimiter.middleware(req, res, next),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const sessionId = parseSessionIdParam(req.params.sessionId);
        const authReq = req as AuthenticatedRequest;
        const session = await service.endSession(
          authReq.accessToken,
          authReq.authUser.id,
          sessionId,
        );
        res.json({ session });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * DELETE /api/mock-interviews/:sessionId
   * Deletes an owned mock interview session and cascades to its turns.
   */
  router.delete(
    '/:sessionId',
    (req, res, next) => writeLimiter.middleware(req, res, next),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const sessionId = parseSessionIdParam(req.params.sessionId);
        const authReq = req as AuthenticatedRequest;
        await service.deleteSession(authReq.accessToken, authReq.authUser.id, sessionId);
        res.json({ deleted: true, id: sessionId });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
