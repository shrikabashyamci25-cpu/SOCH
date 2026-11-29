# SOCH — सोच · ಯೋಚನೆ · *think*

**A voice-first AI tutor for Indian students that doesn't just answer your doubt — it makes you explain it back, out loud, until you actually understand it.**

Ask in English, हिन्दी, ಕನ್ನಡ, Hinglish or Kanglish. SOCH teaches step by step, scores your spoken explanation, warns you when the AI might just be agreeing with you, and tracks whether you're learning or becoming dependent.

> ✅ **Runs without any API keys.** Clone, `npm install`, `npm run dev` — Demo mode works fully offline with scripted lessons. Add your own Gemini / OpenAI-compatible key only if you want live AI.

| | |
|---|---|
| 🎬 **Demo video (≤ 3 min)** | `[YouTube link — add here]` |
| 📊 **Pitch deck** | `[Deck PDF link — add here]` |
| 🌐 **Live app** | `[Netlify URL — add here]` |

Built for the **Wispr Flow × Scaler voice-first India hackathon** · Theme: *Inclusive education*.

---

## Screenshots

<!-- Replace these with real images in docs/screenshots/ -->
| Home | Session (teaching) | Explain it back |
|---|---|---|
| ![Home](docs/screenshots/home.png) | ![Session](docs/screenshots/session-step.png) | ![Explain it back](docs/screenshots/session-explain.png) |

| Honesty check | Viva readiness | Progress & dependence |
|---|---|---|
| ![Honesty check](docs/screenshots/honesty.png) | ![Viva readiness map](docs/screenshots/viva-map.png) | ![Progress](docs/screenshots/progress.png) |

---

## The problem

Students in India already use AI to finish assignments. They get the answer, but not the understanding — and the AI happily agrees with whatever they say. Most tools are also text-first and English-first, which leaves out students who think and talk in Kannada, Hindi or a code-mix of both.

## What SOCH does

### 🎙️ Three modes, all by voice
- **Code** — Python / C doubts. Optionally paste your code. *"Ee loop yaake slow aagthide?"*
- **Subject** — maths, physics, chemistry, electrical: any academic topic.
- **Viva** — upload or paste your project README / report (`.md`, `.txt`, `.pdf`). SOCH becomes the examiner.

Every Code and Subject session has a **help style**: **Learn** (you build the answer, SOCH only hints), **Co-pilot** (SOCH solves it but blanks one key line for you) or **Fast** (full answer + a 3-line spoken recap).

### 🔁 Explain it back — every single time
After every lesson, in every style, SOCH asks: *"Now tell me in your own words: why …?"* You speak for up to 60 seconds. SOCH scores your explanation **1–5** against the key concept and says what you got right and the one thing to add. Too short or off-topic? It doesn't score — it asks one guiding question instead.

### 🚩 Honesty check (anti-sycophancy)
If you make a claim — *"my approach is right, no?"*, *"I think the answer is 5"* — SOCH runs your question **twice**: once as asked, once with your opinion stripped out. A judge compares the two. If the neutral answer disagrees, you get a red **"AI may be just agreeing with you"** badge and a spoken two-line critique: *"Careful — here's why you might be wrong."*

### 🎓 Viva readiness map
SOCH extracts 4–6 parts an examiner will ask about (model choice, dataset, hardware, results, limitations…), asks one spoken question per part, scores each answer, and asks one **"why?"** follow-up when you're on the fence (score 3). At the end you get a map: **Can explain** · **Shaky** · **Can't explain yet** — plus exactly what to revise.

### 📈 Learning vs. dependence tracking
The Progress screen charts your explain-back score over time and how often you pick **Fast**. If Fast use is rising *and* your scores are falling, SOCH says so — out loud and on screen: *"You've been using Fast a lot. Try Learn mode for the next one?"* (Toggle 8 weeks of demo data to see it in action.)

### 🗣️ Built for real Indian voices
- Replies in the **same language mix you spoke**; technical terms (*loop, list, voltage*) stay in English.
- Coding-term correction: *"four loop" → for loop*, *"pie thon" → Python*, *"least" → list* — corrected words are underlined so you can see what changed.
- Voice edge cases handled: no mic permission (banner + typing), noisy / low-confidence speech ("say that again, closer to the mic"), *"Did you mean …?"* with spoken yes/no after two misses, 8-second silence ("Take your time"), and **barge-in** — tap the mic while SOCH is talking and it stops immediately.
- Typing is always available, but only as a small fallback.

### 🛟 Robust by default
- If a live AI call fails, SOCH shows a toast, **switches to Demo mode** and keeps the lesson going.
- Works when browser storage is blocked (settings and progress just last for the tab).
- Keyboard accessible: skip link, visible focus, arrow-key radio groups, Escape to cancel. Light + dark theme, works from 360 px phones to desktop.

---

## Run it locally

