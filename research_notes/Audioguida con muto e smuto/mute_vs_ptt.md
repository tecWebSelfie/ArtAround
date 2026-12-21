# Open mic with mute toggle vs tap/push-to-talk for a museum voice audio guide (mobile web, LiveKit)

## 1. HCI evidence: mute-state awareness, hot-mic privacy, social acceptability, companions

### Takeaway

There is little formal research quantifying "forgetting you are unmuted", but strong practitioner and vendor evidence that an open mic in multi-speaker settings causes false interruptions: both Anthropic (Claude) and OpenAI users/help pages point to push-to-talk for noisy or crowded places. Talking to a device in public is socially costly, and people do it more in private or with people they know, which fits a museum visit with friends only partly.

### Cited Findings

- Claude's own help page: hands-free mode (default) "listens continuously and responds to natural pauses"; "Hands-free mode works best when Claude can detect only one voice"; for noisy settings "Make sure you're in a reasonably quiet environment, or switch to push-to-talk mode", where "you hold a button while speaking and release it when you're done". Background noise can cause false interruptions. The page does not describe a mute button. Session lasts until "Stop" is pressed; no timeout. — [Claude Help Center: Use voice mode](https://support.claude.com/en/articles/11101966-use-voice-mode.md)
- Claude tutorial: "In a voice mode conversation, you can mute the mic whenever you don't want Claude listening"; on iOS/Android you can pick push-to-talk "so Claude hears you only while you hold the button"; "You can interrupt Claude mid-sentence". So the Claude app offers three things together: open mic (default), a mute toggle and a push-to-talk mode setting. — [Claude Academy: voice mode vs dictation](https://academy.claude.com/tutorials/how-to-choose-between-voice-mode-and-dictation)
- ChatGPT Voice: users can mute/unmute during a conversation, muting does not end the session. — [OpenAI Help: ChatGPT Voice FAQ](https://help.openai.com/en/articles/9617425-chatgpt-voice-mode-faq)
- ChatGPT Advanced Voice users repeatedly ask for push-to-talk back because the voice mode cuts in or stops ("Voice Mode Needs Push-to-Talk Feature to Prevent Interruptions"; "Advanced Voice Mode keeps interrupting me"); anecdotal forum threads, not data. (Full thread returned 403 on fetch; only titles/snippets seen.) — [OpenAI Community: push-to-talk request](https://community.openai.com/t/urgent-voice-mode-needs-push-to-talk-feature-to-prevent-interruptions/1266130); [OpenAI Community: keeps interrupting me](https://community.openai.com/t/feature-request-advanced-voice-mode-keeps-interrupting-me/962909)
- Mute-state forgetting: no peer-reviewed study found. A patent states "it is not uncommon for the call participant to lose track of whether the mute status is activated or deactivated" — [USPTO patent 8064595 "Adaptive mute"](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/8064595). UX opinion piece blames hidden mute indicators in Zoom — [Viget: Unsolved Zoom Mysteries](https://www.viget.com/articles/unsolved-zoom-mysteries/). Anecdotes of executives forgetting to unmute on earnings calls — [Quartz](https://qz.com/1941207/ceos-and-executives-cant-remember-to-unmute-video-calls-either)
- Hot-mic privacy: UW–Madison (PETS 2022) found videoconferencing apps occasionally gathered raw audio while muted and in "the vast majority of cases" kept mic access when muted; one app sent telemetry at the same rate muted/unmuted, from which 6 background activities were classified at 82% average accuracy. Of 223 surveyed participants, opinions were split on whether apps access the mic while muted; most believed they should not. Suggested fix: easy software/hardware mic switches. — [UW–Madison News, 2022-04-11](https://news.wisc.edu/?p=86709); [Fawaz et al., "Are You Really Muted?" (arXiv)](https://ar5iv.labs.arxiv.org/html/2204.06128)
- Social acceptability: online study (Easwara Moorthy & Vu, 2014) found people preferred voice assistants at home and were hesitant to speak private info; the effect was amplified in public and with conspicuous input like a voice assistant. — [Springer, HIMI 2014](https://www.springerprofessional.de/doi/10.1007/978-3-319-07863-2_32)
- Voice search on smartwatches had low social acceptability in front of strangers; audience and location strongly influenced willingness. — [Efthymiou & Halvey, AIRS 2016 (PDF)](https://strathprints.strath.ac.uk/57622/1/Efthymiou_Halvey_AIRS2016_Social_acceptability_of_voice_based_smartwatch_search.pdf)
- People were more likely to speak to devices in private and around people they knew. — [Survey of virtual personal assistant usage, arXiv 2018](https://ar5iv.arxiv.org/html/1807.04606)
- 2016 commercial survey (press-reported, treat cautiously): only ~3% / 1.3% used Siri-type assistants in public; a fifth of non-users cited embarrassment. — [The Register, 2016](https://www.theregister.com/2016/06/07/so_why_dont_people_talk_to_invisible_robots_in_public/)
- Public speech input: bystanders may feel uncomfortable; frustration rises when speech is misrecognized. — [Vilaza, CHI'18 workshop on socially acceptable HCI (PDF)](https://sociallyacceptablechi.uol.de/2018/proceedings/CHI18-SociallyAcceptableCHI-vilaza.pdf)

### Inferences

- The maintainer's model (Claude-app-like: start conversation, mute/unmute toggle) matches Claude/ChatGPT defaults, but those same vendors tell users to use push-to-talk exactly in the museum-like case (multiple voices). A museum visit with companions is the worst case for open-mic hands-free.
- A mute toggle shifts the burden to the user's memory: they must remember to mute before talking to a friend. Given the "you're on mute" folk evidence, expect users to forget in both directions (talk to friend while unmuted -> guide stops; ask a question while muted -> no answer). Very visible state + audio/haptic cues are needed if a toggle is used.
- A sensible synthesis for this use case: conversation session stays open (like Claude app), but the default listening mode while in a museum is "muted unless held/tapped" (push-to-talk or tap-to-talk), with hands-free open mic as an opt-in for users visiting alone. This is effectively the Claude app's own design (hands-free default + mute + PTT setting), with the default flipped for the context.
- Privacy messaging: users increasingly distrust "mute"; if mute = track muted but mic still captured (see section 2), say so honestly or stop the track.

### Gaps

- No peer-reviewed study quantifying mute-state errors frequency; no study on voice agents used by groups in museums specifically.
- No public data on false-interruption rates of hands-free voice modes in crowded places.

## 2. LiveKit implementation: mute, audio input toggle, manual turns, interruption tuning, Agents UI

### Takeaway

A client-side track mute stops sending audio to the server, so the agent cannot hear (and cannot be interrupted by) anyone while muted. LiveKit documents push-to-talk via `turn_detection="manual"` + `session.input.set_audio_enabled()` + RPC (`start_turn`/`end_turn`/`cancel_turn`). For the open-mic case, LiveKit's voice isolation models and adaptive interruption reduce, but do not eliminate, interruptions from nearby voices.

### Cited Findings

- Client mute: "You can mute any track to stop it from sending data to the server. When a track is muted, LiveKit will trigger a `TrackMuted` event on all participants" (agent sees the event). — [LiveKit: Camera & microphone, Mute and unmute](https://docs.livekit.io/transport/media/publish/)
- livekit-client 2.22.0 (vendored in this repo, `node_modules/livekit-client`): `stopMicTrackOnMute` publish option defaults to `false`. With it `false`, `LocalAudioTrack.mute()` keeps the underlying `MediaStreamTrack` live; with `true`, mute calls `mediaStreamTrack.stop()` "so that microphone indicator is turned off", and unmute re-acquires the mic (`restart`). Code comment: the stop is opt-in because it "will cause BT headsets to switch communication modes". — source read locally in `node_modules/livekit-client/dist/livekit-client.esm.mjs` (lines ~21115-21160, ~19331, ~30170) and `dist/src/room/track/options.d.ts` line 116.
- Agent-side: `session.input.set_audio_enabled(False)` stops the agent listening; LiveKit's text/audio doc says it "prevents speech from being queued for response", and is "different from manual turn control which is used for interfaces such as push-to-talk". (Same doc says in another paragraph that toggling "still publishes the audio track to the room" — the doc is internally inconsistent on whether the track remains published.) — [LiveKit: Text and transcriptions, Toggle audio input and output](https://docs.livekit.io/agents/multimodality/text/)
- Push-to-talk recipe: set `turn_detection="manual"`; start with `session.input.set_audio_enabled(False)`; RPC `start_turn` = `session.interrupt()` + clear buffered input + `set_audio_enabled(True)`; `end_turn` = disable audio + `commit_user_turn()`; `cancel_turn` = disable + `clear_user_turn()`. Empty committed turns can be dropped by raising `StopResponse` in `on_user_turn_completed`. — [LiveKit: Turns overview, Manual turn control](https://docs.livekit.io/agents/logic/turns/)
- Interruptions: framework pauses agent speech whenever user speech is detected; `allow_interruptions=False` per `say()`/`generate_reply()` or `turn_handling.interruption.enabled=false` per session; `session.interrupt()` explicitly stops speech (needs `force` for uninterruptible speech). — [LiveKit: Turns overview, Interruptions](https://docs.livekit.io/agents/logic/turns/)
- False interruptions: if VAD triggers but no transcript arrives, the agent resumes from where it left off after `false_interruption_timeout` (e.g. 2.0 s) when `resume_false_interruption=True`. Filters: `min_duration`, `min_words` (requires STT), `discard_audio_if_uninterruptible`. — [LiveKit: Turns overview, False interruptions](https://docs.livekit.io/agents/logic/turns/)
- Adaptive interruption handling (Python ≥1.5.0, Node ≥1.2.0): acoustic model distinguishes barge-ins from backchannels ("uh-huh", "okay"), "incidental sounds, or background noise"; default on LiveKit Cloud with VAD + STT pipeline; first 1.0 s of agent speech uses VAD-only (`backchannel_boundary`, Python only); falls back to VAD if Inference unavailable. It targets backchannels from the user, not a companion's genuine speech. — [LiveKit: Adaptive interruption handling](https://docs.livekit.io/agents/logic/turns/adaptive-interruption-handling/)
- Realtime models with server-side turn detection: disabling interruptions is a hard error; Fish Audio's realtime `ConverseModel` decides turn end itself and "push-to-talk and other manual turn-taking are not supported" (`commit_user_turn`/`clear_user_turn` have no effect). — [LiveKit: Turns overview, realtime](https://docs.livekit.io/agents/logic/turns/); [LiveKit Python ref: fishaudio.realtime](https://docs.livekit.io/reference/python/livekit/plugins/fishaudio/realtime/index.html)
- Voice isolation (paid): ai-coustics Voice Focus S/L and Krisp VIVA "emphasize the primary speaker and suppress competing speech"; demo WER with background chatter: original 117.6%, Voice Focus S 7.1%, Voice Focus L 14.3%, Krisp VIVA 11.8%. Caveat from LiveKit: with Voice Focus, loud background voices, or a background voice speaking before the primary speaker, "can reach the transcript, interrupt the agent, or delay its response". Background noise suppression (free: Quail L, Krisp NC) does not remove competing voices. Frontend Krisp BVC exists for web (`@livekit/krisp-noise-filter`), not supported on Safari < 17.4; don't stack frontend and agent NC models. — [LiveKit: Noise & echo cancellation](https://docs.livekit.io/transport/media/noise-cancellation/)
- Agents UI: `AgentControlBar` renders "microphone toggle, disconnect button, and optional extras"; `AgentTrackControl` / `AgentTrackToggle` do mute/unmute and device selection. In this repo the vendored `src/components/agents-ui/agent-track-toggle.tsx` is a controlled toggle (`pressed` / `onPressedChange`), i.e. a latching mute toggle, not press-and-hold. — [LiveKit: Agents UI media controls](https://docs.livekit.io/frontends/agents-ui/media-controls/); local files `src/components/agents-ui/agent-control-bar.tsx`, `agent-track-toggle.tsx`

### Inferences

- "Mute during agent speech prevents interruptions": yes, by construction — a muted track sends no audio, so VAD/adaptive models never fire. Half-duplex auto-mute while the guide speaks would kill the main benefit the maintainer wants (user interrupting with a question), unless an explicit tap-to-interrupt control calls `session.interrupt()` (RPC) and then opens the mic.
- Hybrid that maps onto LiveKit cleanly: session open; mic muted by default (or agent audio input disabled); a big "Talk" button: press-and-hold or tap-to-start/tap-to-send = RPC `start_turn` (interrupts guide, opens mic) / `end_turn`. Optional "hands-free" switch toggles `turn_detection` back to automatic for solo visitors. The vendored `AgentTrackToggle` would need a hold/turn variant; the plain `AgentControlBar` mic toggle gives only latching mute.
- Do not rely on voice isolation alone to protect against companions: it picks the "dominant" voice, and a friend next to the phone may be dominant.
- If the agent uses a realtime model with server turn detection (e.g. Fish Audio Converse), manual PTT is impossible on the agent side; client-side mute remains the only gate. Check the project's agent model choice.

### Gaps

- No LiveKit-documented "auto-mute after inactivity" feature; `user_away_timeout` (default 15 s) only emits `user_state_changed` -> `away` and can be used to mute/close by custom code — [LiveKit: Events, UserState](https://docs.livekit.io/reference/agents/events/); [LiveKit: Agent session, inactive users](https://docs.livekit.io/agents/logic/sessions/). Behavior beyond that not verified.

## 3. Accessibility: mute toggle vs tap-to-talk

### Takeaway

Evidence is thin. The documented concrete risk is that an open mic picks up screen-reader speech (VoiceOver/TalkBack) through the speaker, causing self-transcription or feedback; headphones are the standard workaround. Push-to-talk/tap-to-talk avoids this because the mic is closed while the screen reader speaks, but press-and-hold is hard for some motor-impaired and screen-reader users, so a tap-to-start/tap-to-stop (toggle) variant is needed.

### Cited Findings

- Dictation tool docs: open mic can create "a feedback loop if your microphone picks up VoiceOver's speech output while dictation is active"; fix: headphones. — [TalkType help: Using VoiceOver with TalkType](https://help.carescribe.io/en/using-voiceover-with-talktype-)
- Zoom user on macOS: "screen reader announcements were picked up by my microphone". — [Zoom Community](https://community.zoom.com/meetings-2/trying-to-turn-screen-reader-off-47420)

### Inferences

- With VoiceOver on, a press-and-hold button requires VoiceOver's double-tap-and-hold gesture (general VoiceOver knowledge, not sourced here); tap-to-talk (tap to start, tap/auto-end to stop) is more accessible than hold. Expose state with `aria-pressed` and a live-region announcement ("Listening", "Muted").
- Screen-reader announcements during an open-mic turn could interrupt the guide; in PTT the mic is only open while the user deliberately speaks.
- Deaf/hard-of-hearing users: neither pattern helps alone; live captions/transcript (LiveKit transcriptions synced word-by-word with speech, per [Text and transcriptions](https://docs.livekit.io/agents/multimodality/text/)) and text input are the accessible path.

### Gaps

- No HCI study found comparing PTT vs open mic for blind or motor-impaired users of conversational agents. WCAG has no specific rule on this.

## 4. iOS Safari: open (muted) mic vs stopped track, output quality, indicator

### Takeaway

On iOS, capturing the mic switches the audio session to play-and-record, which lowers playback to voice-call level / can route to the earpiece and degrade quality; these WebKit bugs remain open. Keeping a live-but-muted track (LiveKit's default) likely keeps that session state and the recording indicator; stopping the track on mute (`stopMicTrackOnMute: true`) releases the mic but costs re-acquisition latency and can switch Bluetooth headset modes.

### Cited Findings

- WebKit engineer: "When capturing microphone, we change the audio session category to PlayAndRecord. This in turns changes the system level"; getUserMedia switches to the voice-call level. Bug status NEW. — [WebKit bug 236219](https://bugs.webkit.org/show_bug.cgi?id=236219)
- iOS 15 regression: WebRTC audio routed to earpiece / too low. — [WebKit bug 230902](https://bugs.webkit.org/show_bug.cgi?id=230902)
- Audio ducked 2-3 s, recovering with `echoCancellation: false`; workaround attempts with `navigator.audioSession.type = "play-and-record"`. — [WebKit bug 262759](https://bugs.webkit.org/show_bug.cgi?id=262759)
- Newer report of degraded quality/crackling with echo-cancelled capture open (iOS 27 era). — [WebKit bug 311451](https://bugs.webkit.org/show_bug.cgi?id=311451)
- LiveKit: stopping the track on mute exists to turn off the mic indicator; it is off by default because it makes BT headsets switch communication modes. — local `livekit-client` 2.22.0 source (see section 2)

### Inferences

- Playing the pre-generated content MP3 (an `<audio>` element) while a mic track is live may sound quieter / call-quality on iPhone. Option: keep the mic not captured (no track, or stopped track) during MP3 narration, and capture only once the user opens the conversation or presses Talk. With PTT + `stopMicTrackOnMute: true`, the mic (and iOS orange indicator) is on only while talking — a privacy plus, at the cost of ~hundreds of ms reacquisition (unmeasured) per press.
- The agent's own TTS also comes through WebRTC; echo cancellation must stay on in hands-free mode to avoid the guide interrupting itself.

### Gaps

- Not verified on a real device in late 2026 whether a muted-but-live LiveKit track keeps the orange indicator and play-and-record on current iOS; needs a device test. Reacquisition latency of `restart()` on iOS not measured.

## 5. Cost / idle sessions while muted

### Takeaway

An open LiveKit agent session costs while connected regardless of mute (agent session minutes / connection minutes), and LLM/STT only bill when used; a muted user still holds a worker. Use idle detection to end or suspend sessions.

### Cited Findings

- `user_away_timeout` (default 15 s) sets user state to `away` when neither user nor agent spoke; combine with `user_state_changed` to handle inactive users. — [LiveKit: Agent session](https://docs.livekit.io/agents/logic/sessions/); [LiveKit: Events](https://docs.livekit.io/reference/agents/events/)
- Some realtime models via LiveKit Inference are billed per minute, others per token; turn detection and interruption models are free on LiveKit Cloud. — [LiveKit: LiveKit Inference, Billing](https://docs.livekit.io/agents/models/inference/)
- Adaptive interruption: free when deployed on LiveKit Cloud; self-hosted counts against a monthly dev allowance. — [LiveKit: Adaptive interruption handling](https://docs.livekit.io/agents/logic/turns/adaptive-interruption-handling/)
- Voice isolation models incur additional cost; background noise suppression is included. — [LiveKit: Noise & echo cancellation](https://docs.livekit.io/transport/media/noise-cancellation/)

### Inferences

- In a museum, users spend long stretches looking at works without speaking: a session kept open across a whole tour while muted accumulates agent-minutes. Start the agent session per modal (or on first Talk press) and disconnect after an away timeout (e.g. a few minutes), reconnecting on the next press; the pre-generated MP3 needs no session.
- With PTT, STT only runs on deliberate turns (if audio input is disabled between turns), lowering STT cost vs open mic, which streams all ambient audio to STT.

### Gaps

- Exact current LiveKit Cloud per-minute prices not retrieved (pricing page not fetched); check `get_pricing_info` or livekit.com/pricing.
