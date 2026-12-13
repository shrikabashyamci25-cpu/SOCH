/**
 * VOICE COMMANDS: one registry for spoken commands, matched in English, Hindi and Kannada (Latin letters or
 * their own script), scoped to where the student is.
 *
 * Global commands (mounted once in the app shell with useGlobalVoiceCommands()):
 *   next · repeat · slower (and faster) · switch to Kannada / Hindi / English · stop
 *
 * A transcript is a command only when the WHOLE short utterance is the command (≤ 6 words, after dropping
 * fillers like "please", "okay", "SOCH", "ji", "swalpa"). So "next" or "ಮುಂದೆ" or "Hindi mein bolo" is a command,
 * but "what is the next element in the list?" or "how do I stop a loop?" is a normal question.
 *
 * How transcripts arrive:
 *   - voice.ts listen(): every transcript goes through the interceptor installed here → result.command.
 *   - The older useSpeechRecognition hook: only with `commands: true` (→ result.command).
 *
 * Screens react to "next" / "repeat" / "stop" with useVoiceCommandEvent('next', fn). If no screen handles
 * "repeat", SOCH repeats the last thing it said. If no screen handles "next", the transcript is not
 * consumed (dispatch returns false) and reaches the screen as normal input.
 */
import { useEffect, useRef } from 'react'
import { getSettings, updateSettings, clampRate } from '../store/settings.ts'
import type { Language } from '../store/settings.ts'
import { repeatLast, setTranscriptInterceptor, speak, stopAll } from './voice.ts'
import type { SpeechLang } from './language.ts'

/** Where a command applies. "global" works on every screen. */
export type CommandScope =
  | 'global'
  | 'session'
  | 'viva'
  | 'build'
  | 'try-demo'
  | 'rubber-duck'
  | 'commute'
  | 'lecture'
  | 'scheduler'

export interface CommandContext {
  scope: CommandScope
  /** The full transcript that matched. */
  transcript: string
  /** The phrase that matched (normalised). */
  phrase: string
}

export interface VoiceCommand {
  /** Unique id, e.g. "global.next". */
  id: string
  scope: CommandScope
  /** Spoken triggers in any language mix: ["next", "aage", "ಮುಂದೆ"]. Whole-utterance match after fillers. */
  phrases: string[]
  /** Optional matcher for open-ended forms (e.g. "switch to Kannada please"); gets normalised tokens. */
  match?: (tokens: string[]) => boolean
  /** Shown in the "What can I say?" help. */
  description: string
  /** Return false when the command did nothing (the transcript then goes on as normal input). */
  run(ctx: CommandContext): boolean | void
}

export interface CommandMatch {
  command: VoiceCommand
  phrase: string
}

// ───────────────────────────── matching ─────────────────────────────

/** Longer utterances are questions or answers, never commands. */
export const MAX_COMMAND_WORDS = 6

/** Politeness / filler words dropped before matching. */
const FILLERS = new Set(
  (
    'please pls plz kindly ok okay hey hi soch sir madam maam ma\'am now just um uh hmm hm ' +
    'ji yaar bhai zara jara na naa thoda ' +
    'swalpa dayavittu ri guru ' +
    'कृपया ज़रा जरा अब जी प्लीज़ ' +
    'ದಯವಿಟ್ಟು ಸ್ವಲ್ಪ ಪ್ಲೀಸ್'
  )
    .split(/\s+/)
    .map((w) => normalizeCommandText(w)),
)

