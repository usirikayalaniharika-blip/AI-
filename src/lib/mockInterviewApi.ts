import type {
  MockInterviewContextResponse,
  MockInterviewSessionDetail,
  MockInterviewSessionSummary,
  StartMockInterviewRequest,
  SubmitMockInterviewAnswerRequest,
} from '../../shared/types.ts';
import { requestJson } from './api.ts';

export function fetchMockInterviewContext(
  accessToken: string,
  signal?: AbortSignal,
): Promise<MockInterviewContextResponse> {
  return requestJson<MockInterviewContextResponse>('/api/mock-interviews/context', {
    method: 'GET',
    accessToken,
    signal,
    cache: 'no-store',
  });
}

export function listMockInterviews(
  accessToken: string,
  signal?: AbortSignal,
): Promise<{ sessions: MockInterviewSessionSummary[] }> {
  return requestJson<{ sessions: MockInterviewSessionSummary[] }>('/api/mock-interviews', {
    method: 'GET',
    accessToken,
    signal,
    cache: 'no-store',
  });
}

export function fetchMockInterviewDetail(
  accessToken: string,
  sessionId: string,
  signal?: AbortSignal,
): Promise<{ session: MockInterviewSessionDetail }> {
  return requestJson<{ session: MockInterviewSessionDetail }>(
    `/api/mock-interviews/${encodeURIComponent(sessionId)}`,
    {
      method: 'GET',
      accessToken,
      signal,
      cache: 'no-store',
    },
  );
}

export function startMockInterview(
  accessToken: string,
  payload: StartMockInterviewRequest,
  signal?: AbortSignal,
): Promise<{ session: MockInterviewSessionDetail }> {
  return requestJson<{ session: MockInterviewSessionDetail }>('/api/mock-interviews', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
    signal,
    cache: 'no-store',
  });
}

export function submitMockInterviewAnswer(
  accessToken: string,
  sessionId: string,
  payload: SubmitMockInterviewAnswerRequest,
  signal?: AbortSignal,
): Promise<{ session: MockInterviewSessionDetail }> {
  return requestJson<{ session: MockInterviewSessionDetail }>(
    `/api/mock-interviews/${encodeURIComponent(sessionId)}/answer`,
    {
      method: 'POST',
      accessToken,
      body: JSON.stringify(payload),
      signal,
      cache: 'no-store',
    },
  );
}

export function requestNextMockInterviewQuestion(
  accessToken: string,
  sessionId: string,
  signal?: AbortSignal,
): Promise<{ session: MockInterviewSessionDetail }> {
  return requestJson<{ session: MockInterviewSessionDetail }>(
    `/api/mock-interviews/${encodeURIComponent(sessionId)}/next`,
    {
      method: 'POST',
      accessToken,
      body: JSON.stringify({}),
      signal,
      cache: 'no-store',
    },
  );
}

export function endMockInterview(
  accessToken: string,
  sessionId: string,
  signal?: AbortSignal,
): Promise<{ session: MockInterviewSessionDetail }> {
  return requestJson<{ session: MockInterviewSessionDetail }>(
    `/api/mock-interviews/${encodeURIComponent(sessionId)}/end`,
    {
      method: 'POST',
      accessToken,
      body: JSON.stringify({}),
      signal,
      cache: 'no-store',
    },
  );
}

export function deleteMockInterview(
  accessToken: string,
  sessionId: string,
  signal?: AbortSignal,
): Promise<{ deleted: true; id: string }> {
  return requestJson<{ deleted: true; id: string }>(
    `/api/mock-interviews/${encodeURIComponent(sessionId)}`,
    {
      method: 'DELETE',
      accessToken,
      signal,
      cache: 'no-store',
    },
  );
}
