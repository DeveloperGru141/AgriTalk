import { describe, expect, it } from 'vitest';

import { GET } from './route';

describe('GET /api/v1/health', () => {
  it('returns a no-store health response with a matching request ID and timestamp', async () => {
    const response = GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('x-request-id')).toBe(body.requestId);
    expect(body).toMatchObject({ status: 'ok', service: 'agritalk-api' });
    expect(body.requestId).toMatch(/^[0-9a-f-]{36}$/i);
    expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false);
  });
});
