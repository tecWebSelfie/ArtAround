# Conversational (two-way) museum audio guides: products, research and UX patterns

Research date: 2026-12-19. Scope 2023-2026 (older foundational studies flagged). Most product evidence is vendor- or museum-authored (promotional, self-selected feedback); peer-reviewed evidence is thin and small-N.

## Products: do they let users talk by voice, how (push-to-talk / typed / always-listening), and how is authored narration kept separate from AI answers?

### Takeaway

The 2024-2026 market has converged on a "curated tour + optional questions" model on the visitor's own phone (QR code, browser), with voice OR text input and answers restricted to curator-approved content. None of the sources found describes an always-listening, open-mic guide; the input activation mechanism (push-to-talk vs. voice activity) is mostly undocumented by vendors. Authored narration and AI answers are kept separate by structure (fixed stops/scripts vs. "ask" mode), and in the strictest cases by replacing generation with pre-recorded or pre-approved answers.

### Cited Findings

- **Musa (musa.guide)**: curators design a structured tour that the AI narrates; visitors can "press next or dive deeper", step off the script at any stop to ask a question "by voice or text, at any stop", in the browser on their own phone; context kept across the whole visit so answers can reference earlier stops; answers come from a curator-maintained, exhibition-scoped knowledge base ("no internet scraping", "guardrails" defined by the museum); tour audio works offline while live AI answers pause offline. The page does not say whether input is push-to-talk or always-listening, whether narration can be interrupted, or how it resumes. — [Musa AI Audio Guide](https://www.musa.guide/en/ai-audio-guide)
- Musa positions itself against "chatbot-style" guides (it names Ask Mona) that only allow "ask a question about a single painting, get an answer, move to the next"; Musa describes the current dominant model as audio-first, "the visitor listens and occasionally asks a question". (Vendor marketing, competitive claim.) — [Musa: AI Museum Guide Trends 2026](https://www.musa.guide/en/resources/ai-museum-guide-trends-2026)
- **Ask Mona x The Met, "Town Square AI"** (live 6 July 2026; article 21 July 2026): four sculptures (Saint Savina, Mary Magdalene, Saint Augustine, Balthazar) answer questions; visitors speak or type; opened via QR code on each label; EN/FR/ES/ZH; answers draw only on a knowledge base prepared and approved by The Met's curators ("the agent shares no information that hasn't been approved"). Design goal: each answer explains, then directs the visitor to a specific physical detail to look at (attribute, posture, traces of gilding, carving), and where relevant points to neighbouring works — explicitly "to help visitors look more closely without their phone becoming the center of the visit". Voice activation mechanism not described; no usage data reported. — [Ask Mona blog: The Met](https://www.askmona.ai/blog/how-the-metropolitan-museum-of-art-designed-a-conversation-that-brings-the-eye-back-to-the-sculptures)
- **Ask Mona product**: "Enhanced" plan lets the agent reply out loud with voices from a library or cloned with written consent, "one voice per language, same character"; agents get a persona, register and rules about what they never say; claims the guide "refuses anything your sources do not support"; some visitors use the audio guide "like a podcast". Deployments include Versailles talking statues (with OpenAI, 2025) and Autun ("Ève"). — [Ask Mona Enhanced](https://www.askmona.ai/enhanced); [Ask Mona Versailles](https://www.askmona.ai/blog/versailles-enhancing-visitor-experience-with-ai)
- **Versailles (June 2025)**: sources selected with the chief curator, statues kept on their subject; a Business Insider journalist found a statue's curt reply unsatisfying (asked about Paris, it said it ruled the Versailles fountains, not the city) — a visible cost of strict topic scoping. Visitor questions to be reused to compose personalised routes. — [Peekigo summary of AI audio guides](https://www.peekigo.com/en/ressources/audioguide-ia-musee) (secondary, cites Palace of Versailles and Business Insider)
- **London Museum "Clio 1.0"** (23 July 2025): text conversational search agent; answers only from the museum's own data; the museum publishes its limits (dates/titles/materials may be simplified, dated or offensive terms from old records may reappear); no rich media, partly for energy reasons (one query ~100-600x the energy of a web search, per the museum); reported stack OpenAI text-embedding-3-small + Claude Haiku 3.5; average ~4 back-and-forth turns, up to 98; anonymised conversations kept 90 days. — [London Museum blog](https://www.londonmuseum.org.uk/blog/introducing-our-conversational-search-agent/); [Torchbox case study](https://torchbox.com/public-sector/blog/london-museum-conversational-search/); [Peekigo](https://www.peekigo.com/en/ressources/audioguide-ia-musee)
- **Museum of Jewish Heritage, New York (2025)**: survivors filmed answers to a long list of questions; the system matches a visitor's question to a recording and plays it unedited — no generated answers at all (retrieval-only "conversation"). — [Peekigo](https://www.peekigo.com/en/ressources/audioguide-ia-musee) (citing Mann Publications)
- **SMK Copenhagen (June 2026)**: team writes source texts; machine translates and voices them, checked against an in-house glossary and pronunciation guide (AI for voicing/translation, not for authoring). — [Peekigo](https://www.peekigo.com/en/ressources/audioguide-ia-musee)
- **National Gallery London, "The Voice of the Gallery"** (with Dwel; undated pilot, extended for the Mignard Masterpiece Tour 2026-27): audio-only, real-time conversational experience in a defined area of the gallery; visitors speak to a personified "voice of the Gallery". Findings: positive response to a personal, conversational way of exploring; visitors valued following their own lines of enquiry and were encouraged to look more closely; lessons: needs to be "clearer and more intuitive" and visitors "need help to feel more confident using it". Push-to-talk vs. open mic not stated. — [National Gallery X](https://www.nationalgallery.org.uk/national-gallery-x/the-voice-of-the-gallery)
- **Google Arts & Culture "Talking Tours"** (Jan 2025): Gemini writes a script from Street View imagery, voiced in real time; an "ask a question" button generates three suggested questions for the current view (button-initiated, suggested questions rather than open mic). — [Google Arts & Culture Talking Tours](https://artsandculture.google.com/experiment/talking-tours/8AGlfzgsYmBeIA); [TechRadar](https://techradar.com/computing/websites-apps/googles-new-ai-generated-talking-tours-sound-like-the-future-of-free-guided-city-walks); [Google blog: voice AI experiments](https://blog.google/company-news/outreach-and-initiatives/arts-culture/4-experimentations-with-voice-ai-models-to-help-you-explore-culture/)
- **Computer History Museum** tested Meta AI glasses in a "museum mode": scan placards/QR codes to hear information and ask follow-up questions; article raises privacy/surveillance concerns. — [KQED](https://www.kqed.org/news/12110212/computer-history-museum-tests-ai-glasses-for-blind-visitors)
- **WonderWay** claims QR-code access, conversational questions by voice or text in 100+ languages, and >8 min average engaged session (vendor figure, unverified). — [WonderWay](https://www.wonderway.ai/wonderway-museum-conversation-guide)
- **Phona** markets a voice AI museum exhibit guide (product page only). — [Phona](https://phona.app/use-cases/museum-exhibit-guide/)
- **Artlas** (AI cultural companion) expanding pilots, founder argues institutions need trusted AI tools (June 2026). — [The Art Newspaper](https://www.theartnewspaper.com/2026/06/08/ai-cultural-companion-artlas-expands-pilots-as-founder-argues-institutions-need-trusted-ai-tools)

### Inferences

- Industry pattern = two layers: (1) authored narration, fixed, playable offline, the "default" experience; (2) AI Q&A on top, grounded in the same curated corpus. ArtAround's modal already has (1) as text; the natural mapping is to keep the description as authored content (pre-rendered/TTS audio, not spoken "live" by the agent) and add the agent as a second, opt-in layer.
- No product found advertises always-listening; the safe industry default appears to be explicit user initiation (button, or typed). The Met/Ask Mona and Google examples show "speak or type" plus suggested questions as the baseline.
- Strict grounding trades off against satisfaction (Versailles curt answers); a graceful "I don't know from the museum's material, but here is what I can tell you…" pattern is needed.

### Gaps

- Smartify, Bloomberg Connects, Nubart, Cuseum, Musement: searches returned no evidence of a conversational/voice AI feature in 2023-2026; could not confirm either way.
- Louvre and Van Gogh Museum AI guides: not found in this research pass.
- No vendor documents its voice activation (push-to-talk vs. VAD), barge-in handling or resume-after-question behaviour. These details had to be inferred.

## Research: museum chatbot/voice studies, social behaviour, embarrassment, headphones, attention

### Takeaway

The best recent field evidence (Tue, Pohl & Merritt 2026, N=22) confirms that speaking aloud in a gallery is uncomfortable for some visitors, that people struggle to formulate questions (mostly fact questions), and that a guide can reduce immersion; recommended remedies are push-to-talk-style explicit input, text alternative, suggested prompts, a short curated intro, subtitles and discreet audio. Visits are social: in Cambridge's talking-specimens project ~64% of sessions were shared devices, and earlier CSCW work (Sotto Voce) showed that audio design shapes companions' conversation.

### Cited Findings

- **Tue, Pohl, Merritt, "Chatty art labels: Evaluation of a conversational museum guide", Digital Applications in Archaeology and Cultural Heritage 42 (2026) e00585** (Aalborg University). Prototype: Meta Quest 2 passthrough MR, ConvAI with GPT-4o, four virtual paintings in a museum lobby; system prompt restricted to the painting, answers "in short sentences between 20 and 30 words"; artwork/knowledge base selected by the user's position and gaze. Input was **push-to-talk**: hold a controller trigger to record, release to send; audio earcons on press and release "allowing users to remain focused on the artwork"; response latency 3-4 s. Field study with 22 visitors. Findings: positive usability/learnability ratings; most questions were fact-based; "challenges in formulating questions", fear of missing key information; "discomfort with public voice interactions" — some "felt uneasy interacting vocally in public, with a few suggesting a text-based option to allow for more discreet communication, to avoid being the center of attention or asking silly questions"; some felt "decreased immersion" (P9: "For me, it disrupts the experience. I should be allowed to use my senses."); high trust ratings, which the authors say raises developers' responsibility for accuracy; individual-device designs "often fail to support group dynamics" (families, school trips). Design implications: (1) support question formulation with optional example questions, suggested topics, context-sensitive prompts; (2) balance personalisation and curation — "a brief curator-selected introduction or occasional suggestions about unexplored topics"; (3) flexible interaction modes — "text input, selectable prompts, subtitles, discreet audio, and multilingual support". They also note that front-loading facts (title, artist, year on screen, as in Barth et al. CUI 2020) led visitors to ask deeper "meaning" questions instead of factual ones. — [Tue et al. 2026 (PDF)](http://henningpohl.net/papers/Tue2026ChattyArt.pdf)
- **Barth, Candello, Cavalin, Pinhanez, "Intentions, meanings, and whys: designing content for voice-based conversational museum guides", CUI '20** — cited by Tue et al.: app-based voice CA guide where questions focused on meaning of the artwork. — [Tue et al. 2026 references](http://henningpohl.net/papers/Tue2026ChattyArt.pdf)
- **Iris+ voice-based museum system** (Springer HCII chapter, 2020): visitors reported embarrassment about talking alone in a public space; one participant felt "stupid". (Pre-2023; detail from search snippet, full text paywalled.) — [Springer: Understanding How Visitors Interact with Voice-Based Conversational Systems](https://link.springer.com/chapter/10.1007/978-3-030-49760-6_3)
- **Musée national des beaux-arts du Québec** (ICOM France proceedings, 13 Nov 2023): testers said "you can ask a robot any question, nothing is pointless or embarrassing, whereas a guide can be intimidating" — the AI reduces social risk vs. a human guide (but this was not about speaking aloud). — [Peekigo](https://www.peekigo.com/en/ressources/audioguide-ia-musee)
- **Cambridge Museum of Zoology, "talking specimens"** (live since Oct 2024; review Nov 2025): 13 specimens, QR code on own device, first-person chats; >3,000 visitors, >4,700 conversations, ~8 messages average, longest >200. Device sharing: 36.5% used it alone, 45.9% one device between two people, rest one device among three or more. Top theme: the animal's feelings/perspective; visitors asked questions they wouldn't put to staff; some kept chatting after leaving. Self-selected feedback: 70.8% said it improved their visit, 80% would use it for more specimens. Interaction appears to be text chat (voice not mentioned). Formal evaluation pending. — [Museum of Zoology blog](https://www.museums.cam.ac.uk/blog/2025/11/06/exploring-ai-at-the-museum-of-zoology/); [University of Cambridge news](https://www.cam.ac.uk/research/news/public-invited-to-chat-to-museum-animals-in-novel-ai-experiment)
- **Sotto Voce** (Xerox PARC; Aoki, Grinter et al., CHI 2002; Woodruff et al., Museums and the Web 2002; Szymanski et al., CSCW journal 2008): paired visitors could "eavesdrop" on each other's guidebook audio at Filoli historic house. Shared audio "cohered the visitors' conversation and activity to a far greater degree" than open-air speakers; visitors used it both as conversational resource and information appliance; some treated the device as a conversational partner, verbally responding to it; "audio delivery methods were consequential to the ways in which visitors structurally organized their social activity". (Foundational, pre-2023.) — [Aoki et al. CHI 2002](https://www.paulaoki.com/papers/chi02-study.acm.pdf); [Woodruff et al. MW2002](https://www.archimuse.com/mw2002/papers/woodruff/woodruff.html); [Szymanski et al. 2008](https://www.paulaoki.com/papers/jcscw08.pdf)
- **Grinter et al., "Revisiting the visit", CSCW 2002** — cited (Tue et al.) for the social isolation that individual audio guides cause. — [Tue et al. 2026 references](http://henningpohl.net/papers/Tue2026ChattyArt.pdf)
- **Attention cost**: each typed/read message sends the visitor's eyes from the work to the screen and pauses the route; some venues therefore prefer audio that keeps eyes on the work (author's analysis). — [Peekigo](https://www.peekigo.com/en/ressources/audioguide-ia-musee)
- **Chen et al., "Exploring user preferences for museum guides: the role of chatbots…", CHI EA '25** exists (cited by Tue et al.); content not reviewed. — [Tue et al. 2026 references](http://henningpohl.net/papers/Tue2026ChattyArt.pdf)

### Inferences

- The maintainer's concern (companion talk interrupting the guide) is well-founded in the literature on social visiting: visits are frequently in pairs/groups and people talk to each other and even to the device (Sotto Voce). An always-open mic with barge-in on a phone speaker would routinely capture companion speech. Push-to-talk (as in Tue et al.) sidesteps this and also gives a clear "I am addressing the guide" signal, which also reduces the embarrassment ambiguity.
- Shared-device use (Cambridge: ~64% shared) suggests speaker output (not only headphones) is common, which increases echo/self-interruption and bystander-speech risk for open-mic designs.
- Text input must remain a first-class alternative (embarrassment, noise, deaf/hard-of-hearing users).

### Gaps

- No found study measures headphone vs. speaker use rates for phone-based AI guides, or false-interruption rates of open-mic voice agents in galleries.
- No peer-reviewed study of a full-duplex (barge-in) museum voice agent found; Tue et al. used push-to-talk only.
- No found CHI/CSCW 2023-2026 paper directly on group use of LLM voice guides (Tue et al. flag it as open).

## UX patterns for narration + interjection (pause and ask, resume, repeat, suggestions, barge-in, half- vs full-duplex, visual states, captions)

### Takeaway

Evidence supports: explicit initiation of a question (button / push-to-talk) with audio feedback, short spoken answers (20-30 words in Tue et al.), suggested questions (Google's three generated questions; Tue et al. recommendation), answers that redirect the eye to the artwork (Met), and a curated narration track that the user "steps off" and returns to (Musa "next or dive deeper"). No product documents barge-in or resume semantics; those must be designed from first principles.

### Cited Findings

- Push-to-talk with press/release earcons so users keep eyes on the artwork; 3-4 s latency was acceptable to participants. — [Tue et al. 2026](http://henningpohl.net/papers/Tue2026ChattyArt.pdf)
- Short answers: system prompt constrained to "short sentences between 20 and 30 words". — [Tue et al. 2026](http://henningpohl.net/papers/Tue2026ChattyArt.pdf)
- Suggested questions: Google Talking Tours' "ask a question" button generates three questions from the current view. — [Google Arts & Culture](https://artsandculture.google.com/experiment/talking-tours/8AGlfzgsYmBeIA)
- Tue et al. recommend "optional example questions, suggested topics, or context-sensitive prompts" that do not limit free exploration, plus "a brief curator-selected introduction". — [Tue et al. 2026](http://henningpohl.net/papers/Tue2026ChattyArt.pdf)
- Narration + step-off: "press next or dive deeper"; questions at any stop; cross-stop memory. — [Musa](https://www.musa.guide/en/ai-audio-guide)
- Eye-back-to-object answer structure: explain, then point to a specific visible detail, then to neighbouring works. — [Ask Mona / The Met](https://www.askmona.ai/blog/how-the-metropolitan-museum-of-art-designed-a-conversation-that-brings-the-eye-back-to-the-sculptures)
- Confidence/onboarding: National Gallery pilot learned the experience must be "clearer and more intuitive" and that visitors need help to feel confident. — [National Gallery X](https://www.nationalgallery.org.uk/national-gallery-x/the-voice-of-the-gallery)
- Offline: narration keeps working; live AI pauses and resumes when connection returns. — [Musa](https://www.musa.guide/en/ai-audio-guide)

### Inferences

- Recommended half-duplex model for ArtAround: the authored description plays as a normal audio track (pre-rendered TTS / media player, not an agent utterance), so ambient speech cannot interrupt it. A "Ask" (hold-to-talk or tap-to-talk) control pauses the track, opens the agent turn, and on answer end offers "resume narration" from the paused position (or the start of the paused sentence). This mirrors "step off the script" (Musa) with explicit initiation (Tue et al.).
- Barge-in should be allowed only by the explicit control (pressing "Ask" while narration or an answer plays), not by voice activity, unless the user opts into a hands-free mode (useful for blind users) with headphones.
- "Repeat that" / "explain again" map naturally to suggested chips: "Repeat", "Simpler", "Tell me more about X" — these also solve the question-formulation problem.
- Visual states needed: idle / listening (while held) / thinking (3-4 s latency) / speaking, plus earcons for eyes-free use; a live transcript/captions panel for both narration and answers.

### Gaps

- No primary source found describing resume-after-interruption semantics in a commercial guide.
- No data on optimal answer length for spoken museum answers beyond the 20-30 word design choice.

## Accessibility: blind/low-vision (voice-first), deaf (transcripts), noise

### Takeaway

Blind/low-vision access is the strongest case for voice-first and hands-free interaction (Brera + Meta glasses with Be My Eyes; CHM glasses), while subtitles/text input are recommended for discreet use and deaf visitors. AI-generated descriptions are labelled as such at Cleveland.

### Cited Findings

- **Pinacoteca di Brera + Meta + EssilorLuxottica** (Oct 2026): AI glasses recognise eight artworks and play the museum's own spoken description (authored content, not generated), from the Grande Brera app audio tour developed for blind/low-vision visitors with the Associazione Nazionale Subvedenti; Be My Eyes connects visitors via the glasses to sighted volunteers/operators for orientation. — [Meta newsroom](https://about.fb.com/news/2026/10/meta-milans-pinacoteca-di-brera-and-essilorluxottica-expand-access-to-art-through-ai-glasses/); [Mixed News](https://mixed-news.com/en/meta-ai-glasses-pinacoteca-brera-sensing-art-eight-artworks/)
- **Cleveland Museum of Art**: AI-generated visual descriptions for the collection carry a disclaimer; below a quality threshold they go to human review; handwritten text can replace generated text. — [Cleveland Museum of Art](https://www.clevelandart.org/making-art-accessible-all); [Peekigo](https://www.peekigo.com/en/ressources/audioguide-ia-musee)
- **ArtInsight (IUI 2025)**: blind/low-vision family members and children found ArtInsight's artwork descriptions more useful than Be My AI's. — [Wobbrock et al. IUI '25 (PDF)](https://faculty.washington.edu/wobbrock/pubs/iui-25.pdf)
- S.M.A.K. Ghent pilot challenged the assumption that blind visitors primarily want long verbal descriptions of what is "to be seen" (search snippet; not fully read). — [CEUR-WS PATCH-05](https://ceur-ws.org/Vol-4206/PATCH-05.pdf)
- Tue et al. recommend subtitles, discreet audio, text input and multilingual support. — [Tue et al. 2026](http://henningpohl.net/papers/Tue2026ChattyArt.pdf)

### Inferences

- A hands-free/open-mic mode is justified as an opt-in accessibility mode (with headphones and echo cancellation), not as the default.
- Every spoken output (narration and AI answers) should have a synchronized transcript for deaf/hard-of-hearing users and for noisy rooms; text input covers users who cannot or will not speak.
- Gallery noise (other visitors, staff, other guides) further argues against VAD-triggered turns by default.

### Gaps

- No source quantified speech-recognition accuracy in noisy galleries.

## Trust: hallucination control, grounding in curator text, labelling AI answers

### Takeaway

Grounding answers exclusively in curator-approved content is the universal pattern (Met, London Museum, Musa, Versailles, Ask Mona); ungrounded models demonstrably hallucinate works (Nasher 2023). Labelling and human review are common (81% of AI-using museums always review), and the most conservative institutions use pre-recorded answers.

### Cited Findings

- **Nasher Museum, Duke (Sept 2023)**: a general-purpose model without database access proposed generic works, masterpieces held elsewhere and works that don't exist; fixed by connecting it to public records of 14,000+ objects. — [Peekigo](https://www.peekigo.com/en/ressources/audioguide-ia-musee)
- **UNESCO and ICOM (Sept 2026)**: 81% of responding museums using AI always have a human review its output before use/publication. — [Peekigo](https://www.peekigo.com/en/ressources/audioguide-ia-musee) (secondary)
- The Met: agent shares no information that hasn't been approved by curators. — [Ask Mona / The Met](https://www.askmona.ai/blog/how-the-metropolitan-museum-of-art-designed-a-conversation-that-brings-the-eye-back-to-the-sculptures)
- London Museum: answers only from museum data; publicly documented limitations; "information that exists elsewhere online but not in the museum's data won't be reflected". — [London Museum blog](https://www.londonmuseum.org.uk/blog/introducing-our-conversational-search-agent/)
- Musa: curators define how supplemental context is labelled; no internet scraping. — [Musa](https://www.musa.guide/en/ai-audio-guide)
- Cleveland: provenance notice on AI-generated descriptions. — [Cleveland Museum of Art](https://www.clevelandart.org/making-art-accessible-all)
- Tue et al.: participants rated trust highly, increasing developers' responsibility for accuracy. — [Tue et al. 2026](http://henningpohl.net/papers/Tue2026ChattyArt.pdf)
- Museum of Jewish Heritage: retrieval of unedited recorded answers only, no generation, for sensitive testimony. — [Peekigo](https://www.peekigo.com/en/ressources/audioguide-ia-musee)

### Inferences

- For ArtAround: the authored description should be delivered verbatim (never paraphrased by the LLM) and visually distinct from AI answers in the transcript (e.g., "Guide text" vs. "Assistant answer" label). The agent's context should be the content's description plus related tour/subject data; out-of-scope questions should get an honest "not in the museum's material" reply.
- Sensitive content may warrant disabling generation or using authored FAQ answers.

### Gaps

- No source reports measured hallucination rates for grounded museum guides in production.
