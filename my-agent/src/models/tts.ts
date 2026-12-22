import { TTS as fishaudio } from '@livekit/agents-plugin-fishaudio';

// Factory: called inside entry, after dotenv.config() has loaded .env.local.
// apiKey passed explicitly so construction can't depend on plugin import order.
// Uses s3-pro-free, the model the app's read-aloud audio uses too
// (`AUDIO_MODEL` in src/features/contents/lib/content-audio.ts): Fish Audio's
// S3 at $0 under fair use, chosen by ear (2026-12) over s2.1-pro-free, which
// read flatly. It streams over the same `/v1/tts/live` WebSocket.
// Trade-offs: no SLA/TTFA/DPA guarantees, requests may train models.
// Switch to 's3-pro' for production commercial use.
// The voice comes from the session (`guideSpeech` in src/guide.ts): a native
// one for the visitor's language.
export function createFishAudioS3ProFree(voiceId: string) {
  return new fishaudio({
    apiKey: process.env.FISH_API_KEY || '',
    model: 's3-pro-free',
    voiceId,
  });
}
