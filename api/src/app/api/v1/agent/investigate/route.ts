import { env, requireServerValue } from '../../../../../lib/env';
import { observeApiRequest } from '../../../../../lib/request-observability';
import { createSupabaseRequestAuthenticator } from '../../../../../modules/auth/supabase-authenticator';
import { createAgentHandlers } from '../../../../../modules/agent/agent-handlers';
import { createAuthenticatedAgentRateLimiter } from '../../../../../modules/agent/agent-rate-limiter';
import { GroqAgentModel } from '../../../../../modules/agent/groq-agent-model';
import { createAuthenticatedKnowledgeRepository } from '../../../../../modules/rag/supabase-knowledge-repository';
import { createAuthenticatedProfileRepository } from '../../../../../modules/profiles/supabase-profile-repository';
import { createAuthenticatedDiagnosisCaseRepository } from '../../../../../modules/agent/diagnosis-case-repository';
import { createAuthenticatedFarmerMemoryRepository } from '../../../../../modules/personalization/supabase-farmer-memory-repository';

export async function POST(request: Request): Promise<Response> {
  return observeApiRequest('agent.investigate', request, async () => {
    try {
    const supabaseUrl = requireServerValue('SUPABASE_URL');
    const supabaseAnonKey = requireServerValue('SUPABASE_ANON_KEY');
    const authenticator = createSupabaseRequestAuthenticator(supabaseUrl, supabaseAnonKey);
    const model = new GroqAgentModel(
      requireServerValue('GROQ_API_KEY'),
      env.GROQ_AGENT_MODEL ?? 'openai/gpt-oss-120b',
    );
    return createAgentHandlers(authenticator, model, {
      knowledgeRepository: (accessToken) => createAuthenticatedKnowledgeRepository(
        supabaseUrl,
        supabaseAnonKey,
        accessToken,
      ),
      rateLimiter: (accessToken) => createAuthenticatedAgentRateLimiter(
        supabaseUrl,
        supabaseAnonKey,
        accessToken,
      ),
      profileRepository: (accessToken) => createAuthenticatedProfileRepository(
        supabaseUrl,
        supabaseAnonKey,
        accessToken,
      ),
      caseRepository: (accessToken) => createAuthenticatedDiagnosisCaseRepository(
        supabaseUrl,
        supabaseAnonKey,
        accessToken,
      ),
      memoryRepository: (accessToken) => createAuthenticatedFarmerMemoryRepository(
        supabaseUrl,
        supabaseAnonKey,
        accessToken,
      ),
    }).investigate(request);
    } catch {
      return Response.json(
        { error: { code: 'agent_service_unavailable' } },
        { status: 503, headers: { 'cache-control': 'no-store' } },
      );
    }
  });
}
