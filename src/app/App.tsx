import { Navigate, Route, Routes } from 'react-router-dom'
import NavBar from './NavBar.tsx'
import BrowserBanner from './BrowserBanner.tsx'
import Home from '../screens/Home.tsx'
import Session from '../screens/Session.tsx'
import Viva from '../screens/Viva.tsx'
import Progress from '../screens/Progress.tsx'
import Settings from '../screens/Settings.tsx'

export default function App() {
  return (
    <div className="flex min-h-screen flex-col">
      <BrowserBanner />
      <NavBar />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/session/:mode" element={<Session />} />
          <Route path="/viva" element={<Viva />} />
          <Route path="/progress" element={<Progress />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  )
}
