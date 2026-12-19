import { randomUUID } from 'node:crypto';

export function GET() {
  const requestId = randomUUID();
  return Response.json(
    {
      status: 'ok',
      service: 'agritalk-api',
      requestId,
      timestamp: new Date().toISOString(),
    },
    {
      headers: {
        'cache-control': 'no-store',
        'x-request-id': requestId,
      },
    },
  );
}
