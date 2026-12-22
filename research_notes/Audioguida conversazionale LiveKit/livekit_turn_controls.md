# LiveKit Agents (agents-js 1.x, Dec 2026): interruption, turn-taking and microphone controls for a museum audio-guide agent

Context: latest Node release found is `@livekit/agents@1.12.1` (14 Dec 2026) — [agents-js releases](https://github.com/livekit/agents-js/releases). The project's agent (`/home/user/ArtAround/my-agent`) pins `@livekit/agents ^1.6.3` and already uses `turnHandling: { turnDetection: new inference.TurnDetector(), interruption: { mode: 'adaptive' }, preemptiveGeneration: { enabled: true } }`, ai-coustics `quailL` enhancement (comment in code: suppresses noise, not other voices), explicit dispatch `agentName: 'my-agent'` and a greeting via `generateReply` (local file `my-agent/src/main.ts`, read directly). Docs below were fetched through the LiveKit docs MCP on 2026-12-19. Units: Node uses **milliseconds** for durations in `turnHandling`, Python uses seconds — except `userAwayTimeout`, which is seconds in Node too (see Q4).

## Q1. Per-speech `allowInterruptions` and session-level `turnHandling.interruption` (incl. what 'adaptive' does)

### Takeaway

The strongest lever against bystander speech is per-speech `allowInterruptions: false` on `session.say()` / `generateReply()` for the scripted narration, plus `interruption.discardAudioIfUninterruptible: true` (default) so overlapping speech is dropped rather than queued. Adaptive mode only filters short backchannels ("uh-huh", "okay"); it is not a speaker/addressee classifier and a bystander's full sentence will still count as a barge-in.

### Cited Findings

- Per speech: `session.say(text, { allowInterruptions: false })` / `session.generateReply({ allowInterruptions: false })` (Python `allow_interruptions=False`); default `true`. For a whole session/agent: `turnHandling.interruption.enabled = false` — [Turns overview](https://docs.livekit.io/agents/logic/turns.md); [Agent speech](https://docs.livekit.io/agents/multimodality/audio.md)
- Node `say` signature (source): `say(text: string | ReadableStream<string>, options?: { audio?: ReadableStream<AudioFrame>; allowInterruptions?: boolean; addToChatCtx?: boolean }): SpeechHandle`. `generateReply(options?: { userInput?, chatCtx?, instructions?, toolChoice?, tools?: string[], allowInterruptions?, inputModality?: 'audio'|'text' })`. Both throw `'AgentSession is not running'` before start — [agent_session.ts](https://github.com/livekit/agents-js/blob/main/agents/src/voice/agent_session.ts)
- Calling `interrupt()` on an uninterruptible handle raises; force it with `handle.interrupt(true)` (positional boolean) or `session.interrupt({ force: true })` (options object; cancels every pending speech and clears the queue). `session.interrupt()` without force stops interrupting queued speech at the first uninterruptible one, and a warning is logged. Interrupting an already finished handle is a no-op, so repeated calls are safe — [Turns overview › Uninterruptible speech](https://docs.livekit.io/agents/logic/turns.md)
- Inside a function tool: `ctx.disallowInterruptions()` (Node) / `run_ctx.disallow_interruptions()` (Python) — [Turns overview](https://docs.livekit.io/agents/logic/turns.md); [Tool loop design](https://docs.livekit.io/agents/logic/tools/design.md)
- `InterruptionOptions` (Node names / defaults): `enabled` (true; the old bool shorthand is no longer supported); `mode` `'adaptive' | 'vad'`; `discardAudioIfUninterruptible` (true: "drop buffered audio while the agent is speaking and cannot be interrupted. This prevents audio buildup during uninterruptible speech"); `minDuration` (500 ms); `minWords` (0; only with STT); `falseInterruptionTimeout` (2000 ms; `null` disables false-interruption detection); `resumeFalseInterruption` (true); `backchannelBoundary` (Python only, default `(1.0, 1.0)` s) — [Turn handling options](https://docs.livekit.io/reference/agents/turn-handling-options.md)
- On an `Agent`/`AgentTask`, only `turnDetection`, `endpointing` and `interruption.enabled`/`interruption.mode` can be overridden; the other keys come from the session — [Turn handling options](https://docs.livekit.io/reference/agents/turn-handling-options.md)
- Default `mode`: `'adaptive'` when deployed to LiveKit Cloud or running in dev mode with Cloud credentials, with VAD present and with an STT (or a realtime model with server turn detection off); otherwise `'vad'`. Self-hosted outside dev mode must set `mode: 'adaptive'` explicitly, and it authenticates with `LIVEKIT_API_KEY`/`LIVEKIT_API_SECRET`. Requires Node SDK ≥ 1.2.0 / Python ≥ 1.5.0 — [Adaptive interruption handling](https://docs.livekit.io/agents/logic/turns/adaptive-interruption-handling.md)
- What adaptive does: a barge-in model "trained on real conversational audio to distinguish true interruption attempts from non-interruptive speech", running after VAD on acoustic signals (not transcript). It filters "backchanneling … short listener cues such as 'uh-huh,' 'okay,' or 'right'", plus "brief acknowledgments, incidental sounds, or background noise". Language-agnostic, may perform better in English — [Adaptive interruption handling](https://docs.livekit.io/agents/logic/turns/adaptive-interruption-handling.md)
- Mechanism: "In 'adaptive' mode the framework gates the VAD signal. It stops treating VAD speech as an interruption shortly after the agent starts speaking, then re-enables it once the adaptive detector identifies a genuine interruption rather than a backchannel." `minDuration`/`minWords` filter in either mode. A barge-in missed by VAD/interim transcripts still interrupts when the final transcript arrives. None of these paths apply with `turnDetection: 'manual'` or `'realtime_llm'` — [Turns overview › Interruption mode](https://docs.livekit.io/agents/logic/turns.md)
- Limits: at agent-turn boundaries the model may misclassify (Python mitigates with `backchannel_boundary`, a 1 s cooldown at start/end during which VAD interruption is used instead; Node lacks it). If LiveKit Inference is unavailable or quota is reached, falls back to VAD interruption. Self-hosted usage counts toward a monthly development allowance; free on LiveKit Cloud deployments — [Adaptive interruption handling](https://docs.livekit.io/agents/logic/turns/adaptive-interruption-handling.md)
- Realtime models with server-side turn detection: `InterruptionOptions` mostly ignored (`enabled` must stay true, else `ValueError` at start; only `discardAudioIfUninterruptible` applies) — [Turns overview › Interruption in realtime mode](https://docs.livekit.io/agents/logic/turns.md)
- False interruptions: if VAD interrupts but no words are transcribed, after `falseInterruptionTimeout` the agent emits `agent_false_interruption` and, with `resumeFalseInterruption`, resumes "from where it left off". The source logs "resumeFalseInterruption is enabled, but the audio output does not support pause, ignored" when the output cannot pause — [Turns overview › False interruptions](https://docs.livekit.io/agents/logic/turns.md); [agent_session.ts](https://github.com/livekit/agents-js/blob/main/agents/src/voice/agent_session.ts)
- Events: `user_interruption_detected` (`ev.timestamp`, `ev.probability`), `agent_false_interruption` — [Turns overview › Session events](https://docs.livekit.io/agents/logic/turns.md)
- `userTurnLimit: { maxWords, maxDuration (ms) }` (both off by default) calls `onUserTurnExceeded`. Its default reply is uninterruptible. Counters reset only when the agent enters `speaking` — [Turns overview › User turn limit](https://docs.livekit.io/agents/logic/turns.md)
- Node `session.updateOptions()` accepts only `expressive`, `keyterms`, `turnHandling.turnDetection` and `turnHandling.endpointing`. Interruption options cannot be changed at runtime through it — [agent_session.ts (`AgentSessionUpdateOptions`)](https://github.com/livekit/agents-js/blob/main/agents/src/voice/agent_session.ts)
- Voice isolation (pre-STT/VAD) is the doc's recommendation for "cross-talk or noise causing false speech detection": ai-coustics Voice Focus `QUAIL_VF_S`/`QUAIL_VF_L` or Krisp VIVA (`krisp.voiceIsolation()` in Node), all paid extras. Caveat in the docs: Voice Focus "favors keeping the primary speaker's words … some of their speech can reach the transcript, interrupt the agent", especially when background voices are loud or speak before the primary speaker. For multi-speaker rooms, background noise suppression is recommended instead — [Noise & echo cancellation](https://docs.livekit.io/transport/media/noise-cancellation.md); [Turn-taking tuning](https://docs.livekit.io/agents/logic/turns/tuning.md)
- Don't stack frontend Krisp NC/BVC with agent-side noise cancellation ("might produce unexpected results"). WebRTC echo cancellation can stay on — [Noise & echo cancellation](https://docs.livekit.io/transport/media/noise-cancellation.md)

### Inferences

- For the narration of an artwork's description: `say(description, { allowInterruptions: false })` makes the agent ignore a friend talking, and with `discardAudioIfUninterruptible: true` that speech is discarded, not answered afterwards. A UI "stop/ask" button can call an RPC that does `handle.interrupt(true)`. This moves "interrupt" from the voice to an explicit gesture.
- In conversational answers (after the narration), raising `minWords` (e.g. 2–3) and `minDuration` reduces short-noise barge-ins, but nothing in the documented options distinguishes "talking to the guide" from "talking to a friend". Gating the microphone (Q2) is the only deterministic remedy.
- Because the session-level interruption options can't be changed with `updateOptions` in Node, switching between "narration mode" and "conversation mode" is best done per speech (`allowInterruptions`) or through agent overrides (`interruption.enabled`/`mode` on an `Agent`), not through session options.
- The `quailL` model in the project is enhancement, not voice isolation; `QUAIL_VF_*` or Krisp VIVA would be the paid upgrade, still imperfect with loud nearby voices (a museum).

### Gaps

- No public numbers on adaptive-model accuracy, or on how it treats a full non-addressed sentence. The docs only frame it as backchannel vs barge-in.
- The size of the self-hosted monthly allowance for adaptive interruption wasn't fetched (see [Quotas and limits](https://docs.livekit.io/deploy/admin/quotas-and-limits.md#adaptive-interruption-handling)).
- Whether Python `update_options` can change interruption options at runtime wasn't verified.

## Q2. Manual turn detection / push-to-talk in agents-js

### Takeaway

Fully supported in Node: `turnHandling: { turnDetection: 'manual' }` + `session.input.setAudioEnabled()`, `session.interrupt()`, `session.clearUserTurn()`, `session.commitUserTurn()`, driven by frontend RPCs. Python-only extras: `commit_user_turn()` returns the transcript, `skip_reply=True`, and the documented `room_io.set_participant(caller_identity)` per turn.

### Cited Findings

- Official Node push-to-talk: `turnHandling: { turnDetection: 'manual' }`; `session.input.setAudioEnabled(false)` at start; RPC `start_turn` → `session.interrupt(); session.clearUserTurn(); session.input.setAudioEnabled(true)`; `end_turn` → `setAudioEnabled(false); session.commitUserTurn()`; `cancel_turn` → `setAudioEnabled(false); session.clearUserTurn()`. The methods are registered with `ctx.room.localParticipant.registerRpcMethod(...)` — [Turns overview › Manual turn control](https://docs.livekit.io/agents/logic/turns.md)
- Python only: `await session.commit_user_turn(transcript_timeout=2.0, stt_flush_duration=2.0)` returns the transcript; `skip_reply=True` commits without replying; `session.room_io.set_participant(data.caller_identity)` to listen to whoever pressed the button — [Turns overview](https://docs.livekit.io/agents/logic/turns.md)
- Node `RoomIO.setParticipant(participantIdentity: string | null)` does exist in source ("Switch to a different participant"), though the docs mark that pattern Python-only — [room_io.ts](https://github.com/livekit/agents-js/blob/main/agents/src/voice/room_io/room_io.ts); [agents.api.md](https://github.com/livekit/agents-js/blob/main/agents/etc/agents.api.md)
- Ignore empty PTT turns: override `onUserTurnCompleted` and `throw new voice.StopResponse()` when `newMessage.textContent` is empty (Node example given). In 1.12.1 this also cancels the turn's preemptive reply — [Turns overview](https://docs.livekit.io/agents/logic/turns.md); [agents-js 1.12.1 changelog](https://github.com/livekit/agents-js/releases)
- `session.input.setAudioEnabled(false)` stops the agent from listening; the docs pair it with `interrupt()` "so states don't overlap". Toggling "still publishes the audio track to the room". Separate from manual turn control. `session.output.setAudioEnabled()` toggles agent audio output; `session.input.audioEnabled` reads the state — [Text & transcriptions › Toggle audio](https://docs.livekit.io/agents/multimodality/text.md)
- Source: disabling input while the user state is `speaking` is handled (state reset) — [agent_session.ts](https://github.com/livekit/agents-js/blob/main/agents/src/voice/agent_session.ts)
- Python reference example: `push_to_talk` in livekit/agents examples (referenced by docs as the Custom RoomIO push-to-talk example) — [Agent session › Custom RoomIO](https://docs.livekit.io/agents/logic/sessions.md)
- An alternative client-side gate is a wakeword: `@livekit/wakeword` runs in the browser (`WakeWordModel.create([...onnx])`, `WakeWordListener(model, { threshold: 0.5, debounce: 2 })`, ~7 MB ONNX, `onnxruntime-web`). Custom phrases (other languages via `--language`) can be trained with the `livekit-wakeword` CLI. Benchmark: 89% detection at 0.5 false alarms/hour for "hey livekit" — [Wakeword detection](https://docs.livekit.io/agents/multimodality/audio/wakeword.md)

### Inferences

- A hybrid works with the documented API: keep automatic turn detection but start the session with `session.input.setAudioEnabled(false)`, and expose RPCs `listen_on`/`listen_off` tied to a "hold to ask" / "tap to talk" button. Full `'manual'` mode adds deterministic turn ends (no endpointing errors in noisy galleries) at the cost of having to release the button.
- Client-side alternative/complement: `room.localParticipant.setMicrophoneEnabled(false)` from the frontend mutes at the source (privacy indicator off), without any agent RPC. The agent then simply hears nothing (not from a doc; standard client SDK behaviour).
- In Node, `commitUserTurn()` returns no transcript; to show what was understood, read `user_input_transcribed` events or the `lk.transcription` stream on the client.

### Gaps

- Whether `setAudioEnabled(false)` during manual mode + a late `commitUserTurn()` waits for the STT flush in Node (Python has `stt_flush_duration`) is undocumented for Node.

## Q3. Playing a pre-recorded MP3 narration through the agent vs client-side

### Takeaway

Yes: Node `session.say(text, { audio: ReadableStream<AudioFrame> })` plays supplied frames instead of TTS, and `audioFramesFromFile(path)` (FFmpeg-backed, bundled binary) decodes an MP3. The text becomes the transcript/chat context, so the LLM knows what was "said". `BackgroundAudioPlayer.play(path)` is the other option, but it runs on a separate track and isn't added to the conversation.

### Cited Findings

- `say()` semantics: text only → TTS; audio only → plays audio, "not added to the transcript or chat context"; text + audio → "plays the provided audio and the text is used for the transcript and chat context". `addToChatCtx` default true — [Agent speech](https://docs.livekit.io/agents/multimodality/audio.md)
- In Node, `text` is a required positional argument (`say(text, { audio })`), so audio-only needs a text value anyway — [agent_session.ts](https://github.com/livekit/agents-js/blob/main/agents/src/voice/agent_session.ts)
- `export function audioFramesFromFile(filePath: string, options?: AudioDecodeOptions): ReadableStream<AudioFrame>` and `loopAudioFramesFromFile` are public exports of `@livekit/agents`. There's an example `examples/src/play_local_audio_file.ts` — [agents/src/audio.ts](https://github.com/livekit/agents-js/blob/main/agents/src/audio.ts); [agents.api.md](https://github.com/livekit/agents-js/blob/main/agents/etc/agents.api.md); [play_local_audio_file.ts](https://github.com/livekit/agents-js/blob/main/examples/src/play_local_audio_file.ts)
- `BackgroundAudioPlayer` (Node `voice.BackgroundAudioPlayer`): `start({ room, agentSession })`, `play(pathOrConfig, loop?)` returns a `PlayHandle` (await it or `.stop()`), `close()`. Plays "on a separate audio track". Node decodes with a prebuilt FFmpeg binary. `fade_in`/`fade_out` are Python-only — [Background audio](https://docs.livekit.io/agents/multimodality/audio/background-audio.md)
- TTS caching / pre-synthesized audio is documented as the way to avoid redundant TTS calls for fixed phrases — [Agent speech › Initiating speech](https://docs.livekit.io/agents/multimodality/audio.md)
- Transcripts are published on `lk.transcription`, synchronized word by word with audio. On interruption the transcript "stops and is truncated to match the spoken output". Node's `useTtsAlignedTranscript` defaults to true — [Text & transcriptions](https://docs.livekit.io/agents/multimodality/text.md)
- When interrupted, the agent "automatically truncates its conversation history to include only the portion of the speech that the user heard" — [Turns overview › Interruptions](https://docs.livekit.io/agents/logic/turns.md)

### Inferences

- Agent-side playback (`say(description, { audio: audioFramesFromFile(mp3) , allowInterruptions: false })`) keeps one audio channel, gives the LLM the narration text in context ("re-explain what you said" works), and syncs the transcript. Downsides: needs the agent connected (latency, cost, minutes) just to listen; the MP3 must be reachable from the agent process (download to a temp file or stream frames); a word-synced transcript for pre-recorded audio isn't guaranteed (no TTS alignment).
- Client-side playback (an existing `<audio>` player) with the agent idle/listening-gated is cheaper and works offline-ish. The agent then needs the description injected as context (`updateChatCtx`/instructions) so follow-up questions still work. While the client plays, it should keep the agent's input disabled (RPC) to avoid echo or the user's friends triggering replies.
- With TTS (no MP3), consider caching, since the same description is read by many visitors.

### Gaps

- `AudioDecodeOptions` fields (sample rate, channels) weren't read; whether `audioFramesFromFile` accepts a URL rather than a local path is unverified.
- No doc says whether `resumeFalseInterruption` (pause/resume) works with `say({ audio })` frames; presumably yes since resume works at the audio-output level (unverified).

## Q4. User state / away detection, idle shutdown, close on disconnect

### Takeaway

`userAwayTimeout` (default 15, **seconds** in Node too: the source multiplies by 1000) emits `user_state_changed → 'away'` when both user and agent are silent. Shut down via `ctx.shutdown()` / `session.shutdown({ drain, reason })`. `closeOnDisconnect` (default on) closes the session when the linked participant leaves.

### Cited Findings

- `userAwayTimeout?: number | null` — "set the user state as 'away' after this amount of time after user and agent are silent. Set to null to disable. @defaultValue 15.0". The timer is `setTimeout(..., userAwayTimeout * 1000)` and doesn't start while the RoomIO participant is unavailable — [agent_session.ts](https://github.com/livekit/agents-js/blob/main/agents/src/voice/agent_session.ts)
- Documented pattern: on `UserStateChanged` `'away'`, prompt up to 3 times with `generateReply` + `waitForPlayout()`, then `ctx.shutdown()`; cancel when the user comes back — [Agent session › Handling inactive users](https://docs.livekit.io/agents/logic/sessions.md)
- User states: `speaking`, `listening`, `away`. Agent states: `initializing`, `idle`, `listening`, `thinking`, `speaking` — [Turns overview › Turn-taking events](https://docs.livekit.io/agents/logic/turns.md)
- `transcriptionTimeout` (ms in Node, default null) emits `user_transcription_timeout` (`ev.speechDuration`) when VAD heard speech but no transcript came. It "can happen because … audio was intentionally withheld from STT, such as during AEC warmup or uninterruptible agent speech" — [agent_session.ts](https://github.com/livekit/agents-js/blob/main/agents/src/voice/agent_session.ts); [Agent session](https://docs.livekit.io/agents/logic/sessions.md)
- `session.shutdown({ drain = true, reason })` (non-blocking) and `await session.close()` — [agent_session.ts](https://github.com/livekit/agents-js/blob/main/agents/src/voice/agent_session.ts)
- `RoomInputOptions.closeOnDisconnect`: the session closes by default when the linked participant leaves (`CLIENT_INITIATED`, `ROOM_DELETED`, `USER_REJECTED`). `delete_room_on_close` is Python-only — [Agent session › Clean up options](https://docs.livekit.io/agents/logic/sessions.md)

### Inferences

- In a museum, visitors stay silent for long stretches while looking at artworks. The default 15 s `away` + check-in prompts would be intrusive, so either set `userAwayTimeout: null`, or use `away` only to disconnect the agent silently (to save minutes) when the modal closes or the visitor stops interacting, then re-dispatch on the next question.
- Tying the agent's lifetime to the modal (connect on open or first "ask", disconnect on close) uses `closeOnDisconnect` naturally.

### Gaps

- No doc on reconnect/resume of a session with prior chat context after a disconnect (a new dispatch starts a new job; context would need to be passed back via metadata).

## Q5. Preemptive generation side effects; echo and self-interruption through the speaker

### Takeaway

Preemptive generation (on by default, LLM only) wastes tokens on long utterances and should be capped for chatty or bystander-heavy input. Self-interruption from the speaker is mitigated by browser WebRTC AEC (keep it on) and by the agent's `aecWarmupDuration` (3000 ms default in Node), which suppresses interruptions at the start of agent speech.

### Cited Findings

- Preemptive generation "speculatively starts an LLM response before the user's end of turn is confirmed … enabled by default. Only the LLM runs preemptively". If the chat context/tools change in `on_user_turn_completed` the response is discarded and regenerated. It increases token usage, and the tradeoff is worse "when users speak for extended periods". Options: `enabled` (true), `preemptiveTts` (false), `maxSpeechDuration` (10000 ms), `maxRetries` (3) — [Agent speech › Preemptive generation](https://docs.livekit.io/agents/multimodality/audio.md); [Turn handling options](https://docs.livekit.io/reference/agents/turn-handling-options.md)
- 1.12.1: "Cancel a turn's preemptive reply when `onUserTurnCompleted` throws `StopResponse`" — [agents-js releases](https://github.com/livekit/agents-js/releases)
- `aecWarmupDuration?: number | null` — "Duration in milliseconds for AEC (Acoustic Echo Cancellation) warmup, during which interruptions from audio activity are suppressed. Set to null to disable. Defaults to 3000, or null for outbound SIP calls". It's started the first time the agent enters `speaking` (log: "aec warmup active, disabling interruptions") — [agent_session.ts](https://github.com/livekit/agents-js/blob/main/agents/src/voice/agent_session.ts)
- WebRTC `echoCancellation`/`noiseSuppression` are set through `AudioCaptureOptions` on the client. "Leaving these WebRTC settings on is strongly recommended when you are not using enhanced noise cancellation". The separate echo cancellation can stay on even with Krisp/ai-coustics — [Noise & echo cancellation](https://docs.livekit.io/transport/media/noise-cancellation.md)
- Python only: automatic gain control (`auto_gain_control`) can amplify background speech during user pauses, which is why it's disabled by default with a noise-cancellation model — [Agent speech › AGC](https://docs.livekit.io/agents/multimodality/audio.md)

### Inferences

- On phones in speaker mode, browser AEC can leak, especially at high volume in reverberant halls. Uninterruptible narration plus `discardAudioIfUninterruptible` removes the risk during narration. During answers, headphones or a gated mic are the robust options.
- Preemptive generation is harmless with push-to-talk (turn ends are explicit). With open mic in a noisy hall, lower `maxSpeechDuration` or disable it to avoid paying for LLM calls on bystander chatter.

### Gaps

- No LiveKit-published measurement of browser AEC effectiveness on mobile loudspeakers.

## Q6. Per-session context, RPC, transcriptions, text input, updating instructions mid-session

### Takeaway

Use explicit dispatch with JSON metadata (≤512 KiB) via `RoomAgentDispatch` in the token's `RoomConfiguration` (room-creation only) or `AgentDispatchClient.createDispatch`. Call the frontend from tools with `localParticipant.performRpc`, accept typed questions on `lk.chat`, and swap the artwork context in place with `agent.updateInstructions()` / `agent.updateChatCtx()`.

### Cited Findings

- `ServerOptions({ agentName })` makes the agent dispatch-only. Token dispatch: `at.roomConfig = new RoomConfiguration({ agents: [new RoomAgentDispatch({ agentName, metadata })] })` (`@livekit/protocol` + `livekit-server-sdk`). "Agent dispatch from the token only occurs when the room is first created", so use a unique room name per session or dispatch via API. API: `new LiveKitAPI().agentDispatch.createDispatch(room, agentName, { metadata })`. Metadata is a string ≤ 512 KiB, JSON recommended, read from `JobContext` — [Agent dispatch](https://docs.livekit.io/agents/server/agent-dispatch.md)
- Automatic dispatch "doesn't support passing metadata" and isn't recommended — [Agent dispatch](https://docs.livekit.io/agents/server/agent-dispatch.md)
- RPC: frontend `room.registerRpcMethod(name, async (data: RpcInvocationData) => string)`; caller `localParticipant.performRpc({ destinationIdentity, method, payload, responseTimeout? })`. Method name ≤ 64 bytes, payload ≤ 15 KiB, default timeout 10 s, `RpcError` codes (1400–1505 built-in; 1001–1999 reserved). Hidden participants can't call RPC — [RPC](https://docs.livekit.io/transport/data/rpc.md)
- Text input: the agent listens on the `lk.chat` text stream from its linked participant and "interrupts its current speech, if any, to process the message". Frontend: `room.localParticipant.sendText(text, { topic: 'lk.chat' })`. Disable with `RoomInputOptions.textEnabled: false`. Customize with `inputOptions.textInputCallback: (session, event: voice.TextInputEvent) => void` — [Text & transcriptions › Text input](https://docs.livekit.io/agents/multimodality/text.md)
- Transcriptions: topic `lk.transcription`, attribute `lk.transcribed_track_id`, sender = transcribed participant. Disable with `outputOptions.transcriptionEnabled: false`. Optional `jsonFormat: true` for timing. The `TranscriptionReceived` event / `publish_transcription()` are deprecated — [Text & transcriptions](https://docs.livekit.io/agents/multimodality/text.md)
- In place updates: `agent.updateInstructions(newText)`, `agent.updateTools(tools)` (Node), "Use agent handoffs when the conversational role changes, not for configuration-only changes". `ctx.agent.updateChatCtx(chatCtx)` persists context added in `onUserTurnCompleted`. `generateReply({ chatCtx })` uses a one-off custom context. `generateReply({ instructions })` appends a system message for that reply only — [Tool loop design](https://docs.livekit.io/agents/logic/tools/design.md); [Chat context](https://docs.livekit.io/agents/logic/chat-context.md); [Agent speech](https://docs.livekit.io/agents/multimodality/audio.md)
- Initial context: `voice.Agent.create({ instructions, chatCtx: initialCtx })` with `new llm.ChatContext().addMessage(...)` — [Chat context](https://docs.livekit.io/agents/logic/chat-context.md)
- Linked participant: `RoomInputOptions.participantIdentity` (default: first participant); `participantKinds` filters accepted kinds — [Agent session](https://docs.livekit.io/agents/logic/sessions.md)
- Instant connect: client `setMicrophoneEnabled(true, undefined, { preConnectBuffer: true })` buffers speech before the agent joins (topic `lk.agent.pre-connect-audio-buffer`) — [Agent speech › Instant connect](https://docs.livekit.io/agents/multimodality/audio.md)

### Inferences

- Flow per modal: the token route (`src/app/api/token/route.ts` already exists) issues a token for a unique room with `RoomAgentDispatch({ agentName: 'my-agent', metadata: JSON.stringify({ contentId, locale, tourId }) })`. The agent fetches the localized description server-side and puts it in instructions/chat context. When the visitor moves to the next stop without leaving the room, an RPC `set_content` → `agent.updateInstructions(...)` avoids reconnecting.
- Typed questions work out of the box via `lk.chat` (useful in a quiet museum where speaking aloud is awkward). The default handler interrupts the current speech. How that interacts with uninterruptible narration is unverified. A custom `textInputCallback` lets the app decide explicitly (e.g. queue the question until the narration ends, or force-interrupt).
- Agent→UI actions (e.g. "show the detail", "go to next stop") fit tools calling `performRpc` to the linked participant identity.

### Gaps

- Whether the default `lk.chat` handler's `interrupt()` raises or is skipped when the current speech is uninterruptible wasn't checked in source (by the documented semantics, unforced `session.interrupt()` raises/stops at uninterruptible speech).

## Q7. Node (agents-js) feature gaps vs Python relevant here

### Takeaway

The core levers (per-speech `allowInterruptions`, adaptive/vad modes, `minDuration`/`minWords`, false-interruption resume, manual turns, `setAudioEnabled`, `say` with audio, `userAwayTimeout`, `updateInstructions`) all exist in Node. Missing in Node: adaptive `backchannelBoundary`, transcript-returning/`skip_reply` `commitUserTurn`, AGC, noise-cancellation selectors, `delete_room_on_close`, fades in background audio, `min_consecutive_speech_delay`, dynamic endpointing per the tuning page, and automatic realtime server-VAD disabling.

### Cited Findings

- Python-only (docs "Available in: Python"): `commit_user_turn()` transcript return and `skip_reply`; documented per-turn `room_io.set_participant`; `backchannel_boundary`; AGC (`auto_gain_control`); NC selectors; `delete_room_on_close`; `session.room_io.linked_participant`; `fade_in`/`fade_out`; automatic disabling of realtime server turn detection; video sampling — [Turns overview](https://docs.livekit.io/agents/logic/turns.md); [Adaptive interruption](https://docs.livekit.io/agents/logic/turns/adaptive-interruption-handling.md); [Agent speech](https://docs.livekit.io/agents/multimodality/audio.md); [Noise & echo cancellation](https://docs.livekit.io/transport/media/noise-cancellation.md); [Agent session](https://docs.livekit.io/agents/logic/sessions.md); [Background audio](https://docs.livekit.io/agents/multimodality/audio/background-audio.md)
- `min_consecutive_speech_delay` marked "(Python only)" on the tuning page, and dynamic endpointing called "Python only" in the turns overview. But the turn-handling reference shows a Node `endpointing: { mode: 'dynamic', alpha }` example, so the docs disagree — [Turn-taking tuning](https://docs.livekit.io/agents/logic/turns/tuning.md); [Turns overview](https://docs.livekit.io/agents/logic/turns.md); contradicted by [Turn handling options](https://docs.livekit.io/reference/agents/turn-handling-options.md)
- Deprecated in Node: top-level `turnDetection`, `voiceOptions`, `preemptiveGeneration` boolean, `discardAudioIfUninterruptible`, `minInterruptionDuration`, `minInterruptionWords` → use `turnHandling.*` — [agent_session.ts](https://github.com/livekit/agents-js/blob/main/agents/src/voice/agent_session.ts)
- Node `RoomInputOptions`/`RoomOutputOptions` vs Python unified `RoomOptions` (since 1.3.1) — [Agent session](https://docs.livekit.io/agents/logic/sessions.md)
- Node ≥ 1.4.2 applies `filter_markdown`/`filter_emoji` to TTS by default — [Text & transcriptions](https://docs.livekit.io/agents/multimodality/text.md)

### Inferences

- None of the Node gaps block the audio-guide design. The most relevant is the missing `backchannelBoundary`, which makes adaptive mode a bit more error-prone at the start and end of each agent turn, and the inability to get the PTT transcript synchronously.
- The project's `^1.6.3` pin should be bumped toward 1.12.x to get the preemptive/StopResponse fix and the current `turnHandling` surface (check the changelog between versions before upgrading, per repo rules on pins).

### Gaps

- No exhaustive Node-vs-Python feature matrix found; the list above comes from per-page "Available in" badges.
