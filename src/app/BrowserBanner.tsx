import { useState } from 'react'

const DISMISS_KEY = 'soch.browserBanner.dismissed'

/** Voice features target Chrome (desktop + Android). Edge/Opera/Samsung report "Chrome" but behave differently. */
function isChrome(): boolean {
  const ua = navigator.userAgent
  const hasSpeech = 'webkitSpeechRecognition' in window || 'SpeechRecognition' in window
  return hasSpeech && /Chrome\//.test(ua) && !/Edg\/|OPR\/|SamsungBrowser/.test(ua)
}

function wasDismissed(): boolean {
  try {
    return sessionStorage.getItem(DISMISS_KEY) === '1'
  } catch {
    return false
  }
}

export default function BrowserBanner() {
  const [hidden, setHidden] = useState(() => isChrome() || wasDismissed())
  if (hidden) return null

  const dismiss = () => {
    try {
      sessionStorage.setItem(DISMISS_KEY, '1')
    } catch {
      // ignore
    }
    setHidden(true)
  }

  return (
    <div role="alert" className="flex items-center justify-center gap-3 bg-amber-100 px-4 py-2 text-sm text-amber-900">
      <span>
        SOCH works best in <strong>Google Chrome</strong> (desktop or Android). Voice input may not work in this
        browser — you can still type.
      </span>
      <button type="button" onClick={dismiss} className="rounded px-2 py-0.5 font-medium hover:bg-amber-200" aria-label="Dismiss">
        ✕
      </button>
    </div>
  )
}
