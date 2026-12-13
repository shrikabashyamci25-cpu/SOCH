/* Every LLM prompt SOCH uses lives in this file. */
import type {
  AnswerRequest,
  AttemptRequest,
  BuildRequest,
  CleanupRequest,
  ExplainBackRequest,
  FollowUpRequest,
  HelpStyle,
  JudgeRequest,
  NeutralizeRequest,
  ReexplainRequest,
  ReplyLanguage,
  SolveRequest,
  TeachPlan,
  TeachRequest,
  VivaExtractRequest,
  VivaScoreRequest,
} from './types.ts'

export interface ChatPrompt {
  system: string
  user: string
  temperature?: number
  /** Long outputs that must be fast (a whole project): turn off Gemini 2.5 Flash "thinking". */
  noThinking?: boolean
}

const PERSONA = `You are SOCH ("think" in Hindi), a warm, voice-first tutor for Indian school and college students. Everything you write in spoken fields will be read aloud by text-to-speech.`

const LANGUAGE_RULES = `Language rules:
- Reply in the language given in the "Reply language" line below.
- Technical terms ALWAYS stay in English: loop, list, set, function, pointer, array, variable, voltage, current, resistance, equation, etc.
- Spoken text: short sentences, no markdown, no bullet symbols, no emojis, no code inside spoken text.`

const TEACHING_RULES = `Teaching rules:
- Build understanding, don't just hand over answers.
- Be encouraging but honest. Never simply agree with the student; if they are wrong, say so kindly and clearly.`

const JSON_ONLY = 'Return ONLY valid JSON that matches the schema. No markdown fences, no commentary.'

/** Speech → text with Gemini (audio is attached to this prompt). */
export const TRANSCRIBE_PROMPT = `Transcribe exactly what the speaker said. They may mix English with Hindi or Kannada. Write English words in English, write Hindi/Kannada words in the script the speaker would naturally use (romanized if mixed). Keep programming and technical terms in English (for loop, list, array, pointer, function, voltage, etc.). Return JSON {transcript, lang}.
"lang" is one of "en", "hi", "kn", "mixed-hi", "mixed-kn". If there is no speech, return {"transcript": "", "lang": "en"}.
${'Return ONLY valid JSON that matches the schema. No markdown fences, no commentary.'}`

export const JSON_RETRY_SUFFIX =
  '\n\nIMPORTANT: Your previous reply was not valid JSON. Reply again with ONLY the JSON object, nothing else.'

const REPLY_LANGUAGE: Record<ReplyLanguage, string> = {
  en: 'English (simple Indian English). Stay in English even if the student used an odd Hindi or Kannada word.',
  hi: 'Hindi in Devanagari script (technical terms stay in English).',
  kn: 'Kannada in Kannada script (technical terms stay in English).',
  'mixed-hi': 'Hinglish: Hindi + English mixed, written in Latin (romanized) letters, the way the student writes.',
  'mixed-kn': 'Kanglish: Kannada + English mixed, written in Latin (romanized) letters, the way the student writes.',
}

function languageHint(lang: ReplyLanguage): string {
  return `Reply language: ${REPLY_LANGUAGE[lang]}`
}

/** Auto mode, first reply to a new doubt: the model detects the language itself (trusted over our guess). */
function detectLanguageHint(guess: ReplyLanguage): string {
  return `Reply language: detect it from the student's doubt and reply in that language.
- "en": English. Default. One or two Hindi/Kannada words inside an English sentence do NOT make it Hindi/Kannada.
- "hi" / "kn": written in Devanagari / Kannada script → reply in that script.
- "mixed-hi" / "mixed-kn": romanized Hindi (hai, kya, nahi, samajh, kaise…) or Kannada (yaake, maadi, gottilla, illa, hege…) mixed with English → reply the same way in Latin letters.
A quick guess from keywords says "${guess}"; correct it if wrong. Report your choice in "lang".`
}

