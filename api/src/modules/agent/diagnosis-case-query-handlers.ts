import type { RequestAuthenticator } from '../auth/authenticated-farmer';
import { DiagnosisCaseNotFoundError, followUpObservationTypes, type DiagnosisCaseQueryRepository } from './diagnosis-case-query-repository';
import { z } from 'zod';

export interface DiagnosisCaseQueryDependencies {
  repository(accessToken: string): DiagnosisCaseQueryRepository;
}

export function createDiagnosisCaseQueryHandlers(
  authenticator: RequestAuthenticator,
  dependencies: DiagnosisCaseQueryDependencies,
) {
  return {
    async list(request: Request): Promise<Response> {
      const token = await authenticatedToken(request, authenticator);
      if (token instanceof Response) return token;
      const url = new URL(request.url);
      const limit = parseBoundedInteger(url.searchParams.get('limit'), 20, 1, 50);
      const offset = parseBoundedInteger(url.searchParams.get('offset'), 0, 0, 10_000);
      if (limit === null || offset === null) return jsonError(400, 'invalid_pagination');

      try {
        const result = await dependencies.repository(token).list({ limit, offset });
        return Response.json({ ...result, nextOffset: result.hasMore ? offset + result.items.length : null }, {
          headers: { 'cache-control': 'no-store' },
        });
      } catch {
        return jsonError(503, 'diagnosis_cases_unavailable');
      }
    },

    async get(request: Request, caseId: string): Promise<Response> {
      const token = await authenticatedToken(request, authenticator);
      if (token instanceof Response) return token;
      if (!isUuid(caseId)) return jsonError(400, 'invalid_case_id');
      try {
        const result = await dependencies.repository(token).get(caseId);
        return result
          ? Response.json({ case: result }, { headers: { 'cache-control': 'no-store' } })
          : jsonError(404, 'diagnosis_case_not_found');
      } catch (error) {
        if (error instanceof DiagnosisCaseNotFoundError) return jsonError(404, 'diagnosis_case_not_found');
        return jsonError(503, 'diagnosis_cases_unavailable');
      }
    },

    async addObservation(request: Request, caseId: string): Promise<Response> {
      const token = await authenticatedToken(request, authenticator);
      if (token instanceof Response) return token;
      if (!isUuid(caseId)) return jsonError(400, 'invalid_case_id');
      if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
        return jsonError(415, 'unsupported_media_type');
      }
      const declaredLength = Number(request.headers.get('content-length'));
      if (Number.isFinite(declaredLength) && declaredLength > 8 * 1024) return jsonError(413, 'request_too_large');
      let raw: unknown;
      try {
        const text = await request.text();
        if (text.length > 8 * 1024) return jsonError(413, 'request_too_large');
        raw = JSON.parse(text);
      } catch {
        return jsonError(400, 'invalid_json');
      }
      const parsed = z.object({
        type: z.enum(followUpObservationTypes),
        content: z.string().trim().min(1).max(4000),
      }).strict().safeParse(raw);
      if (!parsed.success) return jsonError(400, 'invalid_follow_up_observation');
      try {
        await dependencies.repository(token).addObservation({ caseId, ...parsed.data });
        return Response.json({ caseId, status: 'observation_recorded' }, {
          status: 201,
          headers: { 'cache-control': 'no-store' },
        });
      } catch (error) {
        if (error instanceof DiagnosisCaseNotFoundError) return jsonError(404, 'diagnosis_case_not_found');
        return jsonError(503, 'diagnosis_cases_unavailable');
      }
    },
  };
}

async function authenticatedToken(request: Request, authenticator: RequestAuthenticator): Promise<string | Response> {
  try {
    const farmer = await authenticator.authenticate(request);
    if (!farmer) return jsonError(401, 'unauthenticated');
    const token = request.headers.get('authorization')?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
    return token ?? jsonError(401, 'unauthenticated');
  } catch {
    return jsonError(503, 'authentication_unavailable');
  }
}

function parseBoundedInteger(value: string | null, fallback: number, minimum: number, maximum: number): number | null {
  if (value === null) return fallback;
  if (!/^(0|[1-9]\d*)$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= minimum && parsed <= maximum ? parsed : null;
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function jsonError(status: number, code: string): Response {
  return Response.json({ error: { code } }, { status, headers: { 'cache-control': 'no-store' } });
}
