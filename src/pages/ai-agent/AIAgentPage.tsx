import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { Bot, Inbox, BellRing, Settings2 } from 'lucide-react'
import { useAIAccess } from '@/hooks/useAIAccess'
import { LiveInboxTab } from './tabs/LiveInboxTab'
import { RecallDraftsTab } from './tabs/RecallDraftsTab'
import { AgentSettingsTab } from './tabs/AgentSettingsTab'
import { Skeleton } from '@/components/ui/skeleton'

type Tab = 'inbox' | 'recall' | 'settings'

const TABS: { key: Tab; label: string; icon: typeof Inbox }[] = [
  { key: 'inbox',   label: 'Inbox',   icon: Inbox },
  { key: 'recall',  label: 'Recall',  icon: BellRing },
  { key: 'settings', label: 'Settings', icon: Settings2 },
]

export function AIAgentPage() {
  const [tab, setTab] = useState<Tab>('inbox')
  const { hasAccess, loading } = useAIAccess()

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-64 space-y-3">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      </div>
    )
  }

  if (!hasAccess) return <Navigate to="/settings/subscription" replace />

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-600/10">
            <Bot className="h-5 w-5 text-teal-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">AI Agent</h1>
            <p className="mt-0.5 text-sm text-slate-500">Your automated dental receptionist &amp; recall assistant</p>
          </div>
        </div>
      </div>

      {/* Tab strip */}
      <div className="flex w-fit gap-1 rounded-lg border bg-white p-0.5">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === key ? 'bg-teal-600 text-white' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Active tab */}
      {tab === 'inbox' && <LiveInboxTab />}
      {tab === 'recall' && <RecallDraftsTab />}
      {tab === 'settings' && <AgentSettingsTab />}
    </div>
  )
}
