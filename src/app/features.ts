/**
 * Registry of SOCH's tools (everything beyond the Home modes). It drives the sidebar, the mobile
 * Tools page and the "coming soon" pages, so a new feature only has to:
 *   1. build its screen in its own file (src/screens/<Feature>.tsx, already routed in App.tsx), and
 *   2. flip its `status` here from 'soon' to 'ready'.
 * Keep one entry per line-group so parallel branches don't conflict.
 */
export type FeatureStatus = 'ready' | 'soon'

export interface Feature {
  /** Route path (HashRouter). */
  path: string
  label: string
  /** Material Symbols name — also add it to the icon subset in index.html. */
  icon: string
  /** One line: what it does for the student. */
  blurb: string
  status: FeatureStatus
}

export type FeatureId = 'history' | 'viva' | 'mastery' | 'scheduler' | 'lectures' | 'rubberDuck' | 'commute'

export const FEATURES: Record<FeatureId, Feature> = {
  history: {
    path: '/history',
    label: 'History',
    icon: 'history',
    blurb: 'Every lesson’s conversation, saved on this device.',
    status: 'ready',
  },
  viva: {
    path: '/viva',
    label: 'Viva',
    icon: 'record_voice_over',
    blurb: 'Paste your project report. SOCH plays the examiner.',
    status: 'ready',
  },
  mastery: {
    path: '/mastery',
    label: 'Mastery Map',
    icon: 'hub',
    blurb: 'See which concepts you can explain, and which are still shaky.',
    status: 'ready',
  },
  scheduler: {
    path: '/scheduler',
    label: 'Scheduler',
    icon: 'event',
    blurb: 'Spaced revision: SOCH asks you again just before you’d forget.',
    status: 'ready',
  },
  lectures: {
    path: '/lectures',
    label: 'Lecture Capture',
    icon: 'co_present',
    blurb: 'Record a class and turn it into explain-back questions.',
    status: 'ready',
  },
  rubberDuck: {
    path: '/rubber-duck',
    label: 'Rubber Duck',
    icon: 'forum',
    blurb: 'Explain your bug out loud. SOCH only asks questions until you find it.',
    status: 'ready',
  },
  commute: {
    path: '/commute',
    label: 'Commute Mode',
    icon: 'directions_bus',
    blurb: 'Hands-free, audio-only revision for the bus or metro.',
    status: 'ready',
  },
}

/** Order used in the sidebar "Tools" group and on the Tools page. */
export const TOOL_ORDER: readonly FeatureId[] = ['viva', 'mastery', 'scheduler', 'lectures', 'rubberDuck', 'commute']
