# React audio-reactive voice visualizers for the voice assistant UI

Research date: 2026-12-09. Registry facts (version, license, last publish, peer deps, unpacked size) come from `npm view` run that day. The GitHub API and bundlephobia were not reachable from this session, and ui.elevenlabs.io returned HTTP 429. Star counts and min+gzip sizes are therefore missing (see Gaps). The ElevenLabs component source was read from GitHub raw files instead.

Correction to the brief: the repo already uses `@mantine/core` 9.6.3 (not 8), `three` 0.187.0, `@react-three/fiber` ^9.8.2, `react` 19.2.6, `next` 16.4.6 and `motion` ^14.9.1. `@livekit/components-react` is already a dependency (2.9.24 installed). LiveKit **Agents UI** bar and aura visualizers are already copied into `src/components/agents-ui/` but nothing outside that folder uses them yet (`/home/user/ArtAround/package.json`, `/home/user/ArtAround/src/components/agents-ui/`).

## Q1. Candidates compared: which ones fit (license, size, React 19, maintenance, input, rendering, a11y, SSR, mic + TTS)

### Takeaway

The best fit is LiveKit Agents UI. It is Apache-2.0, already in the repo and actively released. Its components take LiveKit tracks or plain `volume`/`volumeBands` numbers, offer bar, grid, radial, wave and aura (shader) styles, and the current registry version adds a `motion` (reduced-motion) prop. The ElevenLabs UI Orb, BarVisualizer and LiveWaveform (MIT, shadcn copy-in) are the closest "Siri-like orb" and "recorder waveform" looks. LiveWaveform opens its own microphone, though, and the Orb runs its own WebGL R3F canvas. Several of the npm packages on the list are stale or abandoned (react-audio-visualize, react-audio-voice-recorder, siriwave, react-shaders, shadertoy-react). audiomotion-analyzer is AGPL, which rules it out for a closed app.

### Cited Findings

**Comparison table.** Size is npm _unpacked_ size, not min+gzip. "Copy-in" means shadcn-registry source copied into the repo, so it adds no npm package.

