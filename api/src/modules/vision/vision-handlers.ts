import { randomUUID } from 'node:crypto';
import type { RequestAuthenticator } from '../auth/authenticated-farmer';
import type { AgentRequestRateLimiter } from '../agent/agent-rate-limiter';
import { cropSchema } from '../crops/crop-capabilities';
import {
  imageMediaTypeSchema,
  visionAnalysisResponseSchema,
  visionErrorResponseSchema,
  type VisionAnalysisResponse,
} from './vision-contract';

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export interface VisionInferenceProvider {
  analyze(input: {
    requestId: string;
    crop: string;
    mediaType: string;
    imageSha256: string;
    image: Uint8Array;
  }): Promise<unknown>;
}

export function createVisionHandlers(
  authenticator: RequestAuthenticator,
  provider: VisionInferenceProvider,
  limiter: AgentRequestRateLimiter,
) {
  return {
    async analyze(request: Request): Promise<Response> {
      let farmer: { id: string } | null;
      try {
        farmer = await authenticator.authenticate(request);
      } catch {
        return errorResponse(503, 'model_unavailable');
      }
      if (!farmer) return errorResponse(401, 'unauthorized');

      try {
        if (!(await limiter.consume())) return errorResponse(429, 'rate_limited');
      } catch {
        return errorResponse(503, 'model_unavailable');
      }

      const declaredLength = Number(request.headers.get('content-length') ?? 0);
      if (declaredLength > MAX_IMAGE_BYTES + 64 * 1024) {
        return errorResponse(413, 'image_too_large');
      }

      let form: FormData;
      try {
        form = await request.formData();
      } catch {
        return errorResponse(400, 'invalid_request');
      }
      const crop = cropSchema.safeParse(form.get('crop'));
      const image = form.get('image');
      if (!crop.success || !(image instanceof File)) {
        return errorResponse(400, 'invalid_request');
      }
      const mediaType = imageMediaTypeSchema.safeParse(image.type.toLowerCase());
      if (!mediaType.success) return errorResponse(415, 'unsupported_media_type');
      if (image.size === 0) return errorResponse(400, 'invalid_request');
      if (image.size > MAX_IMAGE_BYTES) return errorResponse(413, 'image_too_large');

      const bytes = new Uint8Array(await image.arrayBuffer());
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      const imageSha256 = [...new Uint8Array(digest)]
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('');
      const requestId = randomUUID();

      try {
        const parsed = visionAnalysisResponseSchema.safeParse(await provider.analyze({
          requestId,
          crop: crop.data,
          mediaType: mediaType.data,
          imageSha256,
          image: bytes,
        }));
        if (!parsed.success) return errorResponse(502, 'inference_failed');
        return Response.json(parsed.data satisfies VisionAnalysisResponse, {
          headers: { 'cache-control': 'no-store' },
        });
      } catch {
        return errorResponse(503, 'model_unavailable');
      }
    },
  };
}

function errorResponse(status: number, code: string): Response {
  const parsed = visionErrorResponseSchema.parse({
    contractVersion: '1',
    requestId: null,
    error: code,
  });
  return Response.json(parsed, { status, headers: { 'cache-control': 'no-store' } });
}
