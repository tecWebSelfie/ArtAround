'use client'

import { useMediaQuery } from '@mantine/hooks'
import { useEffect, useState } from 'react'

/**
 * Whether this device is one a visitor walks the museum with and can scan a
 * work's QR code on: a touch-first screen (`pointer: coarse`, so a laptop
 * with a touch screen still counts as a laptop) with a camera. Elsewhere the
 * navigation offers "Pick the work in front of you" (search) in the same
 * place instead of a QR button nobody would use.
 *
 * Its own few lines rather than `useDevices` from `@yudiel/react-qr-scanner`:
 * that package imports `webrtc-adapter` and `barcode-detector` for their
 * side effects, so any import from it ships the whole scanner (~58 KB gzip,
 * measured 2026-12) into the page that `qr-scanner-module.ts` loads lazily.
 *
 * False on the server and on the first render (no QR button flashes on a
 * desktop); on a phone or a tablet it turns true a moment after mount. It
 * follows a camera plugged in or out (`devicechange`). Listing devices needs
 * no permission: without it they come back with empty labels, which is all
 * this needs.
 */
export function useCanScanQr() {
  const touch = useMediaQuery('(pointer: coarse)', false, { getInitialValueInEffect: true })
  const [camera, setCamera] = useState(false)
  useEffect(() => {
    const devices = navigator.mediaDevices
    if (!devices?.enumerateDevices) return
    let active = true
    // An event listener returns nothing: the promise is handled here.
    const check = () => {
      devices
        .enumerateDevices()
        .then((list) => {
          if (active) setCamera(list.some((device) => device.kind === 'videoinput'))
        })
        // A browser that refuses to list devices: no QR button.
        .catch(() => active && setCamera(false))
    }
    check()
    devices.addEventListener('devicechange', check)
    return () => {
      active = false
      devices.removeEventListener('devicechange', check)
    }
  }, [])
  return touch && camera
}
