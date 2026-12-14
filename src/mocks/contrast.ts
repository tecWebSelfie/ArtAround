/**
 * Story helper: the WCAG contrast ratio of an element's text against the
 * first opaque background behind it, read from computed styles. Lets a story
 * check that a colored label stays readable in the scheme it renders in.
 */

/** Channels 0–1 and alpha of a computed `rgb()`/`rgba()` or `color(srgb …)` color. */
function channels(color: string) {
  // `color-mix()` computes to `color(srgb r g b / a)`, channels already 0–1.
  const scale = color.startsWith('color(') ? 1 : 255
  const [r = 0, g = 0, b = 0, a = 1] = (color.match(/[\d.]+/g) ?? []).map(Number)
  return { rgb: [r / scale, g / scale, b / scale], alpha: a }
}

function luminance(color: string) {
  const [r, g, b] = channels(color).rgb.map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  )
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

/** The first ancestor (or the element) painted with an opaque background. */
function backgroundOf(element: Element) {
  for (let node: Element | null = element; node; node = node.parentElement) {
    const background = getComputedStyle(node).backgroundColor
    if (channels(background).alpha === 1 && !background.endsWith(', 0)')) return background
  }
  return getComputedStyle(document.body).backgroundColor
}

export function contrastRatio(element: Element) {
  const text = luminance(getComputedStyle(element).color)
  const background = luminance(backgroundOf(element))
  return (Math.max(text, background) + 0.05) / (Math.min(text, background) + 0.05)
}
