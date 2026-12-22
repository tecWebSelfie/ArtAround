/**
 * The Groq key of the audio guide, for its LLM and its Whisper transcription.
 * GUIDE_GROQ_API_KEY belongs to a Groq account of its own, so conversations
 * don't spend the quota of the app's AI features; without it the guide shares
 * the app's GROQ_API_KEY. A function, read after dotenv has loaded .env.local.
 */
export const groqApiKey = () => process.env.GUIDE_GROQ_API_KEY || process.env.GROQ_API_KEY || '';
