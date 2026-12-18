import { env, requireServerValue } from '../../../../../lib/env';
import { createSupabaseRequestAuthenticator } from '../../../../../modules/auth/supabase-authenticator';
import { AzureSpeechProvider } from '../../../../../modules/speech/azure-speech-provider';
import { createSpeechHandlers } from '../../../../../modules/speech/speech-handlers';

export async function POST(request: Request): Promise<Response> {
  try {
    const authenticator = createSupabaseRequestAuthenticator(
      requireServerValue('SUPABASE_URL'),
      requireServerValue('SUPABASE_ANON_KEY'),
    );
    const provider = new AzureSpeechProvider(
      requireServerValue('AZURE_SPEECH_KEY'),
      requireServerValue('AZURE_SPEECH_REGION'),
    );
    return createSpeechHandlers(authenticator, provider).synthesize(request);
  } catch {
    return Response.json(
      { error: { code: 'speech_service_unavailable' } },
      { status: 503, headers: { 'cache-control': 'no-store' } },
    );
  }
}
