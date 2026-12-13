import { NavLink } from 'react-router-dom'
import logoUrl from '../assets/logo.svg'
import { Icon } from '../components/ui.tsx'
import { FEATURES, TOOL_ORDER } from './features.ts'
import { toggleTheme, useTheme } from './theme.ts'

interface NavItem {
  to: string
  label: string
  icon: string
  soon?: boolean
}

/** Desktop sidebar: main pages, then the tools group. */
const links: NavItem[] = [
  { to: '/', label: 'Home', icon: 'home' },
  { to: '/history', label: 'History', icon: 'history' },
  { to: '/progress', label: 'Progress', icon: 'insights' },
  { to: '/settings', label: 'Settings', icon: 'settings' },
]
const tools: NavItem[] = TOOL_ORDER.map((id) => {
  const f = FEATURES[id]
  return { to: f.path, label: f.label, icon: f.icon, soon: f.status === 'soon' }
})

/** Mobile bottom bar: five slots; "Tools" opens the list of everything else. */
const mobileLinks: NavItem[] = [
  { to: '/', label: 'Home', icon: 'home' },
  { to: '/history', label: 'History', icon: 'history' },
  { to: '/tools', label: 'Tools', icon: 'apps' },
  { to: '/progress', label: 'Progress', icon: 'insights' },
  { to: '/settings', label: 'Settings', icon: 'settings' },
]

function SideLink({ item }: { item: NavItem }) {
  return (
    <NavLink
      to={item.to}
      end={item.to === '/'}
      className={({ isActive }) =>
        `flex min-h-11 items-center gap-2 rounded-xl px-4 text-label-lg transition-colors ${
          isActive
            ? 'soch-nav-active bg-primary-container text-on-primary-container'
            : 'text-on-surface-variant hover:bg-surface-container-low dark:hover:bg-surface-container'
        }`
      }
    >
      {({ isActive }) => (
        <>
          <Icon name={item.icon} fill={isActive} />
          <span className="flex-1">{item.label}</span>
          {item.soon && (
            <span className="rounded-full border border-outline-variant/70 px-1.5 text-label-sm font-normal text-on-surface-variant">Soon</span>
          )}
        </>
      )}
    </NavLink>
  )
}

/** Logo + wordmark: "SOCH" in the display face with a marigold dot, and सोच underneath on desktop. */
function Brand({ sub }: { sub?: boolean }) {
  return (
    <NavLink to="/" aria-label="SOCH home" className="group flex items-center gap-2.5 rounded-lg">
      <img
        src={logoUrl}
        alt=""
        width={40}
        height={40}
        className="h-9 w-9 rounded-md transition-transform duration-300 group-hover:-rotate-6 lg:h-10 lg:w-10"
      />
      <span className="flex flex-col leading-none">
        <span className="font-display text-headline-md tracking-tight">
          SOCH<span className="text-primary">.</span>
        </span>
        {sub && (
          <span className="mt-1 text-label-sm font-normal text-on-surface-variant">
            <span lang="hi">सोच</span> · think out loud
          </span>
        )}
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
        className="soch-btn-soft flex min-h-11 items-center justify-between gap-2 rounded-xl border border-outline-variant/60 px-4 text-label-lg transition-colors hover:bg-surface-container-low dark:hover:bg-surface-container"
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
      className="soch-btn-soft flex min-h-11 min-w-11 items-center justify-center rounded-full border border-outline-variant/60 transition-colors hover:bg-surface-container-low dark:hover:bg-surface-container"
    >
      <Icon name={icon} />
    </button>
  )
}

/** Desktop (lg+) left sidebar. */
export function Sidebar() {
  return (
    <aside className="soch-glass sticky top-0 hidden h-screen w-64 shrink-0 flex-col justify-between gap-5 overflow-y-auto border-r border-outline-variant/50 p-5 lg:flex">
      <div className="flex flex-col gap-7">
        <div className="px-2">
          <Brand sub />
        </div>
        <nav aria-label="Primary navigation" className="flex flex-col gap-5">
          <div className="flex flex-col gap-1">
            {links.map((l) => (
              <SideLink key={l.to} item={l} />
            ))}
          </div>
          <div className="flex flex-col gap-1">
            <p className="px-4 pb-1 text-label-sm tracking-widest text-on-surface-variant uppercase">Study toolkit</p>
            {tools.map((l) => (
              <SideLink key={l.to} item={l} />
            ))}
          </div>
        </nav>
      </div>
      <ThemeButton wide />
    </aside>
  )
}

/** Mobile top header (brand + theme toggle). */
export function MobileHeader() {
  return (
    <header className="flex items-center justify-between gap-4 px-page pt-5 pb-2 lg:hidden">
      <Brand />
      <ThemeButton />
    </header>
  )
}

/** Mobile bottom navigation. */
export function BottomNav() {
  return (
    <nav
      aria-label="Primary navigation"
      className="soch-glass fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-outline-variant/50 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden"
    >
      {mobileLinks.map((l) => (
        <NavLink
          key={l.to}
          to={l.to}
          end={l.to === '/'}
          className={({ isActive }) =>
            `group flex min-h-12 flex-col items-center justify-center gap-0.5 text-label-sm transition-colors ${
              isActive ? 'text-primary' : 'text-on-surface-variant hover:text-on-surface'
            }`
          }
        >
          {({ isActive }) => (
            <>
              <span
                className={`flex h-7 w-14 items-center justify-center rounded-full transition-all duration-300 group-active:scale-90 ${
                  isActive ? 'bg-primary-container text-on-primary-container' : ''
                }`}
              >
                <Icon name={l.icon} size={22} fill={isActive} />
              </span>
              {l.label}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
}
