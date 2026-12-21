# Operational risks of a LiveKit realtime voice agent (Groq Whisper STT + LLM + Fish Audio TTS) in a museum mobile web app

Context checked in the repo (not a web source): the existing agent lives in `my-agent/` (Node.js, `@livekit/agents`). `my-agent/src/main.ts` builds an STT fallback chain `[createWhisperLargeV3Turbo() (Groq, via openai.withGroq), createUniversal_3_5Pro() (AssemblyAI)]`, Silero VAD prewarmed, Fish Audio TTS (`createFishAudio2_1ProFree`), LLM `openai/gpt-oss-120b` on Groq (`my-agent/src/models/llm.ts`). Group tours already use one LiveKit room per group (`docs/group-tours.md`, `src/features/group-tours/`), with `livekit-client` loaded only once the device is in a group, and "LiveKit keeps only the newest connection" per identity.

Prices below come from the LiveKit Docs MCP `get_pricing_info` tool, read 2026-12-19 (it mirrors https://livekit.io/pricing).

## 1. Cost: LiveKit Cloud agent minutes, participant minutes, free tier, hosting vs self-hosting, idle time

### Takeaway

On LiveKit Cloud the dominant fixed cost is the agent session ($0.01/min, billed while the agent is in the room, whether anyone speaks or not); Groq Whisper and Fish Audio bill only for audio actually transcribed/synthesized. A session left open for a whole visit costs ~$0.60/hour in agent minutes alone, so the agent must be dispatched on demand and torn down after inactivity; the free Build plan's 5 concurrent agent sessions is the real blocker for a museum.

### Cited Findings

- Plans: Build $0/mo, Ship from $50/mo, Scale from $500/mo, Enterprise custom — [LiveKit pricing via Docs MCP](https://livekit.io/pricing)
- Agent session minutes (agents deployed on LiveKit Cloud): Build 1,000 min included; Ship 5,000 included then $0.01/min; Scale 50,000 included then $0.01/min — [LiveKit pricing](https://livekit.io/pricing)
- Concurrent agent sessions: Build 5, Ship 20, Scale "up to 600 (starts at 50, request more via dashboard)"; agent deployments 1 / 2 / 4 — [LiveKit pricing](https://livekit.io/pricing)
- Cold start prevention: No on Build, Yes on Ship and up (i.e. first dispatch on Build can be slow) — [LiveKit pricing](https://livekit.io/pricing)
- WebRTC participant minutes: Build 5,000 included; Ship 150,000 then $0.0005/min; Scale 1.5M then $0.0004/min. Note on the table: "Self-hosted agents count against WebRTC participant minutes." Concurrent connections: 100 / 1,000 / 5,000 — [LiveKit pricing](https://livekit.io/pricing)
- Downstream data: Build 50 GB, Ship 250 GB then $0.12/GB — [LiveKit pricing](https://livekit.io/pricing)
- Pricing calculator fixed rates: agent session $0.01/min; "connection and data transfer" estimate $0.001/min; observability (recording + ~100 log entries/min) $0.01/min if enabled — [LiveKit pricing calculator assumptions](https://livekit.io/pricing)
- Calculator default load assumptions: LLM 3,000 input / 175 output tokens per minute; TTS 600 characters per minute — [LiveKit pricing](https://livekit.io/pricing)
- Turn detector (multimodal EOT) and adaptive interruption: free for agents hosted on LiveKit Cloud; self-hosted agents get a development allowance then pay $0.50 per 1,000 EOT requests and $1.20 per 1,000 adaptive-interruption requests (Ship/Scale), or on Build "fall back to local models" — [LiveKit pricing](https://livekit.io/pricing). Adaptive mode is the default only for Cloud-deployed / dev-mode agents; self-hosted must set `mode: "adaptive"` explicitly — [LiveKit turns overview](https://docs.livekit.io/agents/logic/turns/)
- Voice isolation (Krisp VIVA / ai-coustics Voice Focus): Build 100 min, Ship 1,000 min then $0.0012/min; background noise suppression included on all plans — [LiveKit pricing](https://livekit.io/pricing)
- LiveKit Inference alternatives (if not using own Groq/Fish keys): Fish Audio S2/S2.1/S3 Pro TTS $15 per 1M chars; Fish Audio Transcribe Stream 2 STT $0.002/min; AssemblyAI Universal-Streaming(-Multilingual) $0.0025/min; Inference credits Build $2.50, Ship $5 — [LiveKit pricing](https://livekit.io/pricing)
- Groq Whisper Large v3 Turbo: $0.04 per hour of audio, minimum 10 s billed per request — [Groq model page](https://console.groq.com/docs/model/whisper-large-v3-turbo), [Groq pricing](https://groq.com/pricing); a Jan-2025 Groq PDF mentions a 30 s minimum instead — [Groq ASR guide](https://groq.humain.ai/GroqDocs/Groq%20ASR%20Model%20Guide.pdf) (conflict, verify on console)
- Fish Audio API: TTS billed per million UTF-8 bytes, $15/M for S1 and S3 Pro; transcription $0.36/audio hour; ~1M bytes ≈ 12 hours of speech — [Fish Audio pricing docs](https://docs.fish.audio/developer-guide/models-pricing/pricing-and-rate-limits)
- Self-hosting: agent server is a container that registers over an outbound WebSocket (no inbound ports); LiveKit recommends 4 cores / 8 GB per agent server for 10–25 concurrent jobs; a load test ran 30 VAD agents on one 4-core/8 GB box (~3.8 cores, ~2.8 GB); rollout needs a long grace period ("10+ minute") so conversations finish — [LiveKit self-hosted deployments](https://docs.livekit.io/deploy/custom/deployments/)
- Inactivity: `user_away_timeout` (default 15 s) marks the user "away"; docs show pattern: on away, ask if they're still there, then shut the session down — [LiveKit agent sessions](https://docs.livekit.io/agents/logic/sessions/), [events reference](https://docs.livekit.io/reference/agents/events/)
- A room closes automatically when the last non-agent participant leaves; a client that dies without `disconnect()` disappears after 15 s — [LiveKit connecting](https://docs.livekit.io/intro/basics/connect/)

### Inferences

- Worked example (Ship plan, Cloud-hosted agent, own Groq/Fish keys): an open session costs ≈ $0.01 (agent) + $0.0005 (visitor WebRTC) ≈ $0.0105/min regardless of speech ⇒ ≈ $0.63 per hour-long visit if the agent stays connected; Groq STT for, say, 20 utterances × 10 s minimum ≈ 200 s ≈ $0.0022; TTS for reading 10 artwork descriptions of ~1,500 chars ≈ 15–18 KB (Italian accented letters are 2 bytes) ≈ $0.25. So agent idle time, and TTS of long descriptions, dominate — not STT.
- Self-hosted agent: no $0.01/min, but the agent becomes a second WebRTC participant (2 × $0.0005/min) plus EOT/adaptive-interruption per-request fees after the dev allowance; it also conflicts with the project's deploy constraints (standalone Next.js in a container with one entrypoint) — the agent would need a separate host anyway.
- Groq Whisper is batch per VAD segment, so silence costs nothing on the STT side; a streaming STT (AssemblyAI fallback, LiveKit Inference STT priced per minute) bills while the stream is open, so a fallback to streaming STT during a long idle session would start costing per minute.
- Cost-control pattern: dispatch the agent only when the visitor opens the conversational modal / taps "ask", end the job (`session.shutdown` / delete room) after N seconds "away" or when the modal closes, and play the artwork description as a pre-generated/cached audio file (Fish TTS once per content+language, served from CDN) instead of streaming it through the agent each time.
- Build's 5 concurrent agent sessions and 1,000 agent minutes (~16 h) are fine for development only; a school group of 25 would need Ship (20) or Scale (50+).

### Gaps

- Exact Groq price for `openai/gpt-oss-120b` in Dec 2026 not verified (not on the fetched pages).
- Whether AssemblyAI direct streaming bills per open-session second (vs per audio sent) was not verified in this pass.
- Whether LiveKit bills agent session minutes while the agent is idle in the room but the user track is muted was not stated explicitly; the calculator's per-minute model implies yes.

## 2. Latency and network in museums; WebRTC reconnection; TURN/TLS

### Takeaway

LiveKit Cloud handles hostile networks (UDP → TURN/UDP → ICE/TCP → TURN/TLS on 443) and auto-reconnects (ICE restart, then full rejoin), but every fallback adds latency, and a dead zone mid-answer means a cut answer; the UI needs explicit reconnecting/offline states and a non-realtime fallback (cached description audio, text Q&A).

### Cited Findings

- Connection order: ICE/UDP → TURN/UDP 3478 → ICE/TCP (UDP blocked: VPN/corporate firewall) → TURN/TLS (only outbound TLS allowed). LiveKit Cloud provides and maintains TURN/TLS servers — [LiveKit connecting](https://docs.livekit.io/intro/basics/connect/)
- "To firewalls, TLS traffic looks no different from regular HTTPS traffic" — TURN/TLS gives the broadest coverage — [LiveKit self-hosting deployment](https://docs.livekit.io/transport/self-hosting/deployment/)
- On network changes (Wi-Fi ↔ cellular, poor coverage) LiveKit reconnects the signaling WebSocket and does an ICE restart, usually with minimal disruption; if that fails it does a full reconnection (emits `Reconnecting`/`Reconnected`, equivalent to leaving and rejoining, tracks republished). Connection quality `Lost` surfaces earlier — [LiveKit connecting](https://docs.livekit.io/intro/basics/connect/)
- Media transport marketed "under 250 ms" worldwide, 99.99% uptime on all plans — [LiveKit pricing](https://livekit.io/pricing)
- LiveKit Cloud uses geographic affinity to match users and agent servers in the closest region; region pinning only on Scale and up — [self-hosted deployments](https://docs.livekit.io/deploy/custom/deployments/), [pricing](https://livekit.io/pricing)

### Inferences

- Captive-portal Wi-Fi: before the visitor accepts the portal, WebSocket/WebRTC fail entirely; the app should detect failure of the token fetch / `room.connect` and explain it, not spin.
- Pipeline latency adds up: VAD endpointing + Groq batch STT (one HTTP round trip per utterance to US) + LLM on Groq (US) + Fish TTS (first-audio latency) + WebRTC; any TURN/TLS fallback adds TCP head-of-line blocking. Expect noticeably higher turn latency than a streaming STT pipeline; a "thinking" state is mandatory.
- Thick walls / basements: a full reconnect mid-turn loses the in-flight reply; the agent should be able to resume ("you were asking about…") from chat context kept server-side for the session.

### Gaps

- No museum-specific measurements of WebRTC success rates or RTT were found.
- Groq/Fish Audio regional endpoints (EU latency) not documented in the sources found.

## 3. Mobile browser constraints (iOS Safari audio session, autoplay, mic permission, background, Bluetooth)

### Takeaway

iOS Safari is the main risk: opening the mic switches the audio session to play-and-record, which lowers playback volume / routes to the earpiece and degrades output quality (mono, lower sample rate, AirPods tinny), a long-standing unresolved WebKit issue still open on iOS 26/27; the mic stops in the background / on screen lock for home-screen web apps, and permission can be re-prompted. Keep the mic closed while listening to narration and open it only on explicit push-to-talk.

### Cited Findings

- WebKit bug 311451 (Apr 2026, iOS/iPadOS Safari 26, still NEW, P2): after `getUserMedia()` for the mic while audio plays, output loses quality (reduced sample rate, stereo → mono); on AirPods background audio becomes tinny/crackly; persists in iOS/macOS 27 betas (Jul 2026); Oct 2026 comment says it is audible crackling on iOS 27 (tracked as bug 326286); no workaround listed — [WebKit bug 311451](https://bugs.webkit.org/show_bug.cgi?id=311451)
- WebKit bug 218012: volume drop when mic permission is accepted; reports of audio going to the earpiece instead of the bottom speaker; iOS 15 regression reduced volume to ~1/2–2/3 — [WebKit 218012](https://bugs.webkit.org/show_bug.cgi?id=218012), [WebKit 230902](https://bugs.webkit.org/show_bug.cgi?id=230902)
- Output device cannot be chosen from web code on iOS Safari — [Apple Developer Forums 747942](https://developer.apple.com/forums/thread/747942)
- Audio Session API: `navigator.audioSession.type` values `auto`, `playback`, `transient`, `transient-solo`, `ambient`, `play-and-record`; experimental — [MDN AudioSession.type](https://developer.mozilla.org/docs/Web/API/AudioSession/type), [W3C Audio Session](https://w3c.github.io/audio-session/)
- Safari implements only `type` (no `state`); grabbing the mic switches the type to play-and-record automatically; reported workaround: set `play-and-record` before capture and back to `playback` after, or `playback` then `auto` to force a reroute/reset — [WebKit bug reports via search](https://bugs.webkit.org/show_bug.cgi?id=264473), [WebKit 271305](https://bugs.webkit.org/show_bug.cgi?id=271305) (user reports, not official; verify on current iOS)
- On iOS 17.4 play-and-record pauses audio from other apps when the mic is accessed — [WebKit 282939](https://bugs.webkit.org/show_bug.cgi?id=282939) (as summarized by search; not fetched)
- Home-screen (standalone) web apps: permission prompt repeats on route/hash change and after ~90 s of inactivity between `getUserMedia` calls — [WebKit 215884](https://bugs.webkit.org/show_bug.cgi?id=215884), [Apple forums 788518](https://developer.apple.com/forums/thread/788518)
- Installed web apps lose the mic when backgrounded or the screen locks; Safari itself reportedly keeps access — [WebKit 204681 / related](https://bugs.webkit.org/show_bug.cgi?id=204681); non-Safari iOS browsers kill audio in background — [WebKit 239602](https://bugs.webkit.org/show_bug.cgi?id=239602)
- A second `getUserMedia` (same or other page) mutes the first stream; `getUserMedia` from a background tab hangs until visible — [WebKit 179964 / 233315 via search](https://bugs.webkit.org/show_bug.cgi?id=233315)
- iOS 26.x WebRTC mic-grant problem still reported — [WebKit 319706](https://bugs.webkit.org/show_bug.cgi?id=319706)

### Inferences

- Narration (reading the artwork description) should be plain media playback (`<audio>` / Media Session, `audioSession.type = "playback"`), with the mic not captured; switch to play-and-record only during an explicit "ask" turn, then switch back. This also sidesteps the "friend talks → narration interrupted" problem at the platform level.
- Bluetooth: once the mic is open, AirPods/BT headsets move from A2DP to the hands-free (HFP) profile — consistent with bug 311451's "tinny" AirPods reports; another reason to keep the mic closed during narration. (HFP switch itself not documented in a fetched primary source.)
- Autoplay: agent audio arrives as a WebRTC track; playback must be unlocked by a user gesture (LiveKit `room.startAudio()` on tap). Starting the conversation from a tap satisfies this.
- Screen lock while walking between rooms will cut the mic (and possibly the WebRTC session) — disconnect proactively on `visibilitychange` hidden and reconnect on return rather than fight it.

### Gaps

- No primary Apple/WebKit doc on autoplay rules for WebRTC remote tracks was fetched in this pass.
- No authoritative source found on Android Chrome equivalents (BT SCO switch, volume behavior).

## 4. Privacy / GDPR (EU, Italy)

### Takeaway

A voice assistant in a public space almost certainly needs a DPIA (EDPB), must minimize bystander voice capture, set short retention, and handle minors (Italy: digital consent age 14). STT, LLM and TTS providers (Groq, Fish Audio, LiveKit) are US processors without documented EU-only processing on lower plans, so transfers rely on DPAs/SCCs or the EU-US DPF and must be in the DPIA. Push-to-talk is the strongest minimization measure.

### Cited Findings

- EDPB Guidelines 02/2021 on virtual voice assistants, final v2.0 adopted 7 July 2021 — [EDPB](https://www.edpb.europa.eu/our-work-tools/our-documents/guidelines/guidelines-022021-virtual-voice-assistants_en)
- Processing to execute the user's request is "strictly necessary" → exempt from prior consent under Art. 5(3) ePrivacy; consent needed for any other purpose (e.g. model improvement) — [EDPB 02/2021 PDF, exec. summary](https://www.edpb.europa.eu/system/files/2021-07/edpb_guidelines_202102_on_vva_v2.0_adopted_en.pdf)
- Accidental activation: "unlikely" that Art. 5(3) exceptions apply and it cannot be valid consent; accidentally collected data should be deleted (para. 30) — [EDPB 02/2021](https://www.edpb.europa.eu/system/files/2021-07/edpb_guidelines_202102_on_vva_v2.0_adopted_en.pdf)
- "Voice data is inherently biometric personal data"; when processed to uniquely identify a person, Art. 9 derogation required (para. 31) — [EDPB 02/2021](https://www.edpb.europa.eu/system/files/2021-07/edpb_guidelines_202102_on_vva_v2.0_adopted_en.pdf)
- Recordings may contain other individuals' voices or background noise; designers "should therefore consider technologies filtering the unnecessary data and ensuring that only the user voice is recorded"; non-registered and accidental users must be informed — [EDPB 02/2021](https://www.edpb.europa.eu/system/files/2021-07/edpb_guidelines_202102_on_vva_v2.0_adopted_en.pdf)
- DPIA: "very likely that VVA services fall into the categories and conditions identified as requiring a DPIA" (para. 141) — [EDPB 02/2021](https://www.edpb.europa.eu/system/files/2021-07/edpb_guidelines_202102_on_vva_v2.0_adopted_en.pdf)
- Retention tied to each purpose; ask "Is it necessary to store the voice data once the transcription has been stored?"; indefinite retention violates storage limitation (paras. 95–98) — [EDPB 02/2021](https://www.edpb.europa.eu/system/files/2021-07/edpb_guidelines_202102_on_vva_v2.0_adopted_en.pdf)
- Children: with consent as legal basis, Art. 8 GDPR (16, Member States may lower to 13) requires parental consent below the threshold; invest in parental controls (paras. 91–94) — [EDPB 02/2021](https://www.edpb.europa.eu/system/files/2021-07/edpb_guidelines_202102_on_vva_v2.0_adopted_en.pdf)
- Italy: threshold is 14 years (art. 2-quinquies Codice privacy); information for minors must be in clear, simple language — [Garante, Minori](https://www.garanteprivacy.it/temi/minori), [art. 2-quinquies commentary](https://leggeinchiaro.it/articolo-2-quinquies-codice-privacy-consenso-del-minore-in-relazione-ai-servizi-della-societa-dell-informazione/)
- Garante's "Assistenti digitali (Smart Assistant)" page (Mar 2021 leaflet) with advice incl. on minors — [Garante, Assistenti digitali](https://www.garanteprivacy.it/web/guest/temi/assistenti-digitali)
- Garante provvedimento 3 July 2026 (n. 487, Character.AI) requires privacy by design, DPIA and age verification for AI services used by minors — [Garante doc. 10269571](https://www.garanteprivacy.it/home/docweb/-/docweb-display/docweb/10269571) (summary from secondary source ecnews.it; not read in full)
- Groq: all customers can enable Zero Data Retention in Data Controls; customer data retained in GCP buckets in the United States; GDPR DPA available; no EU region documented — [Groq "Your data"](https://console.groq.com/docs/your-data), [Groq DPA](https://console.groq.com/docs/legal/customer-data-processing-addendum)
- Fish Audio: ZDR not default, only under enterprise agreement; data stays in US by default (latter from competitor Soniox, possibly biased) — [Fish Audio enterprise](https://fish.audio/enterprise/), [Soniox comparison](https://soniox.com/alternative/tts/fish-audio)
- LiveKit Cloud: standard DPA on all plans, custom on Enterprise; region pinning and SOC 2 reports only on Scale+; LiveKit Inference offers zero data retention on all plans; agent session recordings (observability) are on by default allowance (1,000 min on Build) — [LiveKit pricing](https://livekit.io/pricing)

### Inferences

- Push-to-talk (or tap-to-ask with a visible listening window) makes the processing clearly "requested by the user", drastically reduces bystander capture, and avoids the accidental-activation problem the EDPB flags; open-mic hands-free mode in a gallery is the riskiest design.
- Turn off LiveKit agent session recording/observability audio in production (or set short retention) and do not store raw audio; keep only transient transcripts in the session.
- TTS input (artwork text, LLM output) contains little personal data; STT audio is the sensitive flow (Groq, US). Enable Groq ZDR; document SCC/DPF transfer basis in the DPIA.
- Family tours: the account holder (adult) should enable the voice feature; show an in-app notice that the mic captures surrounding voices and that children should not use it unsupervised.

### Gaps

- Groq/Fish Audio/LiveKit EU-US Data Privacy Framework certification status not checked.
- The Garante's full text on voice assistants and the 2026 Character.AI decision were not read in full.
- EU AI Act transparency duties (Art. 50: disclose AI interaction / synthetic audio, applicable from Aug 2026) not researched in this pass.

## 5. Multilingual: STT language detection vs fixed language; EU language coverage

### Takeaway

Pass a fixed language (the app already knows the UI language) rather than auto-detecting: the LiveKit Groq plugin defaults to `language="en"`, and auto-detection on short museum utterances is error-prone. Whisper covers most EU languages but quality varies; Fish Audio's officially listed TTS languages (13) do not cover all 24 EU languages, though newer models claim 80+.

### Cited Findings

- LiveKit Groq STT plugin: `model` default `whisper-large-v3-turbo`, `language` default `en`, optional `prompt` (max 224 tokens) to guide spelling of unfamiliar words — [LiveKit Groq STT](https://docs.livekit.io/agents/models/stt/groq/)
- Fish Audio models overview lists 13 languages (EN, ZH, JA, DE, FR, ES, KO, AR, RU, NL, IT, PL, PT); the S2 changelog claims 80+; Home Assistant integration lists 8 — [Fish Audio models overview](https://docs.fish.audio/developer-platform/models-pricing/models-overview), [Fish changelog](https://docs.fish.audio/changelog), [Home Assistant](https://www.home-assistant.io/integrations/fish_audio/)
- LiveKit Fish Audio TTS plugin accepts a `language` parameter; default model `s3-pro` — [LiveKit fishaudio reference](https://docs.livekit.io/reference/python/livekit/plugins/fishaudio/)
- The LiveKit turn detector model supports a limited set of languages; VAD-only mode is recommended for languages it doesn't cover — [LiveKit turns overview](https://docs.livekit.io/agents/logic/turns/)

### Inferences

- Use the Whisper `prompt` with the artwork title, artist and museum proper nouns to improve recognition of names.
- For EU languages missing from Fish's confirmed list (e.g. Maltese, Irish, Baltic languages, Greek, Bulgarian…), plan a fallback TTS or disable voice chat in those locales.

### Gaps

- Per-language Whisper large-v3-turbo WER for all 24 EU languages not fetched.
- Which exact language list applies to Fish S2.1 Pro / S3 Pro was not confirmed (sources conflict).

## 6. Concurrency with the group-tour LiveKit room; one agent per group?

### Takeaway

A browser can hold two independent `Room` objects, but on iOS only one mic capture is live at a time (a second `getUserMedia` mutes the first) and LiveKit drops duplicate identities within a room. Simplest: a separate, short-lived 1:1 agent room per visitor; a shared agent in the group room is possible (agent can listen to one chosen participant) but turns it into a group conversation with cross-talk and shared cost.

### Cited Findings

- Each participant identity must be unique per room; a duplicate join disconnects the older one (`DUPLICATE_IDENTITY`) — [LiveKit connecting](https://docs.livekit.io/intro/basics/connect/); the project's group tours rely on this ("LiveKit keeps only the newest connection") — `docs/group-tours.md`
- 1:1 agent apps are recommended to use Session APIs (token, connection, agent lifecycle) — [LiveKit connecting](https://docs.livekit.io/intro/basics/connect/)
- In a multi-participant room, an agent can route input to the participant who started a push-to-talk turn via `session.room_io.set_participant(caller_identity)` (Python) — [LiveKit turns overview](https://docs.livekit.io/agents/logic/turns/)
- iOS: a second `getUserMedia` mutes the first stream — [WebKit bug reports](https://bugs.webkit.org/show_bug.cgi?id=233315)
- Concurrent agent sessions limits (5 / 20 / 50–600) and concurrent connections (100 / 1,000 / 5,000) per plan — [LiveKit pricing](https://livekit.io/pricing)

### Inferences

- Per-visitor agent rooms: 1 agent session per active asker; with on-demand dispatch, a 25-person group rarely has 25 simultaneous askers, but peaks could exceed Ship's 20.
- One shared group agent: 1 agent session for the group (cheaper) and the guide/host could moderate, but audio from the agent would play on every phone (or only the host's), questions become public, and bystander privacy gets worse. Plausible only as a "host asks, everyone hears" mode.
- The group room doesn't publish mic audio today (it uses attributes/data), so a second room for the agent does not compete for the mic on the same device.

### Gaps

- No LiveKit doc fetched that explicitly confirms support/limits for multiple simultaneous `Room` connections in one browser tab.
