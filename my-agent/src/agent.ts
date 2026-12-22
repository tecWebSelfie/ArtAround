import { Agent, llm } from '@livekit/agents';
import { type GuideMetadata, guideInstructions } from './guide.ts';
import { createGPTOSS20B, createGPTOSS120B } from './models/llm.ts';

// The ArtAround audio guide, built with the functional `Agent.create` API
export function createAgent(guide: GuideMetadata | null) {
  // Factories run here (after dotenv) so .env.local keys are visible.
  // Fail-fast: a missing/empty key throws the plugin's own error and aborts
  // startup — no degraded sessions with silently skipped providers.
  const llms = [createGPTOSS120B(), createGPTOSS20B()];

  return Agent.create({
    // The audio guide's instructions (src/guide.ts), built from the content
    // the app dispatched this session for.
    instructions: guideInstructions(guide),

    // A Large Language Model (LLM) is your agent's brain, processing user input and generating a response
    // See all available models at https://docs.livekit.io/agents/models/llm/
    llm: new llm.FallbackAdapter({ llms }),

    // To use a realtime model instead of a voice pipeline, replace the LLM
    // with a RealtimeModel and remove the STT/TTS from the AgentSession
    // (Note: This is for the OpenAI Realtime API. For other providers, see https://docs.livekit.io/agents/models/realtime/)
    // 1. Install '@livekit/agents-plugin-openai'
    // 2. Set OPENAI_API_KEY in .env.local
    // 3. Add `import * as openai from '@livekit/agents-plugin-openai'` to the top of this file
    // 4. Replace the llm option with:
    //    llm: new openai.realtime.RealtimeModel({ voice: 'marin' }),

    // To add tools, specify `tools` in the constructor.
    // Here's an example that adds a simple weather tool.
    // You also have to add `import { tool } from '@livekit/agents'` and `import { z } from 'zod'` to the top of this file
    // tools: [
    //   tool({
    //     name: 'getWeather',
    //     description: dedent`
    //       Use this tool to look up current weather information in the given location.
    //
    //       If the location is not supported by the weather service, the tool will indicate this.
    //       You must tell the user the location's weather is unavailable.
    //     `,
    //     parameters: z.object({
    //       location: z
    //         .string()
    //         .describe('The location to look up weather information for (e.g. city name)'),
    //     }),
    //     execute: async ({ location }) => {
    //       console.log(`Looking up weather for ${location}`);
    //
    //       return 'sunny with a temperature of 70 degrees.';
    //     },
    //   }),
    // ],
  });
}
