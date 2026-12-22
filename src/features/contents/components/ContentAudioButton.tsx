'use client'

import { Audio } from '@gfazioli/mantine-audio'
import { ActionIcon, Button, Text, useMantineTheme } from '@mantine/core'
import { RotateCcw, Volume2, X } from 'lucide-react'
import { useParams } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { contentAudioUrl, useContentAudio } from '../hooks/use-content-audio'

/**
 * "Listen" on the content page and in the quiz drawer: plays the text in the
 * page's language (`useContentAudio`). Inside the map's modals the voice bar
 * (`ModalVoiceBar`) does this job instead.
 *
 * Once the audio is ready the button gives way to the audio-guide bar
 * (`@gfazioli/mantine-audio`): back 10 seconds, play/pause, a draggable
 * timeline with the times, and close. So a visitor who missed a sentence can
 * go back and hear it again.
 *
 * Rendered only next to a readable body: a locked paid content has no audio
 * either (the route refuses it too).
 */
export function ContentAudioButton({ contentId }: { contentId: string }) {
  // Storybook and tests may render it outside a `[lng]` route.
  const lng = useParams<{ lng?: string }>()?.lng ?? 'en'
  const url = contentAudioUrl(contentId, lng)
  return <AudioControl key={url} url={url} />
}

function AudioControl({ url }: { url: string }) {
  const { t } = useTranslation('tour-navigation')
  // The player defaults to blue: follow the theme's primary (the museum's, in museum mode).
  const { primaryColor } = useMantineTheme()
  const { state, track, playing, prepare, playNext, onPlayChange, close } = useContentAudio(url)

  if (state === 'open' && track) {
    return (
      <Audio
        // A new track is a new `<audio>` element, started on mount when `playing`.
        key={track.src}
        src={track.src}
        playing={playing}
        onPlayChange={onPlayChange}
        onEnded={() => void playNext()}
        // No waveform or spectrum: skips decoding the file a second time.
        disableWebAudio
        variant="bordered"
        color={primaryColor}
        size="lg"
        radius="lg"
        w="100%"
        role="group"
        aria-label={t('Audio guide')}
      >
        {track.part ? (
          <Text size="xs" c="dimmed">
            {t('Tell me more: part {{index}} of {{total}}', track.part)}
          </Text>
        ) : null}
        {/* Timeline on its own row: a phone-wide bar keeps it long enough to drag. */}
        <Audio.Timeline sliderProps={{ thumbLabel: t('Position in the audio') }} />
        <Audio.Controls>
          <Audio.SkipButton
            seconds={-10}
            label={t('Back 10 seconds')}
            icon={<RotateCcw size={20} aria-hidden />}
          />
          <Audio.PlayButton playLabel={t('Play')} pauseLabel={t('Pause')} />
          <Audio.TimeDisplay
            format="current/duration"
            ff="text"
            className="flex-1 tabular-nums"
            ta="start"
          />
          <ActionIcon
            variant="subtle"
            color="gray"
            radius="xl"
            size="xl"
            aria-label={t('Close the player')}
            onClick={close}
          >
            <X size={20} aria-hidden />
          </ActionIcon>
        </Audio.Controls>
      </Audio>
    )
  }

  const label = {
    preparing: t('Preparing the audio'),
    unavailable: t('Audio not available'),
    idle: t('Listen'),
    open: t('Listen'),
  }[state]

  return (
    <Button
      size="compact-sm"
      radius="xl"
      variant="light"
      leftSection={<Volume2 size={14} aria-hidden />}
      loading={state === 'preparing'}
      disabled={state === 'unavailable'}
      onClick={() => void prepare()}
    >
      {label}
    </Button>
  )
}
