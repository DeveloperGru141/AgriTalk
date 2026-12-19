import { env, requireServerValue } from '../../../../../lib/env';
import { observeApiRequest } from '../../../../../lib/request-observability';
import { createSupabaseRequestAuthenticator } from '../../../../../modules/auth/supabase-authenticator';
import { createAuthenticatedAgentRateLimiter } from '../../../../../modules/agent/agent-rate-limiter';
import { GroqTranscriptionProvider } from '../../../../../modules/speech/groq-transcription-provider';
import { createTranscriptionHandlers } from '../../../../../modules/speech/transcription-handlers';

export async function POST(request: Request): Promise<Response> {
  return observeApiRequest('speech.transcribe', request, async () => {
    try {
    const supabaseUrl = requireServerValue('SUPABASE_URL');
    const anonKey = requireServerValue('SUPABASE_ANON_KEY');
    const accessToken = request.headers.get('authorization')?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
    if (!accessToken) {
      return Response.json({ error: { code: 'unauthenticated' } }, { status: 401, headers: { 'cache-control': 'no-store' } });
    }
    const authenticator = createSupabaseRequestAuthenticator(supabaseUrl, anonKey);
    const provider = new GroqTranscriptionProvider(
      requireServerValue('GROQ_API_KEY'),
      env.GROQ_STT_MODEL ?? 'whisper-large-v3',
    );
    const limiter = createAuthenticatedAgentRateLimiter(supabaseUrl, anonKey, accessToken);
    return createTranscriptionHandlers(authenticator, provider, limiter).transcribe(request);
    } catch {
      return Response.json(
        { error: { code: 'transcription_service_unavailable' } },
        { status: 503, headers: { 'cache-control': 'no-store' } },
      );
    }
  });
}
