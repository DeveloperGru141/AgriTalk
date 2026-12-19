import { z } from 'zod';

import type { RequestAuthenticator } from '../auth/authenticated-farmer';
import type { AgentRequestRateLimiter } from '../agent/agent-rate-limiter';
import { GroqTranscriptionError } from './groq-transcription-provider';
import { supportedAudioTypes, type SpeechTranscriptionProvider, type SupportedAudioType } from './groq-transcription-provider';

export const maximumAudioBytes = 20 * 1024 * 1024;
const languageSchema = z.enum(['pidgin', 'english']).default('pidgin');

export function createTranscriptionHandlers(
  authenticator: RequestAuthenticator,
  provider: SpeechTranscriptionProvider,
  rateLimiter: AgentRequestRateLimiter,
) {
  return {
    async transcribe(request: Request): Promise<Response> {
      let farmer;
      try {
        farmer = await authenticator.authenticate(request);
      } catch {
        return errorResponse(503, 'authentication_unavailable');
      }
      if (!farmer) return errorResponse(401, 'unauthenticated');

      const length = Number(request.headers.get('content-length'));
      if (Number.isFinite(length) && length > maximumAudioBytes + 64 * 1024) {
        return errorResponse(413, 'audio_too_large');
      }

      let form: FormData;
      try {
        form = await request.formData();
      } catch {
        return errorResponse(400, 'invalid_audio_upload');
      }
      const audio = form.get('audio');
      if (!isUploadedFile(audio)) return errorResponse(400, 'audio_file_required');
      if (audio.size === 0) return errorResponse(400, 'empty_audio');
      if (audio.size > maximumAudioBytes) return errorResponse(413, 'audio_too_large');
      if (!supportedAudioTypes.includes(audio.type as SupportedAudioType)) {
        return errorResponse(415, 'unsupported_audio_type');
      }
      const language = languageSchema.safeParse(form.get('language') ?? undefined);
      if (!language.success) return errorResponse(400, 'invalid_speech_language');

      const bytes = new Uint8Array(await audio.arrayBuffer());
      if (!hasExpectedAudioSignature(bytes, audio.type as SupportedAudioType)) {
        return errorResponse(415, 'audio_content_mismatch');
      }

      try {
        if (!(await rateLimiter.consume())) return errorResponse(429, 'speech_rate_limited');
      } catch {
        return errorResponse(503, 'speech_quota_unavailable');
      }

      try {
        const result = await provider.transcribe({
          bytes,
          fileName: audio.name,
          mediaType: audio.type as SupportedAudioType,
          language: language.data,
        });
        return Response.json({
          transcript: result.text,
          model: result.model,
          languageHint: language.data,
          editable: true,
          useWarning: 'Review and correct this transcript before submitting it as a crop report.',
        }, { headers: { 'cache-control': 'no-store' } });
      } catch (error) {
        if (error instanceof GroqTranscriptionError) {
          if (error.providerStatus === 429) return errorResponse(429, 'speech_rate_limited');
          if (error.providerStatus === 401 || error.providerStatus === 403 || error.providerStatus >= 500) {
            return errorResponse(503, 'transcription_provider_unavailable');
          }
          return errorResponse(502, 'transcription_failed');
        }
        return errorResponse(503, 'transcription_provider_unavailable');
      }
    },
  };
}

export function hasExpectedAudioSignature(bytes: Uint8Array, type: SupportedAudioType): boolean {
  if (type === 'audio/wav') return ascii(bytes, 0, 'RIFF') && ascii(bytes, 8, 'WAVE');
  if (type === 'audio/flac') return ascii(bytes, 0, 'fLaC');
  if (type === 'audio/ogg') return ascii(bytes, 0, 'OggS');
  if (type === 'audio/webm') return bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
  if (type === 'audio/mp4') return ascii(bytes, 4, 'ftyp');
  if (type === 'audio/mpeg') return ascii(bytes, 0, 'ID3') || (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0);
  return false;
}

function ascii(bytes: Uint8Array, offset: number, value: string): boolean {
  return value.split('').every((char, index) => bytes[offset + index] === char.charCodeAt(0));
}

function isUploadedFile(value: FormDataEntryValue | null): value is File {
  return value !== null && typeof value !== 'string'
    && typeof value.size === 'number'
    && typeof value.type === 'string'
    && typeof value.name === 'string'
    && typeof value.arrayBuffer === 'function';
}

function errorResponse(status: number, code: string): Response {
  return Response.json({ error: { code } }, { status, headers: { 'cache-control': 'no-store' } });
}
