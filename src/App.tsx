import React from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from '@/contexts/AuthContext'
import { AppLayout }     from '@/components/layout/AppLayout'
import { PatientLayout } from '@/components/layout/PatientLayout'

// Auth
import { LoginPage }    from '@/pages/auth/LoginPage'
import { RegisterPage } from '@/pages/auth/RegisterPage'
import { OnboardingPage } from '@/pages/onboarding/OnboardingPage'

// Patient portal
import { PatientLoginPage }        from '@/pages/patient-portal/PatientLoginPage'
import { PatientRegisterPage }     from '@/pages/patient-portal/PatientRegisterPage'
import { PatientAppointmentsPage } from '@/pages/patient-portal/PatientAppointmentsPage'
import { PatientBookPage }         from '@/pages/patient-portal/PatientBookPage'
import { PatientInvoicesPage }     from '@/pages/patient-portal/PatientInvoicesPage'
import { PatientProfilePortalPage } from '@/pages/patient-portal/PatientProfilePage'

// Clinic dashboard pages
import { DashboardPage }        from '@/pages/dashboard/DashboardPage'
import { PatientsPage }         from '@/pages/patients/PatientsPage'
import { AddPatientPage }       from '@/pages/patients/AddPatientPage'
import { PatientProfilePage }   from '@/pages/patients/PatientProfilePage'
import { AppointmentsPage }     from '@/pages/appointments/AppointmentsPage'
import { BookAppointmentPage }  from '@/pages/appointments/BookAppointmentPage'
import { AppointmentDetailPage } from '@/pages/appointments/AppointmentDetailPage'
import { QuickBookPage }        from '@/pages/appointments/QuickBookPage'
import { InvoicesPage }         from '@/pages/invoices/InvoicesPage'
import { CreateInvoicePage }    from '@/pages/invoices/CreateInvoicePage'
import { InvoiceDetailPage }    from '@/pages/invoices/InvoiceDetailPage'
import { TreatmentsPage }       from '@/pages/treatments/TreatmentsPage'
import { PrescriptionsPage }    from '@/pages/prescriptions/PrescriptionsPage'
import { ExpensesPage }         from '@/pages/expenses/ExpensesPage'
import { PaymentsPage }         from '@/pages/payments/PaymentsPage'
import { StaffPage }            from '@/pages/staff/StaffPage'
import { AnalyticsPage }        from '@/pages/analytics/AnalyticsPage'
import { InventoryPage }        from '@/pages/inventory/InventoryPage'
import { FollowUpsPage }        from '@/pages/followups/FollowUpsPage'
import { ReportsPage }          from '@/pages/reports/ReportsPage'
import { PackagesPage }         from '@/pages/packages/PackagesPage'
import { SubscriptionPage }     from '@/pages/settings/SubscriptionPage'
import { ClinicSettingsPage }   from '@/pages/settings/ClinicSettingsPage'
import { AccountSettingsPage }  from '@/pages/settings/AccountSettingsPage'
import { IntegrationsPage }     from '@/pages/settings/IntegrationsPage'
import { ClinicWebsitePage }    from '@/pages/website/ClinicWebsitePage'
import { ReviewsPage }          from '@/pages/reviews/ReviewsPage'
import { AIAgentPage }         from '@/pages/ai-agent/AIAgentPage'
import { PublicClinicPage }     from '@/pages/clinic-public/PublicClinicPage'
import { DentalChartPage }      from '@/pages/dental-chart/DentalChartPage'
// PlaceholderPage kept for future use
import { Skeleton }             from '@/components/ui/skeleton'

