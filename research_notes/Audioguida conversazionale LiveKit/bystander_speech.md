# Bystander speech vs. a phone voice audioguide (LiveKit, web)

Context found in the repo (not a web source): `my-agent/src/main.ts` is a Node.js LiveKit agent that already uses Silero VAD (`activationThreshold: 0.6`), `turnHandling.interruption.mode: 'adaptive'` and ai-coustics `audioEnhancement({ model: 'quailL' })`, with an in-code comment noting that quailL "suppresses noise, not other voices, but is free". `src/models/stt.ts` sets `vadThreshold: 0.3`.

## Background voice cancellation (Krisp / ai-coustics): which models suppress other voices, cost, how "primary" is chosen, failure cases

### Takeaway

LiveKit now splits enhancement into "background noise suppression" (Krisp NC, ai-coustics QUAIL_L: free, keep ALL speech) and "voice isolation" (Krisp VIVA, ai-coustics Voice Focus QUAIL_VF_S/L: paid per minute, keep only the dominant voice). The current agent uses QUAIL_L, which by design does not remove a friend's voice. Voice isolation helps a lot (WER 117% -> 7-14% on LiveKit's sample) but chooses the "most dominant" voice, so a loud friend standing close, or someone who speaks first, can still get through.

### Cited Findings

- LiveKit docs define two categories: "Voice isolation: emphasizes the primary speaker and reduces competing speech or noise" vs "Background noise suppression: reduces non-speech noise like traffic, fans, and music"; voice isolation "works well when there is a single speaker" — [LiveKit noise & echo cancellation](https://docs.livekit.io/transport/media/noise-cancellation)
- Voice isolation models: ai-coustics Voice Focus S (`QUAIL_VF_S`), Voice Focus L (`QUAIL_VF_L`) ("Keeps the most dominant voice, even when it's quiet, distant, or reverberant"), Krisp VIVA ("Removes competing voices and background noise... optimized for single-speaker scenarios where cross-talk from nearby people could confuse transcriptions or turn detection"), Krisp VIVA telephony. All "incur an additional cost" — [LiveKit docs](https://docs.livekit.io/transport/media/noise-cancellation)
- Noise-only models, no extra cost: ai-coustics Quail (`QUAIL_L`, "machine-optimized audio enhancement for agent performance") and Krisp NC ("removes environmental background noise... while preserving all speech") — [LiveKit docs](https://docs.livekit.io/transport/media/noise-cancellation)
- LiveKit sample with a background conversation, Deepgram Nova 3 WER: Original 117.6%, QUAIL_VF_S 7.1%, QUAIL_VF_L 14.3%, Krisp VIVA 11.8%. With QUAIL_L the transcript still contained background words ("[Okay. I buy that with]"), Krisp NC too ("[That's an off time show? I just]") — [LiveKit docs](https://docs.livekit.io/transport/media/noise-cancellation)
- Documented Voice Focus trade-off: background speech can reach the transcript, "interrupt the agent, or delay its response" when (a) "Background voices are loud" or (b) "A background voice speaks before the primary speaker. The model keeps it until a more dominant speaker starts to talk." Mitigation: raise `enhancementLevel` (start 0.8; 1.0 removes more background speech but "also removes slightly more words when only one person is talking"); adjustable at runtime with `updateModelParameters` — [LiveKit docs](https://docs.livekit.io/transport/media/noise-cancellation)
- Krisp VIVA has `noiseSuppressionLevel` 0-100 (default 75), runtime adjustable via `setNoiseSuppressionLevel` in Node — [LiveKit docs](https://docs.livekit.io/transport/media/noise-cancellation)
- Node.js usage: `noiseCancellation: aiCoustics.audioEnhancement({ model: aiCoustics.EnhancerModel.QuailVfS })` or `krisp.voiceIsolation()` from `@livekit/agents-plugin-krisp` — [LiveKit docs](https://docs.livekit.io/transport/media/noise-cancellation)
- ai-coustics also exposes a built-in VAD adapter (`aic.vad()`) so Silero can be dropped — [LiveKit docs](https://docs.livekit.io/transport/media/noise-cancellation)
- Don't stack models: when agent-side NC/isolation is on, don't enable Krisp in the frontend (models trained on raw audio); WebRTC `noiseSuppression`/`echoCancellation` can stay on — [LiveKit docs](https://docs.livekit.io/transport/media/noise-cancellation)
- Frontend option: `@livekit/krisp-noise-filter` (web) supports Krisp NC and BVC models (BVC only on web among client SDKs); not supported on Safari < 17.4 (`isKrispNoiseFilterSupported()`); models downloaded at runtime — [LiveKit docs](https://docs.livekit.io/transport/media/noise-cancellation). An older-docs-based summary claimed BVC was agent-only; the current page lists BVC in the web package — [search summary of older LiveKit guides](https://docs.livekit.io/guides/enhanced-noise-cancellation/) (conflict; current page is authoritative)
- Pricing (LiveKit Cloud): background noise suppression included on all plans; voice isolation: Build 100 min included, Ship 1,000 min included then $0.0012/min, Scale 10,000 min then $0.0012/min — [LiveKit pricing via docs MCP](https://livekit.com/pricing#speaker-isolation)
- Audio sent through LiveKit Cloud can use these models "regardless of where your agent runs"; self-hosted SFU can use ai-coustics with its own API key (`Auth.aiCousticsApi(...)`), billed by ai-coustics — [LiveKit docs](https://docs.livekit.io/transport/media/noise-cancellation)
- ai-coustics Voice Focus 2.3 (blog dated Nov/Dec 2026): picks "the most dominant voice", "starts with the first speaker but switches to whoever becomes dominant"; 2.3 is deliberately "more permissive" than 2.2 (lets more background through to avoid deleting the user's words). Avg WER over 9 STT providers on 282 calls with background speakers: raw 33.2%, VF 2.2 L 18.5%, VF 2.3 L 18.3%; single quiet/distant speaker: raw 9.4%, 2.2 L 26.1%, 2.3 L 12.1%. On background-speaker calls 2.3 has more insertions (9.4% vs 5.0%) and fewer deletions (3.3% vs 7.3%). Models run on one CPU core, language-agnostic; model files ~2.8 MB (S) / 11.3 MB (L); 30-day free trial of the SDK — [ai-coustics blog](https://ai-coustics.com/blog/quail-voice-focus-2.3-primary-speaker-isolation)

### Inferences

- Swapping `quailL` for `QuailVfS` (or Krisp VIVA) is the single cheapest technical mitigation; at ~$0.0012/min it is negligible next to STT/TTS cost. VF_S scored best on LiveKit's own sample.
- "Dominance" is mostly loudness/proximity to the mic. A companion standing shoulder-to-shoulder, or a museum guide with a projected voice, can be as dominant as the user, so voice isolation reduces but does not solve the problem. 2.3's "permissive" tuning makes insertions (bystander words in transcript) more likely than 2.2.
- Because the agent already speaks first (narration), "a background voice speaks before the primary speaker" is a realistic failure: at the start of a user turn the model may lock onto whoever talks first.

### Gaps

- No published accuracy numbers for the "friend at 0.5-1 m" scenario specifically, nor for multilingual/Italian museum audio.
- Couldn't confirm whether the Node `@livekit/plugins-ai-coustics` version pinned in `my-agent` (^0.2.14) already ships the VF 2.3 model.

## Speaker verification, personalized VAD, target-speaker extraction

### Takeaway

No off-the-shelf, LiveKit-integrated "enrolled user voice" filter was found for the web. Personal VAD / target-speaker extraction is an active research area (2026 papers) but would be a custom build; enrollment is friction many users skip.

### Cited Findings

- Personal VAD extends VAD to three classes (non-speech, target speech, non-target speech) conditioned on a speaker embedding (d-vector) computed from enrollment recordings — [Ding et al., Personal VAD (arXiv 1908.04284)](https://arxiv.org/pdf/1908.04284)
- "Users often skip the enrollment process", so devices may have zero enrolled speakers; cascading separate VAD + speaker verification is "computationally inefficient and introduce[s] latency" — [arXiv 2204.03793](https://www.arxiv.org/pdf/2204.03793)
- 2026 work: HyWA (hypernetwork generating personalized weights for selected VAD layers, v2 Mar 2026) — [arXiv 2510.12947](https://arxiv.org/html/2510.12947v2); short-enrollment PVAD using a wake-word-length cue with self-augmented embeddings — [arXiv 2601.12769](https://arxiv.org/pdf/2601.12769v1)
- LiveKit's documented single-speaker tools are voice isolation (dominance-based, no enrollment) and, in multi-participant rooms, `session.room_io.set_participant(identity)` to listen to one participant (Python) — [LiveKit turns overview](https://docs.livekit.io/agents/logic/turns)

### Inferences

- A practical "poor man's enrollment" is implicit: the phone is held by the user, so proximity (dominance) is the de facto speaker selector that voice isolation already exploits.
- Building PVAD in-browser would require an embedding model (ONNX/WASM) plus a custom track processor; effort and battery cost are high relative to UX alternatives (push-to-talk) below.

### Gaps

- No production-grade browser SDK for speaker verification/target-speaker extraction tied to LiveKit was found; no vendor pricing.

## Addressee detection: was the utterance meant for the assistant?

### Takeaway

LiveKit's interruption is triggered by audio (VAD/adaptive model) before words are known, so semantic filters can only stop the _reply_, not the _interruption_. Use them together: an `onUserTurn` decision guardrail (or `onUserTurnCompleted` + `StopResponse`) to ignore off-topic/not-directed speech, plus `resumeFalseInterruption` to resume narration. Research (Apple) shows multimodal (audio + text) device-directed detection works markedly better than text alone.

### Cited Findings

- `onUserTurnCompleted` runs after the user turn ends and before the reply; throwing `voice.StopResponse()` aborts the reply ("e.g. in a push-to-talk interface") — [LiveKit pipeline nodes](https://docs.livekit.io/agents/logic/nodes)
- Decision guardrails (beta, Node & Python): `beta.DecisionGuardrail(session, { model: 'openai/gpt-6-luna-decisions' })`, `guardrail.onUserTurn({ decisions: { ... llm.Probability('...') } })(handler)`; handler can return `BlockResponse` ("the agent doesn't reply to the turn"), `SteerResponse` or `undefined`. `eager: true` (default) evaluates while the user speaks; a check "never delays the reply for more than 1 second by default"; `input: 'history'` includes prior context; `onError` default `allow`. Only one guardrail per session; runs after `onUserTurnCompleted` — [LiveKit decisions](https://docs.livekit.io/agents/logic/decisions)
- Decision model prices (per 1M input tokens): GPT-6 Luna (Decisions) $0.10, Gemini Decision 2 $0.10, Microsoft Decision 1.1 $0.042 — [LiveKit pricing via docs MCP](https://livekit.com/pricing)
- Interruption mechanics: with VAD present, "VAD is the signal, and interim transcripts from STT don't trigger an interruption"; in `adaptive` mode the framework gates VAD and re-enables it once the detector identifies "a genuine interruption rather than a backchannel"; `min_duration` and `min_words` filter interruptions in either mode — [LiveKit turns overview](https://docs.livekit.io/agents/logic/turns)
- Adaptive interruption model is acoustic: distinguishes barge-ins from backchannels ("uh-huh", "okay"); it is not described as detecting who speech is addressed to. Free on LiveKit Cloud-hosted agents; self-hosted gets a dev allowance then $1.20/1,000 requests; falls back to VAD when unavailable. Default `backchannel_boundary` cooldown (1.0 s, 1.0 s) uses plain VAD in the first second of agent speech (Python) — [LiveKit adaptive interruption](https://docs.livekit.io/agents/logic/turns/adaptive-interruption-handling), [pricing](https://livekit.com/pricing)
- False interruptions: if VAD interrupted but the transcript is empty, `resumeFalseInterruption: true` + `falseInterruptionTimeout` (ms in Node) resumes speech "from where it left off" — [LiveKit turns overview](https://docs.livekit.io/agents/logic/turns)
- Uninterruptible speech: `session.say(text, { allowInterruptions: false })` or `generateReply({ allowInterruptions: false })`; `discard_audio_if_uninterruptible` drops buffered user audio while the agent speaks uninterruptibly; `handle.interrupt(true)` forces a stop (e.g. from a UI button) — [LiveKit turns overview](https://docs.livekit.io/agents/logic/turns)
- Manual turn control (`turnDetection: 'manual'`, `session.input.setAudioEnabled`, `commitUserTurn`, `clearUserTurn`, `interrupt`) via RPC `start_turn`/`end_turn`/`cancel_turn` is LiveKit's documented push-to-talk pattern — [LiveKit turns overview](https://docs.livekit.io/agents/logic/turns)
- Apple ICASSP 2024: an LLM combining acoustic features, ASR decoder signals and lexical text for device-directed speech detection; "relative equal-error-rate improvements over text-only and audio-only models of up to 39% and 61%"; LoRA + bigger LLM up to 18% further relative EER reduction — [arXiv 2403.14438](https://arxiv.org/abs/2403.14438); resource-efficient variant with frozen LLM — [Apple ML Research](https://machinelearning.apple.com/research/data-resource-efficient); SELMA (2025) jointly does voice trigger, DDSD and ASR in one audio-LLM — [arXiv 2501.19377](https://arxiv.org/html/2501.19377v2)
- Decision models can also take audio (`capabilities.inputModalities` includes `"audio"`, e.g. Hume plugin) — [LiveKit decisions](https://docs.livekit.io/agents/logic/decisions)

### Inferences

- Bystander speech with real words is NOT a "false interruption" (transcript non-empty), so `resumeFalseInterruption` alone won't resume narration; the app would need custom logic: on a guardrail block, re-queue the remaining narration (track position via transcription timestamps).
- For the description narration, the robust pattern is `allowInterruptions: false` + `discard_audio_if_uninterruptible` while narrating, and an explicit UI "Ask/Stop" control that calls `interrupt(true)`. This makes accidental speech harmless during narration at the cost of voice barge-in.
- A text-only "is this addressed to the guide about the artwork?" decision probability is cheap (~tens of tokens/turn at $0.04-0.10/1M) but text-only DDSD is the weakest variant per Apple's results; short ambiguous utterances ("what is that?") said to a friend will pass.

### Gaps

- No published accuracy for LiveKit decision guardrails on addressee detection; thresholds must be tuned on own transcripts.
- Not verified whether Node `onUserTurn` guardrail blocks also prevent the turn being added to chat history.

## Wake word vs push-to-talk vs hold-to-talk vs tap-to-talk in a noisy public space

### Takeaway

Explicit activation (tap- or hold-to-talk) is the only option that fully removes bystander false triggers without extra models; LiveKit supports it natively (manual turn control). In-browser wake words are now feasible with LiveKit WakeWord 2.0 (free, ONNX, custom phrase training), but add false alarms (~0.5/h at 89% recall on the vendor benchmark), a 7 MB model and continuous mic/CPU use. Picovoice's free tier was reportedly ended in mid-2026 ($899/month next tier).

### Cited Findings

- LiveKit WakeWord 2.0: local detection in browser via `@livekit/wakeword` + `onnxruntime-web`; standard model 7 MB, 89% detection at 0.5 false alarms/hour, 16.5 ms CPU per second of audio; micro 451 KB, 78%. Custom phrases trained with generated TTS speech (`livekit-wakeword setup/train`, LiveKit Cloud Build plan enough, ~11 min on one GPU), multilingual with `--language it` (hard negatives auto-generated only for English). Benchmark uses LiveKit TTS "which might favor LiveKit models". Not compatible with earlier openWakeWord-based models — [LiveKit wakeword docs](https://docs.livekit.io/agents/multimodality/audio/wakeword)
- openWakeWord has community browser ports with onnxruntime-web — [Deep Core Labs](https://deepcorelabs.com/open-wake-word-on-the-web), [openwakeword-wasm-browser](https://www.pkgstats.com/pkg:openwakeword-wasm-browser)
- Picovoice: free tier (3 users) launched 2021; next tier $899/month for up to 1,000 MAU — [Hackster](https://www.hackster.io/news/picovoice-launches-completely-free-usage-tier-for-offline-voice-recognition-for-up-to-three-users-e1eafbc97bb0); a Home Assistant community post says Picovoice confirmed Free Tier AccessKeys stop working after June 30, 2026 — [HA community](https://community.home-assistant.io/t/fyi-picovoice-confirmed-free-tier-accesskeys-will-stop-working-after-june-30-2026/1012744) (secondary source, not verified on Picovoice's site); `@picovoice/porcupine-web` requires an AccessKey — [npm](https://www.npmjs.com/package/@picovoice/porcupine-web)
- LiveKit manual turn control is the documented push-to-talk; `cancel_turn` discards a turn without reply — [LiveKit turns overview](https://docs.livekit.io/agents/logic/turns)

### Inferences

- Tap-to-talk (tap to open mic for one turn, auto end by turn detector or tap again) suits a museum: one hand holds the phone, no sustained press, and narration can be voice-uninterruptible. Hold-to-talk gives the cleanest boundaries (best for crowded rooms) but is awkward while walking/holding the phone.
- A wake word must be spoken aloud in a quiet gallery, which is socially awkward and still has false alarms from other visitors; combined with an always-on mic it also raises privacy/battery concerns.
- Hybrid: open-mic "conversation mode" right after the agent asks a question (short window), otherwise mic muted; mute status visible.

### Gaps

- No empirical UX study found comparing these modes for museum audioguides specifically.

## Echo / self-interruption on phones without headphones (browser AEC)

### Takeaway

Browser AEC is generally adequate on Android Chrome, but iOS Safari has a history of echo and audio-quality issues with an open mic; an Oct 2026 WebKit regression (iOS 27.0-27.0.1) makes all playback crackle while an echo-cancelled mic is open, reportedly fixed in iOS 27.2. Turning AEC off routes output to the quiet earpiece on iOS, so it is not a fix. Muting the mic during narration (or making narration uninterruptible) sidesteps echo entirely.

### Cited Findings

- WebKit bug 326286 "REGRESSION (iOS 26.2 - 27): Audio output crackles while getUserMedia mic capture with echo cancellation is active": reported 2026-10-04, status NEW, affects Web Audio, `<audio>` and remote WebRTC audio; with `echoCancellation: false` output moves to the earpiece at lower volume; workaround `RTCRtpSender.replaceTrack()` with a non-AEC track; a reporter says iOS 27.2 fixed it (2026-11-23, unconfirmed); not reproduced on macOS/Android; Radar rdar://189580741 — [WebKit Bugzilla 326286](https://bugs.webkit.org/show_bug.cgi?id=326286)
- Related: degraded audio quality with mic enabled on iOS — [WebKit bug 311451](https://bugs.webkit.org/show_bug.cgi?id=311451)
- OpenAI developer community thread "Realtime API Echo Cancellation Bug on iOS Safari": the assistant responds to itself on iOS Safari (page returned 403 when fetched; content from search snippet only) — [OpenAI community](https://community.openai.com/t/realtime-api-echo-cancellation-bug-on-ios-safari/1075890)
- LiveKit recommends leaving WebRTC `echoCancellation`/`noiseSuppression` on when not using enhanced NC, and says standard echo cancellation can stay on alongside agent-side models — [LiveKit docs](https://docs.livekit.io/transport/media/noise-cancellation)

### Inferences

- Since the agent already narrates long descriptions, echo-induced self-interruption is most likely exactly during narration on iOS speakerphone; `allowInterruptions: false` + `discard_audio_if_uninterruptible` (or muting the mic track client-side during narration) neutralizes it.
- Pre-recorded/TTS description audio played from the page (not through the agent) with mic closed avoids both echo and bystander interruptions for the non-conversational part.

### Gaps

- No quantitative AEC comparison for iOS Safari vs Android Chrome found; no Chromium bug specific to Android speakerphone AEC with voice agents surfaced in this search.
