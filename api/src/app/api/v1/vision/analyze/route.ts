import { requireServerValue } from '../../../../../lib/env';
import { observeApiRequest } from '../../../../../lib/request-observability';
import { createSupabaseRequestAuthenticator } from '../../../../../modules/auth/supabase-authenticator';
import { createAuthenticatedAgentRateLimiter } from '../../../../../modules/agent/agent-rate-limiter';
import { HttpVisionInferenceProvider } from '../../../../../modules/vision/http-vision-provider';
import { createVisionHandlers } from '../../../../../modules/vision/vision-handlers';

export async function POST(request: Request): Promise<Response> {
  return observeApiRequest('vision.analyze', request, async () => {
    try {
      const supabaseUrl = requireServerValue('SUPABASE_URL');
      const anonKey = requireServerValue('SUPABASE_ANON_KEY');
      const accessToken = request.headers.get('authorization')?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
      if (!accessToken) {
        return Response.json({ contractVersion: '1', requestId: null, error: 'unauthorized' }, {
          status: 401,
          headers: { 'cache-control': 'no-store' },
        });
      }
      const authenticator = createSupabaseRequestAuthenticator(supabaseUrl, anonKey);
      const provider = new HttpVisionInferenceProvider(
        requireServerValue('VISION_SERVICE_URL'),
        requireServerValue('VISION_SERVICE_TOKEN'),
      );
      const limiter = createAuthenticatedAgentRateLimiter(supabaseUrl, anonKey, accessToken);
      return createVisionHandlers(authenticator, provider, limiter).analyze(request);
    } catch {
      return Response.json({ contractVersion: '1', requestId: null, error: 'model_unavailable' }, {
        status: 503,
        headers: { 'cache-control': 'no-store' },
      });
    }
  });
}
