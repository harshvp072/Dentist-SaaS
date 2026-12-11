import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Search, UserPlus, Filter, Phone, Mail } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { formatDate, getInitials } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Skeleton } from '@/components/ui/skeleton'

export function PatientsPage() {
  const { clinic } = useAuth()
  const [search, setSearch] = useState('')

  const { data: patients, isLoading } = useQuery({
    queryKey: ['patients', clinic?.id, search],
    enabled: !!clinic?.id,
    queryFn: async () => {
      let query = supabase
        .from('patients')
        .select('*')
        .eq('clinic_id', clinic!.id)
        .eq('is_active', true)
        .order('created_at', { ascending: false })

      if (search) {
        query = query.or(`full_name.ilike.%${search}%,phone.ilike.%${search}%`)
      }

      const { data, error } = await query.limit(50)
      if (error) throw error
      return (data ?? []) as Array<{
        id: string
        full_name: string
        patient_number: string
        phone: string
        email: string | null
        gender: string | null
        created_at: string
      }>
    },
  })

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Patients</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {patients?.length ?? 0} total records
          </p>
        </div>
        <Button asChild>
          <Link to="/patients/new"><UserPlus className="h-4 w-4" />Add Patient</Link>
        </Button>
      </div>

      {/* Search */}
      <div className="flex gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            className="pl-9"
            placeholder="Search by name or phone…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Button variant="outline"><Filter className="h-4 w-4" />Filter</Button>
      </div>

      {/* Patient list */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full rounded-lg" />
              ))}
            </div>
          ) : !patients || patients.length === 0 ? (
            <div className="flex flex-col items-center py-16 text-slate-400">
              <UserPlus className="h-12 w-12 mb-3 opacity-30" />
              <p className="text-base font-medium">No patients found</p>
              <p className="text-sm mt-1">
                {search ? 'Try a different search term.' : 'Add your first patient to get started.'}
              </p>
              {!search && (
                <Button className="mt-4" asChild>
                  <Link to="/patients/new">Add Patient</Link>
                </Button>
              )}
            </div>
          ) : (
            <div className="divide-y">
              {patients.map((patient) => (
                <Link
                  key={patient.id}
                  to={`/patients/${patient.id}`}
                  className="flex items-center gap-4 px-5 py-4 hover:bg-slate-50 transition-colors"
                >
                  <Avatar className="h-10 w-10 shrink-0">
                    <AvatarFallback>{getInitials(patient.full_name)}</AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-medium text-slate-900 truncate">{patient.full_name}</p>
                      <span className="text-xs text-slate-400">#{patient.patient_number}</span>
                    </div>
                    <div className="flex items-center gap-4 mt-0.5">
                      <span className="flex items-center gap-1 text-xs text-slate-400">
                        <Phone className="h-3 w-3" />{patient.phone}
                      </span>
                      {patient.email && (
                        <span className="flex items-center gap-1 text-xs text-slate-400 hidden sm:flex">
                          <Mail className="h-3 w-3" />{patient.email}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="hidden md:flex items-center gap-4 text-right">
                    <div>
                      <p className="text-xs text-slate-400">Registered</p>
                      <p className="text-xs text-slate-600">{formatDate(patient.created_at)}</p>
                    </div>
                    <Badge variant={patient.gender === 'male' ? 'info' : patient.gender === 'female' ? 'secondary' : 'outline'} className="capitalize">
                      {patient.gender ?? 'N/A'}
                    </Badge>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
