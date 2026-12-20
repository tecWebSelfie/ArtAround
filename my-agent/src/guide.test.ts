import { describe, expect, it } from 'vitest';
import { guideInstructions, languageName, parseGuideMetadata } from './guide.ts';

// The app → agent contract (job metadata) and the instructions built from it.
describe('audio guide metadata', () => {
  it('parses what the app dispatches', () => {
    const guide = parseGuideMetadata(
      JSON.stringify({ contentId: 'c1', lng: 'it', title: 'Primavera', text: 'Botticelli…' }),
    );
    expect(guide).toEqual({ contentId: 'c1', lng: 'it', title: 'Primavera', text: 'Botticelli…' });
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
});
