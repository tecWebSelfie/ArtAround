# Voice assistant UX for indoor museum navigation and conversation about artworks

Context for the reader: the app's current mic is a 52px round button inside the bottom navigation bar, its listening rings (scaled to 1.85x) spill outside the bar, replies appear as a top-center toast, and the artwork/content modals have no voice or conversation control. Product principles: AI is opt-in, never labelled "AI", and voice is never the only way to reach a function.

## 1. Placement and states of the voice affordance in navigation and assistant apps

### Takeaway

In 2024–2026 the major assistants all moved from a separate full-screen "voice mode" toward voice inside the existing surface. ChatGPT Voice now runs inside the chat thread with a live transcript. Siri became a screen-edge glow over the running app. Gemini Live is moving from full screen to a compact overlay that shrinks to a small circle. The listening state is shown with a waveform or glow in a reserved area, not with rings that grow out of a button, and every product keeps an explicit stop/end control plus a typed alternative.

### Cited Findings

- **ChatGPT Voice inside the chat (Nov 25, 2025).** Voice runs inside the regular conversation. The user talks, sees replies appear as text, and can scroll back through earlier messages. Images and maps appear inline. The user taps "End" to return to text; this is still a manual step. — [TechCrunch](https://techcrunch.com/2025/11/25/chatgpts-voice-mode-is-no-longer-a-separate-interface/)
- **ChatGPT live transcript and opt-out.** The update gives a live transcript in the chat. Users who prefer the old full-screen voice UI can turn on "Separate mode" under Settings → Voice Mode. — [Digit](https://www.digit.in/news/general/chatgpt-voice-now-works-right-inside-chats-with-live-transcripts-check-details.html), [TechCrunch](https://techcrunch.com/2025/11/25/chatgpts-voice-mode-is-no-longer-a-separate-interface/)
- **ChatGPT's earlier separate voice screen** had an animated blue circle, a mute button, a live-video option and an X to return to text. OpenAI kept it only as an opt-in. — [TechCrunch](https://techcrunch.com/2025/11/25/chatgpts-voice-mode-is-no-longer-a-separate-interface/)
- **Gemini Live compact overlay (2025–2026 betas).** Google built a compact overlay that starts Live without the full-screen view and collapses into a small circle as the user moves around the phone. In the April 2026 beta the full-screen interface was replaced by the overlay, with the home screen visible underneath. These reports come from APK teardowns and betas, not official design docs. — [Android Authority](https://www.androidauthority.com/gemini-live-compact-overlay-preview-apk-3565630/), [9to5Google](https://9to5google.com/2026/04/07/gemini-live-redesign-android/)
- **Gemini Live states and controls.** Listening is shown as a waveform in the center, flanked by screen-share and a keyboard button that exits Live. Responses now appear on screen as captions, with a captions toggle in the top-right. One pill groups camera/screen share, mute and end. — [Android Authority](https://www.androidauthority.com/gemini-overlay-and-live-ui-changes-3655577/), [9to5Google](https://9to5google.com/2026/04/19/gemini-live-app-redesign/)
- **Gemini mic lock (push-to-talk vs toggle).** Google tested a lock: a long press on the mic turns the icon into a stop button, so the user can keep it open and tap to stop listening. — [Android Authority](https://androidauthority.com/google-gemini-mic-lock-3609163)
- **Gemini barge-in.** Since 2024 Gemini Settings has had an "Interrupt Live responses" toggle so users can talk over a reply. — [9to5Google](https://9to5google.com/2024/08/15/gemini-live-rolling-out)
- **Siri (iOS 18.1, Apple Intelligence).** The bottom orb was replaced by a glow around the screen edge. The glow follows the user's voice and lets the user keep scrolling, typing or navigating while Siri is active. "Type to Siri" opens with a double-tap at the bottom of the screen, giving a typed equivalent from anywhere. — [9to5Mac](https://9to5mac.com/2024/11/03/new-apple-intelligence-siri-looks-different-works-the-same/), [Apple Community](https://discussions.apple.com/thread/255820845)
- **Google Maps with Gemini (Nov 5, 2025).** Described as the first hands-free, conversational driving experience in Maps. Users ask about places on the route, report traffic conversationally, and get turn instructions anchored on visible landmarks: Gemini cross-references 250M places with Street View to choose them. — [Google blog](https://blog.google/products/maps/gemini-navigation-features-landmark-lens/), [TechCrunch](https://techcrunch.com/2025/11/05/google-maps-bakes-in-gemini-to-improve-navigation-and-hands-free-use)
- **Google Maps follow-up (Mar 12, 2026).** Google added "Ask Maps" and Immersive Navigation. — [Google blog](https://blog.google/products-and-platforms/products/maps/ask-maps-immersive-navigation/)
- **NN/g on stopping assistants (classic study).** Users felt "talked over" and called assistants "rude". Stopping Alexa needed the wake phrase plus "stop", and assistants treated mid-thought pauses as the end of the query, which hit non-native speakers hardest. NN/g recommends an easier way to interrupt or stop, and better handling of pauses. — [NN/g, Budiu & Laubheimer 2018](https://www.nngroup.com/articles/intelligent-assistant-usability/)

### Inferences

- The leaking rings conflict with where the industry has gone. Siri, Gemini and ChatGPT show listening inside a reserved region: the screen edge, a waveform pill, or the thread itself. A fix that fits this pattern: when listening starts, the navigation bar (or the area above it) becomes a voice strip. It shows a waveform or level meter, the live transcript of what was heard, and a stop control, all contained in the bar. No scale animation escapes the component.
- Replies are better shown next to the directions they relate to than in a detached top-center toast. ChatGPT and Gemini both moved answers inline or into captions so the user's eyes stay in one place. In the bottom bar, the reply can replace or expand the directions text briefly, as a small sheet anchored to the bar.
- A typed path is standard: Type to Siri, the Gemini keyboard button, ChatGPT's text thread. This also satisfies "voice must never be the only way".
- Interrupting must be a single tap, and ideally a new utterance too: tapping the mic or the strip while the reply is speaking should stop the audio immediately.

### Gaps

- No primary source was found for Waze's voice UI, Alexa's multimodal guidelines, or Apple Maps + Siri during walking navigation. These were not verified in this pass.
- The Gemini Live UI details come from betas and teardowns, and the design changed several times between 2025 and 2026.
- No official Apple HIG text on the glow animation was found.

## 2. Museum guide chatbots and voice guides: entry point at the artwork, voice vs text, evaluations

### Takeaway

Current museum deployments start the conversation from the object: a QR code on the label, a photo, or the visitor's position. They offer voice and text side by side and keep answers grounded in curator-approved content. The best of them steer the visitor's eyes back to a detail of the work. The only rigorous field study found (2026) reports high ease of use and trust. It also reports three barriers: visitors "blank" on what to ask, fear missing information the label would have given, and feel self-conscious speaking aloud in a quiet gallery. This is direct evidence for suggested questions and a discreet text option.

### Cited Findings

- **The Met × Ask Mona, "Town Square AI" (launched July 2026).** Four medieval sculptures (Saint Savina, Mary Magdalene, Saint Augustine, Balthazar) answer visitors' questions.
  - Entry is a QR code on each object's label. Visitors ask aloud or in writing, in English, French, Spanish or Chinese.
  - Each sculpture speaks in the first person ("I am a maple wood sculpture…") with its own voice and tone. Each conversation covers the object's story (material, making, provenance) and the figure's story.
  - Answers explain the subject, then point the visitor to a specific detail: an attribute, a posture, a trace of gilding. When relevant they invite the visitor to explore neighboring works.
  - The agent answers only from content approved by The Met's curators.
  - The page gives no usage metrics, and its dates are slightly inconsistent.
    — [Ask Mona blog](https://www.askmona.ai/blog/how-the-metropolitan-museum-of-art-designed-a-conversation-that-brings-the-eye-back-to-the-sculptures)
- **Ask Mona in general.** Visitors scan a QR code near the work or take a photo, then chat with an AI that recognizes the image. Answers are sourced from the museum's own knowledge base. — [Tatler Asia](https://www.tatlerasia.com/power-purpose/innovation/marion-carre-ask-mona-ai-transform-museum-experience)
- **Tue, Pohl & Merritt (2026), "Chatty art labels" field study.** Published in _Digital Applications in Archaeology and Cultural Heritage_ 42, e00585. All points below are from the [paper PDF](http://henningpohl.net/papers/Tue2026ChattyArt.pdf).
  - **Setup.** An LLM voice guide (Convai) for four AR paintings, set up in the lobby of Aarhus' Museum of Ancient Art and tested with 22 visitors.
  - **Push-to-talk.** The guide targets the painting the visitor is looking at (position and orientation). The visitor holds a button while speaking; release sends the question. Audio cues mark press and release "allowing users to remain focused on the artwork". Answers were spoken, 20–30 words long, with a 3–4 s response time.
  - **Usage.** 4.0 min average per visitor, 2.9 of 4 paintings, 9.2 questions each (one every ~26 s).
  - **Ratings (5-point scale).** "Learning to operate was easy" 4.5, "not too complicated" 4.4, information understandable 4.5, answers relevant and satisfactory 4.0, trust 4.2, general usability 3.2. The authors credit the "single-button design".
  - **Question types (197 total).** Fact 83 (42%), artist 28, meaning 27, context 22, visual 18, style 17, play 2.
  - **Themes.** Visitors valued personalization ("you can select the information you want", better than an audio guide). The barriers were:
    - "blanking" on what to ask;
    - fear of missing what a label would have said;
    - public self-consciousness about speaking in a quiet museum: "You're usually quiet in a museum… now… I have to stand and talk to this fictional painting";
    - a wish for local-language support (six participants, Danish);
    - reduced immersion for some visitors.
      Some visitors, in contrast, felt freer asking the guide "silly" questions than asking a human guide.
  - **Recommendations.** A text option "for more discreet communication", and supplementary text (keywords, prompts) to help visitors form questions.
- **Swedish National Museum chatbot vs museum app (ACM, 2025, n=30).** The chatbot showed no clear quantitative advantage over the museum app. Participants using the chatbot paid more attention to artwork details and enjoyed the personalization. — [ACM DL](https://dl.acm.org/doi/10.1145/3706370.3731650)
- **LLM chatbot evaluation across three cultural exhibits** (digital art, painting gallery, archaeological museum). — [ACM DL](https://dl.acm.org/doi/10.1145/3775062) (abstract only seen; this study also reports on The Voice of Art, below)
- **Musée d'Orsay "Bonjour Vincent" (Jumbo Mana, 2023–24).**
  - A free installation at the exit of the Van Gogh à Auvers-sur-Oise exhibition, where visitors talk to an AI Van Gogh. — [Musée d'Orsay](https://www.musee-orsay.fr/en/articles/digital-technology-hello-vincent-275618)
  - The most frequent question was why he killed himself, and the algorithm needed human guidance on sensitive topics. Building it took nearly a year. — [Artdaily](https://artdaily.com/news/164939/Dream-of-talking-to-Vincent-van-Gogh--AI-tries-to-resurrect-the-artist-)
  - The press reported glitches and inaccuracies. — [Denver Post/NYT via PressReader](https://www.pressreader.com/usa/the-denver-post/20231217/282295324996985)
- **Pinacoteca de São Paulo, "The Voice of Art" (IBM Watson, 2017).**
  - Visitors asked spoken questions about seven works through a smartphone and headphones. Hearing-impaired visitors could use a written chat inside the same app. — [Speech Technology Magazine](https://www.speechtechmag.com/Articles/News/Speech-Technology-News/IBMs-Watson-Talks-with-Museum-Visitors-118728.aspx)
  - The visitor-growth figures are promotional and conflict: +340% vs +200%. — [Ogilvy](https://www.ogilvy.com/work/voice-art), [MediaPost](https://www.mediapost.com/publications/article/300845/brazilian-museum-ibms-watson-create-the-voice.html)
  - A later evaluation reports 2,406 logged questions about 13 exhibits. Answer correctness and use of the audio did not correlate with perceived UX ratings. This was seen only in a search snippet, attributed to the ACM study above. — [ACM DL](https://dl.acm.org/doi/10.1145/3775062)
- **Smartify (vendor) lessons, 2026.**
  - Its shipped AI features are personalized audio tours, which take seconds to generate; it trialled them at the Smithsonian American Art Museum. — [Smartify case study](https://smartify.org/partners/case-studies/ar-game-smithsonian-american-art-museum)
  - Smartify also ships AI translation; the Acropolis Museum guide has up to 40,000 users/month in over 25 languages. — [Smartify](https://smartify.org/partners/case-studies/acropolis-museum)
  - Its "what works / what doesn't" article says:
    - Translation, captions and TTS work reliably.
    - Over-automated chatbots that can't handle basic questions frustrate visitors.
    - "Confident wrong chatbot answers" are worse than no answer.
    - Unexplained recommendations reduce confidence.
    - Outputs should be constrained to vetted content, the questions a chatbot attempts should be limited, and failures handled gracefully.
    - The article recommends telling visitors when content is automated. This conflicts with the product's "never label AI" principle; the vendor cites no data for it.
      — [Smartify](https://smartify.org/partners/articles/using-ai-in-cultural-experiences-what-works-what-doesn-t)
- **ArtMuse (2024)** is a chatbot that asks visitors reflective questions about paintings instead of only answering them. — [Academia.edu](https://www.academia.edu/114641573/Generating_Reflective_Questions_for_Engaging_Gallery_Visitors_in_ArtMuse)

### Inferences

- The artwork modal is the natural entry point for a conversation. Real deployments start from the object (QR on the label, photo, gaze), so the context ("this artwork") is implicit and the visitor never has to name it.
- Suggested questions directly address the top barrier in the 2026 field study (blanking and fear of missing out). The question mix (42% factual, then artist, meaning, context) gives a sensible default set of chips: something factual, something about the artist, something about meaning or context, and something visual ("Look at…"). This complements the existing "Tell me more / Curiosities / Its story" buttons.
- Text and voice should be equal: the same composer with a mic toggle. Public self-consciousness is a documented barrier, and the Pinacoteca and Met deployments both offered writing alongside voice.
- Answers should hand attention back to the artwork, as The Met's design does by pointing at a detail. This counters the "decreased immersion" theme.
- Grounding answers in curator content and refusing out-of-scope questions are standard practice (The Met, Ask Mona, Smartify). Sensitive questions (the Orsay suicide example) need curated handling.
- Short spoken answers (the 2026 study used 20–30 words, with 3–4 s latency) are a viable baseline, with a way to get more.

### Gaps

- No verified primary-source details for Bloomberg Connects AI features, Museum of Tomorrow IRIS+, the Anne Frank House chatbot, Dalí Lives, Cooper Hewitt, MoMA, Rijksmuseum or Nationalmuseum (beyond the ACM study possibly run there). They were not covered in this pass.
- No published usage metrics for The Met / Ask Mona.
- No found study measures suggested-question chips vs free questioning in museums specifically.

## 3. Guidelines: suggestions, showing what was heard, confirmation, errors, push-to-talk, hands-busy, public audio, accessibility

### Takeaway

Classic and LLM-era guidance converges on the same points:

- show the transcript of what was heard right away;
- keep spoken output short and repeatable, with the detail on screen;
- offer recognizable choices (chips) rather than relying on recall;
- reprompt with more help only after a failure, and give up gracefully after two or three tries;
- make invocation, dismissal and correction cheap (Microsoft HAX G7–G9).

Follow-up suggestions under an answer are currently the most useful kind of prompt suggestion (NN/g 2025).

### Cited Findings

- **Show the transcript promptly.** A participant who did not see her words appear assumed Siri hadn't heard her, repeated herself, and confused the assistant. NN/g recommends showing what was heard so users can confirm it. — [NN/g 2018](https://www.nngroup.com/articles/intelligent-assistant-usability/)
- **Keep voice output short and repeatable.** Users said Alexa spoke too fast, could not get answers repeated, and found long spoken lists hard to remember. Repeated confirmations felt excessive. — [NN/g 2018](https://www.nngroup.com/articles/intelligent-assistant-usability/)
- **Recall vs recognition.** Voice commands rely on recall, while clicking relies on recognition. Present options users can recognize, and let them move between alternatives. — [NN/g 2018](https://www.nngroup.com/articles/intelligent-assistant-usability/)
- **Keep answers and evidence on screen.** Users wanted the answer spoken, not links ("It gave me an article and links. It doesn't tell me what I asked"). Results disappearing after a tap confused them. Supporting evidence, such as all results shown on a map, built trust. — [NN/g 2018](https://www.nngroup.com/articles/intelligent-assistant-usability/)
- **Hands-busy context.** Hands-free use was the most-cited benefit (35% of daily users, mostly driving). People use assistants mainly for easy tasks "when their hands are busy". — [NN/g, Whitenton & Budiu 2018](https://www.nngroup.com/articles/intelligent-assistants-poor-usability-high-adoption/)
- **NN/g prompt suggestions (Moran & Neusesser, Apr 2025).** NN/g names three types:
  - use-case suggestions for novices, below the input;
  - prompt autocomplete;
  - follow-up suggestions below the AI's answer, based on previous inputs and outputs.
    Follow-ups "currently tend to be the most useful" because they are tailored. The pitfalls are generic suggestions that ignore context or skill level, and poor placement that gets them ignored. — [NN/g](https://www.nngroup.com/articles/prompt-suggestions/)
- **Google Conversation Design (Assistant, archived but online).**
  - **No-match** (the assistant can't interpret the reply): keep the first reprompt brief, and add options, examples or visuals only in the second.
  - **No-input** (nothing heard): assume the user didn't hear the question and restate it briefly.
  - **Error cap:** end after two attempts at collecting the same answer and fewer than three consecutive errors.
  - **Suggestion chips:** up to 8 per turn, each up to 25 characters, conversational and action-oriented. Don't repeat the chips in the spoken prompt.
  - **Display prompt:** a condensed version of the spoken prompt.
  - Anything on screen becomes conversational context that users will refer to.
    — [Errors](https://developers.google.com/assistant/conversation-design/errors), [Suggestions](https://developers.google.com/assistant/conversation-design/suggestions), [Chips](https://developers.google.com/assistant/conversation-design/chips?hl=ja)
- **Microsoft HAX guidelines.** 18 guidelines, grouped into initial interaction, during interaction, when wrong, and over time. They were validated with 49 practitioners against 20 AI products (Amershi et al., CHI 2019). Those most relevant here are:
  - G1 make clear what the system can do; G2 make clear how well it can do it;
  - G3 time services based on context; G4 show contextually relevant information;
  - G7 support efficient invocation; G8 efficient dismissal; G9 efficient correction;
  - G10 scope services when in doubt; G11 make clear why the system did what it did;
  - G12 remember recent interactions; G17 provide global controls.
    — [Microsoft Research](https://www.microsoft.com/en-us/research/publication/guidelines-for-human-ai-interaction/), [HAX Toolkit](https://www.microsoft.com/en-us/haxtoolkit/ai-guidelines/)
- **Push-to-talk in a museum.** The 2026 field study used hold-to-talk with audio cues on press and release, scored 4.5/5 for ease of learning, and the authors credit the single-button design. — [Tue et al. 2026](http://henningpohl.net/papers/Tue2026ChattyArt.pdf)
- **Tap-to-toggle with lock.** Gemini tested long-press-to-lock, which turns the mic into a stop button. — [Android Authority](https://androidauthority.com/google-gemini-mic-lock-3609163)
- **Speaking in a quiet public space.** Museum visitors felt self-conscious speaking to a guide and asked for a discreet text option. — [Tue et al. 2026](http://henningpohl.net/papers/Tue2026ChattyArt.pdf)
- **Headphones and accessibility.** Pinacoteca's guide used headphones, with a written chat for hearing-impaired visitors. — [Speech Technology Magazine](https://www.speechtechmag.com/Articles/News/Speech-Technology-News/IBMs-Watson-Talks-with-Museum-Visitors-118728.aspx)
- **Captions.** Gemini Live added on-screen captions of responses with a toggle. — [Android Authority](https://www.androidauthority.com/gemini-overlay-and-live-ui-changes-3655577/)
- **Motion (WCAG).** Motion triggered by interaction should be disableable (WCAG 2.3.3 Animation from Interactions, AAA). Content that moves for more than 5 s alongside other content needs a pause/stop/hide mechanism (WCAG 2.2.2, A). — [W3C Understanding 2.3.3](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html), [W3C Understanding 2.2.2](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html)

### Inferences

- The transcript must appear live in the voice strip or composer. It works as both confirmation and correction: the user can tap to edit and resend.
- Chips solve recall in a museum where users "blank", and they double as the non-voice path to every function, as the product principle requires.
- Push-to-talk vs toggle: walking a route favors tap-to-toggle with automatic end-of-speech detection plus a visible stop, because holding a button while walking is awkward. Standing at an artwork favors push-to-talk: the user is stationary, it gives precise control, and the 2026 study validated it. One mic control can support both: tap to toggle, long-press to hold.
- Errors in navigation: after a no-match, show what was heard plus 2–3 chips ("Next step", "Repeat directions", "Where am I?"). Don't speak a long apology, and stop after two failures with a visible fallback.
- Listening feedback should be a contained level meter. Under `prefers-reduced-motion` it becomes a static "Listening…" label with a color change, never expanding rings.
- With no headphones in a quiet room, replies could default to on-screen text with optional spoken audio. This is an inference: no source measured it.

### Gaps

- No source was retrieved for Apple HIG (Siri/voice), Material 3 guidance on AI/assistant entry points, or Amazon's Alexa multimodal design guide.
- No data found on visitors' headphone use or audio etiquette in museums beyond the qualitative 2026 study.
- The full HAX Design Library entries were not fetched; titles are from the CHI 2019 paper as summarized on Microsoft Research pages.

## 4. Patterns for an "ask about this" control inside a content detail view

### Takeaway

The converging pattern for an "ask about this" control has three parts. Context is implicit: the conversation is scoped to the object the visitor is looking at. A composer (text field plus mic) sits at the bottom of the sheet. Follow-up chips generated from the content and from the last answer sit under each answer. Answers then appear either as a lightweight thread in the same view (ChatGPT in-chat voice, Gemini captions) or as content steered back to the object (The Met). No source compared a threaded layout with answers merged into the content.

### Cited Findings

- **Follow-up chips under the last answer**, derived from the conversation, are the most useful suggestion type. Use-case chips for novices go below the input. — [NN/g 2025](https://www.nngroup.com/articles/prompt-suggestions/)
- **Implicit, object-scoped context at the work.**
  - The Met/Ask Mona: QR on the label, a first-person object persona, and answers that point back to a detail and onward to neighboring works. — [Ask Mona](https://www.askmona.ai/blog/how-the-metropolitan-museum-of-art-designed-a-conversation-that-brings-the-eye-back-to-the-sculptures)
  - The 2026 study: the active knowledge base is chosen by where the visitor stands and looks. — [Tue et al. 2026](http://henningpohl.net/papers/Tue2026ChattyArt.pdf)
- **Voice in the same thread as text.** Replies and visuals appear inline with the earlier conversation instead of in a separate voice screen. — [TechCrunch](https://techcrunch.com/2025/11/25/chatgpts-voice-mode-is-no-longer-a-separate-interface/)
- **Screen content is context.** Users will refer to whatever is shown ("this", "that color"), so the assistant must ground on the visible content. — [Google Conversation Design](https://developers.google.com/assistant/conversation-design/suggestions)
- **Prompt controls.** NN/g's "Adding UI Controls to Prompting" covers buttons and controls that complement free-form prompts. The existing "Simpler / Shorter / For children" pills are an example of this pattern. (Only the title was seen, not the full content.) — [NN/g](https://www.nngroup.com/articles/prompt-controls-genai/)
- **Supplementary text helps.** Field-study participants asked for keywords and prompts shown alongside artworks to help them formulate questions. — [Tue et al. 2026](http://henningpohl.net/papers/Tue2026ChattyArt.pdf)

### Inferences

Proposal for the app:

- **Composer.** At the bottom of the content modal, a slim "Ask about this work" composer: text field plus mic, no "AI" label, shown only when the opt-in is on.
- **Chips.** Above the composer, 3–4 chips generated from the content: one factual, one about the artist, one about meaning/context, one "Look closer at…". The existing "Tell me more / Curiosities / Its story" actions can become chips in the same row, so all generated extras share one pattern.
- **Answers.** Each answer appears as a compact card under the content (a "Your questions" section), with its own follow-up chips and a "listen" control. Merging answers into the curated text would blur what the museum wrote and what was generated, which matters given Smartify's warning about confident wrong answers.
- **Reading pills.** "Simpler / Shorter / For children" stay as controls over the curated text, separate from the Q&A.
- **Out of scope.** When a question falls outside the content, the answer should say so briefly and offer chips back into scope (HAX G10 "scope services when in doubt").

### Gaps

- No usability study was found comparing threaded Q&A with answers merged into the content, or an inline composer with a separate chat screen, for museum content specifically.
- Material 3 and Apple HIG guidance on AI entry points inside detail views was not retrieved.
