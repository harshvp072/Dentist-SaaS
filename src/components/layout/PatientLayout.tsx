import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { CalendarDays, Receipt, LogOut, Stethoscope, User } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { cn, getInitials } from '@/lib/utils'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'

const NAV = [
  { label: 'My Appointments', href: '/patient/appointments', icon: CalendarDays },
  { label: 'Book Appointment', href: '/patient/book',         icon: CalendarDays },
  { label: 'My Bills',         href: '/patient/invoices',     icon: Receipt },
  { label: 'My Profile',       href: '/patient/profile',      icon: User },
]

export function PatientLayout() {
  const { profile, signOut } = useAuth()
  const navigate = useNavigate()

  async function handleSignOut() {
    await signOut()
    navigate('/patient/login')
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top nav */}
      <header className="sticky top-0 z-30 bg-white border-b">
        <div className="max-w-4xl mx-auto px-4 h-14 flex items-center justify-between gap-4">
          {/* Brand */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-600 text-white">
              <Stethoscope className="h-4 w-4" />
            </div>
            <span className="font-bold text-slate-900 text-sm sm:text-base">DentFlow Patient Portal</span>
          </div>

          {/* Nav links — hidden on small screens */}
          <nav className="hidden md:flex items-center gap-1">
            {NAV.map(item => {
              const Icon = item.icon
              return (
                <NavLink key={item.href} to={item.href}
                  className={({ isActive }) => cn(
                    'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors',
                    isActive ? 'bg-teal-50 text-teal-700' : 'text-slate-600 hover:bg-slate-100'
                  )}>
                  <Icon className="h-4 w-4" />
                  {item.label}
                </NavLink>
              )
            })}
          </nav>

          {/* Profile + sign out */}
          <div className="flex items-center gap-2">
            <Avatar className="h-8 w-8">
              <AvatarFallback>{getInitials(profile?.full_name ?? 'P')}</AvatarFallback>
            </Avatar>
            <span className="hidden sm:inline text-sm font-medium text-slate-700 max-w-[120px] truncate">
              {profile?.full_name}
            </span>
            <Button size="icon" variant="ghost" onClick={handleSignOut} title="Sign out">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Mobile bottom nav */}
        <nav className="md:hidden flex border-t">
          {NAV.map(item => {
            const Icon = item.icon
            return (
              <NavLink key={item.href} to={item.href}
                className={({ isActive }) => cn(
                  'flex-1 flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium transition-colors',
                  isActive ? 'text-teal-700 bg-teal-50' : 'text-slate-500'
                )}>
                <Icon className="h-4 w-4" />
                {item.label.replace('My ', '')}
              </NavLink>
            )
          })}
        </nav>
      </header>

      {/* Page content */}
      <main className="max-w-4xl mx-auto px-4 py-6">
        <Outlet />
      </main>
    </div>
  )
}
