import { useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { useAuth } from '@/contexts/AuthContext'
import { getInitials } from '@/lib/utils'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import {
  LayoutDashboard, Users, CalendarDays, Stethoscope, FileText,
  Receipt, CreditCard, TrendingDown, Globe, Bell, Star,
  BarChart3, UserCog, Package, ClipboardList, Settings, Plug,
  ChevronLeft, ChevronRight,
} from 'lucide-react'

interface NavItem  { label: string; href: string; icon: React.ComponentType<{ className?: string }> }
interface NavGroup { section: string; items: NavItem[] }

// ── Full clinic-staff navigation ─────────────────────────────────────────────
const STAFF_NAV: NavGroup[] = [
  {
    section: 'Overview',
    items: [{ label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard }],
  },
  {
    section: 'Clinic',
    items: [
      { label: 'Patients',      href: '/patients',      icon: Users },
      { label: 'Appointments',  href: '/appointments',  icon: CalendarDays },
      { label: 'Treatments',    href: '/treatments',    icon: Stethoscope },
      { label: 'Prescriptions', href: '/prescriptions', icon: FileText },
    ],
  },
  {
    section: 'Finance',
    items: [
      { label: 'Invoices',  href: '/invoices',  icon: Receipt },
      { label: 'Payments',  href: '/payments',  icon: CreditCard },
      { label: 'Expenses',  href: '/expenses',  icon: TrendingDown },
    ],
  },
  {
    section: 'Growth',
    items: [
      { label: 'Clinic Website', href: '/website',    icon: Globe },
      { label: 'Follow-ups',     href: '/follow-ups', icon: Bell },
      { label: 'Reviews',        href: '/reviews',    icon: Star },
      { label: 'Analytics',      href: '/analytics',  icon: BarChart3 },
    ],
  },
  {
    section: 'Management',
    items: [
      { label: 'Doctors & Staff', href: '/staff',     icon: UserCog },
      { label: 'Inventory',       href: '/inventory', icon: Package },
      { label: 'Reports',         href: '/reports',   icon: ClipboardList },
    ],
  },
  {
    section: 'Settings',
    items: [
      { label: 'Clinic Profile',  href: '/settings/clinic',        icon: Settings },
      { label: 'Subscription',    href: '/settings/subscription',  icon: CreditCard },
      { label: 'Integrations',    href: '/settings/integrations',  icon: Plug },
      { label: 'Account',         href: '/settings/account',       icon: UserCog },
    ],
  },
]

// ── Receptionist — no finances, no growth, no management ─────────────────────
const RECEPTIONIST_NAV: NavGroup[] = [
  {
    section: 'Overview',
    items: [{ label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard }],
  },
  {
    section: 'Clinic',
    items: [
      { label: 'Patients',     href: '/patients',     icon: Users },
      { label: 'Appointments', href: '/appointments', icon: CalendarDays },
    ],
  },
  {
    section: 'Finance',
    items: [
      { label: 'Invoices', href: '/invoices', icon: Receipt },
      { label: 'Payments', href: '/payments', icon: CreditCard },
    ],
  },
  {
    section: 'Settings',
    items: [{ label: 'Account', href: '/settings/account', icon: UserCog }],
  },
]

// ── Staff — read-only basics ──────────────────────────────────────────────────
const STAFF_BASIC_NAV: NavGroup[] = [
  {
    section: 'Clinic',
    items: [
      { label: 'Patients',     href: '/patients',     icon: Users },
      { label: 'Appointments', href: '/appointments', icon: CalendarDays },
    ],
  },
  {
    section: 'Settings',
    items: [{ label: 'Account', href: '/settings/account', icon: UserCog }],
  },
]

function getNavGroups(role: string | undefined): NavGroup[] {
  switch (role) {
    case 'clinic_owner':
    case 'dentist':
    case 'super_admin': return STAFF_NAV
    case 'receptionist': return RECEPTIONIST_NAV
    case 'staff':        return STAFF_BASIC_NAV
    default:             return STAFF_NAV
  }
}

export function Sidebar() {
  const [collapsed, setCollapsed] = useState(false)
  const { profile, clinic } = useAuth()
  const location = useLocation()

  const navGroups = getNavGroups(profile?.role)

  return (
    <aside className={cn(
      'relative flex h-screen flex-col border-r bg-white transition-all duration-300',
      collapsed ? 'w-16' : 'w-64'
    )}>
      {/* Logo */}
      <div className={cn('flex items-center gap-3 px-4 py-5 border-b', collapsed && 'justify-center')}>
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-600 text-white shrink-0">
          <Stethoscope className="h-4 w-4" />
        </div>
        {!collapsed && <span className="text-lg font-bold text-slate-900 tracking-tight">DentFlow</span>}
      </div>

      {/* Clinic info */}
      {!collapsed && clinic && (
        <div className="px-4 py-3 border-b bg-slate-50">
          <p className="text-xs text-slate-500 uppercase tracking-wider font-medium">Clinic</p>
          <p className="text-sm font-semibold text-slate-800 truncate mt-0.5">{clinic.name}</p>
          <p className="text-xs text-slate-500 truncate">{clinic.city}</p>
        </div>
      )}

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto py-4 scrollbar-hide">
        {navGroups.map(group => (
          <div key={group.section} className="mb-4">
            {!collapsed && (
              <p className="px-4 pb-1 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                {group.section}
              </p>
            )}
            {group.items.map(item => {
              const Icon   = item.icon
              const active = location.pathname.startsWith(item.href)
              return (
                <NavLink key={item.href} to={item.href}
                  className={cn(
                    'flex items-center gap-3 mx-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors',
                    active ? 'bg-teal-50 text-teal-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                    collapsed && 'justify-center'
                  )}
                  title={collapsed ? item.label : undefined}>
                  <Icon className="h-4 w-4 shrink-0" />
                  {!collapsed && <span>{item.label}</span>}
                </NavLink>
              )
            })}
          </div>
        ))}
      </nav>

      {/* Profile */}
      <div className={cn('border-t p-3 flex items-center gap-3', collapsed && 'justify-center')}>
        <Avatar className="h-8 w-8 shrink-0">
          <AvatarImage src={profile?.avatar_url ?? undefined} />
          <AvatarFallback>{getInitials(profile?.full_name ?? 'U')}</AvatarFallback>
        </Avatar>
        {!collapsed && (
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-800 truncate">{profile?.full_name ?? 'User'}</p>
            <p className="text-xs text-slate-400 capitalize">{profile?.role?.replace('_', ' ')}</p>
          </div>
        )}
      </div>

      {/* Collapse toggle */}
      <button onClick={() => setCollapsed(!collapsed)}
        className="absolute -right-3 top-20 flex h-6 w-6 items-center justify-center rounded-full border bg-white shadow-sm hover:bg-slate-50 transition-colors">
        {collapsed
          ? <ChevronRight className="h-3 w-3 text-slate-500" />
          : <ChevronLeft  className="h-3 w-3 text-slate-500" />}
      </button>
    </aside>
  )
}
