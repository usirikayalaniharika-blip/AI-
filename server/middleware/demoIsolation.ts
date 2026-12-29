import type { Request, Response, NextFunction } from 'express';
import type { User } from '@supabase/supabase-js';
import type { ServerEnvConfig } from '../config/env.ts';
import { createPublicSupabaseClient } from '../services/supabaseService.ts';
import { serveDemoGetRequest } from '../services/demoDataService.ts';
import { isDemoAuthUser, type AuthenticatedRequest } from './auth.ts';
import { HttpError } from './errorHandler.ts';

export interface DemoIsolationOptions {
  verifyToken?: (token: string) => Promise<User | null>;
}

/**
 * Intercepts authenticated requests belonging to the isolated Judge Demo account.
 *
 * Security invariants:
 * - Always verifies Bearer tokens via Supabase Auth (auth.getUser). Never decodes unverified JWTs.
 * - Normal student accounts (!isDemo) pass through completely unchanged to existing RLS routes.
 * - Demo accounts receive synthetic read-only GET responses only; every mutation (POST/PUT/PATCH/DELETE)
 *   is rejected with HTTP 403 DEMO_READ_ONLY before any database, storage, or Gemini call can run.
 */
export function createDemoIsolationMiddleware(
  env: ServerEnvConfig,
  options?: DemoIsolationOptions,
) {
  const verifyToken =
    options?.verifyToken ??
    (async (token: string): Promise<User | null> => {
      if (!env.supabaseUrl || !env.supabaseAnonKey) {
        return null;
      }
      const supabase = createPublicSupabaseClient(env);
      const { data, error } = await supabase.auth.getUser(token);
      if (error || !data?.user) {
        return null;
      }
      return data.user;
    });

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        // No token attached — defer to route-level requireAuth (returns 401)
        next();
        return;
      }

      if (!options?.verifyToken && (!env.supabaseUrl || !env.supabaseAnonKey)) {
        next();
        return;
      }

      const token = authHeader.slice('Bearer '.length).trim();
      if (!token || token.length < 20) {
        next(new HttpError(401, 'INVALID_TOKEN', 'Invalid authentication session.'));
        return;
      }

      const verifiedUser = await verifyToken(token);
      if (!verifiedUser) {
        next(
          new HttpError(
            401,
            'INVALID_SESSION',
            'Your session has expired or is invalid. Please sign in again.',
          ),
        );
        return;
      }

      const demo = isDemoAuthUser(verifiedUser, env);
      const authReq = req as AuthenticatedRequest;
      authReq.authUser = verifiedUser;
      authReq.accessToken = token;
      authReq.isDemo = demo;

      if (!demo) {
        next();
        return;
      }

      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-VidyaGuide-Demo-Mode', 'true');

      if (req.method !== 'GET' && req.method !== 'HEAD') {
        next(
          new HttpError(
            403,
            'DEMO_READ_ONLY',
            'Judge Demo Mode is read-only and cannot modify live data, upload files, or call paid AI services.',
          ),
        );
        return;
      }

      serveDemoGetRequest(req, res, env);
    } catch {
      next(new HttpError(401, 'AUTH_VERIFICATION_FAILED', 'Unable to verify your session.'));
    }
  };
}
