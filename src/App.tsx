import React from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from '@/contexts/AuthContext'
import { AppLayout } from '@/components/layout/AppLayout'
import { LoginPage } from '@/pages/auth/LoginPage'
import { RegisterPage } from '@/pages/auth/RegisterPage'
import { OnboardingPage } from '@/pages/onboarding/OnboardingPage'
import { DashboardPage } from '@/pages/dashboard/DashboardPage'
import { PatientsPage } from '@/pages/patients/PatientsPage'
import { AddPatientPage } from '@/pages/patients/AddPatientPage'
import { PatientProfilePage } from '@/pages/patients/PatientProfilePage'
import { AppointmentsPage } from '@/pages/appointments/AppointmentsPage'
import { BookAppointmentPage } from '@/pages/appointments/BookAppointmentPage'
import { InvoicesPage } from '@/pages/invoices/InvoicesPage'
import { CreateInvoicePage } from '@/pages/invoices/CreateInvoicePage'
import { SubscriptionPage } from '@/pages/settings/SubscriptionPage'
import { ClinicSettingsPage } from '@/pages/settings/ClinicSettingsPage'
import { PlaceholderPage } from '@/pages/PlaceholderPage'
import { Skeleton } from '@/components/ui/skeleton'

// ── Guards ────────────────────────────────────────────────────────────────────
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { session, loading, needsOnboarding } = useAuth()

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="space-y-3 w-64">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      </div>
    )
  }
  if (!session) return <Navigate to="/login" replace />
  if (needsOnboarding) return <Navigate to="/onboarding" replace />
  return <>{children}</>
}

function PublicRoute({ children }: { children: React.ReactNode }) {
  const { session, loading } = useAuth()
  if (loading) return null
  return session ? <Navigate to="/dashboard" replace /> : <>{children}</>
}

function OnboardingGuard({ children }: { children: React.ReactNode }) {
  const { session, loading, needsOnboarding } = useAuth()
  if (loading) return null
  if (!session) return <Navigate to="/login" replace />
  if (!needsOnboarding) return <Navigate to="/dashboard" replace />
  return <>{children}</>
}

// ── App ───────────────────────────────────────────────────────────────────────
export default function App() {
  return (
    <AuthProvider>
      <Routes>
        {/* Public */}
        <Route path="/login"    element={<PublicRoute><LoginPage /></PublicRoute>} />
        <Route path="/register" element={<PublicRoute><RegisterPage /></PublicRoute>} />

        {/* Onboarding (after signup, before clinic exists) */}
        <Route path="/onboarding" element={<OnboardingGuard><OnboardingPage /></OnboardingGuard>} />

        {/* Protected app shell */}
        <Route element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
          <Route index element={<Navigate to="/dashboard" replace />} />

          {/* Overview */}
          <Route path="/dashboard" element={<DashboardPage />} />

          {/* Patients */}
          <Route path="/patients"     element={<PatientsPage />} />
          <Route path="/patients/new" element={<AddPatientPage />} />
          <Route path="/patients/:id" element={<PatientProfilePage />} />

          {/* Appointments */}
          <Route path="/appointments"     element={<AppointmentsPage />} />
          <Route path="/appointments/new" element={<BookAppointmentPage />} />
          <Route path="/appointments/:id" element={<PlaceholderPage title="Appointment Details" description="Full appointment management coming in Phase 2." />} />

          {/* Treatments */}
          <Route path="/treatments"    element={<PlaceholderPage title="Treatments" description="Dental treatment module — Phase 2." />} />
          <Route path="/prescriptions" element={<PlaceholderPage title="Prescriptions" description="Digital prescriptions — Phase 3." />} />
          <Route path="/prescriptions/new" element={<PlaceholderPage title="New Prescription" />} />

          {/* Finance */}
          <Route path="/invoices"     element={<InvoicesPage />} />
          <Route path="/invoices/new" element={<CreateInvoicePage />} />
          <Route path="/invoices/:id" element={<PlaceholderPage title="Invoice Detail" description="Invoice detail view coming soon." />} />
          <Route path="/payments"     element={<PlaceholderPage title="Payments" description="Payment recording — Phase 3." />} />
          <Route path="/expenses"     element={<PlaceholderPage title="Expenses" description="Clinic expense management — Phase 3." />} />

          {/* Growth */}
          <Route path="/website"    element={<PlaceholderPage title="Clinic Website" description="Public clinic page builder — Phase 4." />} />
          <Route path="/follow-ups" element={<PlaceholderPage title="Patient Follow-ups" description="WhatsApp & email automation — Phase 4." />} />
          <Route path="/reviews"    element={<PlaceholderPage title="Reviews" />} />
          <Route path="/analytics"  element={<PlaceholderPage title="Analytics" description="Charts and insights — Phase 5." />} />

          {/* Management */}
          <Route path="/staff"     element={<PlaceholderPage title="Doctors & Staff" description="Team management — Phase 2." />} />
          <Route path="/inventory" element={<PlaceholderPage title="Inventory" description="Dental supplies inventory — Phase 5." />} />
          <Route path="/reports"   element={<PlaceholderPage title="Reports" description="PDF and CSV reports — Phase 5." />} />

          {/* Settings */}
          <Route path="/settings/clinic"       element={<ClinicSettingsPage />} />
          <Route path="/settings/subscription" element={<SubscriptionPage />} />
          <Route path="/settings/integrations" element={<PlaceholderPage title="Integrations" description="Razorpay, WhatsApp, Google Maps — Phase 4." />} />
          <Route path="/settings/account"      element={<PlaceholderPage title="Account Settings" />} />
        </Route>

        {/* Catch-all */}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </AuthProvider>
  )
}
