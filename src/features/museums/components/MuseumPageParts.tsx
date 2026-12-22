/**
 * Split out of `MuseumPage.tsx`: its Info tab (editable metadata, appearance,
 * opening hours).
 */

import { EditableSection } from '@/features/editing/components/EditableSection'
import { MuseumAppearanceForm } from '@/features/museums/components/MuseumAppearanceForm'
import { MuseumMetadataForm } from '@/features/museums/components/MuseumMetadataForm'
import { getT } from '@/i18n.server'
import { lexicalToHTML } from '@/lib/richtext'
import type { Museum } from '@/payload-types'
import { Box, ColorSwatch, Group, Text } from '@mantine/core'

import { MuseumInfo as MuseumInfoView } from './MuseumInfo'
import type { MuseumEditing } from './MuseumPage'

/**
 * The Info tab: the read view (`MuseumInfo.tsx`: description, then the
 * visit's practical facts grouped by what the visitor is doing) under the
 * pencil that swaps it for the metadata form; then, for the director only,
 * the museum's color.
 */
export async function MuseumInfo({ museum, editing }: { museum: Museum; editing?: MuseumEditing }) {
  const { t: te } = await getT('editing')
  const descriptionHTML = lexicalToHTML(museum.description) || null
  return (
    // The pencil stays at the trailing edge of the section it edits; the
    // read view sets its own measures.
    <>
      <EditableSection
        title={te('About this museum')}
        canEdit={Boolean(editing?.canEditDetails)}
        form={
          editing && (
            <MuseumMetadataForm
              museum={editing.source}
              descriptionHTML={editing.source.descriptionHTML}
            />
          )
        }
      >
        <MuseumInfoView museum={museum} descriptionHTML={descriptionHTML} />
      </EditableSection>
      {/* The museum's color: only for the people who can change it
          (director); visitors just see the app wearing it. */}
      {editing?.canEditDetails && (
        <Box mt="xl">
          <EditableSection
            title={te('Museum color')}
            canEdit
            form={<MuseumAppearanceForm museum={editing.source} />}
          >
            <Group gap="xs">
              {museum.brandColor && <ColorSwatch color={museum.brandColor} size={20} aria-hidden />}
              <Text size="sm">{museum.brandColor ? museum.brandColor : te('Default blue')}</Text>
            </Group>
          </EditableSection>
        </Box>
      )}
    </>
  )
}
