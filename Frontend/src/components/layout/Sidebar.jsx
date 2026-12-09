import { NavLink } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { cn } from '../../utils/cn'
import { navItemsFor } from './nav'

const itemClass = (expanded, active) =>
  cn(
    'group/item relative flex h-11 items-center gap-3 rounded-lg text-ink-muted transition-colors hover:bg-tile hover:text-ink',
    expanded ? 'px-3' : 'justify-center',
    active && 'bg-brand-soft text-brand hover:bg-brand-soft hover:text-brand'
  )

const ActiveBar = () => <span className="absolute -left-2 top-2 bottom-2 w-[3px] rounded-r bg-brand" aria-hidden />

// Rail par hover/focus se naam dikhane wala tooltip
const Tooltip = ({ children }) => (
  <span
    aria-hidden
    className="pointer-events-none absolute left-full z-50 ml-3 whitespace-nowrap rounded-md border border-line bg-panel px-2.5 py-1.5 text-[12.5px] font-medium text-ink opacity-0 shadow-pop transition-opacity group-hover/item:opacity-100 group-focus-visible/item:opacity-100"
  >
    {children}
  </span>
)

function NavItem({ to, label, icon: Icon, end, expanded, onNavigate }) {
  return (
    <NavLink to={to} end={end} onClick={onNavigate} className={({ isActive }) => itemClass(expanded, isActive)}>
      {({ isActive }) => (
        <>
          {isActive && <ActiveBar />}
          <Icon aria-hidden className="shrink-0 text-[21px]" />
          {expanded ? (
            <span className="text-[13.5px] font-medium">{label}</span>
          ) : (
            <>
              <span className="sr-only">{label}</span>
              <Tooltip>{label}</Tooltip>
            </>
          )}
        </>
      )}
    </NavLink>
  )
}

// Desktop: patli icon rail (ek seedhi line) + hover par naam. Mobile: `expanded` drawer mein poore naam.
export function SidebarNav({ expanded = false, onNavigate }) {
  const { user, can } = useAuth()
  // Role + Role permissions page ka faisla dono: band feature sidebar se gayab
  const items = navItemsFor(user, can)

  return (
    <nav aria-label="Main" className="flex flex-col gap-1 p-2">
      {items.map((item) => (
        <NavItem key={item.to} {...item} expanded={expanded} onNavigate={onNavigate} />
      ))}
    </nav>
  )
}
