// AppLayout.tsx — no React import needed with new JSX transform
import { Outlet } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { TopBar } from './TopBar'
import { StaffChatWidget } from '@/components/ai/StaffChatWidget'

export function AppLayout() {
  return (
    <div className="flex h-screen overflow-hidden bg-slate-50">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <TopBar />
        <main className="flex-1 overflow-y-auto p-6">
          <Outlet />
        </main>
      </div>
      {/* AI Assistant — floating bottom-right on all staff pages */}
      <StaffChatWidget />
    </div>
  )
}