| Candidate                                                                                 | License                    | Latest / last publish                               | React 19                      | Input model                                                                                                                             | Rendering                                                                    | Mic + TTS?                                                            | Status                           |
| ----------------------------------------------------------------------------------------- | -------------------------- | --------------------------------------------------- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------- | -------------------------------- |
| LiveKit Agents UI `AgentAudioVisualizerBar/Grid/Radial/Wave/Aura` (shadcn `@agents-ui/*`) | Apache-2.0 (components-js) | registry; components-react 2.9.26 on 2026-12-04     | peer `react >=18`             | `audioTrack` (Local/RemoteAudioTrack or TrackReference), or raw `volume` (aura/wave) / `volumeBands` number[] (bar), plus `state`       | Bar: DOM divs. Wave/Aura: WebGL fragment shader via bundled `ReactShaderToy` | Yes: mic as LocalAudioTrack, TTS via the `volume`/`volumeBands` props | Active                           |
| `@livekit/components-react` `BarVisualizer` (legacy)                                      | Apache-2.0                 | 2.9.26, 2026-12-04                                  | peer `react >=18`             | `trackRef`, `state`, `barCount`, `options`                                                                                              | DOM                                                                          | LiveKit tracks only                                                   | Active (superseded by Agents UI) |
| ElevenLabs UI `Orb`                                                                       | MIT                        | copy-in (repo `elevenlabs/ui`)                      | uses R3F/drei                 | `agentState`, `volumeMode: auto/manual`, `manualInput/manualOutput`, `inputVolumeRef/outputVolumeRef`, `getInputVolume/getOutputVolume` | three.js `ShaderMaterial` in its own R3F `<Canvas>` (WebGL)                  | Yes (separate input and output volume channels)                       | Active                           |
| ElevenLabs UI `BarVisualizer`                                                             | MIT                        | copy-in                                             | `"use client"`                | `mediaStream: MediaStream`, `state`, `barCount`, `demo`                                                                                 | DOM bars                                                                     | Yes, given a MediaStream for each source                              | Active                           |
| ElevenLabs UI `LiveWaveform`                                                              | MIT                        | copy-in                                             | `"use client"`                | calls `getUserMedia` itself (`active`, `processing`, `onStreamReady`). No external stream prop                                          | Canvas 2D, scrolling or static bars                                          | Mic only                                                              | Active                           |
| Vercel AI Elements `Persona`                                                              | not stated on page         | copy-in (`npx ai-elements@latest add persona`)      | yes                           | `state` only (idle/listening/thinking/speaking/asleep). **Not audio-reactive**                                                          | Rive WebGL2                                                                  | State only                                                            | Active                           |
| `react-voice-visualizer`                                                                  | MIT                        | 2.1.0, 2026-03-20                                   | peer `^18.2.0 \|\| ^19.0.0`   | own recorder via the `useVoiceVisualizer()` hook (MediaRecorder)                                                                        | Canvas                                                                       | Mic recording plus playback of the recorded blob                      | Maintained, slow                 |
| `react-audio-visualize` (`LiveAudioVisualizer`)                                           | MIT                        | 1.2.0, 2024-09-07                                   | peer `react >=16.2`           | `MediaRecorder`                                                                                                                         | Canvas                                                                       | Mic                                                                   | Stale (>2 y)                     |
| `react-audio-voice-recorder`                                                              | MIT                        | 2.2.0, 2023-09-19                                   | peer `>=16.2`                 | own recorder                                                                                                                            | Canvas (uses react-audio-visualize)                                          | Mic                                                                   | **Abandoned**                    |
| `wavesurfer.js` + Record plugin, `@wavesurfer/react`                                      | BSD-3-Clause               | 8.1.2, 2026-12-09; react wrapper 1.0.14, 2026-10-30 | wrapper peer `^18.2 \|\| ^19` | Record plugin opens the mic (`startRecording(constraints)`); `scrollingWaveform`/`continuousWaveform`                                   | Canvas                                                                       | Mic live; TTS as file playback (not a live analyser look)             | Active (v8 core rewrite)         |
| `siriwave` / `react-siriwave`                                                             | MIT                        | 2.4.0, 2023-10-19 / 3.1.0, 2023-03-26               | wrapper peer `>=16`           | `setAmplitude()`/`amplitude` number                                                                                                     | Canvas 2D (`ios`, `ios9` styles)                                             | Yes (you feed the amplitude)                                          | **Unmaintained** since 2023      |
| `audiomotion-analyzer`                                                                    | **AGPL-3.0-or-later**      | 4.5.4, 2026-07-19                                   | n/a (vanilla)                 | AudioNode / media element                                                                                                               | Canvas                                                                       | Yes                                                                   | Active, license blocker          |
| `react-shaders`                                                                           | MIT                        | 0.0.4, 2023-08-13                                   | peer `^18.2.0` only           | uniforms                                                                                                                                | WebGL                                                                        | n/a                                                                   | **Abandoned**                    |
| `shadertoy-react`                                                                         | MIT                        | 1.1.2, 2022-05-17                                   | peer `^17.0.2` only           | uniforms                                                                                                                                | WebGL                                                                        | n/a                                                                   | **Abandoned**                    |

Unpacked sizes from npm: components-react 3.0 MB, components-core 0.78 MB, livekit-client 17.4 MB (tree-shaken in the bundle), react-voice-visualizer 124 KB, react-audio-visualize 56 KB, react-audio-voice-recorder 103 KB, wavesurfer.js 1.7 MB (all plugins plus types), @wavesurfer/react 14 KB, siriwave 90 KB, react-siriwave 13 KB, audiomotion-analyzer 301 KB, react-shaders 104 KB, shadertoy-react 333 KB. Source sizes of the copy-in components: ElevenLabs `orb.tsx` 15.5 KB, `bar-visualizer.tsx` 14.8 KB, `live-waveform.tsx` 17.3 KB. Local Agents UI copies: aura 12 KB plus the `react-shader-toy.tsx` dependency at 34 KB, and bar 6.8 KB.

