import { Suspense, useEffect, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { HiBars3, HiOutlineQuestionMarkCircle, HiArrowRightOnRectangle, HiXMark } from 'react-icons/hi2'
import { useAuth } from '../../context/AuthContext'
import { defaultRouteFor, ROLE_LABELS } from '../../constant/roles'
import { Avatar, IconButton, Logo, PageLoader } from '../ui'
import { SidebarNav } from './Sidebar'
import { NotificationBell } from './NotificationBell'
import { ProfileDrawer } from './ProfileDrawer'
import { HelpCenter } from './HelpCenter'
import { ErrorBoundary } from './ErrorBoundary'

export default function AppLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)

  // Mobile menu route badalne par band
  useEffect(() => setMenuOpen(false), [location.pathname])

  const handleLogout = () => {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="min-h-dvh bg-base">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded focus:bg-brand focus:px-3 focus:py-2 focus:text-white">
        Skip to content
      </a>

      <header className="fixed inset-x-0 top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-base/90 px-3 backdrop-blur supports-[backdrop-filter]:bg-base/75 sm:px-4">
        <IconButton icon={HiBars3} label="Open menu" className="lg:hidden" onClick={() => setMenuOpen(true)} />
        <Link to={defaultRouteFor(user?.role)} className="rounded px-1" aria-label="SIRA home">
          <Logo className="text-[15px]" />
        </Link>

        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <NotificationBell />
          <button type="button" onClick={() => setHelpOpen(true)} className="btn btn-ghost" aria-label="Help center">
            <HiOutlineQuestionMarkCircle aria-hidden className="text-lg" />
            <span className="hidden md:inline">Help center</span>
          </button>
          <button type="button" onClick={() => setProfileOpen(true)} className="btn btn-ghost px-1.5 sm:px-2" aria-label="Open profile">
            <Avatar name={user?.name} size={28} />
            <span className="hidden text-left leading-tight md:block">
              <span className="block max-w-40 truncate text-[13px] text-ink">{user?.name}</span>
              <span className="block text-[11.5px] text-ink-faint">{ROLE_LABELS[user?.role]}</span>
            </span>
          </button>
          <button type="button" onClick={handleLogout} className="btn btn-ghost" aria-label="Log out">
            <HiArrowRightOnRectangle aria-hidden className="text-lg" />
            <span className="hidden sm:inline">Log out</span>
          </button>
        </div>
      </header>

      {/* Desktop icon rail */}
      <aside className="fixed bottom-0 left-0 top-14 z-20 hidden w-16 border-r border-line bg-base lg:block">
        <SidebarNav />
      </aside>

      {/* Mobile drawer */}
      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-black/60 animate-fade-in" onClick={() => setMenuOpen(false)} aria-hidden />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r border-line bg-panel shadow-pop">
            <div className="flex h-14 items-center justify-between border-b border-line px-4">
              <Logo className="text-[15px]" />
              <IconButton icon={HiXMark} label="Close menu" onClick={() => setMenuOpen(false)} />
            </div>
            <SidebarNav expanded onNavigate={() => setMenuOpen(false)} />
          </div>
        </div>
      )}

      <main id="main" className="px-3 pb-10 pt-[4.5rem] sm:px-5 lg:pl-[5.75rem] lg:pr-6">
        <div className="mx-auto max-w-[1600px]">
          <ErrorBoundary resetKey={location.pathname}>
            <Suspense fallback={<PageLoader />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </div>
      </main>

      <ProfileDrawer open={profileOpen} onClose={() => setProfileOpen(false)} />
      <HelpCenter open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  )
}
