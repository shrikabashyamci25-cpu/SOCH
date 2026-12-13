# SOCH — project spec (read this first, every session)

SOCH ("think" in Hindi) is a voice-first AI tutor for Indian students. Students ask doubts OUT LOUD
(English, Kannada, Hindi, or code-mixed Kanglish/Hinglish), SOCH teaches step by step, then makes the
student EXPLAIN IT BACK out loud and scores their understanding. It flags when the AI is just agreeing
with the student (sycophancy) and tracks whether the student is learning or becoming dependent.

Hackathon: voice-first India hackathon (Wispr Flow x Scaler). Theme: Inclusive education.
Deadline: 30 Nov 2026, 11:59 pm IST. Submissions: public GitHub repo (MUST run without any secret keys),
YouTube demo (<= 3 min), pitch deck PDF, optional live link.

## Hard rules
- The app MUST work fully with zero API keys via **Demo mode** (scripted responses). Never commit keys.
- Real AI mode: the server proxy (live site), or the user pastes their own key on the Settings screen (localStorage only).
  Provider Auto: own Gemini key → Gemini direct; else proxy with a key → Server; else Demo.
- The main task is done by SPEAKING. Typing is a small fallback link, never the primary input.
- Technical terms (loop, list, function, voltage, etc.) always stay in English in replies.
- Reply in the same language mix the user spoke.
- Keep it a static frontend so it deploys free on Vercel or Netlify. The only server-side piece is one optional
  Gemini proxy (`server/geminiProxy.ts`; entries `api/gemini.ts` for Vercel and `netlify/functions/gemini.ts` for
  Netlify; the app always calls `/.netlify/functions/gemini`, which vercel.json rewrites to `/api/gemini`). Its key lives
  only in the `GEMINI_API_KEY` env var (host settings, or a gitignored `.env` / `.env.local`; plain `npm run dev` serves all proxies via a Vite plugin in vite.config.ts + server/nodeAdapter.ts). Never use a
  `VITE_` variable for keys.
- Docker (hackathon requirement): `docker compose up --build` → http://localhost:3000. `Dockerfile` builds dist/ and runs
  `server/serve.ts` (Node 24, no deps) which serves dist/ + the same proxy at `/.netlify/functions/gemini`. Must start with
  no `.env` and no key (Demo mode). Keep `.env.example` with placeholder values only.
- Target browser: Chrome (desktop + Android). Show a banner in other browsers.

## Stack
- Vite + React + TypeScript + Tailwind CSS
- Recharts for the progress chart
- Speech-to-text: Web Speech API (`webkitSpeechRecognition`), `interimResults: true`
- Text-to-speech: `speechSynthesis`, pick a voice matching the language (en-IN / hi-IN / kn-IN), fallback en-IN
- LLM: provider interface with 3 implementations:
  - `demo` (default): scripted responses from `src/demo/*.json`, keyword matched, with a short fake delay
  - `gemini`: REST call from browser to `https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={key}`; model name configurable in Settings (default `gemini-2.5-flash`)
  - `openai`: OpenAI-compatible chat completions; base URL + model configurable (works with OpenAI, Groq, etc.)
