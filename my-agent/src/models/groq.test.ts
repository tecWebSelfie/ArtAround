import { afterEach, expect, it, vi } from 'vitest';
import { groqApiKey } from './groq.ts';

afterEach(() => vi.unstubAllEnvs());

it("prefers the guide's own Groq key over the app's", () => {
  vi.stubEnv('GROQ_API_KEY', 'app');
  vi.stubEnv('GUIDE_GROQ_API_KEY', 'guide');
  expect(groqApiKey()).toBe('guide');
});

it("shares the app's key when the guide's is missing or left empty", () => {
  vi.stubEnv('GROQ_API_KEY', 'app');
  vi.stubEnv('GUIDE_GROQ_API_KEY', '');
  expect(groqApiKey()).toBe('app');
});