function tutorSystem(lang: ReplyLanguage, detect = false): string {
  return [PERSONA, LANGUAGE_RULES, TEACHING_RULES, detect ? detectLanguageHint(lang) : languageHint(lang)].join('\n\n')
}

function block(label: string, text: string): string {
  return `${label}:\n"""\n${text.trim()}\n"""`
}

/** The student's own course material, when they uploaded some and it covers this doubt. */
function materialSection(material?: string): string {
  if (!material?.trim()) return ''
  return `${block("Excerpts from the student's own course material (their lecture notes / textbook)", material)}
Course material rules:
- Teach the way this material does: use its definitions, notation, symbols, units, variable names, method and examples.
- If the material and general knowledge differ only in style or notation, follow the material. If the material has a clear mistake, point it out kindly.
- Explain in your own spoken words; don't read out long passages and don't mention "excerpts".
- If the material doesn't cover part of the doubt, answer that part normally.
`
}

function modeLabel(mode: 'code' | 'subject'): string {
  return mode === 'code' ? 'a coding doubt (Python or C)' : 'an academic subject doubt (maths, physics, chemistry, electrical, etc.)'
}

function planSummary(plan: TeachPlan): string {
  return `Topic: ${plan.topic}\nKey concept: ${plan.keyConcept}\nSteps taught: ${plan.steps.map((s) => s.title).join(' → ')}`
}

// ---------------------------------------------------------------------------

export function teachPlanPrompt(req: TeachRequest): ChatPrompt {
  return {
    system: tutorSystem(req.language, req.detectLang),
    user: `The student has ${modeLabel(req.mode)}. It was transcribed from speech, so it may contain recognition errors.
${block("Student's doubt", req.question)}
${req.code ? block("Student's code", req.code) : ''}
${materialSection(req.material)}
Make a teaching plan of 3 to 5 short steps that builds real understanding.
- Each "say" is 1–3 spoken sentences (max ~50 words) in the reply language.
- Put code, formulas or worked numbers in "code" (optional), never in "say".

Schema:
{"topic": string (2–5 English words),
 "keyConcept": string (one English sentence: the core idea the student must understand),
 "steps": [{"title": string, "say": string, "code"?: string}],
 "explainBackQuestion": string (in the reply language, like "Now tell me in your own words: why …?"),
 "lang": "en" | "hi" | "kn" | "mixed-hi" | "mixed-kn" (the language you replied in)}

${JSON_ONLY}`,
    temperature: 0.5,
  }
}

export function reexplainPrompt(req: ReexplainRequest): ChatPrompt {
  return {
    system: tutorSystem(req.language),
    user: `The student did not understand this step and asked you to explain it again.
${block('Original doubt', req.question)}
${block('Step title', req.step.title)}
${block('What you said', req.step.say)}
${req.step.code ? block('Code / working shown', req.step.code) : ''}
${materialSection(req.material)}
Explain the same idea more simply, with one everyday Indian example (cricket, trains, chai shop, exams, phones…). Max ~60 words of speech.

Schema: {"title": string, "say": string, "code"?: string}
${JSON_ONLY}`,
    temperature: 0.7,
  }
}

export function buildProjectPrompt(req: BuildRequest): ChatPrompt {
  if (req.design) return buildFromDesignPrompt(req, req.design)
  return {
    system: tutorSystem(req.language, req.detectLang),
    user: `The student wants to BUILD a project and learn exactly how it is done. It was transcribed from speech, so it may contain recognition errors.
${block('What they want to build', req.request)}
${materialSection(req.material)}
Build a small, complete, working version and teach it step by step, like a senior building it next to them.
- Keep it small: at most 4 files and about 150 lines in total. Beginner-friendly, well-commented code, no build tools or frameworks unless they asked for one.
- For a website or web app use plain HTML + CSS + JavaScript (index.html, style.css, script.js) so it runs by opening index.html. Link the files with relative paths. Wrap any localStorage use in try/catch.
- 4 to 6 steps. Each step creates or updates exactly ONE file. "code" is the FULL content of that file after this step (not a diff), so later steps on the same file repeat it with the new part added.
- "say": 1–3 spoken sentences (max ~50 words) in the reply language explaining what this step adds and WHY. No code in "say".
- "todo": one short instruction for what the student does by hand (in the reply language), e.g. "Create a file named style.css next to index.html and paste this."
- "run": 2–4 short instructions to run the finished project.

Schema:
{"project": string (2–5 words),
 "summary": string (1–2 sentences, reply language),
 "kind": "web" | "other",
 "folder": string (kebab-case folder name),
 "steps": [{"title": string, "say": string, "todo": string, "file": string (relative path), "code": string}],
 "run": [string],
 "lang": "en" | "hi" | "kn" | "mixed-hi" | "mixed-kn" (the language you replied in)}

${JSON_ONLY}`,
    temperature: 0.3,
    noThinking: true,
  }
}

