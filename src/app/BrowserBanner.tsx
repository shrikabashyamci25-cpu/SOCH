/** Shows a warning outside Chrome (voice features target Chrome desktop + Android). */
function isChrome(): boolean {
  const ua = navigator.userAgent
  const hasSpeech = 'webkitSpeechRecognition' in window
  return hasSpeech && /Chrome\//.test(ua) && !/Edg\/|OPR\/|SamsungBrowser/.test(ua)
}

export default function BrowserBanner() {
  if (isChrome()) return null
  return (
    <div className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">
      SOCH works best in Google Chrome (desktop or Android). Voice features may not work in this browser.
    </div>
  )
}
