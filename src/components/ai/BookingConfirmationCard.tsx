import { CheckCircle2 } from 'lucide-react'
import { format, parseISO } from 'date-fns'

export interface BookingConfirmation {
  appointment_id: string
  patient_name: string
  date: string // ISO date or YYYY-MM-DD
  start_time: string // HH:MM
  doctor_name: string
  treatment_type: string | null
}

export interface BookingConfirmationCardProps {
  confirmation: BookingConfirmation
}

function formatDate(dateStr: string): string {
  try {
    return format(parseISO(dateStr), 'EEE, dd MMM yyyy')
  } catch {
    return dateStr
  }
}

function formatTime(timeStr: string): string {
  try {
    return format(parseISO(`2000-01-01T${timeStr}`), 'hh:mm a')
  } catch {
    return timeStr
  }
}

function BookingConfirmationCard({ confirmation }: BookingConfirmationCardProps) {
  return (
    <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm">
      <div className="flex items-center gap-2 text-teal-800">
        <CheckCircle2 className="h-4 w-4 shrink-0" />
        <span className="text-xs font-semibold">Appointment Confirmed</span>
      </div>
      <div className="mt-2 space-y-1 text-slate-700">
        <p className="font-medium">{confirmation.patient_name}</p>
        <p>
          {formatDate(confirmation.date)} at {formatTime(confirmation.start_time)}
        </p>
        <p>Dr. {confirmation.doctor_name}</p>
        {confirmation.treatment_type && (
          <p className="text-slate-500">{confirmation.treatment_type}</p>
        )}
      </div>
    </div>
  )
}

export { BookingConfirmationCard }
