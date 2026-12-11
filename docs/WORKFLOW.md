# DentFlow — Application Workflow Guide

## Overview

DentFlow is a multi-tenant SaaS platform where multiple independent dental clinics operate in complete isolation within the same application.

---

## 1. User Registration & Onboarding

```
Visitor lands on dentflow.in
         │
         ▼
Clicks "Create Clinic" → /register
         │
         ├─ Step 1: Personal Details
         │   • Full Name
         │   • Email (becomes Supabase Auth identity)
         │   • Phone
         │   • Password
         │
         ├─ Step 2: Clinic Details
         │   • Clinic Name
         │   • City, State, PIN Code
         │
         ▼
Supabase Auth creates auth.users record
         │
         ▼
Database trigger (handle_new_user) creates profiles row
         │
         ▼
Email verification link sent
         │
         ▼
User verifies email → redirected to login
         │
         ▼
Post-login onboarding hook creates:
  • clinics row (tenant root)
  • clinic_members row (role: clinic_owner)
  • subscriptions row (status: trial, 14-day)
  • clinic_website_settings row (is_published: false)
         │
         ▼
Redirected to /dashboard
```

---

## 2. Authentication Flow

```
/login
  │
  ├─ signInWithPassword (Supabase Auth)
  │
  ├─ Success → load profile + clinic_member → /dashboard
  │
  └─ Failure → show error message

/forgot-password
  │
  └─ Supabase resetPasswordForEmail → email link → /reset-password
```

### Session Persistence
- Supabase JWT stored in localStorage (auto-refresh enabled).
- Every authenticated API call includes `Authorization: Bearer <jwt>`.
- RLS policies use `auth.uid()` to scope all data to the authenticated user's clinic.

---

## 3. Multi-Tenant Data Isolation

```
Every database table with patient/clinical data contains a clinic_id column.

Request lifecycle:
  Frontend → Supabase Client (anon key + JWT)
                   │
                   ▼
            RLS Policy checks:
            clinic_id IN (SELECT clinic_id FROM clinic_members WHERE user_id = auth.uid())
                   │
              ✓ Allowed     ✗ Denied → empty result / error
                   │
                   ▼
             Data returned
```

**Clinic A can never read Clinic B's data** — enforced at database level, not just frontend.

---

## 4. Patient Management Workflow

```
Add Patient (/patients/new)
  │
  ├─ Duplicate check: query patients WHERE clinic_id = X AND phone = Y
  │   └─ Duplicate found → warn user, show existing record
  │
  ├─ Form submission → INSERT into patients
  │
  └─ Patient profile created with auto-generated patient_number (P-0001, P-0002…)

Patient Record view (/patients/:id)
  │
  ├─ Appointment history
  ├─ Treatment timeline
  ├─ Invoices & payments
  ├─ Prescriptions
  ├─ Uploaded X-rays / photos
  └─ Follow-up reminders
```

---

## 5. Appointment Workflow

```
Book Appointment (/appointments/new)
  │
  ├─ Select patient (search)
  ├─ Select doctor
  ├─ Pick date & time
  ├─ Set duration & treatment type
  │
  ├─ Overlap check:
  │   SELECT * FROM appointments
  │   WHERE doctor_id = X AND appointment_date = D
  │     AND status NOT IN ('cancelled','no_show')
  │     AND (start_time, end_time) OVERLAPS (new_start, new_end)
  │   → If overlap found: reject with conflict message
  │
  └─ INSERT appointment (status: 'scheduled')

Appointment Status Transitions:
  scheduled → confirmed → arrived → in_progress → completed
           ↘ cancelled
           ↘ no_show
```

### WhatsApp Reminder Flow (Phase 4)
```
Appointment created
  │
  └─ Supabase Edge Function scheduled (pg_cron or external cron)
        │
        ├─ 24h before: send reminder via WhatsApp Business Cloud API
        └─ 1h before:  send final reminder
```

---

## 6. Billing Workflow

