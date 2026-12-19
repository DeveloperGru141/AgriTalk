import { describe, expect, it, vi } from 'vitest';
import { createVisionHandlers, type VisionInferenceProvider } from './vision-handlers';

const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

function makeRequest(crop = 'cassava', contentType = 'image/png'): Request {
  const form = new FormData();
  form.set('crop', crop);
  form.set('image', new File([pngBytes], 'leaf.png', { type: contentType }));
  return new Request('https://api.test/api/v1/vision/analyze', { method: 'POST', body: form });
}

function makeHandlers({ authenticated = true, allowed = true } = {}) {
  const provider: VisionInferenceProvider = {
    analyze: vi.fn(async ({ requestId, crop }) => ({
      contractVersion: '1',
      requestId,
      status: 'experimental_prediction',
      model: { modelId: `agritalk-${crop}-mobilenet-v3-small`, version: '0.1.0', stage: 'experimental' },
      imageQuality: { status: 'acceptable', reasons: ['decoded image'] },
      predictions: [{ label: 'cassava_cm_cassava_mosaic', score: 0.73, scoreType: 'uncalibrated_model_score' }],
      limitations: ['Experimental prototype score only; not a diagnosis.'],
    })),
  };
  const authenticator = { authenticate: vi.fn(async () => authenticated ? { id: 'farmer-1' } : null) };
  const limiter = { consume: vi.fn(async () => allowed) };
  return { handlers: createVisionHandlers(authenticator, provider, limiter), provider, authenticator, limiter };
}

describe('vision inference API handler', () => {
  it('authenticates, rate limits, hashes and forwards an image, then validates the experimental result', async () => {
    const { handlers, provider, limiter } = makeHandlers();
    const response = await handlers.analyze(makeRequest());
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(body.status).toBe('experimental_prediction');
    expect(body.model.stage).toBe('experimental');
    expect(provider.analyze).toHaveBeenCalledOnce();
    expect(limiter.consume).toHaveBeenCalledOnce();
    expect(provider.analyze).toHaveBeenCalledWith(expect.objectContaining({
      crop: 'cassava', mediaType: 'image/png', image: expect.any(Uint8Array),
      imageSha256: expect.stringMatching(/^[a-f0-9]{64}$/),
    }));
  });

  it('rejects unauthenticated requests before reading or forwarding farmer media', async () => {
    const { handlers, provider, limiter } = makeHandlers({ authenticated: false });
    const response = await handlers.analyze(makeRequest());
    expect(response.status).toBe(401);
    expect(provider.analyze).not.toHaveBeenCalled();
    expect(limiter.consume).not.toHaveBeenCalled();
  });

  it('rejects crops outside the MVP scope and unsupported media types', async () => {
    const { handlers, provider } = makeHandlers();
    expect((await handlers.analyze(makeRequest('tomato'))).status).toBe(400);
    expect((await handlers.analyze(makeRequest('pepper', 'image/gif'))).status).toBe(415);
    expect(provider.analyze).not.toHaveBeenCalled();
  });

  it('returns a safe error when the per-farmer quota is exhausted', async () => {
    const { handlers, provider } = makeHandlers({ allowed: false });
    expect((await handlers.analyze(makeRequest())).status).toBe(429);
    expect(provider.analyze).not.toHaveBeenCalled();
  });

  it('fails closed if the inference service returns a malformed or unflagged response', async () => {
    const { handlers } = makeHandlers();
    const provider = { analyze: vi.fn(async () => ({ status: 'prediction_available' })) };
    const auth = { authenticate: vi.fn(async () => ({ id: 'farmer-1' })) };
    const limiter = { consume: vi.fn(async () => true) };
    expect((await createVisionHandlers(auth, provider, limiter).analyze(makeRequest())).status).toBe(502);
  });
});
