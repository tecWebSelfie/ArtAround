'use client'

import { Button, Collapse, Group, Stack } from '@mantine/core'
import { useDisclosure, useId } from '@mantine/hooks'
import { Baby, Clock, Feather, GraduationCap, RotateCcw, SlidersHorizontal } from 'lucide-react'
import type { Route } from 'next'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { type AdaptableContent, useContentVersion } from '../hooks/use-content-version'
import { ExpansionText } from './ExpansionText'

/**
 * Lets the visitor change a content's difficulty, length and audience
 * while reading it (PRODUCT.md: adjustable at any point of the visit).
 *
 * The four choices wait behind one button, "Adapt the text", so the modal
 * opens on the text and not on a row of settings; the button takes the
 * selected look while a version is on, so a folded choice is never hidden.
 *
 * The choice is URL state (`useContentVersion`). Without any the original body
 * (`children`) shows; with one, the matching version from `/api/expand`
 * replaces it, saved for later visitors as a `contentVariants` document.
 * "Original" removes them again.
 */

const VERSION_KEYS = ['level', 'seconds', 'audience', 'age'] as const

export function ContentVersion({
  content,
  children,
}: {
  content: AdaptableContent
  /** The original body, shown while no version is chosen. */
  children: ReactNode
}) {
  const { t } = useTranslation('tour-navigation')
  const router = useRouter()
  const pathname = usePathname()
  const search = useSearchParams()
  const [opened, { toggle: toggleOptions }] = useDisclosure(false)
  const optionsId = useId()
  const { level, seconds, audience, simpler, deeper, shorter, version } = useContentVersion(content)

  const toggle = (key: (typeof VERSION_KEYS)[number], value: string | null) => {
    const query = new URLSearchParams(search)
    if (value === null || query.get(key) === value) query.delete(key)
    else query.set(key, value)
    // A new version comes with its own text: any "Tell me more" closes.
    query.delete('more')
    query.delete('step')
    router.replace(`${pathname}?${query}` as Route, { scroll: false })
  }
  const original = () => {
    const query = new URLSearchParams(search)
    for (const key of VERSION_KEYS) query.delete(key)
    router.replace(`${pathname}?${query}` as Route, { scroll: false })
  }

  return (
    <Stack gap="sm">
      <div>
        <Button
          size="compact-sm"
          radius="xl"
          color="museum.8"
          autoContrast
          variant={version ? 'filled' : 'default'}
          leftSection={<SlidersHorizontal size={14} aria-hidden />}
          aria-expanded={opened}
          aria-controls={optionsId}
          onClick={toggleOptions}
        >
          {t('Adapt the text')}
        </Button>
        <Collapse id={optionsId} expanded={opened}>
          <Group gap="xs" pt="xs" aria-label={t('Reading options')} role="group">
            <Button
              size="compact-sm"
              radius="xl"
              color="museum.8"
              autoContrast
              variant={level && level === simpler ? 'filled' : 'default'}
              leftSection={<Feather size={14} aria-hidden />}
              disabled={!simpler}
              aria-pressed={Boolean(level && level === simpler)}
              onClick={() => toggle('level', simpler)}
            >
              {t('Simpler')}
            </Button>
            <Button
              size="compact-sm"
              radius="xl"
              color="museum.8"
              autoContrast
              variant={level && level === deeper ? 'filled' : 'default'}
              leftSection={<GraduationCap size={14} aria-hidden />}
              disabled={!deeper}
              aria-pressed={Boolean(level && level === deeper)}
              onClick={() => toggle('level', deeper)}
            >
              {t('More in depth')}
            </Button>
            <Button
              size="compact-sm"
              radius="xl"
              color="museum.8"
              autoContrast
              variant={seconds ? 'filled' : 'default'}
              leftSection={<Clock size={14} aria-hidden />}
              disabled={!shorter && !seconds}
              aria-pressed={Boolean(seconds)}
              onClick={() => toggle('seconds', shorter ? String(shorter) : null)}
            >
              {t('Shorter')}
            </Button>
            <Button
              size="compact-sm"
              radius="xl"
              color="museum.8"
              autoContrast
              variant={audience === 'children' ? 'filled' : 'default'}
              leftSection={<Baby size={14} aria-hidden />}
              aria-pressed={audience === 'children'}
              onClick={() => toggle('audience', 'children')}
            >
              {t('For children')}
            </Button>
            {version && (
              <Button
                size="compact-sm"
                radius="xl"
                variant="subtle"
                color="gray"
                leftSection={<RotateCcw size={14} aria-hidden />}
                onClick={original}
              >
                {t('Original')}
              </Button>
            )}
          </Group>
        </Collapse>
      </div>
      {version ? <ExpansionText target="contents" id={content.id} request={version} /> : children}
    </Stack>
  )
}