```
Create Invoice (/invoices/new)
  │
  ├─ Select patient
  ├─ Add treatment line items
  ├─ Apply discount (₹ or %)
  ├─ Apply GST if applicable
  │
  ├─ Generate invoice_number: INV-{YYYY}-{NNNN}
  │
  └─ INSERT invoice + invoice_items (status: 'draft')

Record Payment
  │
  ├─ Select payment method (Cash / UPI / Card / Bank Transfer)
  ├─ Enter amount
  │
  ├─ INSERT payment record
  ├─ UPDATE invoice.paid_amount += payment.amount
  ├─ UPDATE invoice.balance_amount
  └─ UPDATE invoice.status:
       paid_amount >= total_amount → 'paid'
       paid_amount > 0            → 'partial'

PDF Invoice Generation
  │
  └─ Supabase Edge Function generates PDF with clinic branding
       → Stored in Supabase Storage (private bucket)
       → Signed URL returned to frontend
```

---

## 7. Prescription Workflow

```
New Prescription (/prescriptions/new)
  │
  ├─ Linked to patient + appointment
  ├─ Doctor selects diagnosis
  ├─ Adds medicines:
  │   • Name, Dosage, Frequency, Duration, Instructions
  │
  ├─ INSERT prescription + prescription_items
  │
  └─ PDF generated with:
       • Clinic header (name, address, phone, reg. number)
       • Doctor details + signature area
       • Patient details
       • Medicine table
       • Date
```

---

## 8. Clinic Website Builder (Phase 4)

```
Settings → Clinic Website (/website)
  │
  ├─ Edit page sections:
  │   • Hero (name, tagline, logo)
  │   • About (doctor bio, qualifications, photo)
  │   • Services list
  │   • Working hours
  │   • Location (Google Maps embed)
  │   • Testimonials
  │   • Gallery
  │
  ├─ Preview → Publish toggle (is_published = true)
  │
  └─ Public URL: dentflow.in/clinic/{clinic-slug}
       • SEO meta tags per clinic
       • Online appointment booking form
       • WhatsApp contact button
```

---

## 9. Subscription & Payment Flow

```
Free Trial (14 days)
  │
  ├─ Day 10: "Trial ending soon" banner
  ├─ Day 14: Downgrade to read-only mode
  │
  └─ Upgrade flow:
       Select plan → Razorpay Checkout opens
              │
              ├─ Payment success callback (frontend)
              │
              ├─ Razorpay Webhook → Supabase Edge Function
              │   (verify signature, update subscriptions table)
              │
              └─ Clinic access restored

Subscription States:
  trial → active (payment verified)
  active → past_due (payment failed)
  past_due → cancelled (after grace period)
  cancelled → expired
  expired → renew (new Razorpay order)
```

---

## 10. Super Admin Workflow

```
Platform admin logs in with super_admin role
         │
         ▼
Admin dashboard (/admin)
  │
  ├─ View all clinics (aggregate stats only)
  ├─ Activate / suspend clinic
  ├─ Manage subscription plans
  ├─ Configure trial periods
  ├─ View MRR / ARR
  └─ Audit logs

NOTE: Admin cannot see individual patient records
(RLS doesn't grant super_admin blanket access to clinical data)
```

---

## 11. Security Architecture

| Layer | Mechanism |
|---|---|
| Authentication | Supabase Auth (JWT) |
| Authorization | Supabase RLS policies |
| Tenant isolation | `clinic_id` on every table |
| Payment verification | Server-side Razorpay webhook (Edge Function) |
| WhatsApp tokens | Supabase Edge Function secrets (never in frontend) |
| File access | Supabase Storage private buckets + signed URLs |
| Audit trail | `audit_logs` table (append-only) |

---

## 12. Technology Decision Notes

- **No mock data in production** — all stats come from live Supabase queries.
- **No sensitive keys in frontend** — Razorpay secret, WhatsApp token, service role key are only in Edge Function environment.
- **Soft deletes** — `is_active = false` instead of hard DELETE for patients, inventory, etc.
- **INR currency** — `Intl.NumberFormat('en-IN', { currency: 'INR' })` throughout.
- **Indian date format** — `dd/MM/yyyy` displayed, ISO 8601 stored.