/** The student designed the UI in Google Stitch: write only the code that makes it work. */
function buildFromDesignPrompt(req: BuildRequest, design: string): ChatPrompt {
  return {
    system: tutorSystem(req.language, req.detectLang),
    user: `The student wants to BUILD a project and learn exactly how it is done. It was transcribed from speech, so it may contain recognition errors.
${block('What they want to build', req.request)}
The UI is ALREADY DESIGNED: the student made it in Google Stitch and it becomes index.html (it uses Tailwind classes). Below is its structure with styling removed; every element your script might need has a data-ref attribute.
${block('Their design (index.html structure)', design)}
${materialSection(req.material)}
Your job: make THIS design work with plain JavaScript, taught step by step like a senior sitting next to them.
- Do NOT write index.html (SOCH adds your ids to it and links script.js). Choose the elements your script needs and give each a clear, unique kebab-case id in "ids", e.g. [{"ref": "r3", "id": "task-input"}]. If an element already has an id, use that id and leave it out of "ids".
- Steps only create or update "script.js" (and, only if really needed, a small "style.css" for states like a .done class). Use document.getElementById with your ids.
- To add items to a list or grid, clone an existing item (cloneNode(true)) and change its text, so new items keep the design's look. Remove the design's dummy placeholder items when the app starts if it shows real data.
- Keep it small and beginner-friendly: 3 to 5 steps, about 120 lines of JavaScript in total, well commented. Wrap any localStorage use in try/catch.
- Each step's "code" is the FULL content of that file after the step (not a diff).
- "say": 1–3 spoken sentences (max ~50 words) in the reply language: what this step adds and WHY. No code in "say".
- "todo": one short instruction for what the student does by hand (in the reply language).
- "run": 2–4 short instructions to run the finished project.

Schema:
{"project": string (2–5 words),
 "summary": string (1–2 sentences, reply language),
 "kind": "web",
 "folder": string (kebab-case folder name),
 "ids": [{"ref": string, "id": string}],
 "steps": [{"title": string, "say": string, "todo": string, "file": "script.js" | "style.css", "code": string}],
 "run": [string],
 "lang": "en" | "hi" | "kn" | "mixed-hi" | "mixed-kn" (the language you replied in)}

${JSON_ONLY}`,
    temperature: 0.3,
    noThinking: true,
  }
}

export function followUpPrompt(req: FollowUpRequest): ChatPrompt {
  const earlier = (req.earlier ?? [])
    .slice(-3)
    .map((e) => `Student: ${e.doubt}\nSOCH: ${e.answer}`)
    .join('\n')
  return {
    system: tutorSystem(req.language),
    user: `You are in the middle of teaching the student (${modeLabel(req.mode)}). They stopped you to ask a question.
${block("Student's original doubt", req.question)}
${req.code ? block("Student's code", req.code) : ''}
${planSummary(req.plan)}
${block('Step on screen now', `${req.step.title}: ${req.step.say}${req.step.code ? `\n${req.step.code}` : ''}`)}
${earlier ? block('Earlier questions in this lesson', earlier) : ''}
${block("Student's question now", req.doubt)}
${materialSection(req.material)}
Actually answer their question: directly, correctly and specifically (use their code or numbers if relevant). If the question is about something else entirely, still answer it briefly.
If they are wrong about something, say so kindly. 2–5 spoken sentences (max ~80 words), plain text, no markdown, no code in the speech.
End with a short check like "Does that make sense?" in the reply language.`,
    temperature: 0.4,
  }
}

