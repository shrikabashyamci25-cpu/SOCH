<p align="center"><img src="src/assets/logo.svg" width="96" height="96" alt="SOCH logo: a speech bubble with a sound wave"></p>

# SOCH — सोच · ಯೋಚನೆ · *think*

**A voice-first AI tutor for Indian students that doesn't just answer your doubt — it makes you explain it back, out loud, until you actually understand it.**

Ask in English, हिन्दी, ಕನ್ನಡ, Hinglish or Kanglish. SOCH teaches step by step, scores your spoken explanation, warns you when the AI might just be agreeing with you, and tracks whether you're learning or becoming dependent.

> ✅ **Runs without any API keys.** Clone, `npm install`, `npm run dev` — Demo mode works fully offline with scripted lessons. The live site uses real Gemini through a server-side proxy; locally you can add a key in a gitignored `.env` or paste your own in Settings. See [AI setup](#ai-setup).

| | |
|---|---|
| 🎬 **Demo video (≤ 3 min)** | `[YouTube link — add here]` |
| 📊 **Pitch deck** | `[Deck PDF link — add here]` |
| 🌐 **Live app** | `[Vercel / Netlify URL — add here]` |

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

Interrupt any step with a real question (*"why do we use a set here?"*, *"loop kyun ruk jata hai?"*) and SOCH answers it in the context of the lesson, then carries on from the same step. Say *"why"* to hear the step more simply, or *"next"* to move on.

### 🛠️ Build a project — and see exactly how
Under **Code**, tap **Build a project** and say what you want (*"make me a to-do list website"*). SOCH builds it one file at a time, speaking each step and telling you exactly what to create and paste, while the project panel shows every file with the new lines highlighted, a **live preview** of websites, and a **Download project** (.zip) button. Interrupt any step with a doubt and SOCH answers it before carrying on.

Want it to look professional? With live AI, SOCH first gives you a ready-made prompt for **Google Stitch**: paste it into Stitch, paste the HTML Stitch designs back into SOCH, and SOCH keeps your design exactly as it is, adds ids to the parts that need to work (highlighted) and writes the JavaScript for it step by step. Or say *"skip"* and SOCH designs it.

### 📚 Learns from *your* course material
Upload your lecture notes, textbook chapters or lab manual (`.pdf`, `.md`, `.txt`) or paste them. For each doubt SOCH picks the passages that match (keyword retrieval in the browser, no server storage) and teaches the way your material does: same definitions, notation and method. The whole lesson uses them, including Learn / Co-pilot / Fast, explain-back scoring and the honesty check. A note under your question shows which files were used, or says your material doesn't cover the doubt. Needs live AI; Demo answers are scripted.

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
- If a live AI call fails, SOCH shows a toast with the real reason (no key, bad request, model not found, rate limit…), answers **that turn** from Demo mode with a visible note, and tries the real AI again on the next one.
- Works when browser storage is blocked (settings and progress just last for the tab).
- Keyboard accessible: skip link, visible focus, arrow-key radio groups, Escape to cancel. Light + dark theme, works from 360 px phones to desktop.

---

## Run with Docker (one command)

```bash
git clone https://github.com/shrikabashyamci25-cpu/SOCH.git
cd SOCH
docker compose up --build
```

Open **http://localhost:3000** in Chrome. No keys and no `.env` file are needed: the app starts in Demo mode.
For real AI, run `cp .env.example .env`, put a Gemini key after `GEMINI_API_KEY=`, and run `docker compose up --build` again.
(You can also paste your own key in Settings at any time.)

The container builds the app and serves it with `server/serve.ts`, a small Node server that also hosts the Gemini proxy on the same port.

## Run it locally

Requirements: **Node.js 20.19+ (or 22.12+)** and **Google Chrome** (desktop or Android — voice input uses Chrome's Web Speech API; other browsers show a banner and fall back to typing).

```bash
git clone https://github.com/shrikabashyamci25-cpu/SOCH.git
cd SOCH
npm install
npm run dev
```

Open the URL Vite prints (usually http://localhost:5173), allow the microphone, and try one of the demo doubts:

- *"My python code to find duplicates is too slow, fix maadi"* (Kanglish)
- *"Mera C ka swap function kaam nahi kar raha … Pointer use karna padega kya?"* (Hinglish)
- Subject mode: Thevenin's theorem
- Viva mode: **Use sample project** (AgriVision README)

Production build: `npm run build` → static files in `dist/`. The only server-side piece is the optional Gemini proxy function.

## AI setup

SOCH picks its AI automatically (**Settings → Provider → Auto**, the default):

1. your own Gemini key saved in Settings → **Gemini direct** from your browser;
2. otherwise SOCH's server proxy (`/.netlify/functions/gemini`) if it has a key → **Gemini via server**;
3. otherwise → **Demo mode** (scripted, offline).

The badge in the top bar shows which one is active (**Gemini** / **Demo**). You can also force **Server**, **Demo**, **Gemini (my key)** or **OpenAI-compatible** in Settings.

| Where | What you get | How |
|---|---|---|
| **Live demo** (Vercel or Netlify) | Real Gemini. The key is server-side only (`GEMINI_API_KEY` env var) and never reaches the browser. | Just open the site. |
| **Docker** | Demo mode, or real Gemini if `GEMINI_API_KEY` is set in `.env` | `docker compose up --build` → http://localhost:3000 |
| **Local, no key** | Demo mode | `npm install && npm run dev` → http://localhost:5173 |
| **Local, real AI** | Real Gemini (and Sarvam voice) via the same proxies | `cp .env.example .env`, fill in `GEMINI_API_KEY` (and optionally `SARVAM_API_KEY`), then `npm run dev` → http://localhost:5173 |
| **Any setup, your own key** | Gemini or OpenAI-compatible from your browser | Settings → paste key → **Test connection** |

Notes:

- Get a free Gemini key at [Google AI Studio](https://aistudio.google.com/apikey). Default model `gemini-2.5-flash` (editable in Settings; if it 404s or your daily free quota runs out, SOCH falls back to `gemini-flash-latest`, `gemini-flash-lite-latest` and `gemini-3.5-flash-lite`; the list is editable in Settings).
- `.env` is gitignored. It is **not** a `VITE_` variable, so the key is never bundled into the frontend.
- A key pasted in Settings is stored only in your browser's localStorage and sent only to the provider you chose.
- The proxy only accepts `gemini-*` models, rejects bodies over 20 KB, and rate-limits each IP to 30 requests/minute. `GET /.netlify/functions/gemini` returns `{ ok, hasKey }` for health checks.
- `npm run dev` serves the Gemini, Sarvam and transcribe proxies itself (from `server/`) and reads the keys from `.env` or `.env.local` on the server side only. Restart it after changing a key. `npm run dev:netlify` still works if you prefer Netlify Dev.
- If answers come from Demo, open **Under the hood**: it shows which live AI is in use, or exactly why none is (proxy not running, key missing, or the last error).

## Deploy

SOCH is a static Vite app plus one small serverless function (the Gemini proxy). The proxy code lives in `server/geminiProxy.ts`, with a thin entry for each host, and the app always calls `/.netlify/functions/gemini` (on Vercel, `vercel.json` routes that path to `api/gemini.ts`).

**Vercel**

1. Push this repo to GitHub, then on [vercel.com/new](https://vercel.com/new) import it. Vercel reads `vercel.json` (Vite, `npm run build`, output `dist`), so keep the defaults.
2. In **Project → Settings → Environment Variables**, add `GEMINI_API_KEY` (your key from Google AI Studio) for Production (and Preview if you like), then **Redeploy**. Without it the site runs in Demo mode.
3. Check it: `https://<your-app>.vercel.app/api/gemini` should return `{"ok":true,"hasKey":true}`.

Every push to `main` redeploys. CLI alternative: `npx vercel login`, then `npx vercel --prod` (add the key with `npx vercel env add GEMINI_API_KEY production`).

**Netlify**

Import the repo on Netlify (it reads `netlify.toml`), then set `GEMINI_API_KEY` in **Site configuration → Environment variables** and redeploy.

## Tech stack

| Layer | Choice |
|---|---|
| App | Vite + React 19 + TypeScript, static SPA (HashRouter) |
| Styling | Tailwind CSS v4, design tokens with light/dark themes |
| Speech → text | Web Speech API (`webkitSpeechRecognition`, interim results, en-IN / hi-IN / kn-IN) |
| Text → speech | `speechSynthesis` with per-language voice choice (fallback en-IN), sentence chunking |
| LLM | Provider interface with 4 implementations: **Demo** (scripted, keyword-matched JSON), **Server** (Gemini through a Netlify function, key server-side), **Gemini direct** (your key), **OpenAI-compatible** (chat completions). Auto-selected on load. Structured calls use `responseMimeType: application/json`, are parsed defensively (fence stripping, try/catch) and retried once. All prompts live in `src/llm/prompts.ts`. |
| Server | One serverless function (`server/geminiProxy.ts`, entries `api/gemini.ts` for Vercel and `netlify/functions/gemini.ts` for Netlify): Gemini proxy with model allow-list, 20 KB body limit and per-IP rate limit |
| Documents | `pdfjs-dist` for PDF text extraction (Viva) |
| Charts | Recharts |
| Storage | `localStorage` only (sessions, scores, settings) |
| Hosting | Vercel or Netlify (static site + function). Any static host works too, in Demo mode / with your own key. |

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
server/        geminiProxy.ts: the Gemini proxy (key from GEMINI_API_KEY), shared by both hosts
api/           gemini.ts: Vercel entry (vercel.json)
netlify/
  functions/   gemini.ts: Netlify entry (netlify.toml)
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

No accounts, no database, no analytics. Speech recognition runs through Chrome's built-in service. With real AI on, your prompts go to Gemini — either through SOCH's stateless proxy (which stores and logs nothing) or straight from your browser with your own key. Your sessions and scores stay in your browser.

## Team

| Name | Role | Links |
|---|---|---|
| `[Name]` | `[Role]` | `[GitHub / LinkedIn]` |
| `[Name]` | `[Role]` | `[GitHub / LinkedIn]` |

## License

`[Add a license — e.g. MIT]`