**Sources by row:**

- LiveKit Agents UI is built on shadcn/ui and AI Elements. It lists the audio visualizers Bar, Grid, Radial, Wave and Aura, plus a `ReactShaderToy` misc component. The source lives in `livekit/components-js/packages/shadcn`, and the Aura was designed with Unicorn Studio. — [Agents UI reference](https://docs.livekit.io/reference/components/agents-ui.md)
- Installation goes through `npx shadcn@latest registry add @agents-ui`, then `npx shadcn@latest add @agents-ui/{component}`, and the code lands in `components/agents-ui`. — [Agents UI overview](https://docs.livekit.io/frontends/agents-ui.md)
- `AgentAudioVisualizerBar` props: `size` (icon/sm/md/lg/xl), `state`, `color` (`#${string}`), `barCount`, `audioTrack`, `volumeBands?: number[]`, `motion?: AgentMotionPreference` (default `auto`) and `className`. — [Bar docs](https://docs.livekit.io/reference/components/agents-ui/component/agent-audio-visualizer-bar.md)
- `AgentAudioVisualizerAura` is "a shader based audio visualization of a pulsing energy field". Props: `color` (default `#1FD5F9`), `colorShift`, `themeMode`, `audioTrack`, `volume?: number`, `motion` (default `auto`). It supports light and dark mode. — [Aura docs](https://docs.livekit.io/reference/components/agents-ui/component/agent-audio-visualizer-aura.md)
- `AgentAudioVisualizerWave` is "a shader based audio visualization of a sine wave". Props: `color`, `colorShift`, `lineWidth`, `blur`, `audioTrack`, `volume`, `motion`. — [Wave docs](https://docs.livekit.io/reference/components/agents-ui/component/agent-audio-visualizer-wave.md)
- `@livekit/components-react` 2.9.26 (Apache-2.0, published 2026-12-04) has peers `react >=18`, `livekit-client ^2.20.1` and `tslib`. — [npm](https://www.npmjs.com/package/@livekit/components-react)
- In the installed 2.9.24, `useTrackVolume(track, AudioAnalyserOptions): number`, `useMultibandTrackVolume(track, {bands, loPass, hiPass, updateInterval, analyserOptions}): number[]` and `useAudioWaveform(track, {barCount, volMultiplier, updateInterval})` all accept only `LocalAudioTrack | RemoteAudioTrack | TrackReference`, never a raw MediaStream. — local type file `node_modules/@livekit/components-react/dist/hooks/useTrackVolume.d.ts`
- The legacy `BarVisualizer` props are `state`, `barCount` and `options`. — local `node_modules/@livekit/components-react/dist/components/participant/BarVisualizer.d.ts`
- The ElevenLabs UI repo is MIT ("Copyright (c) 2025 Eleven Labs Inc."). — [LICENSE.md](https://raw.githubusercontent.com/elevenlabs/ui/main/LICENSE.md)
- ElevenLabs `Orb`:
  - It imports `Canvas`, `useFrame`, `useThree` from `@react-three/fiber`, `useTexture` from `@react-three/drei`, and `three`.
  - It renders a `THREE.ShaderMaterial` on a circle mesh.
  - Props: `colors: [string,string]` (default `["#CADCFC","#A0B9D1"]`), `colorsRef`, `seed`, `agentState`, `volumeMode: "auto"|"manual"`, `manualInput/manualOutput`, `inputVolumeRef/outputVolumeRef`, `getInputVolume/getOutputVolume`.
  - At runtime it loads a perlin-noise texture from `https://storage.googleapis.com/eleven-public-cdn/images/perlin-noise.png`.
  - Source: [orb.tsx](https://raw.githubusercontent.com/elevenlabs/ui/main/apps/www/registry/elevenlabs-ui/ui/orb.tsx)
- ElevenLabs `BarVisualizer`:
  - Its props are `state`, `barCount`, `mediaStream?: MediaStream | null`, `minHeight`, `maxHeight`, `demo` and `centerAlign`.
  - Internally it builds `createMediaStreamSource` → `AnalyserNode` and reads `getByteFrequencyData` / `getFloatFrequencyData` in a `requestAnimationFrame` loop.
  - It "only update[s] state if volume changed significantly".
  - Source: [bar-visualizer.tsx](https://raw.githubusercontent.com/elevenlabs/ui/main/apps/www/registry/elevenlabs-ui/ui/bar-visualizer.tsx)
- ElevenLabs `LiveWaveform`:
  - Props: `active`, `processing`, `barColor`, `sensitivity` (1), `smoothingTimeConstant` (0.8), `fftSize` (256), `historySize` (60), `updateRate` (30), `mode: "scrolling"|"static"`, `onStreamReady(stream)`.
  - It calls `navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,...}})` itself.
  - It draws on a DPR-scaled 2D canvas and sets an `aria-label`.
  - Source: [live-waveform.tsx](https://raw.githubusercontent.com/elevenlabs/ui/main/apps/www/registry/elevenlabs-ui/ui/live-waveform.tsx)
- AI Elements `Persona`:
  - "Built with Rive WebGL2".
  - It defers WebGL2 init by one frame to avoid exhausting contexts under Strict Mode.
  - States: idle, listening, thinking, speaking, asleep. Variants: obsidian, mana, opal, halo, glint, command.
  - It has no volume/audio prop and is driven by `state` only.
  - Source: [AI Elements Persona](https://elements.ai-sdk.dev/components/persona)
  - The Persona shipped with the "AI voice elements" (Speech Input, Transcription). — [Vercel changelog](https://vercel.com/changelog/ai-voice-elements)
  - shadcn.io offers a CSS-only Persona with the same states, with no Rive runtime and no `.riv` files. — [shadcn.io Persona](https://www.shadcn.io/ai/persona)
- `react-voice-visualizer` 2.1.0 (MIT, 2026-03-20) has peers `react ^18.2.0 || ^19.0.0`. — [npm](https://www.npmjs.com/package/react-voice-visualizer)
  - Its API is the `useVoiceVisualizer()` hook (owns a `MediaRecorder`, returns `recordedBlob`, `clearCanvas`, …) plus `<VoiceVisualizer controls>`. It has canvas props such as `height`, `width`, `backgroundColor`, `mainBarColor` and `speed` (1–6). — [README](https://raw.githubusercontent.com/YZarytskyi/react-voice-visualizer/main/README.md)
- `react-audio-visualize` 1.2.0 was last published 2024-09-07. — [npm](https://www.npmjs.com/package/react-audio-visualize)
- `react-audio-voice-recorder` 2.2.0 was last published 2023-09-19. — [npm](https://www.npmjs.com/package/react-audio-voice-recorder)
- `wavesurfer.js` 8.1.2 (BSD-3-Clause) was published 2026-12-09, with 8.0.x in Oct–Nov 2026. `@wavesurfer/react` 1.0.14 has peers `react ^18.2.0 || ^19.0.0` and `wavesurfer.js >=7.7.14`. — [npm wavesurfer.js](https://www.npmjs.com/package/wavesurfer.js), [npm @wavesurfer/react](https://www.npmjs.com/package/@wavesurfer/react)
- The v8 release rebuilt the core and plugins on a single ownership model for teardown. The public API, events and plugin constructors are unchanged. — [v8.0.0 release notes](https://newreleases.io/project/github/katspaugh/wavesurfer.js/release/8.0.0)
- wavesurfer Record plugin:
  - Options: `scrollingWaveform`, `scrollingWaveformWindow` (5 s), `continuousWaveform`, `continuousWaveformDuration`, `renderRecordedAudio`, `mimeType`, `audioBitsPerSecond`, `mediaRecorderTimeslice`.
  - Methods: `startRecording(constraints)`, `stopRecording`, `pause/resumeRecording`, `stopMic`.
  - The docs warn to enable exactly one waveform mode, otherwise it flickers.
  - In React, recording stops after about 1 s if the instance is re-created on re-render, so create it once in a ref or effect.
  - Source: [Record plugin docs](https://wavesurfer.xyz/docs/plugins/record/)
- `siriwave`:
  - Pure JS Canvas API. Styles `ios` and `ios9` (README also shows iOS13).
  - Options: `container`, `style`, `speed`, `amplitude`, `frequency`, `color` (ios only), `cover`, `autostart`, `pixelDepth`, `lerpSpeed`, `curveDefinition`, `globalCompositeOperation`.
  - Sources: [README](https://raw.githubusercontent.com/kopiro/siriwave/master/README.md), [npm](https://www.npmjs.com/package/siriwave) (2.4.0, last publish 2023-10-19)
- `audiomotion-analyzer` 4.5.4 is licensed AGPL-3.0-or-later (2026-07-19). — [npm](https://www.npmjs.com/package/audiomotion-analyzer)
- `react-shaders` 0.0.4 (2023-08-13, peer React 18 only). `shadertoy-react` 1.1.2 (2022-05-17, peer React 17 only). — [npm react-shaders](https://www.npmjs.com/package/react-shaders), [npm shadertoy-react](https://www.npmjs.com/package/shadertoy-react)

**What is already in this repo:**

- `src/components/agents-ui/` contains `agent-audio-visualizer-bar.tsx` and `agent-audio-visualizer-aura.tsx`, plus `react-shader-toy.tsx`, which calls `canvas.getContext('webgl')`, and hooks in `src/hooks/agents-ui/`.
- The bar uses `useMultibandTrackVolume`, and the aura hook uses `useTrackVolume` plus `motion/react` `animate`.
- These local copies have no `motion` / reduced-motion prop, unlike the current docs. They are an older registry snapshot.
- Source: local files `/home/user/ArtAround/src/components/agents-ui/*`, `/home/user/ArtAround/src/hooks/agents-ui/*`

### Inferences

- **Recommended pick:**
  - For a "Siri-like" presence, use the Agents UI **Aura** or **Wave**. For a recorder-style look, use the Agents UI **Bar** (or Grid/Radial).
  - Both are already vendored, and both accept a plain `volume` or `volumeBands`. So the existing `useSpeech()` level (TTS) and a mic analyser can drive them with no LiveKit room.
  - Re-run `shadcn add @agents-ui/...` (or hand-merge) to pick up the newer `motion` prop.
- **ElevenLabs Orb vs the 3D scene:**
  - The Orb mounts its own `<Canvas>` with a GLSL `ShaderMaterial`, so it gets a WebGL renderer and a second GPU context next to the WebGPU museum scene. It cannot drop into the existing WebGPU R3F scene without porting the shader to TSL/node materials.
  - Its runtime texture fetch from the ElevenLabs CDN is a third-party request and a CSP consideration; vendor the PNG instead.
- ElevenLabs **LiveWaveform** opens its own `getUserMedia` stream. If speech recognition also holds the mic, you get two captures, so you would modify it to accept an external `MediaStream`/`AnalyserNode`. ElevenLabs **BarVisualizer** already takes a `mediaStream` and fits better.
- **AI Elements Persona** is not audio-reactive and adds a Rive runtime plus `.riv` assets. It is only useful as a state indicator.
- **wavesurfer.js** is aimed at recording and editing audio files. It is heavy and opinionated (owns the MediaRecorder) for a "listening" indicator. Use it only if you want a recorded-clip waveform UI.
- **siriwave** gives the most authentic Siri look at a tiny size and accepts a raw amplitude. It is unmaintained since 2023, but it has no dependencies and is small enough to vendor if needed.

### Gaps

- No GitHub star counts or last-commit dates (the GitHub API was disabled in this session). Maintenance status above is inferred from npm publish dates.
- No bundlephobia/pkg-size min+gzip numbers (not fetched). Sizes above are npm unpacked sizes or source sizes.
- ui.elevenlabs.io docs pages returned HTTP 429, so the ElevenLabs `Waveform` (static) and `Matrix` components were not checked. Only the orb, bar-visualizer and live-waveform sources were read.
- I did not check the Grid and Radial Agents UI docs pages individually, or the exact `AgentMotionPreference` values and behavior.
- Magic UI, Aceternity UI and React Bits were not verified. I found no confirmed audio-reactive voice component in them during this session.
- I did not verify the license or `.riv` asset hosting for AI Elements Persona.
- No search covered R3F audio-reactive noise-displacement blob examples (a common Codrops/drei pattern). It would be a custom build, not a package.

## Q2. Is `@livekit/components-react` / Agents UI a reasonable addition, and can it show both mic and TTS?

### Takeaway

Yes. It costs nothing extra because it is already installed and used by the group tours. The visualizer hooks need a LiveKit track object, but the Agents UI components also take raw `volume`/`volumeBands`. The assistant (which plays TTS through an `HTMLAudioElement` and Web Audio, not a LiveKit room) can therefore feed them its own analyser values.

### Cited Findings

- `@livekit/components-react` is already used by the group-tour code: `GroupConnection.tsx`, `GroupRoom.tsx`, `GroupMembers.tsx`, `GroupRoomPage.tsx`, and others. A comment in `GroupConnection.tsx` notes that livekit-client and components-react are downloaded only by a lazy group route. — local `/home/user/ArtAround/src/components/group/GroupConnection.tsx`
- The Agents UI Bar accepts `volumeBands?: number[]` (length should match `barCount`), and Aura/Wave accept `volume?: number` as alternatives to `audioTrack`. — [Bar](https://docs.livekit.io/reference/components/agents-ui/component/agent-audio-visualizer-bar.md), [Aura](https://docs.livekit.io/reference/components/agents-ui/component/agent-audio-visualizer-aura.md), [Wave](https://docs.livekit.io/reference/components/agents-ui/component/agent-audio-visualizer-wave.md); local `agent-audio-visualizer-bar.tsx` lines 120–186
- The track-based hooks (`useTrackVolume`, `useMultibandTrackVolume`, `useAudioWaveform`) accept only LiveKit `LocalAudioTrack | RemoteAudioTrack | TrackReference`. — local `node_modules/@livekit/components-react/dist/hooks/useTrackVolume.d.ts`
- The existing TTS path in `useSpeech()` works like this:
  - It creates `new Audio(blobUrl)` and a shared `AudioContext`, then `createMediaElementSource(player) → AnalyserNode (fftSize 512) → destination`.
  - It computes a 0–1 level from `getByteTimeDomainData` every rAF and stores it in a ref (no React re-render).
  - Source: local `/home/user/ArtAround/src/components/assistant/use-speech.ts`

### Inferences

- **TTS:** feed `level.current` into Aura/Wave `volume`. For bars, add `getByteFrequencyData` on the same analyser and bucket it into N bands for `volumeBands`.
- **Mic:** either wrap the mic `MediaStreamTrack` in a livekit-client `LocalAudioTrack` to reuse `useMultibandTrackVolume`, or (simpler) use a second analyser via `createMediaStreamSource(micStream)`.
- **Re-renders:** passing `volume` as a prop re-renders every frame. The Aura hook already animates through `motion` values, but check that the parent does not re-render the navigation page at 60 Hz. Keep the analyser value in a ref and update a small leaf component.
- **Bundle:** keep the visualizer behind `next/dynamic({ ssr: false })` or a client-only leaf, so `livekit-client` is not pulled into routes that only need the assistant. Only the type imports and the hooks come from `@livekit/components-react`, and type imports are erased.

### Gaps

- I did not measure the incremental client bundle when Agents UI Bar/Aura are imported on the navigation route. It depends on whether `livekit-client` tree-shakes away when only `useMultibandTrackVolume` is used.

## Q3. Building a minimal custom visualizer (AnalyserNode → canvas, 60 fps, reduced motion, mobile)

### Takeaway

A custom visualizer fits in about 60 lines, with no new dependency and fully themeable through CSS variables. It can reuse the app's single `AudioContext`:

1. Connect one `AnalyserNode` for TTS (already exists) and one for the mic.
2. Each `requestAnimationFrame`, read `getByteFrequencyData` (bars) or `getFloatTimeDomainData` (smooth wave) into a preallocated typed array.
3. Draw to a DPR-scaled 2D canvas sized by `ResizeObserver`.
4. When `prefers-reduced-motion: reduce` is set, swap to a static or slow level indicator.

### Cited Findings

- **AnalyserNode basics:**
  - `AnalyserNode` exposes `fftSize` (power of two, 32–32768, default 2048), `frequencyBinCount` (= fftSize/2), `minDecibels`/`maxDecibels`, and `smoothingTimeConstant` (0–1, default 0.8; averages with the previous frame).
  - The data methods are `getByteFrequencyData`, `getFloatFrequencyData`, `getByteTimeDomainData` and `getFloatTimeDomainData`.
  - Sources: [MDN AnalyserNode](https://developer.mozilla.org/en-US/docs/Web/API/AnalyserNode), [MDN smoothingTimeConstant](https://developer.mozilla.org/en-US/docs/Web/API/AnalyserNode/smoothingTimeConstant), [MDN Visualizations with Web Audio API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Visualizations_with_Web_Audio_API)
- **Sources and the reduced-motion query:**
  - Use `createMediaStreamSource(stream)` for the mic and `createMediaElementSource(audioEl)` for an `<audio>`.
  - The element must be routed onward to `destination`, or it goes silent.
  - Sources: [MDN createMediaElementSource](https://developer.mozilla.org/en-US/docs/Web/API/AudioContext/createMediaElementSource), [MDN createMediaStreamSource](https://developer.mozilla.org/en-US/docs/Web/API/AudioContext/createMediaStreamSource)
  - `prefers-reduced-motion: reduce` is readable from JS with `matchMedia`. — [MDN prefers-reduced-motion](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion)
- **Reference implementations:**
  - The ElevenLabs LiveWaveform defaults are a good speech-tuned starting point: `fftSize` 256, `smoothingTimeConstant` 0.8, `historySize` 60, `updateRate` 30 (ms). It uses a DPR-scaled canvas (`canvas.width = rect.width * dpr`). — [live-waveform.tsx](https://raw.githubusercontent.com/elevenlabs/ui/main/apps/www/registry/elevenlabs-ui/ui/live-waveform.tsx)
  - ElevenLabs BarVisualizer uses `fftSize: 32, smoothingTimeConstant: 0` for its single-volume hook and `fftSize: 2048` for multiband. It skips state updates when the change is small. — [bar-visualizer.tsx](https://raw.githubusercontent.com/elevenlabs/ui/main/apps/www/registry/elevenlabs-ui/ui/bar-visualizer.tsx)
  - LiveKit's bar uses `useMultibandTrackVolume` with `loPass: 100, hiPass: 200` in the ElevenLabs port, which focuses the bands on the voice range. — same file
- **Existing reduced-motion pattern in this repo:** `window.matchMedia('(prefers-reduced-motion: reduce)')` in `src/components/pascal/use-walk-to.ts` and `MuseumMap.tsx`. — local files

**Minimal sketch** (to be adapted; not tested in this session):

```tsx
'use client'
// Draws voice bars from an AnalyserNode; colors come from CSS variables so
// Mantine's theme and museum-primary changes apply without props.
export function VoiceBars({
  analyser,
  bars = 24,
}: {
  analyser: AnalyserNode | null
  bars?: number
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas || !analyser) return
    const ctx = canvas.getContext('2d')!
    const data = new Uint8Array(analyser.frequencyBinCount) // allocate once
    const reduce = matchMedia('(prefers-reduced-motion: reduce)')
    const ro = new ResizeObserver(([e]) => {
      // DPR-correct size
      const dpr = Math.min(devicePixelRatio, 2)
      canvas.width = e.contentRect.width * dpr
      canvas.height = e.contentRect.height * dpr
    })
    ro.observe(canvas)
    let raf = 0
    const draw = () => {
      raf = requestAnimationFrame(draw)
      if (document.hidden) return
      analyser.getByteFrequencyData(data)
      const color = getComputedStyle(canvas).getPropertyValue('--mantine-primary-color-filled') // read once per theme change in real code
      const { width: w, height: h } = canvas
      ctx.clearRect(0, 0, w, h)
      ctx.fillStyle = color
      const voice = data.subarray(1, Math.floor(data.length * 0.4)) // ~speech band
      for (let i = 0; i < bars; i++) {
        const v = reduce.matches ? avg(voice) : voice[Math.floor((i / bars) * voice.length)]
        const bh = Math.max(2, (v / 255) * h)
        const bw = (w / bars) * 0.6
        ctx.fillRect(i * (w / bars) + bw * 0.33, (h - bh) / 2, bw, bh)
      }
    }
    draw()
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [analyser, bars])
  return <canvas ref={ref} aria-hidden className="h-10 w-full" />
}
```

For a smooth "Siri" wave, use `getFloatTimeDomainData` instead. Then draw a `quadraticCurveTo` path through the down-sampled points, or drive `siriwave`'s `setAmplitude(rms)`.

### Inferences

- **Accessibility:**
  - The visualizer is decorative, so mark the canvas `aria-hidden`. Announce state ("Listening…", "Speaking…") in a visually hidden `aria-live="polite"` text next to it, as the Agents UI/Persona `state` concept suggests.
  - Under reduced motion, render a single static or slowly eased level (or just the state label), not per-frame bars.
- **SSR:** any of these must render client-only, either as a `'use client'` leaf or via `next/dynamic` with `ssr: false` for WebGL ones, because `AudioContext`, `matchMedia`, canvas and WebGL do not exist during Next's server render.
- **Mobile performance:**
  - Cap DPR at 2, use small FFTs (256–512) and preallocated typed arrays, and skip work when `document.hidden`.
  - Avoid a React state update per frame: write to canvas, or to refs or motion values.
  - Prefer the DOM-bar or Canvas 2D options over an extra WebGL context while the WebGPU museum scene is on screen. Mobile browsers cap the number of live WebGL contexts (AI Elements notes context exhaustion under Strict Mode), and each context adds GPU memory and battery cost.
- **AudioContext reuse:**
  - Reuse one `AudioContext` for mic and TTS. iOS Safari requires it to be resumed in a user gesture; the repo already calls `context.resume()`.
  - Each `<audio>` element can be passed to `createMediaElementSource` only once, which `useSpeech` already satisfies by creating a new `Audio` per utterance.

### Gaps

- I found no measured frame-time numbers for these components on mid-range Android or iOS. A `?perf` overlay check in the app would be needed.
- I did not verify the exact MDN wording on the `createMediaElementSource` single-use restriction during this session. It is listed here from MDN's API docs, so re-check before relying on it in code comments.
