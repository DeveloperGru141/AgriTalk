import { randomUUID } from 'node:crypto';

export interface ApiRequestLog {
  event: 'api.request.completed';
  requestId: string;
  route: string;
  method: string;
  statusCode: number;
  durationMs: number;
  outcome: 'completed' | 'unhandled_error';
}

type RequestLogSink = (entry: ApiRequestLog) => void;
type ApiOperation = () => Promise<Response>;

/** Log safe request metadata and return a correlation ID without recording request data. */
export async function observeApiRequest(
  route: string,
  request: Request,
  operation: ApiOperation,
  sink: RequestLogSink = (entry) => console.info(JSON.stringify(entry)),
): Promise<Response> {
  const requestId = randomUUID();
  const startedAt = performance.now();
  let outcome: ApiRequestLog['outcome'] = 'completed';
  let response: Response;

  try {
    response = await operation();
  } catch {
    outcome = 'unhandled_error';
    response = Response.json(
      { error: { code: 'internal_error', requestId } },
      { status: 500, headers: { 'cache-control': 'no-store' } },
    );
  }

  const headers = new Headers(response.headers);
  headers.set('x-request-id', requestId);
  const logged: ApiRequestLog = {
    event: 'api.request.completed',
    requestId,
    route,
    method: request.method,
    statusCode: response.status,
    durationMs: Math.max(0, Math.round(performance.now() - startedAt)),
    outcome,
  };
  try {
    sink(logged);
  } catch {
    // A logging sink failure must not break the API response.
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
