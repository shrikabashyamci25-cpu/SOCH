import { Icon } from '../components/ui.tsx'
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
    <div role="alert" className="flex items-center justify-center gap-3 bg-warning-container px-5 py-2 text-body-md text-on-warning-container">
      <Icon name="info" />
      <span>
        SOCH works best in <strong>Google Chrome</strong> (desktop or Android). Voice input may not work in this
        browser — you can still type.
      </span>
      <button type="button" onClick={dismiss} className="flex min-h-11 min-w-11 items-center justify-center rounded-full hover:bg-on-warning-container/10" aria-label="Dismiss">
        <Icon name="close" size={18} />
      </button>
    </div>
  )
}
