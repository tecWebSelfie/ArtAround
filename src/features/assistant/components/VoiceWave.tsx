'use client'

import { useEffect, useRef, type RefObject } from 'react'

/** Bar geometry in CSS pixels, and how often a new bar enters (ms). */
const BAR = { width: 3, gap: 3, every: 60, minHeight: 3 }

/**
 * A voice recorder's live waveform: rounded bars that enter on the right and
 * scroll left, each as tall as the voice was loud when it entered, so speech
 * draws its own rhythm and silence a flat line. It shows that the assistant
 * hears the visitor (the microphone's level) and that it is talking (its own
 * voice's level), inside the voice strip instead of rings around a button.
 *
 * Canvas 2D, drawn from `level` (0–1, a ref the microphone or the speech
 * player writes every frame) in `requestAnimationFrame`, never through React
 * state; sized to its box with a ResizeObserver at the screen's pixel
 * density (capped at 2), in the element's `color` (`currentColor`), so the
 * caller picks it with a text color class. Paused while `active` is false
 * or the tab is hidden. Decorative: `aria-hidden`; the strip announces the
 * state in words. Under reduced motion it holds still as a flat line and the
 * strip's words carry the state.
 */
export function VoiceWave({
  level,
  active,
  className = '',
}: {
  level?: RefObject<number>
  active: boolean
  className?: string
}) {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const element = canvas.current
    const context = element?.getContext('2d')
    if (!element || !context) return
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let width = 0
    let height = 0
    let bars: number[] = []
    const resize = () => {
      const ratio = Math.min(2, window.devicePixelRatio || 1)
      width = element.clientWidth
      height = element.clientHeight
      element.width = Math.round(width * ratio)
      element.height = Math.round(height * ratio)
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      const count = Math.max(1, Math.floor((width + BAR.gap) / (BAR.width + BAR.gap)))
      // Keep the newest bars when the strip is resized.
      bars = [...Array.from({ length: count }, () => 0), ...bars].slice(-count)
    }
    const draw = () => {
      context.clearRect(0, 0, width, height)
      context.fillStyle = getComputedStyle(element).color
      const step = BAR.width + BAR.gap
      // Right-aligned: the newest bar at the right edge.
      const offset = width - bars.length * step + BAR.gap
      bars.forEach((value, index) => {
        const barHeight = Math.max(BAR.minHeight, value * height)
        context.beginPath()
        context.roundRect(
          offset + index * step,
          (height - barHeight) / 2,
          BAR.width,
          barHeight,
          BAR.width / 2,
        )
        context.fill()
      })
    }
    const observer = new ResizeObserver(() => {
      resize()
      draw()
    })
    observer.observe(element)
    resize()
    draw()
    if (!active || still) return () => observer.disconnect()

    let frame = 0
    let last = 0
    const tick = (time: number) => {
      frame = requestAnimationFrame(tick)
      if (document.hidden || time - last < BAR.every) return
      last = time
      bars.push(Math.min(1, Math.max(0, level?.current ?? 0)))
      bars.shift()
      draw()
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [active, level])

  return <canvas ref={canvas} aria-hidden className={`block h-7 w-full ${className}`} />
}