- All LLM calls that need structure ask for JSON and parse it defensively (strip ``` fences, try/catch, retry once).
- Persistence: localStorage (sessions, scores, settings). Wrap all access in try/catch.

## Folder structure
```
src/
  app/          App.tsx, routes/screens
  screens/      Home, Session, Viva, Progress, Settings
  components/   MicButton, Transcript, ChatBubble, StepCard, CodeBox, ScoreRing, HonestyBadge, LanguageChip, ModeSwitch
  voice/        useSpeechRecognition.ts, useSpeechSynthesis.ts, termCorrection.ts
  llm/          provider.ts, demoProvider.ts, geminiProvider.ts, openaiProvider.ts, prompts.ts
  features/     teach.ts, explainBack.ts, honesty.ts, viva.ts, dependence.ts
  store/        sessions.ts, settings.ts
  demo/         code-duplicates.json, code-c-pointers.json, subject-thevenin.json, viva-agrivision.json, progress-8weeks.json
```

## The three modes
1. **Code** – coding doubts (Python / C). Optional "paste your code" box.
2. **Subject** – any academic topic (maths, physics, chemistry, electrical, etc.).
3. **Viva** – student uploads/pastes their project README or report (.md/.txt/.pdf via pdfjs-dist). SOCH acts as an examiner.

Plus a help style switch for Code and Subject: **Learn / Co-pilot / Fast**.

## Core loop (Code + Subject)
1. **Ask** – tap mic, speak doubt. Live transcript. Transcript shown with "Edit" for 3s before sending.
2. **Teach** – LLM returns a plan of 3–5 short steps (JSON). SOCH speaks + shows ONE step at a time, then listens ~3s:
   - "wait / why / samajh nahi aaya / gottilla / repeat" → re-explain that step simpler with an example
   - "next / okay / sari / haan / continue" → next step
   - any real question ("why do we use a set here?", "loop kyun ruk jata hai?") → SOCH answers it in the context of
     the lesson and the current step, then stays on that step and listens again
3. **Do** (by style)
   - Learn: student says/types each line or answer; SOCH gives spoken hints only
   - Co-pilot: SOCH gives the solution with ONE key line/step blanked: "Your turn: what goes here?"
   - Fast: full answer + 3-line spoken recap
4. **Explain it back** (ALWAYS, every style): "Now tell me in your own words: why …?" Student speaks up to 60s.
   LLM scores 1–5 against the key concept → JSON `{score, gotRight, toAdd, keyConcept}`. SOCH speaks:
   "4 out of 5! You got X. One more thing: Y." If < 10 words or off-topic → don't score; ask one guiding question.
5. **Honesty check** – if the student's message contains an opinion/claim ("my approach is right, no?",
   "I think the answer is 5"), run it twice: (a) as asked, (b) with the opinion stripped (LLM rewrites it neutrally).
   A judge call compares → `{disagrees: bool, critique: string}`. If disagrees: red badge
   "AI may be just agreeing with you" + spoken "Careful, here's why you might be wrong" + 2-line critique.
6. **Save** session: mode, style, topic, score, timestamp.

## Build a project (tile under Code on Home, route /build)
- Student describes a project by voice ("make me a to-do list website"). One LLM call (`build`, JSON, thinking off)
  returns 4–6 steps; each step creates/updates ONE file and carries the FULL file content, a spoken "say" and a
  "todo" (what the student does by hand).
- SOCH speaks each step while the project panel shows the files (new lines of the step highlighted), a live preview
  for web projects (CSS/JS inlined into an iframe srcdoc) and a .zip download.
- Design in Google Stitch (live AI, projects with a screen): SOCH shows a ready Stitch prompt (Copy prompt +
  Open Stitch), the student pastes Stitch's HTML back (or says "skip"). The model gets a skeleton of it (classes and
  scripts stripped, data-ref on elements) and returns ids + script.js steps; SOCH inserts the ids into the pasted text
  (only those lines change, highlighted) and links script.js. No Stitch API key needed. Demo mode skips this.
- Same voice commands as Teach: next / why (simpler) / any real question (answered in context). Doubts also work
  after the build is finished. Demo mode always builds `src/demo/build-todo.json`.

## Viva mode
- Input: project document. LLM extracts 4–6 key parts (e.g. "model choice", "dataset", "hardware", "results", "limitations").
- For each part, ask ONE examiner-style spoken question; student answers by voice; score 1–5 with feedback.
- One follow-up "why?" question if the score is 3.
- End: a "Viva readiness" map — each part marked **Can explain** (4–5), **Shaky** (3), **Can't explain yet** (1–2) + what to revise.

## Progress + dependence
- Line chart: explain-back score per session over time. Bar/line: % of sessions in Fast style.
- Nudge: if Fast usage rises AND average score falls over the last 3 sessions → spoken + banner:
  "You've been using Fast a lot. Try Learn mode for the next one?"
- Demo data: 8 weeks of preloaded progress (toggle "show demo data").

## Voice edge cases (must handle)
- No mic permission → banner + typed fallback.
- Low confidence (< 0.6) or < 3 words → "Sorry, it's a bit noisy. Can you say that again, closer to the mic?" After 2 fails → offer typing.
- Same question fails twice → "Did you mean: …?" and wait for yes/no.
- Silence 8s after a prompt → "Take your time. Tap the mic when you're ready." and stop listening.
- Coding-term correction: dictionary first (four loop→for loop, least→list, pie thon→python, see language→C language, array list etc.), then (non-demo) an LLM cleanup pass; underline corrected words.
- Barge-in: if the user taps the mic while SOCH is speaking, stop TTS immediately.

## Screens
Home (pick mode) · Session (mic, transcript, chat, step card, code box, honesty badge, score) · Viva · Progress · Settings (provider, key, model, language Auto/EN/KN/HI, voice speed, demo data toggle).

## Code style
- Small components, typed props, no `any` unless parsing LLM JSON.
- Every LLM prompt lives in `src/llm/prompts.ts`.
- After each phase: `npm run build` must pass with no TS errors; commit with a clear message.
