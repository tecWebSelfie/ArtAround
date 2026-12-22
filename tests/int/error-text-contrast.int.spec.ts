import { DEFAULT_THEME, luminance, mergeMantineTheme } from '@mantine/core'
import { describe, expect, it } from 'vitest'
import { cssVariablesResolver, theme } from '@/theme'

/**
 * Regression: the errors under the fields of the sign-in, sign-up and editing
 * forms were 12px in Mantine's red.6, 3.3:1 on white; WCAG AA asks for 4.5:1.
 */
const merged = mergeMantineTheme(DEFAULT_THEME, theme)
const resolved = cssVariablesResolver(merged)

/** The hex of a `var(--mantine-color-<name>-<shade>)` value. */
function hexOf(value: string | undefined) {
  const [, name, shade] = value?.match(/^var\(--mantine-color-(\w+)-(\d)\)$/) ?? []
  return name && shade ? merged.colors[name]![Number(shade)]! : ''
}
function contrast(a: string, b: string) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (light + 0.05) / (dark + 0.05)
}

describe.each([
  ['light', resolved.light, '#ffffff'],
  // The dark theme's page and field backgrounds.
  ['dark', resolved.dark, DEFAULT_THEME.colors.dark[6]],
])('error text on the %s theme', (_scheme, variables, background) => {
  it.each(['--mantine-color-error', '--mantine-color-red-text'])('%s is AA', (name) => {
    const hex = hexOf((variables as Record<string, string>)[name])
    expect(hex).not.toBe('')
    expect(contrast(hex, background)).toBeGreaterThanOrEqual(4.5)
  })
})
