import { describe, expect, it } from 'vitest';
import { guideInstructions, guideSpeech, languageName, parseGuideMetadata } from './guide.ts';

// The app → agent contract (job metadata) and the instructions built from it.
describe('audio guide metadata', () => {
  it('parses what the app dispatches', () => {
    const guide = parseGuideMetadata(
      JSON.stringify({ contentId: 'c1', lng: 'it', title: 'Primavera', text: 'Botticelli…' }),
    );
    expect(guide).toEqual({ contentId: 'c1', lng: 'it', title: 'Primavera', text: 'Botticelli…' });
  });

  it('keeps the voice the app chose, and only a well-formed one', () => {
    const voice = 'ef02f46e6a7540759f9d767d7e22c2e5';
    const raw = { contentId: 'c1', lng: 'it', title: 'Primavera', text: 'Botticelli…' };
    expect(parseGuideMetadata(JSON.stringify({ ...raw, voice }))?.voice).toBe(voice);
    expect(parseGuideMetadata(JSON.stringify({ ...raw, voice: 'x' }))?.voice).toBeUndefined();
  });

  it('ignores a dispatch without a guide request', () => {
    expect(parseGuideMetadata('')).toBeNull();
    expect(parseGuideMetadata('not json')).toBeNull();
    expect(parseGuideMetadata('{"lng":"it"}')).toBeNull();
  });

  it('answers in the visitor language and carries the text', () => {
    const text = guideInstructions({
      contentId: 'c1',
      lng: 'it',
      title: 'Primavera',
      text: 'Botticelli painted it.',
    });
    expect(languageName('it')).toBe('Italian');
    expect(text).toContain('Always answer in Italian');
    expect(text).toContain('Botticelli painted it.');
    expect(text).not.toMatch(/still there\?"/);
  });

  // Regression: the guide spoke every language with the English voice and
  // Whisper transcribed every visitor as English (the plugin's default).
  describe('speech settings for the visitor language', () => {
    const guide = (lng: string, voice?: string) => ({
      contentId: 'c1',
      lng,
      title: '',
      text: 'x',
      ...(voice ? { voice } : {}),
    });

    it('uses the app voice and transcribes in the visitor language', () => {
      expect(guideSpeech(guide('it', 'ef02f46e6a7540759f9d767d7e22c2e5'))).toEqual({
        voiceId: 'ef02f46e6a7540759f9d767d7e22c2e5',
        whisper: { language: 'it', detectLanguage: false },
      });
      expect(guideSpeech(guide('it-IT')).whisper.language).toBe('it');
    });

    it('lets Whisper detect languages it refuses, and an unknown visitor', () => {
      expect(guideSpeech(guide('ga')).whisper).toEqual({ detectLanguage: true });
      expect(guideSpeech(null).whisper).toEqual({ detectLanguage: true });
    });

    it('falls back to the default English voice without one', () => {
      expect(guideSpeech(null).voiceId).toBe('933563129e564b19a115bedd57b7406a');
    });
  });
});