// ── Loading spinner ───────────────────────────────────────────────────────────
function LoadingScreen() {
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

// ── Clinic public auth routes (redirects logged-in users by role) ─────────────
function PublicRoute({ children }: { children: React.ReactNode }) {
  const { session, loading, isPatient } = useAuth()
  if (loading) return null
  if (session) return <Navigate to={isPatient ? '/patient/appointments' : '/dashboard'} replace />
  return <>{children}</>
}

// ── Clinic-staff only guard ───────────────────────────────────────────────────
function StaffRoute({ children }: { children: React.ReactNode }) {
  const { session, loading, isPatient, needsOnboarding } = useAuth()
  if (loading) return <LoadingScreen />
  if (!session) return <Navigate to="/login" replace />
  if (isPatient) return <Navigate to="/patient/appointments" replace />
  if (needsOnboarding) return <Navigate to="/onboarding" replace />
  return <>{children}</>
}

// ── Patient portal guard ──────────────────────────────────────────────────────
function PatientRoute({ children }: { children: React.ReactNode }) {
  const { session, loading, isPatient } = useAuth()
  if (loading) return <LoadingScreen />
  if (!session) return <Navigate to="/patient/login" replace />
  if (!isPatient) return <Navigate to="/dashboard" replace /> // staff typed wrong URL
  return <>{children}</>
}

// ── Onboarding guard ──────────────────────────────────────────────────────────
function OnboardingGuard({ children }: { children: React.ReactNode }) {
  const { session, loading, needsOnboarding, isPatient } = useAuth()
  if (loading) return <LoadingScreen />
  if (!session) return <Navigate to="/login" replace />
  if (isPatient || !needsOnboarding) return <Navigate to="/dashboard" replace />
  return <>{children}</>
}

// ── App ───────────────────────────────────────────────────────────────────────
export default function App() {
  return (
    <AuthProvider>
      <Routes>

        {/* ── Clinic staff auth ─────────────────────────────────────────────── */}
        <Route path="/login"    element={<PublicRoute><LoginPage /></PublicRoute>} />
        <Route path="/register" element={<PublicRoute><RegisterPage /></PublicRoute>} />
        <Route path="/onboarding" element={<OnboardingGuard><OnboardingPage /></OnboardingGuard>} />

        {/* ── Patient auth ──────────────────────────────────────────────────── */}
        <Route path="/patient/login"    element={<PublicRoute><PatientLoginPage /></PublicRoute>} />
        <Route path="/patient/register" element={<PublicRoute><PatientRegisterPage /></PublicRoute>} />

        {/* ── Public clinic page (no auth) ──────────────────────────────────── */}
        <Route path="/clinic/:slug" element={<PublicClinicPage />} />

        {/* ── Patient portal (PatientLayout) ────────────────────────────────── */}
        <Route element={<PatientRoute><PatientLayout /></PatientRoute>}>
          <Route path="/patient/appointments" element={<PatientAppointmentsPage />} />
          <Route path="/patient/book"         element={<PatientBookPage />} />
          <Route path="/patient/invoices"     element={<PatientInvoicesPage />} />
          <Route path="/patient/profile"      element={<PatientProfilePortalPage />} />
          {/* Patient can view their invoice detail (uses same InvoiceDetailPage, RLS scopes it) */}
          <Route path="/invoices/:id"         element={<InvoiceDetailPage />} />
        </Route>

        {/* ── Clinic staff dashboard (AppLayout) ────────────────────────────── */}
        <Route element={<StaffRoute><AppLayout /></StaffRoute>}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<DashboardPage />} />

          {/* Patients */}
          <Route path="/patients"     element={<PatientsPage />} />
          <Route path="/patients/new" element={<AddPatientPage />} />
          <Route path="/patients/:id" element={<PatientProfilePage />} />

          {/* Appointments */}
          <Route path="/appointments"     element={<AppointmentsPage />} />
          <Route path="/appointments/new" element={<BookAppointmentPage />} />
          <Route path="/appointments/:id" element={<AppointmentDetailPage />} />
          <Route path="/quick-book"       element={<QuickBookPage />} />

          {/* Clinical */}
          <Route path="/treatments"       element={<TreatmentsPage />} />
          <Route path="/prescriptions"    element={<PrescriptionsPage />} />
          <Route path="/prescriptions/new" element={<PrescriptionsPage />} />
          <Route path="/dental-chart"     element={<DentalChartPage />} />

          {/* Finance */}
          <Route path="/invoices"     element={<InvoicesPage />} />
          <Route path="/invoices/new" element={<CreateInvoicePage />} />
          <Route path="/invoices/:id" element={<InvoiceDetailPage />} />
          <Route path="/payments"     element={<PaymentsPage />} />
          <Route path="/expenses"     element={<ExpensesPage />} />

          {/* Growth */}
          <Route path="/website"    element={<ClinicWebsitePage />} />
          <Route path="/follow-ups" element={<FollowUpsPage />} />
          <Route path="/reviews"    element={<ReviewsPage />} />
          <Route path="/ai-agent"   element={<AIAgentPage />} />
          <Route path="/analytics"  element={<AnalyticsPage />} />

          {/* Management */}
          <Route path="/staff"     element={<StaffPage />} />
          <Route path="/inventory" element={<InventoryPage />} />
          <Route path="/reports"   element={<ReportsPage />} />
          <Route path="/packages"  element={<PackagesPage />} />

          {/* Settings */}
          <Route path="/settings/clinic"        element={<ClinicSettingsPage />} />
          <Route path="/settings/subscription"  element={<SubscriptionPage />} />
          <Route path="/settings/integrations"  element={<IntegrationsPage />} />
          <Route path="/settings/account"       element={<AccountSettingsPage />} />
        </Route>

        {/* Catch-all */}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </AuthProvider>
  )
}
