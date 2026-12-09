import { NavLink, useLocation } from 'react-router-dom'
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

// Group (Administration): rail par icon + hover/focus flyout, drawer mein khuli list.
function NavGroup({ item, children, expanded, onNavigate }) {
  const { pathname } = useLocation()
  const active = pathname.startsWith(item.to)
  const Icon = item.icon

  if (expanded) {
    return (
      <div role="group" aria-label={item.label}>
        <NavLink to={children[0].to} onClick={onNavigate} className={itemClass(true, false)}>
          <Icon aria-hidden className={cn('shrink-0 text-[21px]', active && 'text-brand')} />
          <span className={cn('text-[13.5px] font-medium', active && 'text-ink')}>{item.label}</span>
        </NavLink>
        <div className="ml-[1.35rem] flex flex-col gap-0.5 border-l border-line pl-3">
          {children.map((c) => (
            <NavLink
              key={c.to}
              to={c.to}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  'flex h-9 items-center rounded-md px-2.5 text-[13px] transition-colors',
                  isActive || pathname.startsWith(c.to) ? 'bg-brand-soft text-brand' : 'text-ink-muted hover:bg-tile hover:text-ink'
                )
              }
            >
              {c.label}
            </NavLink>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="group/flyout relative">
      <NavLink to={children[0].to} onClick={onNavigate} className={itemClass(false, active)} aria-label={item.label}>
        {active && <ActiveBar />}
        <Icon aria-hidden className="shrink-0 text-[21px]" />
      </NavLink>
      {/* pl-3 = hover ka pul, taake mouse flyout tak pahunch sake */}
      <div className="invisible absolute left-full top-0 z-50 pl-3 opacity-0 transition-opacity group-hover/flyout:visible group-hover/flyout:opacity-100 group-focus-within/flyout:visible group-focus-within/flyout:opacity-100">
        <div className="w-56 rounded-lg border border-line bg-panel p-1.5 shadow-pop">
          <p className="px-2.5 pb-1 pt-1.5 text-[12px] font-medium text-ink-faint">{item.label}</p>
          {children.map(({ to, label, icon: ChildIcon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={onNavigate}
              className={() =>
                cn(
                  'flex h-9 items-center gap-2.5 rounded-md px-2.5 text-[13px] transition-colors',
                  pathname.startsWith(to) ? 'bg-brand-soft text-brand' : 'text-ink-muted hover:bg-tile hover:text-ink'
                )
              }
            >
              <ChildIcon aria-hidden className="text-[16px]" />
              {label}
            </NavLink>
          ))}
        </div>
      </div>
    </div>
  )
}

// Desktop: patli icon rail + hover par naam/flyout. Mobile: `expanded` drawer mein poore naam.
export function SidebarNav({ expanded = false, onNavigate }) {
  const { user, can } = useAuth()
  // Role + Role permissions page ka faisla dono: band feature sidebar se gayab
  const items = navItemsFor(user, can)

  return (
    <nav aria-label="Main" className="flex flex-col gap-1 p-2">
      {items.map((item) => {
        const children = item.children
        return children?.length ? (
          <NavGroup key={item.to} item={item} expanded={expanded} onNavigate={onNavigate}>
            {children}
          </NavGroup>
        ) : (
          <NavItem key={item.to} {...item} expanded={expanded} onNavigate={onNavigate} />
        )
      })}
    </nav>
  )
}