/** Lowercase, NFC, strip punctuation (keeping Indic vowel signs), collapse spaces. */
export function normalizeCommandText(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s']/gu, ' ')
    .replace(/'/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Tokens of a short utterance with fillers removed, or null if it's too long to be a command. */
export function commandTokens(text: string): string[] | null {
  const all = normalizeCommandText(text).split(' ').filter(Boolean)
  if (!all.length || all.length > MAX_COMMAND_WORDS) return null
  return all.filter((t) => !FILLERS.has(t))
}

const registry = new Map<string, VoiceCommand>()

/** Add a command (replaces one with the same id). Returns an unregister function (call it on unmount). */
export function registerCommand(command: VoiceCommand): () => void {
  registry.set(command.id, command)
  return () => {
    if (registry.get(command.id) === command) registry.delete(command.id)
  }
}

/** Best command for a transcript in this scope (scope commands first, then global; longest phrase wins), or null. */
export function matchCommand(transcript: string, scope: CommandScope = 'global'): CommandMatch | null {
  const tokens = commandTokens(transcript)
  if (!tokens?.length) return null
  const said = tokens.join(' ')
  const candidates = [...registry.values()].filter((c) => c.scope === scope || c.scope === 'global')
  candidates.sort((a, b) => Number(b.scope === scope && scope !== 'global') - Number(a.scope === scope && scope !== 'global'))
  let best: CommandMatch | null = null
  for (const c of candidates) {
    if (best && best.command.scope !== c.scope) break // scoped matches beat global ones
    for (const p of c.phrases) {
      const phrase = normalizeCommandText(p)
      if (phrase === said && (!best || phrase.length > best.phrase.length)) best = { command: c, phrase }
    }
    if (!best && c.match?.(tokens)) best = { command: c, phrase: said }
  }
  return best
}

/** Match and run. Returns true when a command handled the transcript. */
export function dispatchCommand(transcript: string, scope: CommandScope = 'global'): boolean {
  return dispatchCommandId(transcript, scope) !== null
}

/** Match and run; returns the id of the command that handled it, or null. */
export function dispatchCommandId(transcript: string, scope: CommandScope = 'global'): string | null {
  const m = matchCommand(transcript, scope)
  if (!m) return null
  try {
    return m.command.run({ scope, transcript, phrase: m.phrase }) === false ? null : m.command.id
  } catch {
    return null
  }
}

/** Commands available in a scope (global included), for help UI. */
export function listCommands(scope: CommandScope = 'global'): VoiceCommand[] {
  return [...registry.values()].filter((c) => c.scope === scope || c.scope === 'global')
}

/** React hook: register `commands` while the component is mounted. */
export function useVoiceCommands(commands: VoiceCommand[]): void {
  const ref = useRef(commands)
  ref.current = commands
  const ids = commands.map((c) => c.id).join('|')
  useEffect(() => {
    // Delegate to the latest definitions so handlers can use fresh state without re-registering.
    const offs = ref.current.map((c) =>
      registerCommand({ ...c, run: (ctx) => ref.current.find((x) => x.id === c.id)?.run(ctx) }),
    )
    return () => offs.forEach((off) => off())
  }, [ids])
}

// ───────────────────────────── screen events ─────────────────────────────

export type CommandEvent = 'next' | 'repeat' | 'stop'
/** Return false if the screen didn't use it (e.g. nothing to go "next" to). */
type CommandEventHandler = () => boolean | void
const eventHandlers: Record<CommandEvent, Set<CommandEventHandler>> = { next: new Set(), repeat: new Set(), stop: new Set() }

/** Tell screens about a command. True when at least one screen handled it. */
export function emitCommandEvent(event: CommandEvent): boolean {
  let handled = false
  for (const h of [...eventHandlers[event]]) {
    try {
      if (h() !== false) handled = true
    } catch {
      /* one bad handler must not block the rest */
    }
  }
  return handled
}

/** Subscribe to a command event. Returns an unsubscribe function. */
export function onCommandEvent(event: CommandEvent, handler: CommandEventHandler): () => void {
  eventHandlers[event].add(handler)
  return () => {
    eventHandlers[event].delete(handler)
  }
}

/** React hook: handle "next" / "repeat" / "stop" said anywhere while this component is mounted. */
export function useVoiceCommandEvent(event: CommandEvent, handler: CommandEventHandler): void {
  const ref = useRef(handler)
  ref.current = handler
  useEffect(() => onCommandEvent(event, () => ref.current()), [event])
}

// ───────────────────────────── global commands ─────────────────────────────

const LANG_NAMES: Record<Exclude<Language, 'auto'>, string[]> = {
  kn: ['kannada', 'kannad', 'ಕನ್ನಡ', 'कन्नड़', 'कन्नड'].map(normalizeCommandText),
  hi: ['hindi', 'ಹಿಂದಿ', 'हिंदी', 'हिन्दी'].map(normalizeCommandText),
  en: ['english', 'angrezi', 'inglish', 'ಇಂಗ್ಲಿಷ್', 'ಇಂಗ್ಲೀಷ್', 'इंग्लिश', 'अंग्रेजी', 'अंग्रेज़ी'].map(normalizeCommandText),
}

/** Words allowed around a language name in a switch command ("switch to …", "… mein bolo", "…dalli heli"). */
const SWITCH_GLUE = new Set(
  (
    'switch change go to in into speak talk reply answer use language lang the back ' +
    'mein me main mai bolo bol baat karo kar batao samjhao bhasha ' +
    'alli nalli dalli li heli helu maatadi matadi mathadi maathadi maatado bhaashe bhashe ' +
    'में बोलो बात करो बताओ भाषा ' +
    'ಅಲ್ಲಿ ನಲ್ಲಿ ದಲ್ಲಿ ಹೇಳಿ ಹೇಳು ಮಾತಾಡಿ ಮಾತನಾಡಿ ಭಾಷೆ'
  )
    .split(/\s+/)
    .map((w) => normalizeCommandText(w)),
)

/** Language a token names, allowing Kannada case endings ("kannadadalli", "ಕನ್ನಡದಲ್ಲಿ", "hindiyalli", "englishnalli"). */
function langOfToken(t: string): Exclude<Language, 'auto'> | null {
  for (const [lang, names] of Object.entries(LANG_NAMES) as [Exclude<Language, 'auto'>, string[]][]) {
    for (const n of names) {
      if (t === n) return lang
      if (t.startsWith(n) && /^(da|ya|na|a)?(lli|li|alli)$|^(ದ|ಯ|ನ)?ಲ್ಲಿ$|^(ದಲ್ಲಿ|ದಲ್ಲೇ)$|^mein$|^में$/u.test(t.slice(n.length))) return lang
    }
  }
  return null
}

/** True when the tokens are a request to switch to `lang`: exactly one language name + only glue words. */
function isSwitchTo(lang: Exclude<Language, 'auto'>) {
  return (tokens: string[]) => {
    let named = 0
    for (const t of tokens) {
      const l = langOfToken(t)
      if (l) {
        if (l !== lang) return false
        named++
      } else if (!SWITCH_GLUE.has(t)) return false
    }
    return named === 1
  }
}

/** Short spoken confirmations (not LLM prompts). */
const ACK: Record<string, { text: string; lang: SpeechLang }> = {
  kn: { text: 'ಸರಿ, ಈಗ ಕನ್ನಡದಲ್ಲಿ ಮಾತಾಡೋಣ.', lang: 'kn-IN' },
  hi: { text: 'ठीक है, अब हिंदी में बात करते हैं।', lang: 'hi-IN' },
  en: { text: "Okay, let's continue in English.", lang: 'en-IN' },
}

const SPEECH_LANG: Record<Language, SpeechLang> = { auto: 'en-IN', en: 'en-IN', hi: 'hi-IN', kn: 'kn-IN' }
const ackLang = () => SPEECH_LANG[getSettings().language]

const RATE_ACK: Record<SpeechLang, { slower: string; faster: string }> = {
  'en-IN': { slower: 'Okay, I will speak slower.', faster: 'Okay, I will speak a bit faster.' },
  'hi-IN': { slower: 'ठीक है, अब धीरे बोलूँगी।', faster: 'ठीक है, अब थोड़ा तेज़ बोलूँगी।' },
  'kn-IN': { slower: 'ಸರಿ, ನಿಧಾನವಾಗಿ ಮಾತಾಡ್ತೀನಿ.', faster: 'ಸರಿ, ಸ್ವಲ್ಪ ಬೇಗ ಮಾತಾಡ್ತೀನಿ.' },
}

function changeRate(delta: number, which: 'slower' | 'faster') {
  const rate = clampRate(getSettings().voiceRate + delta)
  updateSettings({ voiceRate: rate })
  void speak(RATE_ACK[ackLang()][which], { lang: ackLang(), rate })
}

function switchLanguage(lang: Exclude<Language, 'auto'>) {
  updateSettings({ language: lang })
  void speak(ACK[lang].text, { lang: ACK[lang].lang })
}

export const GLOBAL_COMMANDS: VoiceCommand[] = [
  {
    id: 'global.next',
    scope: 'global',
    description: 'Go to the next step',
    phrases: [
      'next', 'next step', 'next one', 'go next', 'go on', 'move on', 'continue', 'go ahead', 'carry on',
      'aage', 'aage chalo', 'aage badho', 'aage bolo', 'agla', 'agla step', 'next karo',
      'आगे', 'आगे चलो', 'आगे बढ़ो', 'अगला', 'अगला step',
      'munde', 'mundhe', 'munde hogi', 'munde hogona', 'mundina', 'mundina step', 'mundakke',
      'ಮುಂದೆ', 'ಮುಂದಿನ', 'ಮುಂದಿನದು', 'ಮುಂದೆ ಹೋಗಿ', 'ಮುಂದಕ್ಕೆ', 'ಮುಂದಿನ step',
    ],
    run: () => emitCommandEvent('next'),
  },
  {
    id: 'global.repeat',
    scope: 'global',
    description: 'Say that again',
    phrases: [
      'repeat', 'repeat that', 'repeat it', 'say again', 'say that again', 'say it again', 'once more', 'one more time',
      'come again', 'again',
      'phir se', 'fir se', 'phir se bolo', 'fir se bolo', 'dobara', 'dobara bolo', 'ek baar aur', 'ek baar phir', 'repeat karo',
      'फिर से', 'फिर से बोलो', 'दोबारा', 'दोबारा बोलो', 'एक बार और',
      'matte', 'matthe', 'matte heli', 'matthe heli', 'innond sala', 'innondu sala', 'innondsala', 'mattomme', 'repeat maadi',
      'ಮತ್ತೆ', 'ಮತ್ತೆ ಹೇಳಿ', 'ಮತ್ತೊಮ್ಮೆ', 'ಇನ್ನೊಂದು ಸಲ', 'ಇನ್ನೊಂದ್ ಸಲ',
    ],
    run: () => emitCommandEvent('repeat') || repeatLast() !== null,
  },
  {
    id: 'global.slower',
    scope: 'global',
    description: 'Speak slower',
    phrases: [
      'slower', 'slow', 'slow down', 'slowly', 'speak slowly', 'speak slower', 'talk slower', 'more slowly', 'too fast',
      'dheere', 'dheere bolo', 'dheere se', 'dheere se bolo', 'aaram se', 'aaram se bolo', 'slow bolo',
      'धीरे', 'धीरे बोलो', 'धीरे से', 'धीरे से बोलो', 'आराम से',
      'nidhana', 'nidhaana', 'nidhanavagi', 'nidhanavaagi', 'nidhanavagi heli', 'nidhanakke', 'slow maadi',
      'ನಿಧಾನ', 'ನಿಧಾನವಾಗಿ', 'ನಿಧಾನವಾಗಿ ಹೇಳಿ', 'ನಿಧಾನಕ್ಕೆ',
    ],
    run: () => changeRate(-0.2, 'slower'),
  },
  {
    id: 'global.faster',
    scope: 'global',
    description: 'Speak faster',
    phrases: [
      'faster', 'speak faster', 'talk faster', 'speed up', 'too slow',
      'jaldi', 'jaldi bolo', 'tez', 'tez bolo', 'जल्दी', 'जल्दी बोलो', 'तेज़', 'तेज़ बोलो',
      'bega', 'bega heli', 'fast maadi', 'ಬೇಗ', 'ಬೇಗ ಹೇಳಿ',
    ],
    run: () => changeRate(0.2, 'faster'),
  },
  {
    id: 'global.lang.kn',
    scope: 'global',
    description: 'Switch to Kannada',
    phrases: [],
    match: isSwitchTo('kn'),
    run: () => switchLanguage('kn'),
  },
  {
    id: 'global.lang.hi',
    scope: 'global',
    description: 'Switch to Hindi',
    phrases: [],
    match: isSwitchTo('hi'),
    run: () => switchLanguage('hi'),
  },
  {
    id: 'global.lang.en',
    scope: 'global',
    description: 'Switch to English',
    phrases: [],
    match: isSwitchTo('en'),
    run: () => switchLanguage('en'),
  },
  {
    id: 'global.stop',
    scope: 'global',
    description: 'Stop talking / listening',
    phrases: [
      'stop', 'stop it', 'stop talking', 'stop speaking', 'be quiet', 'quiet', 'enough', 'thats enough', 'pause', 'shush',
      'ruko', 'ruk jao', 'bas', 'bas karo', 'chup', 'chup raho', 'band karo',
      'रुको', 'रुक जाओ', 'बस', 'बस करो', 'चुप', 'बंद करो',
      'nillisu', 'nillisi', 'nilsu', 'nilsi', 'saaku', 'saku', 'saak', 'sumne iru', 'sumniru',
      'ನಿಲ್ಲಿಸು', 'ನಿಲ್ಲಿಸಿ', 'ಸಾಕು', 'ಸುಮ್ಮನಿರು',
    ],
    run: () => {
      stopAll()
      emitCommandEvent('stop')
    },
  },
]

/**
 * Mount once in the app shell: registers the global commands and routes every voice.ts transcript
 * through them. Screens add scoped commands with useVoiceCommands() and listen with useVoiceCommandEvent().
 */
export function useGlobalVoiceCommands(): void {
  useEffect(() => {
    const offs = GLOBAL_COMMANDS.map(registerCommand)
    const offIntercept = setTranscriptInterceptor((t) => dispatchCommandId(t, 'global'))
    return () => {
      offs.forEach((off) => off())
      offIntercept()
    }
  }, [])
}
