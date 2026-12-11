import * as React from 'react'
import { cn } from '@/lib/utils'

export interface ChatMessageProps {
  role: 'user' | 'assistant' | 'staff'
  content: string
  createdAt: string
  children?: React.ReactNode
}

function formatTimestamp(createdAt: string): string {
  try {
    return new Date(createdAt).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return ''
  }
}

// Render **bold** markdown as <strong> and newlines as <br>
function renderMarkdown(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g)
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i}>{part.slice(2, -2)}</strong>
    }
    // Split on newlines to render line breaks
    return part.split('\n').map((line, j, arr) => (
      <React.Fragment key={`${i}-${j}`}>
        {line}
        {j < arr.length - 1 && <br />}
      </React.Fragment>
    ))
  })
}

function ChatMessage({ role, content, createdAt, children }: ChatMessageProps) {
  const isUser = role === 'user'
  const isStaff = role === 'staff'

  return (
    <div className={cn('flex w-full', isUser ? 'justify-start' : 'justify-end')}>
      <div className="flex max-w-[80%] flex-col">
        <div
          className={cn(
            'rounded-2xl px-4 py-2 text-sm shadow-sm',
            isUser
              ? 'rounded-tl-sm bg-slate-100 text-slate-900'
              : isStaff
                ? 'rounded-tr-sm bg-blue-600 text-white'
                : 'rounded-tr-sm bg-teal-600 text-white'
          )}
        >
          {isStaff && (
            <span className="mb-1 inline-block rounded-full bg-blue-500/40 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide">
              Staff
            </span>
          )}
          <p className="break-words leading-relaxed">{renderMarkdown(content)}</p>
        </div>
        {children && <div className="mt-2">{children}</div>}
        <span
          className={cn(
            'mt-1 text-[11px] text-slate-400',
            isUser ? 'text-left' : 'text-right'
          )}
        >
          {formatTimestamp(createdAt)}
        </span>
      </div>
    </div>
  )
}

export { ChatMessage }
