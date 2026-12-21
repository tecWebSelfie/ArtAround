'use client'

/**
 * Client wrapper around MantineProvider, mounted once by the frontend layout
 * (`src/app/[lng]/(frontend)/layout.tsx`). Exists because the CSS variables
 * resolver is a function that a server layout cannot pass to a client component;
 * it also sets app-wide Modal/Drawer/Textarea defaults.
 */

import { cssVariablesResolver } from '@/theme'
import {
  Drawer,
  MantineProvider,
  Modal,
  Notification,
  SegmentedControl,
  Textarea,
  type MantineProviderProps,
  type MantineThemeOverride,
} from '@mantine/core'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * The app's MantineProvider with its CSS variables resolver (readable
 * `dimmed`, see `src/theme.ts`). A client component because the resolver is a
 * function, which a server layout can't pass across to a client component;
 * the theme itself is plain data and still comes from the server
 * (`museumTheme`, so museum mode paints its colors on the first render).
 *
 * It also names every modal's, drawer's and notification's close button ("Close", in the
 * visitor's language): Mantine's is an icon-only button, which screen readers
 * announced as an unnamed button wherever a dialog forgot to pass a label.
 * A dialog's own `closeButtonProps` still wins.
 *
 * Text areas keep a fixed height and scroll inside: one that grows while the
 * visitor types pushes the rest of the form (and its save button) down. No
 * `autosize` in the app; a field sets its own `rows` when four lines don't
 * suit its text. Segmented controls' labels wrap, so none is wider than the
 * screen. Set here, not in `src/theme.ts`: `Component.extend` is not
 * available in server components, which import that file.
 */
export function AppMantineProvider({
  theme,
  ...props
}: Omit<MantineProviderProps, 'cssVariablesResolver'>) {
  const { t } = useTranslation('common')
  const close = t('Close')
  const withDialogLabels = useMemo<MantineThemeOverride>(() => {
    const closeButtonProps = { 'aria-label': close }
    return {
      ...theme,
      components: {
        ...theme?.components,
        Modal: Modal.extend({ defaultProps: { closeButtonProps } }),
        Drawer: Drawer.extend({ defaultProps: { closeButtonProps } }),
        // The same unnamed icon button closes every `notifications.show`.
        Notification: Notification.extend({ defaultProps: { closeButtonProps } }),
        Textarea: Textarea.extend({ defaultProps: { rows: 4 } }),
        // A segment's label wraps instead of widening the control: with
        // Mantine's `nowrap` a longer language pushed a 320px phone's page
        // sideways (Greek content choice, Maltese visit durations).
        SegmentedControl: SegmentedControl.extend({
          classNames: { root: 'max-w-full', label: 'whitespace-normal' },
        }),
      },
    }
  }, [theme, close])

  return (
    <MantineProvider
      // Light or dark as the visitor's system says (DESIGN.md → Color
      // scheme); must match `MantineColorSchemeScript`'s default.
      defaultColorScheme="auto"
      {...props}
      theme={withDialogLabels}
      cssVariablesResolver={cssVariablesResolver}
    />
  )
}
