import { ServerOptions, cli, defineAgent, inference, stt, tts, voice } from '@livekit/agents';
import * as silero from '@livekit/agents-plugin-silero';
import { audioEnhancement } from '@livekit/plugins-ai-coustics';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { createAgent } from './agent.ts';
import { guideSpeech, parseGuideMetadata } from './guide.ts';
import { createUniversal_3_5Pro, createWhisperLargeV3Turbo } from './models/stt.ts';
import { createFishAudio2_1ProFree } from './models/tts.ts';

// Load environment variables from a local file.
// Make sure to set LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET
// when running locally or self-hosting your agent server.
dotenv.config({ path: '.env.local' });

/**
 * Noise cancellation, chosen per environment rather than by NODE_ENV: what
 * matters is whether the room runs on LiveKit Cloud, which meters the
 * ai-coustics models. `quailVfS` (voice isolation: drops bystanders' voices,
 * the demo setting on Cloud), `quailL` (noise only), or `off` (the default:
 * a local `livekit-server` has no ai-coustics license).
 */
const NOISE_MODELS = ['quailVfS', 'quailL'] as const;
function noiseCancellation() {
  const model = process.env.GUIDE_NOISE_CANCELLATION;
  return NOISE_MODELS.find((name) => name === model);
}

/**
 * The turn detector and adaptive interruptions run on LiveKit Inference,
 * reachable with Cloud credentials: the project's own (agent deployed on or
 * connected to Cloud) or LIVEKIT_INFERENCE_API_KEY/SECRET next to a local
 * server's dev keys. Without them the session falls back to plain VAD turns.
 */
const usesCloudInference = () =>
  Boolean(process.env.LIVEKIT_INFERENCE_API_KEY) ||
  /\.livekit\.cloud/.test(process.env.LIVEKIT_URL ?? '');

export default defineAgent({
  prewarm: async (proc) => {
    // Prewarm the Silero VAD model so it's ready to go when the first user joins
    proc.userData.vad = await silero.VAD.load({
      minSpeechDuration: 100, // ignore blips/coughs, default 50 too eager
      minSilenceDuration: 600, // close utterance after 600ms silence — whole phrases, not fragments
      prefixPaddingDuration: 400, // keep word onsets, Whisper hates clipped starts
      maxBufferedSpeech: 30_000, // Whisper window ~30s, don't buffer past it
      activationThreshold: 0.6, // fewer noise triggers; default 0.5
    });
  },
  entry: async (ctx) => {
    // Factories are instantiated here (after dotenv.config above) so
    // .env.local keys (GROQ_API_KEY, ASSEMBLYAI_API_KEY, FISH_API_KEY, ...) are visible.
    // Fail-fast: a missing/empty key throws the plugin's own error and aborts
    // startup — no degraded sessions with silently skipped providers.
    // Order is cost intent: Groq Whisper primary (permanent free tier, no card),
    // AssemblyAI fallback ($50 finite credits, billed per WebSocket-open time).
    // The content the visitor opened the guide on, sent by the app as job
    // metadata; its language picks the voice and Whisper's language.
    const guide = parseGuideMetadata(ctx.job.metadata);
    const speech = guideSpeech(guide);
    const sttInstances = [createWhisperLargeV3Turbo(speech.whisper), createUniversal_3_5Pro()];

    const ttsInstances = [createFishAudio2_1ProFree(speech.voiceId)];

    // Set up a voice AI pipeline using AssemblyAI, Fish Audio, and the LiveKit turn detector
    const session = new voice.AgentSession({
      // Speech-to-text (STT) is your agent's ears, turning the user's speech into text that the LLM can understand
      // See all available models at https://docs.livekit.io/agents/models/stt/
      stt: new stt.FallbackAdapter({
        sttInstances,
        vad: ctx.proc.userData.vad! as silero.VAD,
      }),

      // Text-to-speech (TTS) is your agent's voice, turning the LLM's text into speech that the user can hear
      // See all available models as well as voice selections at https://docs.livekit.io/agents/models/tts/
      tts: new tts.FallbackAdapter({
        ttsInstances,
      }),

      turnHandling: usesCloudInference()
        ? {
            // The LiveKit audio turn detector encodes the user's audio to predict the end
            // of a turn (https://docs.livekit.io/agents/logic/turns/turn-detector/).
            turnDetection: new inference.TurnDetector(),
            // Adaptive interruptions tell a real interruption from a backchannel like
            // "mhm", so the guide keeps talking through the latter.
            interruption: { mode: 'adaptive' },
            // Allow the LLM to generate a response while waiting for the end of turn
            preemptiveGeneration: { enabled: true },
          }
        : {
            turnDetection: 'vad',
            interruption: { mode: 'vad' },
            preemptiveGeneration: { enabled: true },
          },

      // The visitor mutes by hand and may stay silent for minutes while reading or
      // talking to a friend: never prompt them (the app closes idle sessions itself).
      userAwayTimeout: null,

      // Expressive mode injects the TTS provider's markup guide into the LLM prompt, so the model
      // emits inline delivery tags (emotion, pacing, non-verbal sounds) that the TTS renders and
      // the transcript never shows. Requires a TTS model that supports markup, such as the Fish
      // Audio model above.
      expressive: true,
    });

    const noiseModel = noiseCancellation();

    // Start the session, which initializes the voice pipeline and warms up the models
    await session.start({
      agent: createAgent(guide),
      room: ctx.room,
      inputOptions: noiseModel
        ? { noiseCancellation: audioEnhancement({ model: noiseModel }) }
        : {},
    });

    // // Add a virtual avatar to the session, if desired
    // // For other providers, see https://docs.livekit.io/agents/models/avatar/
    // const avatar = new anam.AvatarSession({
    //   personaConfig: {
    //     name: '...',
    //     avatarId: '...', // See https://docs.livekit.io/agents/models/avatar/plugins/anam
    //   },
    // });
    // // Start the avatar and wait for it to join
    // await avatar.start(session, ctx.room);

    // Join the room and connect to the user
    await ctx.connect();

    // No greeting: the visitor connects by unmuting, so they are about to speak.
    // `interrupt` is how the app stops a reply at once: the visitor unmuted to
    // talk, or pressed Listen to hear the recording instead.
    ctx.room.localParticipant?.registerRpcMethod('interrupt', async () => {
      try {
        await session.interrupt({ force: true }).await;
      } catch {
        // Nothing was playing, or the session is closing: nothing to stop.
      }
      return 'ok';
    });
  },
});

// Run the agent server
// In `dev` on a laptop the worker shares the CPU with the browser and `next dev`:
// under the default CPU load measure a busy machine marks it full, the server
// skips it, and a guide room's one dispatch is lost (the visitor talks to
// nobody). A single local developer is never a capacity problem, so `dev`
// reports no load. LiveKit Cloud ignores a custom loadFunc anyway.
const devMode = process.argv.includes('dev');

cli.runApp(
  new ServerOptions({
    agent: fileURLToPath(import.meta.url),
    agentName: 'my-agent',
    ...(devMode ? { loadFunc: async () => 0 } : {}),
  }),
);