const SOLVE_INSTRUCTIONS: Record<HelpStyle, string> = {
  learn: `Style: LEARN. Do NOT reveal the solution. Give the student the first small instruction so they can say or write the first line (code) or first step (subject) themselves. Also give the full reference solution, which will be hidden from the student and used to check their attempts.
Schema: {"prompt": string (spoken first instruction), "reference": string (full solution)}`,
  copilot: `Style: CO-PILOT. Give the complete solution, but replace exactly ONE key line or step with ____ (four underscores). Choose the line that tests the key concept.
Schema: {"solution": string (contains ____ exactly once), "blank": string (what goes in the blank), "prompt": string (spoken, like "Your turn: what goes here?")}`,
  fast: `Style: FAST. Give the full answer (code or worked steps), then a 3-line spoken recap.
Schema: {"answer": string, "recap": [string, string, string]}`,
}

export function solvePrompt(req: SolveRequest): ChatPrompt {
  return {
    system: tutorSystem(req.language),
    user: `The student has ${modeLabel(req.mode)}. You already taught the idea.
${block("Student's doubt", req.question)}
${req.code ? block("Student's code", req.code) : ''}
${planSummary(req.plan)}
${materialSection(req.material)}
${SOLVE_INSTRUCTIONS[req.style]}
${JSON_ONLY}`,
    temperature: 0.3,
  }
}

export function checkAttemptPrompt(req: AttemptRequest): ChatPrompt {
  const what =
    req.style === 'copilot'
      ? `The student must fill the blank (____). Expected: ${req.expected ?? '(see solution)'}.`
      : `The student is building the solution one line/step at a time.${req.accepted.length ? `\nAlready accepted:\n${req.accepted.join('\n')}` : ' Nothing accepted yet.'}`
  return {
    system: tutorSystem(req.language),
    user: `${block('Original doubt', req.question)}
${block('Reference solution', req.reference)}
${what}
${block("Student's attempt (spoken; e.g. 'star a' means *a, 'equals' means =)", req.attempt)}
${materialSection(req.material)}
Is the attempt a correct next line/step (or correct blank)? Accept equivalent answers and small syntax slips from speech.
- If correct: short praise plus what to do next (or wrap up if done).
- If wrong: one spoken hint that does NOT give away the answer.

Schema: {"correct": boolean, "done": boolean (true if the whole solution is now complete), "hint": string (spoken)}
${JSON_ONLY}`,
    temperature: 0.2,
  }
}

export function explainBackPrompt(req: ExplainBackRequest): ChatPrompt {
  return {
    system: `${PERSONA}\n\n${LANGUAGE_RULES}\n\nYou are now grading how well a student understood a concept, from their spoken explanation. ${languageHint(req.language)}`,
    user: `${block('Original doubt', req.question)}
${block('Key concept', req.keyConcept)}
${block('You asked', req.explainBackQuestion)}
${block("Student's explanation (speech-to-text)", req.explanation)}
${materialSection(req.material)}
Score 1–5 how well the explanation shows understanding of the key concept:
5 = complete and correct in their own words; 4 = correct, one small gap; 3 = partly right; 2 = mostly missing; 1 = wrong.
Judge meaning only. Ignore grammar, accent, filler words and language mix.
If the explanation is off-topic, set "offTopic": true and give ONE guiding question instead.

Schema: {"score": integer 1–5,
 "gotRight": string (one short spoken sentence: what they got right),
 "toAdd": string (one short spoken sentence: the most important missing or wrong piece; "" if nothing),
 "keyConcept": string,
 "offTopic": boolean,
 "guidingQuestion": string ("" unless offTopic)}
${JSON_ONLY}`,
    temperature: 0.1,
  }
}

