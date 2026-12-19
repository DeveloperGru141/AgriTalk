import { requireServerValue } from '../../../../../lib/env';
import { createSupabaseRequestAuthenticator } from '../../../../../modules/auth/supabase-authenticator';
import { createDiagnosisCaseQueryHandlers } from '../../../../../modules/agent/diagnosis-case-query-handlers';
import { createAuthenticatedDiagnosisCaseQueryRepository } from '../../../../../modules/agent/diagnosis-case-query-repository';

export async function GET(request: Request): Promise<Response> {
  try {
    const supabaseUrl = requireServerValue('SUPABASE_URL');
    const anonKey = requireServerValue('SUPABASE_ANON_KEY');
    const authenticator = createSupabaseRequestAuthenticator(supabaseUrl, anonKey);
    return createDiagnosisCaseQueryHandlers(authenticator, {
      repository: (accessToken) => createAuthenticatedDiagnosisCaseQueryRepository(supabaseUrl, anonKey, accessToken),
    }).list(request);
  } catch {
    return Response.json({ error: { code: 'diagnosis_cases_unavailable' } }, {
      status: 503,
      headers: { 'cache-control': 'no-store' },
    });
  }
}
