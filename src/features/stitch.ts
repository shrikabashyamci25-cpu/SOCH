/**
 * "Design it in Stitch": the student pastes the HTML that Google Stitch made for their project.
 * SOCH sends the model a small skeleton of it (styling stripped, data-ref on elements a script may need),
 * then adds the model's ids to the real design and links script.js — that becomes step 1, index.html.
 * Browser only (uses DOMParser).
 */
import type { BuildPlan, BuildStep } from '../llm/types.ts'

export const STITCH_URL = 'https://stitch.withgoogle.com/'
/** Largest paste we accept (Stitch screens are usually 10–60 KB). */
export const MAX_DESIGN_CHARS = 300_000
/** Skeleton budget: keeps the request well under the server function's 20 KB limit. */
const SKELETON_CHARS = 9000

/** Projects with a screen to design (a Python script or C program has no UI for Stitch). */
export function looksLikeUiProject(request: string): boolean {
  const t = request.toLowerCase()
  if (/\b(python|c program|c\+\+|java\b|terminal|command line|cli|script)\b/.test(t) && !/\b(web|website|html|page)\b/.test(t)) return false
  return /\b(web ?site|web ?app|webpage|web page|page|app|ui|interface|landing|portfolio|dashboard|form|html|frontend|front-end|screen|game|calculator|tracker|to-?do|todo|blog|store|shop|quiz|timer|clock|weather|chat|gallery|resume|login)\b/.test(t)
}

/** The prompt the student pastes into Stitch. */
export function stitchPrompt(request: string): string {
  const what = request.trim().replace(/^(please\s+)?(make|build|create|design|code)\s+(me\s+)?(a|an)?\s*/i, '').replace(/[.?!]+$/, '')
  return [
    `Design a single-screen web app: ${what}.`,
    'Show every control the app needs (inputs, buttons, lists or results areas) with realistic sample content, so it is ready to be made interactive with JavaScript.',
    'Clean, modern and friendly look for students; clear labels; responsive layout that works on desktop and mobile.',
  ].join(' ')
}

export interface Design {
  /** What the student pasted (trimmed). */
  original: string
  /** Sent to the model. */
  skeleton: string
  /** index.html: the design with the model's ids added and script.js (and style.css) linked. */
  finalize: (ids: { ref: string; id: string }[], withCss: boolean) => { html: string; applied: number }
}

export type DesignResult = { ok: true; design: Design } | { ok: false; error: string }

/** Elements a script is likely to need. */
const WANTED = 'button,input,select,textarea,form,a,ul,ol,table,tbody,img,label,h1,h2,h3,p,span,[role=button],[contenteditable],main,section,article'

/** A container whose direct children repeat (a list of cards, rows…) is where new items go. */
function isRepeatingContainer(el: Element): boolean {
  const kids = [...el.children]
  if (kids.length < 2) return false
  const sig = (k: Element) => `${k.tagName}.${k.getAttribute('class') ?? ''}`
  return kids.filter((k) => sig(k) === sig(kids[0])).length >= 2
}