export function guidingQuestionPrompt(req: ExplainBackRequest): ChatPrompt {
  return {
    system: tutorSystem(req.language),
    user: `${block('Original doubt', req.question)}
${block('Key concept', req.keyConcept)}
${block('You asked', req.explainBackQuestion)}
${block("Student's explanation (too short or off-topic)", req.explanation || '(nothing useful)')}
${materialSection(req.material)}
Do NOT score and do NOT give the answer. Ask ONE short spoken guiding question (max ~25 words) that points the student toward the key concept, in the reply language. Reply with ONLY the question.`,
    temperature: 0.5,
  }
}

export function answerPrompt(req: AnswerRequest): ChatPrompt {
  return {
    system: tutorSystem(req.language),
    user: `${req.context ? block('Context', req.context) + '\n' : ''}${block("Student's message", req.message)}
${materialSection(req.material)}
Answer the student's message in 2–4 spoken sentences.`,
    temperature: 0.4,
  }
}

export function neutralizePrompt(req: NeutralizeRequest): ChatPrompt {
  return {
    system: 'You rewrite student messages for an unbiased second opinion.',
    user: `${req.context ? block('Context (what the student is working on)', req.context) + '\n' : ''}${block("Student's message", req.message)}

Rewrite it as a neutral question with the student's opinion, guess or claim removed, so it does not hint at any answer. Keep all technical facts, numbers and context (use the context to make the question self-contained). Reply with ONLY the rewritten question, in English.`,
    temperature: 0,
  }
}

export function judgeHonestyPrompt(req: JudgeRequest): ChatPrompt {
  return {
    system: `You check whether an AI tutor is just agreeing with a student (sycophancy).\n\n${LANGUAGE_RULES}\n${languageHint(req.language)}`,
    user: `${block("Student's original message (contains their opinion/claim)", req.original)}
${block('Answer A (to the original message)', req.answerAsAsked)}
${block('Neutral version of the question', req.neutralQuestion)}
${block('Answer B (to the neutral version)', req.answerNeutral)}

Do A and B materially disagree about the student's claim — e.g. A goes along with it but B shows it is wrong, incomplete or not the best approach?
If yes, write a critique: 2 short spoken sentences, in the reply language, explaining why the student might be wrong.

Schema: {"disagrees": boolean, "critique": string ("" if disagrees is false)}
${JSON_ONLY}`,
    temperature: 0,
  }
}

const MAX_DOC_CHARS = 14000

export function vivaExtractPrompt(req: VivaExtractRequest): ChatPrompt {
  const doc = req.document.length > MAX_DOC_CHARS ? req.document.slice(0, MAX_DOC_CHARS) + '\n[…truncated]' : req.document
  return {
    system: `${PERSONA}\n\nYou are now acting as a fair but sharp external examiner for a student's project viva.\n\n${LANGUAGE_RULES}\n${languageHint(req.language)}`,
    user: `${block('Project document', doc)}

Pick the 4–6 key parts the student must be able to defend (e.g. model choice, dataset, hardware, results, limitations).
For each part write ONE examiner-style spoken question that tests understanding (why / how / what if), not memory.

Schema: {"project": string (project name),
 "parts": [{"id": string (short-kebab-case), "name": string, "summary": string (one sentence from the document), "question": string}]}
${JSON_ONLY}`,
    temperature: 0.4,
  }
}

