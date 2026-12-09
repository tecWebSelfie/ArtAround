import { describe, expect, it } from 'vitest'
import { pictureFocus } from '@/lib/picture'

// Card crops keep a picture's focal point (set in the admin's image editor,
// or by the seed for statues): a portrait Riace Bronze in a landscape card
// shows its face, not its middle.
describe('pictureFocus', () => {
  it('positions the crop on the focal point', () => {
    expect(pictureFocus({ focalX: 50, focalY: 12 })).toBe('50% 12%')
    expect(pictureFocus({ focalX: 30, focalY: 50 })).toBe('30% 50%')
  })

  it('leaves the CSS default for a centred or missing focal point', () => {
    expect(pictureFocus({ focalX: 50, focalY: 50 })).toBeUndefined()
    expect(pictureFocus({ focalX: null, focalY: null })).toBeUndefined()
    expect(pictureFocus(null)).toBeUndefined()
  })
})
