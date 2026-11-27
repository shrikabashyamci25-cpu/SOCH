/**
 * Fixes common speech-recognition mishearings of technical terms.
 * Dictionary first (this file); a later LLM cleanup pass can run on top in non-demo mode.
 */

export type CorrectionMode = 'code' | 'subject' | 'general'

export interface CorrectedToken {
  text: string
  /** What was actually heard, when this token was corrected. */
  original?: string
}

export interface Correction {
  from: string
  to: string
}

export interface CorrectionResult {
  text: string
  tokens: CorrectedToken[]
  corrections: Correction[]
}

/** Safe in any mode. Keys are lowercase heard phrases. */
const SHARED: Record<string, string> = {
  'pie thon': 'Python',
  'pi thon': 'Python',
  'pyth on': 'Python',
  'by thon': 'Python',
  piethon: 'Python',
  paithon: 'Python',
  'see language': 'C language',
  'sea language': 'C language',
  'si language': 'C language',
  'see program': 'C program',
  'sea program': 'C program',
  'see plus plus': 'C++',
  'sea plus plus': 'C++',
  'c plus plus': 'C++',
  'git hub': 'GitHub',
  'java script': 'JavaScript',
}

/** Coding mode only: these would be wrong in other contexts. */
const CODE: Record<string, string> = {
  'four loop': 'for loop',
  '4 loop': 'for loop',
  'fore loop': 'for loop',
  'for loupe': 'for loop',
  'for lope': 'for loop',
  'four loops': 'for loops',
  'while lope': 'while loop',
  'while loupe': 'while loop',
  least: 'list',
  leased: 'list',
  'a ray': 'array',
  'are ray': 'array',
  'ar ray': 'array',
  'two pull': 'tuple',
  tuppel: 'tuple',
  tupple: 'tuple',
  'dick shunary': 'dictionary',
  'print f': 'printf',
  'print ef': 'printf',
  'scan f': 'scanf',
  'scan ef': 'scanf',
  'mal lock': 'malloc',
  'mel lock': 'malloc',
  'el if': 'elif',
  deaf: 'def',
  'a pend': 'append',
  'in put': 'input',
  'out put': 'output',
  jason: 'JSON',
  'jay son': 'JSON',
  sequel: 'SQL',
  bullion: 'boolean',
  'sin tax error': 'syntax error',
  'syntax era': 'syntax error',
  'very able': 'variable',
  'recur shun': 'recursion',
  'eye plus plus': 'i++',
  'seg fault': 'segfault',
}

const SUBJECT: Record<string, string> = {
  'the venin': 'Thevenin',
  "the venin's": "Thevenin's",
  thevenins: "Thevenin's",
  'homes law': "Ohm's law",
  'ohms law': "Ohm's law",
  "om's law": "Ohm's law",
  'ohm law': "Ohm's law",
  'kirk off': 'Kirchhoff',
  "kirk off's": "Kirchhoff's",
  kirchoff: 'Kirchhoff',
  "kirchoff's": "Kirchhoff's",
  'volt age': 'voltage',
  'resist ance': 'resistance',
  'newtons law': "Newton's law",
  'news law': "Newton's law",
}

/** Context guards so we don't wreck normal sentences ("at least", "least common multiple"). */
const CONTEXT: Record<string, { notAfter?: string[]; notBefore?: string[] }> = {
  least: {
    notAfter: ['at'],
    notBefore: ['common', 'count', 'significant', 'squares', 'square', 'possible', 'amount', 'number', 'value', 'one', 'of', 'bit', 'time'],
  },
}

interface Rule {
  from: string[]
  to: string
  notAfter?: string[]
  notBefore?: string[]
}

function buildRules(...dicts: Record<string, string>[]): Rule[] {
  return dicts
    .flatMap((d) => Object.entries(d))
    .map(([from, to]) => ({ from: from.split(' '), to, ...CONTEXT[from] }))
    .sort((a, b) => b.from.length - a.from.length) // longest phrase wins
}

const RULES: Record<CorrectionMode, Rule[]> = {
  code: buildRules(SHARED, CODE),
  subject: buildRules(SHARED, SUBJECT),
  general: buildRules(SHARED, SUBJECT),
}

interface Word {
  raw: string
  lead: string
  core: string
  trail: string
  key: string
}

const LEAD = /^[^\p{L}\p{N}]+/u
const TRAIL = /[^\p{L}\p{N}'+]+$/u

function splitWord(raw: string): Word {
  const lead = raw.match(LEAD)?.[0] ?? ''
  const rest = raw.slice(lead.length)
  const trail = rest.match(TRAIL)?.[0] ?? ''
  const core = rest.slice(0, rest.length - trail.length)
  return { raw, lead, core, trail, key: core.toLowerCase() }
}

export function correctTerms(input: string, mode: CorrectionMode = 'code'): CorrectionResult {
  const words = input.trim().split(/\s+/).filter(Boolean).map(splitWord)
  const rules = RULES[mode]
  const tokens: CorrectedToken[] = []
  const corrections: Correction[] = []

  let i = 0
  outer: while (i < words.length) {
    for (const rule of rules) {
      const n = rule.from.length
      if (i + n > words.length) continue
      let matches = true
      for (let k = 0; k < n; k++) {
        if (words[i + k].key !== rule.from[k]) {
          matches = false
          break
        }
      }
      if (!matches) continue
      const prev = words[i - 1]?.key
      const next = words[i + n]?.key
      if (prev && rule.notAfter?.includes(prev)) continue
      if (next && rule.notBefore?.includes(next)) continue

      const original = words.slice(i, i + n).map((w) => w.core).join(' ')
      tokens.push({ text: words[i].lead + rule.to + words[i + n - 1].trail, original })
      corrections.push({ from: original, to: rule.to })
      i += n
      continue outer
    }
    tokens.push({ text: words[i].raw })
    i++
  }

  return { text: tokens.map((t) => t.text).join(' '), tokens, corrections }
}
