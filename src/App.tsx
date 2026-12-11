import React from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from '@/contexts/AuthContext'
import { AppLayout } from '@/components/layout/AppLayout'
import { LoginPage } from '@/pages/auth/LoginPage'
import { RegisterPage } from '@/pages/auth/RegisterPage'
import { DashboardPage } from '@/pages/dashboard/DashboardPage'
import { PatientsPage } from '@/pages/patients/PatientsPage'
import { AppointmentsPage } from '@/pages/appointments/AppointmentsPage'
import { SubscriptionPage } from '@/pages/settings/SubscriptionPage'
import { PlaceholderPage } from '@/pages/PlaceholderPage'
import { Skeleton } from '@/components/ui/skeleton'

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { session, loading } = useAuth()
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
  return session ? <>{children}</> : <Navigate to="/login" replace />
}

function PublicRoute({ children }: { children: React.ReactNode }) {
  const { session, loading } = useAuth()
  if (loading) return null
  return session ? <Navigate to="/dashboard" replace /> : <>{children}</>
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        {/* Public */}
        <Route path="/login"    element={<PublicRoute><LoginPage /></PublicRoute>} />
        <Route path="/register" element={<PublicRoute><RegisterPage /></PublicRoute>} />

        {/* Protected app */}
        <Route
          element={
            <ProtectedRoute>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard"    element={<DashboardPage />} />
          <Route path="/patients"     element={<PatientsPage />} />
          <Route path="/patients/new" element={<PlaceholderPage title="Add New Patient" description="Patient registration form — Phase 2 implementation." />} />
          <Route path="/patients/:id" element={<PlaceholderPage title="Patient Profile" description="Full patient record view — Phase 2 implementation." />} />

          <Route path="/appointments"     element={<AppointmentsPage />} />
          <Route path="/appointments/new" element={<PlaceholderPage title="Book Appointment" description="Appointment booking form — Phase 2 implementation." />} />
          <Route path="/appointments/:id" element={<PlaceholderPage title="Appointment Details" description="Appointment management — Phase 2 implementation." />} />

          <Route path="/treatments"    element={<PlaceholderPage title="Treatments" description="Dental treatment management module — Phase 2." />} />
          <Route path="/prescriptions" element={<PlaceholderPage title="Prescriptions" description="Digital prescriptions with PDF export — Phase 3." />} />
          <Route path="/prescriptions/new" element={<PlaceholderPage title="New Prescription" />} />

          <Route path="/invoices"     element={<PlaceholderPage title="Invoices" description="Invoice creation and management — Phase 3." />} />
          <Route path="/invoices/new" element={<PlaceholderPage title="New Invoice" />} />
          <Route path="/payments"     element={<PlaceholderPage title="Payments" description="Payment recording and tracking — Phase 3." />} />
          <Route path="/expenses"     element={<PlaceholderPage title="Expenses" description="Clinic expense management — Phase 3." />} />

          <Route path="/website"    element={<PlaceholderPage title="Clinic Website" description="Public clinic page builder — Phase 4." />} />
          <Route path="/follow-ups" element={<PlaceholderPage title="Patient Follow-ups" description="Automated WhatsApp & email follow-ups — Phase 4." />} />
          <Route path="/reviews"    element={<PlaceholderPage title="Reviews" description="Patient reviews and testimonials — Phase 4." />} />
          <Route path="/analytics"  element={<PlaceholderPage title="Analytics" description="Charts and insights — Phase 5." />} />

          <Route path="/staff"     element={<PlaceholderPage title="Doctors & Staff" description="Team management — Phase 2." />} />
          <Route path="/inventory" element={<PlaceholderPage title="Inventory" description="Dental supplies inventory — Phase 5." />} />
          <Route path="/reports"   element={<PlaceholderPage title="Reports" description="PDF and CSV reports — Phase 5." />} />

          <Route path="/settings/clinic"        element={<PlaceholderPage title="Clinic Profile" />} />
          <Route path="/settings/subscription"  element={<SubscriptionPage />} />
          <Route path="/settings/integrations"  element={<PlaceholderPage title="Integrations" description="Razorpay, WhatsApp, Google Maps — Phase 4." />} />
          <Route path="/settings/account"       element={<PlaceholderPage title="Account Settings" />} />
        </Route>

        {/* Catch-all */}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </AuthProvider>
  )
}
