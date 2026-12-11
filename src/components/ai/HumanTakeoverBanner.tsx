import { UserCheck } from 'lucide-react'

function HumanTakeoverBanner() {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-800">
      <UserCheck className="h-4 w-4 shrink-0" />
      <div>
        <p className="text-xs font-semibold">A clinic staff member has joined the chat</p>
        <p className="text-[11px] text-amber-700">Your messages go directly to the clinic team.</p>
      </div>
    </div>
  )
}

export { HumanTakeoverBanner }
