import { NavLink } from 'react-router-dom'
import logoUrl from '../assets/logo.svg'
import { PlayerChip, SidebarPlayer } from '../components/Player.tsx'
import { Icon } from '../components/ui.tsx'
import { toggleTheme, useTheme } from './theme.ts'

const links = [
  { to: '/', label: 'Home', icon: 'home' },
  { to: '/history', label: 'History', icon: 'history' },
  { to: '/progress', label: 'Progress', icon: 'insights' },
  { to: '/settings', label: 'Settings', icon: 'settings' },
]

function Brand({ sub }: { sub?: boolean }) {
  return (
    <NavLink to="/" className="flex items-center gap-2">
      <img src={logoUrl} alt="" width={40} height={40} className="h-9 w-9 lg:h-10 lg:w-10" />
      <span className="flex flex-col">
        <span className="font-display text-headline-md tracking-tight">SOCH</span>
        {sub && <span className="text-label-sm text-on-surface-variant">Voice AI Tutor</span>}
      </span>
    </NavLink>
  )
}

export function ThemeButton({ wide = false }: { wide?: boolean }) {
  const theme = useTheme()
  const icon = theme === 'dark' ? 'light_mode' : 'dark_mode'
  if (wide) {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-label="Toggle light or dark theme"
        className="flex min-h-11 items-center justify-between gap-2 rounded-xl bg-surface-container-low px-4 text-label-lg transition-colors hover:bg-surface-container dark:bg-surface-container dark:hover:bg-surface-container-high"
      >
        <span>Theme</span>
        <Icon name={icon} />
      </button>
    )
  }
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label="Toggle light or dark theme"
      className="flex min-h-11 min-w-11 items-center justify-center rounded-full bg-surface-container-low transition-colors hover:bg-surface-container dark:bg-surface-container dark:hover:bg-surface-container-high"
    >
      <Icon name={icon} />
    </button>
  )
}

/** Desktop (lg+) left sidebar. */
export function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col justify-between gap-5 border-r border-outline-variant/40 bg-surface-container-lowest p-5 lg:flex dark:bg-surface-container-low">
      <div className="flex flex-col gap-7">
        <div className="px-2">
          <Brand sub />
        </div>
        <nav aria-label="Primary navigation" className="flex flex-col gap-1">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.to === '/'}
              className={({ isActive }) =>
                `flex min-h-11 items-center gap-2 rounded-xl px-4 text-label-lg transition-colors ${
                  isActive
                    ? 'bg-primary-container text-on-primary-container'
                    : 'text-on-surface-variant hover:bg-surface-container-low dark:hover:bg-surface-container'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon name={l.icon} fill={isActive} />
                  {l.label}
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </div>
      <div className="flex flex-col gap-3">
        <SidebarPlayer />
        <ThemeButton wide />
      </div>
    </aside>
  )
}

/** Mobile top header (brand + theme toggle). */
export function MobileHeader() {
  return (
    <header className="flex items-center justify-between gap-4 px-5 pt-5 pb-2 lg:hidden">
      <Brand />
      <div className="flex items-center gap-2">
        <PlayerChip />
        <ThemeButton />
      </div>
    </header>
  )
}

/** Mobile bottom navigation. */
export function BottomNav() {
  return (
    <nav
      aria-label="Primary navigation"
      className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-outline-variant/40 bg-surface-container-lowest px-5 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden dark:bg-surface-container-low"
    >
      {links.map((l) => (
        <NavLink
          key={l.to}
          to={l.to}
          end={l.to === '/'}
          className={({ isActive }) =>
            `flex min-h-11 flex-col items-center justify-center gap-0.5 text-label-sm ${
              isActive ? 'text-primary' : 'text-on-surface-variant hover:text-on-surface'
            }`
          }
        >
          {({ isActive }) => (
            <>
              <Icon name={l.icon} size={22} fill={isActive} />
              {l.label}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
}
