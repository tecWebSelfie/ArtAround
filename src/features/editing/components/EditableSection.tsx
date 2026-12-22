'use client'

import { ActionIcon, Button, Group, Stack, Title, Tooltip } from '@mantine/core'
import { Pencil, X } from 'lucide-react'
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * Inline editing for simple data (metadata) on detail pages: the section
 * shows its read-only view and, for visitors allowed to edit (decided on the
 * server via `can()`), a labelled "Edit" button (pencil + word, so it reads as
 * an action rather than a decoration; `iconOnly` keeps the bare pencil) that
 * swaps the view for a form in place.
 * Complex relations (new contents, tours, staff) use dedicated pages instead.
 *
 * The form is any element rendered inside; it leaves edit mode by calling
 * `useEditableSection().close()` after a successful save.
 */
const EditableSectionContext = createContext<{
  editing: boolean
  edit: () => void
  close: () => void
}>({ editing: false, edit: () => {}, close: () => {} })

export const useEditableSection = () => useContext(EditableSectionContext)

function useEditing() {
  const [editing, setEditing] = useState(false)
  return { editing, edit: () => setEditing(true), close: () => setEditing(false) }
}

/**
 * Around a page whose "Manage" button (`ManageDocument`, in the back row)
 * opens a section further down: the two share this state. The section says so
 * with `editFromManage`.
 */
export function EditableSectionProvider({ children }: { children: ReactNode }) {
  return <EditableSectionContext value={useEditing()}>{children}</EditableSectionContext>
}

export function EditableSection({
  title,
  canEdit,
  form,
  editFromManage = false,
  iconOnly = false,
  children,
}: {
  /** Heading of the section; also names it in the Edit button's accessible name. */
  title: string
  canEdit: boolean
  /**
   * The read view opens with the page's h1 and "Manage" is the way in
   * (`EditableSectionProvider`): no header above it. The header (title and
   * Cancel) then shows only around the form.
   */
  editFromManage?: boolean
  form: ReactNode
  /**
   * A bare pencil icon (tooltip and accessible name say what it edits) instead
   * of the labelled "Edit" button: for pages where the section headers are
   * light and the page's own actions already sit near (the profile).
   */
  iconOnly?: boolean
  children: ReactNode
}) {
  const { t } = useTranslation('editing')
  const own = useEditing()
  const page = useEditableSection()
  const section = editFromManage ? page : own
  const { editing } = section

  const label = editing ? t('Cancel editing') : t('Edit {{section}}', { section: title })
  const Icon = editing ? X : Pencil
  const icon = <Icon size={iconOnly ? 16 : 14} />
  const toggle = editing ? section.close : section.edit
  // "Manage" hides while editing: the focus moves to Cancel instead of being
  // lost, and brings the form into view.
  const toggleRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (editing && editFromManage) toggleRef.current?.focus()
  }, [editing, editFromManage])

  return (
    <Stack gap="xs">
      {/* Wraps: when the title and the button don't fit one row (a 320px
          phone, longer languages), the button drops below, still at the
          trailing edge (`ml-auto`). */}
      {(editing || !editFromManage) && (
        <Group justify="space-between" wrap="wrap">
          {/* h2: a section of its page, right under the page's h1 (an h3
            here skipped a level on the profile and detail pages). */}
          <Title order={2} size="h4">
            {title}
          </Title>
          <Group gap={4} wrap="nowrap" className="ml-auto shrink-0">
            {canEdit &&
              (iconOnly ? (
                <Tooltip label={label}>
                  <ActionIcon
                    variant="subtle"
                    aria-label={label}
                    aria-pressed={editing}
                    onClick={toggle}
                  >
                    {icon}
                  </ActionIcon>
                </Tooltip>
              ) : (
                // The visible word stays short ("Edit" / "Cancel"); the accessible
                // name adds the section, and still starts with the visible word.
                <Button
                  size="xs"
                  variant="light"
                  color={editing ? 'gray' : undefined}
                  // Icon after the word, like every owner action in this row.
                  rightSection={icon}
                  aria-label={label}
                  aria-pressed={editing}
                  onClick={toggle}
                  ref={toggleRef}
                >
                  {editing ? t('Cancel') : t('Edit')}
                </Button>
              ))}
          </Group>
        </Group>
      )}
      <EditableSectionContext value={section}>{editing ? form : children}</EditableSectionContext>
    </Stack>
  )
}
