import { useEffect, useRef, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import Toaster from '../components/Toaster.tsx'
import { storageAvailable } from '../store/storage.ts'
import { showToast } from './toast.ts'
import { BottomNav, MobileHeader, Sidebar } from './NavBar.tsx'
import BrowserBanner from './BrowserBanner.tsx'
import Intro from './Intro.tsx'
import Home from '../screens/Home.tsx'
import Session from '../screens/Session.tsx'
import Viva from '../screens/Viva.tsx'
import Progress from '../screens/Progress.tsx'
import Settings from '../screens/Settings.tsx'
import History from '../screens/History.tsx'
import Build from '../screens/Build.tsx'
import TryDemo from '../screens/TryDemo.tsx'
import Tools from '../screens/Tools.tsx'
import MasteryMap from '../screens/MasteryMap.tsx'
import Scheduler from '../screens/Scheduler.tsx'
import LectureCapture from '../screens/LectureCapture.tsx'
import RubberDuck from '../screens/RubberDuck.tsx'
import CommuteMode from '../screens/CommuteMode.tsx'
import { FEATURES } from './features.ts'
import { useGlobalVoiceCommands } from '../voice/commands.ts'

/** Task screens (Session, Viva, Build, the 60s demo, Commute) have their own top bar and mic dock instead of the app navigation. */
function isTaskRoute(path: string): boolean {
  return (
    path.startsWith('/session') ||
    path.startsWith('/viva') ||
    path.startsWith('/build') ||
    path.startsWith('/try') ||
    path.startsWith('/commute')
  )
}

/** Keyboard users can jump past the navigation straight to the page content. */
function SkipLink() {
  return (
    <a
      href="#main"
      onClick={(e) => {
        // HashRouter owns the URL hash, so move focus by hand instead of following the link.
        e.preventDefault()
        document.getElementById('main')?.focus()
      }}
      className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-label-lg focus:text-on-primary"
    >
      Skip to content
    </a>
  )
}

let storageWarned = false

export default function App() {
  const { pathname } = useLocation()
  const task = isTaskRoute(pathname)
  const [intro, setIntro] = useState(true)
  useGlobalVoiceCommands()

  useEffect(() => {
    if (storageWarned || storageAvailable()) return
    storageWarned = true
    showToast({
      tone: 'warning',
      title: "Your browser is blocking storage",
      body: 'SOCH still works, but settings, API keys and progress only last until you close this tab.',
    })
  }, [])

  // After an in-app navigation, move focus to the new page so keyboard users don't stay on a link
  // that's gone. Not on first load: there the first Tab should reach "Skip to content".
  const firstRender = useRef(true)
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    document.getElementById('main')?.focus({ preventScroll: true })
  }, [pathname])

  // Page transition: each section fades up as it mounts. Keyed by the first path segment, so moving
  // within a section (e.g. /history → /history/:id) keeps its state, exactly as before.
  const section = pathname.split('/')[1] ?? ''
  const routes = (
    <div key={section} className="soch-page flex flex-1 flex-col">
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/session/:mode" element={<Session />} />
      <Route path="/viva" element={<Viva />} />
      <Route path="/build" element={<Build />} />
      <Route path="/try" element={<TryDemo />} />
      <Route path="/tools" element={<Tools />} />
      <Route path={FEATURES.mastery.path} element={<MasteryMap />} />
      <Route path={FEATURES.scheduler.path} element={<Scheduler />} />
      <Route path={FEATURES.lectures.path} element={<LectureCapture />} />
      <Route path={FEATURES.rubberDuck.path} element={<RubberDuck />} />
      <Route path={FEATURES.commute.path} element={<CommuteMode />} />
      <Route path="/history" element={<History />} />
      <Route path="/history/:id" element={<History />} />
      <Route path="/progress" element={<Progress />} />
      <Route path="/settings" element={<Settings />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </div>
  )

  const shell = task ? (
    <div className="flex min-h-screen flex-col">
      <SkipLink />
      <BrowserBanner />
      {routes}
    </div>
  ) : (
    <div className="flex min-h-screen flex-col">
      <SkipLink />
      <BrowserBanner />
      <div className="flex flex-1">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <MobileHeader />
          <main
            id="main"
            tabIndex={-1}
            className="mx-auto flex w-full max-w-md flex-1 flex-col px-page pt-2 pb-32 outline-none sm:max-w-2xl lg:max-w-6xl lg:px-page-lg lg:py-10"
          >
            {routes}
          </main>
        </div>
      </div>
      <BottomNav />
    </div>
  )

  return (
    <>
      {shell}
      <Toaster />
      {intro && <Intro onDone={() => setIntro(false)} />}
    </>
  )
}