export function prepareDesign(raw: string): DesignResult {
  const original = raw.trim().replace(/^```(?:html)?\s*|```$/g, '').trim()
  if (original.length < 40 || !/<[a-z][\s\S]*>/i.test(original)) {
    return { ok: false, error: "That doesn't look like HTML. In Stitch, open your screen's code and copy all of it." }
  }
  if (original.length > MAX_DESIGN_CHARS) return { ok: false, error: 'That code is too long. Try a single screen from Stitch.' }

  const doc = new DOMParser().parseFromString(original, 'text/html')
  if (!doc.body || doc.body.querySelectorAll('*').length < 3) {
    return { ok: false, error: "I couldn't find a page in that code. Copy the full HTML from Stitch." }
  }

  // Tag elements with refs (on the real document, removed again in finalize).
  let n = 0
  for (const el of doc.body.querySelectorAll('*')) {
    if (n >= 150) break
    const short = el.tagName === 'P' || el.tagName === 'SPAN'
    // Text elements only when they hold a short value (a count, a result), not paragraphs of copy.
    if (short && ((el.textContent ?? '').trim().length > 40 || el.children.length > 0)) continue
    if (el.matches(WANTED) || (el.tagName === 'DIV' && isRepeatingContainer(el))) el.setAttribute('data-ref', `r${++n}`)
  }

  // Skeleton: same tree without styling, scripts, SVG paths or long text.
  const clone = doc.body.cloneNode(true) as HTMLElement
  clone.querySelectorAll('script,style,noscript,template').forEach((e) => e.remove())
  clone.querySelectorAll('svg').forEach((e) => e.replaceChildren())
  for (const el of [clone, ...clone.querySelectorAll('*')]) {
    for (const a of [...el.attributes]) {
      if (!['data-ref', 'id', 'type', 'placeholder', 'name', 'value', 'href', 'for', 'alt', 'role', 'aria-label', 'checked'].includes(a.name)) {
        el.removeAttribute(a.name)
      }
    }
  }
  const walker = document.createTreeWalker(clone, NodeFilter.SHOW_TEXT)
  for (let t = walker.nextNode(); t; t = walker.nextNode()) {
    const s = (t.nodeValue ?? '').replace(/\s+/g, ' ')
    t.nodeValue = s.length > 60 ? `${s.slice(0, 57)}…` : s
  }
  let skeleton = clone.innerHTML.replace(/>\s+</g, '>\n<').replace(/\n{2,}/g, '\n').trim()
  if (skeleton.length > SKELETON_CHARS) skeleton = `${skeleton.slice(0, SKELETON_CHARS)}\n<!-- …rest of the design cut for length… -->`

  // Edit the student's text directly (not a re-serialized DOM), so only the lines SOCH changes differ.
  const starts = startTags(original)
  const finalize = (ids: { ref: string; id: string }[], withCss: boolean) => {
    const taken = new Set([...doc.querySelectorAll('[id]')].map((e) => e.id))
    const inserts: { at: number; text: string }[] = []
    let applied = 0
    for (const { ref, id } of ids) {
      const el = doc.querySelector(`[data-ref="${CSS.escape(ref)}"]`)
      if (!el || el.id || taken.has(id)) continue
      const tag = el.tagName.toLowerCase()
      const inDom = [...doc.getElementsByTagName(tag)]
      const inText = starts.filter((s) => s.tag === tag)
      // Only when the text and the parsed page agree on this tag (otherwise we can't be sure which one it is).
      if (inDom.length !== inText.length) continue
      const at = inText[inDom.indexOf(el)].end
      if (inserts.some((x) => x.at === at)) continue
      inserts.push({ at, text: ` id="${id}"` })
      taken.add(id)
      applied++
    }
    let html = original
    for (const x of inserts.sort((a, b) => b.at - a.at)) html = html.slice(0, x.at) + x.text + html.slice(x.at)
    if (withCss && !/href=["']style\.css["']/i.test(html)) {
      const head = html.search(/<\/head\s*>/i)
      const link = '<link rel="stylesheet" href="style.css"/>\n'
      html = head >= 0 ? html.slice(0, head) + link + html.slice(head) : link + html
    }
    if (!/src=["']script\.js["']/i.test(html)) {
      const tags = [...html.matchAll(/<\/body\s*>/gi)]
      const end = tags.length ? tags[tags.length - 1].index : -1
      const script = '<script src="script.js"></script>\n'
      html = end >= 0 ? html.slice(0, end) + script + html.slice(end) : `${html}\n${script}`
    }
    return { html, applied }
  }

  return { ok: true, design: { original, skeleton, finalize } }
}

/** Every start tag in the source, in order: tag name and the position right after the name. */
function startTags(src: string): { tag: string; end: number }[] {
  const out: { tag: string; end: number }[] = []
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<(script|style|textarea|title)\b[\s\S]*?<\/\1\s*>|<([a-zA-Z][\w-]*)/gi
  for (const m of src.matchAll(re)) {
    const name = m[1] ?? m[2]
    if (!name) continue // a comment
    out.push({ tag: name.toLowerCase(), end: m.index + 1 + name.length })
  }
  return out
}

/** Put the student's design in as step 1 (index.html) of a plan the model wrote for it. */
export function withDesign(plan: BuildPlan, design: Design): BuildPlan {
  const steps = plan.steps.filter((s) => !/(^|\/)index\.html?$/i.test(s.file))
  const withCss = steps.some((s) => /\.css$/i.test(s.file))
  const { html, applied } = design.finalize(plan.ids ?? [], withCss)
  const parts = applied === 1 ? 'the 1 part' : applied ? `the ${applied} parts` : 'the parts'
  const first: BuildStep = {
    title: 'Your Stitch design',
    file: 'index.html',
    code: html,
    from: design.original,
    say: `This is the design you made in Stitch. I added ids to ${parts} our JavaScript will control, and linked script.js at the bottom, so the page can come alive.`,
    todo: 'Create index.html and paste this version of your Stitch code. The highlighted lines are the ids and links I added.',
  }
  return { ...plan, kind: 'web', steps: [first, ...steps] }
}