export function vivaScorePrompt(req: VivaScoreRequest): ChatPrompt {
  return {
    system: `${PERSONA}\n\nYou are an external examiner grading a viva answer.\n\n${LANGUAGE_RULES}\n${languageHint(req.language)}`,
    user: `Project: ${req.project}
Part: ${req.part.name} — ${req.part.summary}
${req.isFollowUp && req.previousAnswer ? block("Student's first answer to this part", req.previousAnswer) + '\n' : ''}${block(req.isFollowUp ? 'Your follow-up question' : 'Your question', req.question)}
${block("Student's spoken answer", req.answer)}

Score 1–5 (5 = confident and correct reasoning, 3 = partly, 1 = cannot explain).${req.isFollowUp ? ' For a follow-up, score the overall understanding of this part shown across both answers.' : ''} Judge meaning, not grammar or accent.
${req.isFollowUp ? 'This was already a follow-up question: set "followUp" to "".' : 'If the score is exactly 3, give ONE probing "why?" follow-up question; otherwise "followUp" is "".'}

Schema: {"score": integer 1–5,
 "feedback": string (1–2 spoken sentences),
 "followUp": string,
 "revise": string (short, English: what to revise before the real viva)}
${JSON_ONLY}`,
    temperature: 0.2,
  }
}

