// TopBar — no React import needed with new JSX transform
import { useNavigate } from 'react-router-dom'
import { Bell, Search, LogOut, ChevronDown } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { getInitials } from '@/lib/utils'

interface TopBarProps {
  title?: string
}

export function TopBar({ title }: TopBarProps) {
  const { profile, signOut } = useAuth()
  const navigate = useNavigate()

  async function handleSignOut() {
    await signOut()
    navigate('/login')
  }

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-white px-6">
      <div className="flex items-center gap-4">
        {title && <h1 className="text-lg font-semibold text-slate-900">{title}</h1>}
      </div>

      <div className="flex items-center gap-3">
        {/* Search placeholder */}
        <button className="hidden md:flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm text-slate-400 hover:border-teal-300 hover:text-slate-600 transition-colors">
          <Search className="h-3.5 w-3.5" />
          <span>Search…</span>
          <kbd className="ml-2 hidden text-xs text-slate-300 md:inline">⌘K</kbd>
        </button>

        {/* Notifications */}
        <Button variant="ghost" size="icon" className="relative">
          <Bell className="h-4 w-4" />
          <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-teal-500" />
        </Button>

        {/* User menu */}
        <div className="flex items-center gap-2 cursor-pointer group">
          <Avatar className="h-8 w-8">
            <AvatarImage src={profile?.avatar_url ?? undefined} />
            <AvatarFallback>{getInitials(profile?.full_name ?? 'U')}</AvatarFallback>
          </Avatar>
          <span className="hidden text-sm font-medium text-slate-700 md:inline">
            {profile?.full_name}
          </span>
          <ChevronDown className="h-3 w-3 text-slate-400" />
        </div>

        <Button variant="ghost" size="icon" onClick={handleSignOut} title="Sign out">
          <LogOut className="h-4 w-4" />
        </Button>
      </div>
    </header>
  )
}
