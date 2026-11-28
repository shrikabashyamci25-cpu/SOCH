import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { BottomNav, MobileHeader, Sidebar } from './NavBar.tsx'
import BrowserBanner from './BrowserBanner.tsx'
import Home from '../screens/Home.tsx'
import Session from '../screens/Session.tsx'
import Viva from '../screens/Viva.tsx'
import Progress from '../screens/Progress.tsx'
import Settings from '../screens/Settings.tsx'

/** Task screens (Session, Viva) have their own top bar and mic dock instead of the app navigation. */
function isTaskRoute(path: string): boolean {
  return path.startsWith('/session') || path.startsWith('/viva')
}

export default function App() {
  const { pathname } = useLocation()
  const task = isTaskRoute(pathname)

  const routes = (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/session/:mode" element={<Session />} />
      <Route path="/viva" element={<Viva />} />
      <Route path="/progress" element={<Progress />} />
      <Route path="/settings" element={<Settings />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )

  if (task) {
    return (
      <div className="flex min-h-screen flex-col">
        <BrowserBanner />
        {routes}
      </div>
    )
  }

  return (
    <div className="flex min-h-screen flex-col">
      <BrowserBanner />
      <div className="flex flex-1">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <MobileHeader />
          <main className="mx-auto w-full max-w-md flex-1 px-5 pt-2 pb-28 sm:max-w-2xl lg:max-w-6xl lg:px-8 lg:py-8">{routes}</main>
        </div>
      </div>
      <BottomNav />
    </div>
  )
}
