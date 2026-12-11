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
import { AppointmentDetailPage } from '@/pages/appointments/AppointmentDetailPage'
import { InvoicesPage } from '@/pages/invoices/InvoicesPage'
import { CreateInvoicePage } from '@/pages/invoices/CreateInvoicePage'
import { InvoiceDetailPage } from '@/pages/invoices/InvoiceDetailPage'
import { TreatmentsPage } from '@/pages/treatments/TreatmentsPage'
import { PrescriptionsPage } from '@/pages/prescriptions/PrescriptionsPage'
import { ExpensesPage } from '@/pages/expenses/ExpensesPage'
import { PaymentsPage } from '@/pages/payments/PaymentsPage'
import { StaffPage } from '@/pages/staff/StaffPage'
import { AnalyticsPage } from '@/pages/analytics/AnalyticsPage'
import { InventoryPage } from '@/pages/inventory/InventoryPage'
import { FollowUpsPage } from '@/pages/followups/FollowUpsPage'
import { ReportsPage } from '@/pages/reports/ReportsPage'
import { SubscriptionPage } from '@/pages/settings/SubscriptionPage'
import { ClinicSettingsPage } from '@/pages/settings/ClinicSettingsPage'
import { AccountSettingsPage } from '@/pages/settings/AccountSettingsPage'
import { IntegrationsPage } from '@/pages/settings/IntegrationsPage'
import { ClinicWebsitePage } from '@/pages/website/ClinicWebsitePage'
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
          <Route path="/appointments/:id" element={<AppointmentDetailPage />} />

          {/* Treatments */}
          <Route path="/treatments"    element={<TreatmentsPage />} />
          <Route path="/prescriptions" element={<PrescriptionsPage />} />
          <Route path="/prescriptions/new" element={<PrescriptionsPage />} />

          {/* Finance */}
          <Route path="/invoices"     element={<InvoicesPage />} />
          <Route path="/invoices/new" element={<CreateInvoicePage />} />
          <Route path="/invoices/:id" element={<InvoiceDetailPage />} />
          <Route path="/payments"     element={<PaymentsPage />} />
          <Route path="/expenses"     element={<ExpensesPage />} />

          {/* Growth */}
          <Route path="/website"    element={<ClinicWebsitePage />} />
          <Route path="/follow-ups" element={<FollowUpsPage />} />
          <Route path="/reviews"    element={<PlaceholderPage title="Reviews" description="Patient review collection coming soon." />} />
          <Route path="/analytics"  element={<AnalyticsPage />} />

          {/* Management */}
          <Route path="/staff"     element={<StaffPage />} />
          <Route path="/inventory" element={<InventoryPage />} />
          <Route path="/reports"   element={<ReportsPage />} />

          {/* Settings */}
          <Route path="/settings/clinic"       element={<ClinicSettingsPage />} />
          <Route path="/settings/subscription" element={<SubscriptionPage />} />
          <Route path="/settings/integrations" element={<IntegrationsPage />} />
          <Route path="/settings/account"      element={<AccountSettingsPage />} />
        </Route>

        {/* Catch-all */}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </AuthProvider>
  )
}
