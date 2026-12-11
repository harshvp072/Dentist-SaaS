// PlaceholderPage — no React import needed with new JSX transform
import { Construction } from 'lucide-react'

interface Props {
  title: string
  description?: string
}

export function PlaceholderPage({ title, description }: Props) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-slate-400 animate-fade-in">
      <Construction className="h-14 w-14 mb-4 opacity-30" />
      <h2 className="text-xl font-semibold text-slate-700">{title}</h2>
      <p className="text-sm mt-2 text-center max-w-xs">
        {description ?? 'This module is coming in the next phase of development.'}
      </p>
    </div>
  )
}
