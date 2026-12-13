/**
 * VOICE COMMAND REGISTRY (skeleton) — one place to declare spoken commands ("next", "repeat",
 * "samajh nahi aaya", "gottilla", "stop", "go home"…) and match a transcript against them,
 * scoped to where the student is.
 *
 * Status: signatures only. Teach / Build still use detectStepIntent in features/teach.ts.
 *
 * TODO(commands):
 *  - Matching: normalise (lowercase, strip punctuation), whole-phrase match for Latin phrases,
 *    substring for Devanagari / Kannada; prefer the longest matching phrase; scope-specific beats global.
 *  - Only treat SHORT utterances as commands (≤ 4 words); longer ones are questions/answers.
 *  - Seed with the existing next / again / doubt phrases from features/teach.ts, then switch Teach over.
 *  - Help: listCommands(scope) feeds a "What can I say?" sheet.
 *  - Record matches in features/pipelineLog.ts (kind "command").
 */
import { notImplemented } from '../app/notImplemented.ts'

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
  /** The phrase that matched. */
  phrase: string
}

export interface VoiceCommand {
  /** Unique id, e.g. "teach.next". */
  id: string
  scope: CommandScope
  /** Spoken triggers in any language mix: ["next", "okay", "sari", "haan", "aage"]. */
  phrases: string[]
  /** Shown in the "What can I say?" help. */
  description: string
  run(ctx: CommandContext): void
}

export interface CommandMatch {
  command: VoiceCommand
  phrase: string
}

/** Add a command. Returns an unregister function (call it on unmount). */
export function registerCommand(command: VoiceCommand): () => void {
  return notImplemented('registerCommand', command)
}

/** Best command for a transcript in this scope (scope commands first, then global), or null. */
export function matchCommand(transcript: string, scope: CommandScope): CommandMatch | null {
  return notImplemented('matchCommand', transcript, scope)
}

/** Match and run. Returns true when a command handled the transcript. */
export function dispatchCommand(transcript: string, scope: CommandScope): boolean {
  return notImplemented('dispatchCommand', transcript, scope)
}

/** Commands available in a scope (global included), for help UI. */
export function listCommands(scope?: CommandScope): VoiceCommand[] {
  return notImplemented('listCommands', scope)
}

/** React hook: register `commands` while the component is mounted. */
export function useVoiceCommands(commands: VoiceCommand[]): void {
  notImplemented('useVoiceCommands', commands)
}
