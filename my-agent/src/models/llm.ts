import { type GroqChatModels, LLM as openai } from '@livekit/agents-plugin-openai';
import { groqApiKey } from './groq.ts';

// Factories (not top-level instances): ESM imports are evaluated before
// dotenv.config() in main.ts, so constructing here would miss .env.local
// values and throw "Missing credentials" on `lk agent console` startup.
// These are called inside entry/createAgent, after env is loaded.
// Groq is the only LLM provider: its key also serves the primary Whisper STT.
export function createGPTOSS120B() {
  return createGroq('openai/gpt-oss-120b');
}

// The fallback. Groq's free tier counts requests per model: the 20b keeps the
// guide talking once the 120b's daily quota is spent.
export function createGPTOSS20B() {
  return createGroq('openai/gpt-oss-20b');
}

function createGroq(model: string) {
  return openai.withGroq({
    model: model as GroqChatModels,
    apiKey: groqApiKey(),
  });
}
