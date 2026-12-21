# Live voice-conversation UX in consumer AI apps (start session + mute/unmute toggle)

Research date: 2026-12-20. Several help pages carry no publication date; where a page describes behavior "now", it is cited as current as of the fetch date. Reddit threads were not reachable or surfaced; the OpenAI community forum surfaced in search but returned HTTP 403 to fetch, so forum claims below come from search snippets only (flagged).

## 1. How does a session start and end? Is the mic open by default?

### Takeaway

Every major app uses the same shape: a dedicated voice button next to the text input opens a persistent voice session in which the mic is open (hands-free) by default, and an explicit End/Stop/X control closes it and leaves a text transcript in the chat. Background/lock-screen continuation is an opt-in setting (ChatGPT, Gemini).

### Cited Findings

**Claude (Anthropic)**

- Web/desktop: tap the sound-wave icon in the lower right of the chat window; mobile: voice mode icon next to the microphone icon in the input field. "Claude will remain in voice mode until you click the 'Stop' button." — [Claude Help: Use voice mode](https://support.claude.com/en/articles/11101966-use-voice-mode)
- Default is hands-free: "Claude listens continuously and responds to natural pauses in your speech." — [Claude Help](https://support.claude.com/en/articles/11101966-use-voice-mode)
- Available on all plans on mobile, desktop and web, plus Apple Watch; voice "tasks" on Pro/Max/Ultra/Team incl. CarPlay. Voice counts against normal plan usage limits. — [Claude Help](https://support.claude.com/en/articles/11101966-use-voice-mode)
- Academy tutorial: "Go hands-free so Claude listens the whole time and you can speak whenever a thought arrives." — [Claude Academy: voice mode vs dictation](https://academy.claude.com/tutorials/how-to-choose-between-voice-mode-and-dictation) (undated, © 2026)
- Note: an older cached version of the help article mentioned the "Stop" button in the lower right corner; the current text still says "Stop". — [Claude Help](https://support.claude.com/en/articles/11101966-use-voice-mode)

**ChatGPT (OpenAI)**

- Mobile: tap the Voice icon in the message bar, allow mic, pick a voice on first call, start speaking; "Select the exit control to end the Voice conversation." Web: "Start Voice" in the message box (separate "Dictate" for dictation only). "You can have one Voice conversation at a time." — [OpenAI Help: ChatGPT Voice FAQ](https://help.openai.com/en/articles/8400625-voice-mode-faq)
- Advanced and Standard Voice were retired from Settings > Voice on 11 Dec 2026; users moved to "Live" (Live 1.2 / Live 1.2 Quip models). — [OpenAI Help](https://help.openai.com/en/articles/8400625-voice-mode-faq)
- Background: turn on "Background conversations" in Settings > Voice to keep talking with other apps open or phone locked; it ends when you end it, force-close, hit a usage limit, or hit maximum session length. — [OpenAI Help](https://help.openai.com/en/articles/8400625-voice-mode-faq)
- Desktop (macOS/Windows app, voice launched July 2026): "Start voice chat" / "Stop voice chat"; a global "Voice chat hotkey" in Settings > Voice; optional screen context; "Only one voice chat can be active across the ChatGPT desktop app at a time." — [learn.chatgpt.com Voice docs](https://learn.chatgpt.com/docs/features/voice?site_locale=en); launch date — [9to5Mac, 23 Jul 2026](https://9to5mac.com/2026/07/23/openai-updating-chatgpt-desktop-app-with-gpt-voice-for-talking-through-work/), [Fortune, 23 Jul 2026](https://fortune.com/2026/07/23/openai-launches-chatgpt-voice-desktop-programming/)

**Gemini Live (Google)**

- Tap Live at the bottom of the Gemini app (or swipe left, or "Hey Google, let's talk Live"); cannot start from a locked screen. "To exit the Live chat and review the transcript, tap End." — [Gemini Help: Talk naturally with Gemini Live](https://support.google.com/gemini/answer/15274899?hl=en)
- Can be backgrounded (swipe up) while using other apps; requires Live notifications on; continues on lock screen only if "Gemini on lock screen" is on, otherwise Live is put on hold. Camera/screen sharing stop when held or locked. — [Gemini Help](https://support.google.com/gemini/answer/15274899?hl=en)

**Microsoft Copilot**

- "Select the Voice icon in the message composer", wait for Copilot's audio greeting, start speaking; "Select the X icon to end the voice session." — [Microsoft Support: Using Copilot Voice](https://support.microsoft.com/en-US/microsoft-copilot/using-copilot-voice-with-microsoft-copilot)
- Windows also has a "Hey Copilot" wake word that starts a hands-free voice conversation; off while desktop is locked. — [Microsoft Support: Hey Copilot](https://support.microsoft.com/en-US/microsoft-copilot/copilot-wake-word-hey-copilot)
- M365 Copilot: "End voice chat" makes Copilot "leave the voice chat and stop listening". — [Microsoft Tech Community blog](https://techcommunity.microsoft.com/t5/microsoft-365-copilot-blog/introducing-voice-in-microsoft-365-copilot-a-more-productive-way/ba-p/4466034)

**Meta AI / Grok**

- Meta AI has an experimental "Full-duplex demo" toggle in Voice settings that adds pauses, filler words and expressions to mimic natural conversation (from search snippet; fetching the page returned only a truncated shell). — [Meta Help Center](https://www.meta.com/help/artificial-intelligence/904614701712615/)

### Inferences

- "Start session → mic open by default → explicit end" is the industry-standard mental model; users of any of these apps will recognize it.
- The transcript-after-session pattern (Claude, ChatGPT, Gemini, Copilot) is universal.

### Gaps

- Grok and Meta AI consumer app session start/end and mute: no official help documentation found.
- Idle timeouts (auto-end after silence) are not documented by any vendor; only "maximum session length" (ChatGPT) and "session limits ... can disconnect automatically" (Copilot) without numbers.

## 2. What does the mute button do? Interrupt by voice, tap-to-interrupt, push-to-talk?

### Takeaway

Mute universally means "the assistant stops hearing you" while the session (and, documented explicitly by Gemini, the assistant's speech) continues. Voice barge-in is on by default everywhere. Alternatives to plain mute exist: Claude has push-to-talk on mobile; Gemini has a setting to disable voice interruption, leaving tap-to-interrupt; ChatGPT has no official push-to-talk (a long-standing user request).

### Cited Findings

**Claude**

- "In a voice mode conversation, you can mute the mic whenever you don't want Claude listening." — [Claude Academy](https://academy.claude.com/tutorials/how-to-choose-between-voice-mode-and-dictation)
- Push-to-talk (iOS/Android): "select push-to-talk so Claude hears you only while you hold the button"; release sends. — [Claude Academy](https://academy.claude.com/tutorials/how-to-choose-between-voice-mode-and-dictation); help center: "you hold a button while speaking and release it when you're done", recommended for noisy settings. — [Claude Help](https://support.claude.com/en/articles/11101966-use-voice-mode)
- Voice barge-in: "You can interrupt Claude mid-sentence when it's heading somewhere you didn't intend." — [Claude Academy](https://academy.claude.com/tutorials/how-to-choose-between-voice-mode-and-dictation); "If Claude does interrupt you, simply start speaking again—Claude will stop and listen." — [Claude Help](https://support.claude.com/en/articles/11101966-use-voice-mode)
- The help center does not describe the mute control's location or whether Claude keeps speaking while muted. — [Claude Help](https://support.claude.com/en/articles/11101966-use-voice-mode)

**ChatGPT**

- "Select the microphone control to mute or unmute yourself." — [OpenAI Help](https://help.openai.com/en/articles/8400625-voice-mode-faq)
- Live can "listen and speak at the same time", so you can interrupt or keep talking while it responds. — [OpenAI Help](https://help.openai.com/en/articles/8400625-voice-mode-faq); "You can interrupt ChatGPT during a response, ask a follow-up, or change direction." — [learn.chatgpt.com](https://learn.chatgpt.com/docs/features/voice?site_locale=en)
- No official push-to-talk found in the help center; users requested it on the forum ("URGENT: Voice Mode Needs Push-to-Talk Feature to Prevent Interruptions"; "Push-to-talk with ChatGPT Windows-app", privacy motive) — titles/snippets only, pages 403. — [OpenAI Community 1266130](https://community.openai.com/t/urgent-voice-mode-needs-push-to-talk-feature-to-prevent-interruptions/1266130), [OpenAI Community 1068949](https://community.openai.com/t/push-to-talk-with-chatgpt-windows-app/1068949)
- A third-party Chrome extension adds hold-Spacebar push-to-talk to the ChatGPT website (vendor listing, unverified). — [Chrome Web Store: ChatGPT Voice Control](https://chromewebstore.google.com/detail/bkednodhepfkholmhkhnliejdojnanja)
- Architecture (Aug 2026): GPT-Live is full-duplex; old "turn detector" helper models (which cut users off when guessing too early) were removed; the model "continuously decides several times per second whether it should listen, speak, pause, or let you interrupt." — [Android Headlines, 3 Aug 2026](https://www.androidheadlines.com/2026/08/openai-gpt-live-voice-architecture-rebuild.html)
- Earlier (24 Mar 2025) update: "The model interrupts you less, so you'll have more time to gather your thoughts." — [TechCrunch, 24 Mar 2025](https://techcrunch.com/2025/03/24/openai-says-its-ai-voice-assistant-is-now-better-to-chat-with)

**Gemini Live**

- "Mute a Live chat to turn off your microphone but allow Gemini to keep speaking." Session stays active; camera/screen share continue while muted. — [Gemini Help](https://support.google.com/gemini/answer/15274899?hl=en)
- Setting "Interrupt Live responses" (on by default per help page wording): on = speaking cuts Gemini off; off = speaking does not interrupt, "but tapping the screen still will". — [Gemini Help](https://support.google.com/gemini/answer/15274899?hl=en)
- Mute button rolled out on Android Dec 2025, replacing the earlier Pause/Hold button (which put the whole conversation "on hold"); explicit purpose: so "you don't accidentally interrupt" Gemini while it responds; iOS expected "in the new year". Same update made Gemini less likely to cut users off when they pause mid-prompt. — [9to5Google, 12 Dec 2025](https://9to5google.com/2025/12/12/gemini-live-mute/)
- Help page still also documents "Hold" (mic off + Live on hold, tap Live to resume) alongside Mute. — [Gemini Help](https://support.google.com/gemini/answer/15274899?hl=en)

**Copilot**

- Desktop: "Select the Microphone icon to stop Copilot from listening"; again to resume. Does not say whether Copilot keeps speaking. — [Microsoft Support](https://support.microsoft.com/en-US/microsoft-copilot/using-copilot-voice-with-microsoft-copilot)
- You can "interrupt, redirect, or ask follow-up questions at any time"; when interrupted Copilot "will stop speaking, listen to the new input, and respond". M365 labels the control "Mute/pause" in one guide. — [Microsoft Tech Community blog](https://techcommunity.microsoft.com/t5/microsoft-365-copilot-blog/introducing-voice-in-microsoft-365-copilot-a-more-productive-way/ba-p/4466034), [Microsoft Support M365 voice](https://support.microsoft.com/en-us/microsoft-365-copilot/use-your-voice-to-chat-with-microsoft-365-copilot)

### Inferences

- Gemini is the only vendor that documents the exact semantics we care about: mute = assistant keeps talking, user can't accidentally interrupt; plus a separate "no voice barge-in, tap to interrupt" mode. This is the closest consumer precedent for an audio guide where the narration must not be cut by bystanders.
- Google's own stated reason for adding mute (accidental interruptions) confirms the problem is real at scale.
- Claude offers both mute (hands-free) and push-to-talk, framing push-to-talk as the noisy-environment option.

### Gaps

- Whether Claude/ChatGPT/Copilot keep speaking while muted is not documented (likely yes, but unconfirmed).
- Whether unmuting mid-response immediately allows barge-in, or any "muted" visual state specs: not documented.

## 3. Background voices, TV, other people: guidance and complaints

### Takeaway

Vendors openly admit their voice modes are built for one speaker in a quiet setting; their remedies are headphones, quieter rooms, OS voice isolation, push-to-talk (Claude) or disabling voice interruption (Gemini). User complaints about being cut off by noise, other people and the assistant's own audio are persistent.

### Cited Findings

- Claude: "Hands-free mode works best when Claude can detect only one voice." Background noise can cause false interruptions; switch to push-to-talk in noisy or crowded places; if Claude keeps cutting you off, pause less or use push-to-talk. — [Claude Help](https://support.claude.com/en/articles/11101966-use-voice-mode)
- ChatGPT: Live is "designed primarily for one-on-one conversation" and not yet optimized for multiple speakers; overlapping speech, background noise, network and mic settings affect what it hears; suggests headphones, a quieter room, higher volume; on iPhone enable Voice Isolation via Control Center > Mic Mode. — [OpenAI Help](https://help.openai.com/en/articles/8400625-voice-mode-faq)
- ChatGPT transcripts "may not match" what was said, especially with overlapping speech or noise. — [OpenAI Help](https://help.openai.com/en/articles/8400625-voice-mode-faq)
- Copilot: voice chats "may pick up background noise, which can keep the voice chat active even though you aren't speaking"; "Background sounds may be included in recorded audio." — [Microsoft Support FAQ](https://support.microsoft.com/microsoft-365-copilot/frequently-asked-questions-about-voice-features-in-microsoft-365-copilot), [Microsoft Support](https://support.microsoft.com/en-US/microsoft-copilot/using-copilot-voice-with-microsoft-copilot)
- Gemini help has no noise guidance; it asks users to "ask permission before recording or including" others. — [Gemini Help](https://support.google.com/gemini/answer/15274899?hl=en)
- Forum complaints (snippets; pages not fetchable): voice derailed by passing vehicles, users turning the TV down or making sure nobody nearby talks; request for owner-voice-only recognition; long thread "Advanced Voice Mode Keeps interrupting me"; Mac app picking up its own voice and looping (echo). — [OpenAI Community: scene awareness request](https://community.openai.com/t/feature-request-major-improvements-to-voice-mode-audio-handling-scene-awareness/1384660), [Voice Recognition Request](https://community.openai.com/t/voice-recognition-request/1413609), [Keeps interrupting me](https://community.openai.com/t/feature-request-advanced-voice-mode-keeps-interrupting-me/962909), [Mac app cutting off](https://community.openai.com/t/voice-mode-not-working-in-mac-app-cutting-off/1245791)
- Gemini press coverage frames mute as fixing accidental interruptions. — [9to5Google](https://9to5google.com/2025/12/12/gemini-live-mute/), [PhoneArena](https://www.phonearena.com/news/gemini-live-is-finally-getting-the-one-feature-it-always-needed_id175057)

### Inferences

- A museum (crowds, other visitors, guides talking, speaker audio from exhibits) is exactly the "multiple speakers / noisy" setting vendors say their hands-free modes are not designed for. A pure always-open-mic design would inherit these failure modes; a default-muted mic or "voice doesn't interrupt, tap does" mode mirrors the vendors' own recommended mitigations.
- Speakerphone echo (assistant hearing itself) is a real reported failure on desktop; phones with headphones avoid it.

### Gaps

- No Reddit threads retrieved; the "mute while the assistant talks" workaround was not found documented by users verbatim (Gemini productized it instead).
- No vendor publishes a "voice isolation"/speaker-lock feature of its own; ChatGPT only points to iOS's OS-level setting.

## 4. Visual states, captions, text input, limits

### Takeaway

Documented: live captions (Gemini, ChatGPT Live shows responses as text while spoken), text/image input during voice (ChatGPT), transcripts after session (all). Visual orb/waveform states are not documented in help centers.

### Cited Findings

- ChatGPT Live: responses "appear as text while they are spoken"; you can type messages or attach images during Voice and get a voice reply; transcript added after the conversation. — [OpenAI Help](https://help.openai.com/en/articles/8400625-voice-mode-faq)
- ChatGPT limits: Free "Limited access to Live 1.2 Quip"; Go 3 hours; Plus/Pro "Expanded access"; rolling 24h; "The percentage left doesn't tell you how many minutes you can talk." — [OpenAI Help](https://help.openai.com/en/articles/8400625-voice-mode-faq)
- Gemini: captions toggle top-right of a Live chat, persist until turned off; caption style in Settings. — [Gemini Help](https://support.google.com/gemini/answer/15274899?hl=en)
- Claude: spoken prompt populates the chat input; transcript saved in chat history, recording deleted by default. — [Claude Help](https://support.claude.com/en/articles/11101966-use-voice-mode)
- Copilot: session limits, auto-disconnect; transcript at end. — [Microsoft Support](https://support.microsoft.com/en-US/microsoft-copilot/using-copilot-voice-with-microsoft-copilot)

### Inferences

- Live captions are an established pattern and valuable for accessibility and noisy places (a museum visitor can read what the guide says).

### Gaps

- Orb/waveform and explicit listening/speaking/muted state visuals: no official documentation found for any app; would need screenshots or hands-on review.
- Idle timeout durations: undocumented everywhere.