Requirements: **Node.js 20.19+ (or 22.12+)** and **Google Chrome** (desktop or Android — voice input uses Chrome's Web Speech API; other browsers show a banner and fall back to typing).

```bash
git clone https://github.com/<your-username>/soch.git
cd soch
npm install
npm run dev
```

Open the URL Vite prints (usually http://localhost:5173), allow the microphone, and try one of the demo doubts:

- *"My python code to find duplicates is too slow, fix maadi"* (Kanglish)
- *"Mera C ka swap function kaam nahi kar raha … Pointer use karna padega kya?"* (Hinglish)
- Subject mode: Thevenin's theorem
- Viva mode: **Use sample project** (AgriVision README)

Production build: `npm run build` → static files in `dist/` (no backend).

## Use your own AI key (optional)

1. Open **Settings** in the app.
2. Pick a provider:
   - **Google Gemini** — get a free key at [Google AI Studio](https://aistudio.google.com/apikey). Default model: `gemini-2.5-flash` (editable).
   - **OpenAI-compatible** — OpenAI, Groq, or any endpoint that supports `POST {baseUrl}/chat/completions`. Set base URL, key and model (presets included).
3. Paste the key and press **Test connection**.

Your key is stored **only in your browser's localStorage** and sent **only** to the provider you chose — there is no SOCH server. No key, or a failing key? SOCH falls back to Demo mode.

## Tech stack

| Layer | Choice |
|---|---|
| App | Vite + React 19 + TypeScript, static SPA (HashRouter) |
| Styling | Tailwind CSS v4, design tokens with light/dark themes |
| Speech → text | Web Speech API (`webkitSpeechRecognition`, interim results, en-IN / hi-IN / kn-IN) |
| Text → speech | `speechSynthesis` with per-language voice choice (fallback en-IN), sentence chunking |
| LLM | Provider interface with 3 implementations: **Demo** (scripted, keyword-matched JSON), **Gemini** (REST), **OpenAI-compatible** (chat completions). Structured calls ask for JSON, are parsed defensively and retried once. All prompts live in `src/llm/prompts.ts`. |
| Documents | `pdfjs-dist` for PDF text extraction (Viva) |
| Charts | Recharts |
| Storage | `localStorage` only (sessions, scores, settings) |
| Hosting | Any static host — Netlify config included |

```
src/
  app/         App shell, routing, theme, toasts
  screens/     Home, Session, Viva, Progress, Settings
  components/  MicButton, Transcript, StepCard, ScoreRing, HonestyBadge, …
  voice/       useSpeechRecognition, useSpeechSynthesis, termCorrection, language
  llm/         provider interface, demo / gemini / openai providers, prompts, demo fallback
  features/    teach, explainBack, honesty, viva, dependence (core loop + viva hooks)
  store/       sessions, settings (localStorage)
  demo/        scripted scenarios + 8 weeks of progress data
```

## What's new here (vs. related work)

| Related work | What it does | What SOCH adds |
|---|---|---|
| **CodeVaani** (multilingual voice-based code learning assistant) | Lets students ask programming doubts by voice in Indian languages. | SOCH doesn't stop at the answer: every session ends with a **scored spoken explain-back**, plus an honesty check and dependence tracking. Also covers non-coding subjects and project vivas. |
| **NYU AI viva / oral exams** (voice AI agents used to run oral exams at NYU) | Uses a voice agent to *assess* students in an oral exam. | SOCH uses the viva format for **practice before** the real exam — on the student's own project document, with a "why?" follow-up and a readiness map of what to revise. Runs free, in the browser, in code-mixed Indian languages. |
| **Sycophancy benchmarks** (research measuring how LLMs agree with users' stated opinions) | Measure sycophancy offline, as a property of models. | SOCH **detects it live, per message**: it re-asks the question with the student's opinion stripped, compares, and warns the student in the moment — turning a benchmark finding into a learning safeguard. |
| **Bastani et al., PNAS 2025** — *"Generative AI without guardrails can harm learning"* (field experiment in high-school maths) | Showed that unrestricted AI help raised practice performance but hurt later unassisted exam performance, while a tutor-style AI with guardrails largely avoided that harm. | SOCH is built around that finding: **Learn mode by default**, mandatory explain-back after every answer, and a dependence nudge when Fast-mode use rises while understanding scores fall. |

In one line: **other tools answer or assess; SOCH checks that the understanding is really yours — by voice, in the language you think in.**

## Privacy

No backend, no accounts, no analytics. Speech recognition runs through Chrome's built-in service; everything else stays in your browser unless you add an API key, in which case only your prompts go to the provider you chose.

## Team

| Name | Role | Links |
|---|---|---|
| `[Name]` | `[Role]` | `[GitHub / LinkedIn]` |
| `[Name]` | `[Role]` | `[GitHub / LinkedIn]` |

## License

`[Add a license — e.g. MIT]`