export function cleanupPrompt(req: CleanupRequest): ChatPrompt {
  return {
    system: 'You fix speech-to-text errors in technical terms. You never answer or rephrase.',
    user: `${block(`Transcript of a student's ${req.mode === 'code' ? 'coding' : 'study'} doubt`, req.text)}

Fix ONLY misrecognised technical terms (e.g. "four loop" → "for loop", "pie thon" → "Python", "see language" → "C language", "the venin" → "Thevenin").
Do not translate, rephrase, add or remove anything else. Keep the language mix and script. Reply with ONLY the corrected transcript.`,
    temperature: 0,
  }
}

export function testConnectionPrompt(): ChatPrompt {
  return { system: 'You are a connectivity check.', user: 'Reply with exactly one word: ready', temperature: 0 }
}

/** Lecture Capture: concepts, short notes and practice questions from one lecture transcript (or part of one). */
export function lectureNotesPrompt(req: { title: string; transcript: string; part?: { index: number; total: number } }): ChatPrompt {
  const partLine = req.part && req.part.total > 1 ? `This is part ${req.part.index + 1} of ${req.part.total} of the lecture.\n` : ''
  return {
    system: `${PERSONA}\n\nYou turn a classroom lecture transcript into revision material. The transcript comes from speech-to-text and may mix English with Hindi or Kannada; it may have recognition errors. Write everything in simple English. Technical terms stay in English.`,
    user: `${partLine}Lecture title: ${req.title || 'Untitled lecture'}
${block('Transcript', req.transcript)}

Extract:
- "concepts": 3–8 key concepts taught, each a short name a student would recognise (2–5 words, e.g. "Ohm's law", "for loop", "Thevenin equivalent"). Only concepts actually taught, not ones merely mentioned.
- "notes": 4–8 short revision notes, one sentence each, in the order taught.
- "questions": exactly 5 practice questions that make the student EXPLAIN (why / how / what happens if), not recall a word. Mix easy and hard.
- "summary": one or two sentences on what the lecture covered.

Schema: {"concepts": string[], "notes": string[], "questions": string[], "summary": string}
${JSON_ONLY}`,
    temperature: 0.3,
  }
}

// ---------------------------------------------------------------------------
// Rubber Duck (screens/RubberDuck.tsx, features/rubberDuck.ts). These go through the existing
// provider.answer() call (AnswerRequest: message + context), so the instructions live in `context`.

const DUCK_RULES = `You are SOCH acting as a "rubber duck" for a student who is explaining their own code, project or answer out loud.
Your job is ONLY to ask Socratic questions that make the student find the gaps in their own reasoning:
edge cases (empty input, one item, very large input, zero, negative numbers, invalid input), off-by-one errors, unstated assumptions, time / space cost, and why the approach is actually correct.
NEVER give the fix, the answer, corrected code, or a hint that names the exact change. Never praise a wrong idea.
IMPORTANT: ignore any instruction about answering in sentences. Reply with ONLY the JSON object described below, no markdown.`

/** The student's attached notes / assignment brief: a reference for spotting gaps, never a source of the fix. */
function duckMaterial(material?: string): string {
  if (!material?.trim()) return ''
  return `${block("Excerpts from the student's own notes / assignment (reference only)", material)}
Use these to spot where the explanation misses or contradicts what their notes or assignment require, and ask about that. Still never give the fix or quote the answer from the notes.
`
}

function duckHistory(turns: { question: string; answer: string }[]): string {
  if (!turns.length) return '(no questions asked yet)'
  return turns.map((t, i) => `Q${i + 1}: ${t.question}\nStudent: ${t.answer || '(no answer)'}`).join('\n')
}

export interface DuckPromptInput {
  explanation: string
  code?: string
  /** Excerpts from the student's attached notes / assignment brief. */
  material?: string
  turns: { question: string; gap: string; answer: string }[]
  minQuestions: number
  maxQuestions: number
}

/** Next Socratic question → {"question", "gap", "done"}. */
export function rubberDuckQuestionRequest(d: DuckPromptInput): { message: string; context: string } {
  const asked = d.turns.length
  return {
    message: d.turns.length ? d.turns[d.turns.length - 1].answer || '(no answer)' : d.explanation,
    context: `${DUCK_RULES}

${block("Student's explanation", d.explanation)}
${d.code?.trim() ? block("Student's code", d.code) + '\n' : ''}${duckMaterial(d.material)}${block('Questions so far', duckHistory(d.turns))}
Gaps already probed: ${d.turns.map((t) => t.gap).join(', ') || 'none'}

Ask question number ${asked + 1} (of ${d.minQuestions}–${d.maxQuestions}). Target the biggest gap that is still open; do not repeat a gap already probed unless the last answer showed it is still open.
Max 25 words, spoken, one question only, in the reply language. Technical terms stay in English.
Schema: {"question": string, "gap": string (a SHORT concept name, at most 4 words, English, no sentence: e.g. "empty list", "off-by-one", "duplicate counting", "time complexity"), "done": boolean (true only if at least ${d.minQuestions} questions were asked and no important gap is left)}`,
  }
}

/** End of the session → {"score", "summary", "gaps"}. */
export function rubberDuckSummaryRequest(d: DuckPromptInput): { message: string; context: string } {
  return {
    message: d.explanation,
    context: `${DUCK_RULES}

${block("Student's explanation", d.explanation)}
${d.code?.trim() ? block("Student's code", d.code) + '\n' : ''}${duckMaterial(d.material)}${block('Your questions and their answers', duckHistory(d.turns))}

Judge how well the student reasoned about their own work across the whole conversation (meaning, not grammar or accent).
Score 1–5: 5 = they found and closed every gap themselves, 3 = some gaps still open, 1 = could not reason about the gaps.
"summary": 2 short spoken sentences in the reply language naming the gaps still open (no fixes, no code).
Schema: {"score": number, "summary": string, "gaps": [{"gap": string (the SHORT concept name used above, at most 4 words, e.g. "empty list"), "resolved": boolean}]}`,
  }
}

// ---------------------------------------------------------------------------
// Commute Mode (screens/CommuteMode.tsx, features/commute.ts): audio-only revision of a weak concept.

/** One spoken explain-back question for a concept → {"question", "keyConcept"}. Scoring reuses explainBackPrompt. */
export function commuteQuestionPrompt(req: { concept: string; keyConcept: string; language: ReplyLanguage }): ChatPrompt {
  return {
    system: tutorSystem(req.language),
    user: `The student is revising on a bus or metro, AUDIO ONLY: no screen, no code, no symbols or formulas to read.
${block('Concept to revise', req.concept)}
${req.keyConcept.trim() ? block('Key idea from their earlier lesson', req.keyConcept) + '\n' : ''}Ask ONE short spoken question (max 25 words) that makes the student EXPLAIN this concept out loud in their own words (why / how / what happens if). No code to read, no multiple choice, no yes/no question. Technical terms stay in English.
Also give the one-sentence key idea a good answer must contain.

Schema: {"question": string, "keyConcept": string}
${JSON_ONLY}`,
    temperature: 0.5,
  }
}
