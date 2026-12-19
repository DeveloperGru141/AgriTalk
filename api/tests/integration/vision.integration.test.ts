import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createVisionHandlers } from '../../src/modules/vision/vision-handlers';
import { HttpVisionInferenceProvider } from '../../src/modules/vision/http-vision-provider';

const enabled = process.env.AGRITALK_RUN_VISION_INTEGRATION === '1';
const suite = enabled ? describe : describe.skip;
const baseUrl = process.env.VISION_SERVICE_URL ?? 'http://127.0.0.1:8001';
const token = process.env.VISION_SERVICE_TOKEN ?? '';

suite('authenticated API to real ML inference service', () => {
  it('forwards a cassava test image and returns a validated experimental response', async () => {
    if (token.length < 32) throw new Error('VISION_SERVICE_TOKEN must be at least 32 characters.');
    const testRoot = resolve(process.cwd(), '../ml/data/processed/hf-crop-baselines/cassava/test');
    const imagePath = resolve(testRoot, 'cassava_cm_cassava_mosaic');
    const { readdir } = await import('node:fs/promises');
    const classFile = (await readdir(imagePath))[0];
    if (!classFile) throw new Error('Locked cassava test split has no image.');
    const imageBytes = await readFile(resolve(imagePath, classFile));

    const handlers = createVisionHandlers(
      { authenticate: async () => ({ id: 'integration-farmer' }) },
      new HttpVisionInferenceProvider(baseUrl, token),
      { consume: async () => true },
    );
    const form = new FormData();
    form.set('crop', 'cassava');
    form.set('image', new File([imageBytes], classFile, { type: 'image/jpeg' }));
    const response = await handlers.analyze(
      new Request('http://api.test/api/v1/vision/analyze', { method: 'POST', body: form }),
    );
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.status).toBe('experimental_prediction');
    expect(body.model.modelId).toBe('agritalk-cassava-mobilenet-v3-small');
    expect(body.predictions.length).toBeGreaterThan(0);
    expect(body.limitations.join(' ')).toContain('not a diagnosis');
  });
});
