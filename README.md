<div align="center">

<img src="https://img.shields.io/badge/DentFlow-Dental%20SaaS-0d9488?style=for-the-badge" alt="DentFlow" />

# DentFlow

### Professional Dental Practice Management SaaS

**A complete operating system for independent dentists and dental clinics across India.**

[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Supabase](https://img.shields.io/badge/Supabase-Backend-3ECF8E?logo=supabase&logoColor=white)](https://supabase.com)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-CSS-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Vite](https://img.shields.io/badge/Vite-Build-646CFF?logo=vite&logoColor=white)](https://vitejs.dev)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

[Live Demo](#) · [Documentation](docs/) · [Report Bug](https://github.com/harshvp072/Dentist-SaaS/issues) · [Request Feature](https://github.com/harshvp072/Dentist-SaaS/issues)

</div>

---

## 🦷 What is DentFlow?

DentFlow is a **subscription-based, multi-tenant SaaS platform** built specifically for independent dentists and dental clinics in Faridabad, Haryana, and across India. It is optimised for the **solo starting dentist** — one doctor, no extra staff, needs to manage everything quickly between patients.

Each registered clinic gets its own **fully isolated workspace** with patient records, appointments, billing, prescriptions, and a customisable public website, all secured by database-level Row Level Security.

---

## ✨ What's Built

### 🏥 Patient Management
- **Quick Book** — book a patient + appointment together in one form (20 seconds)
- 3-step patient registration with duplicate phone detection
- Full patient profile: medical history, allergies, blood group, emergency contact
- 4-tab patient view: Overview, Appointments, Treatments, Invoices
- Patient list with live search by name or phone

### 📅 Appointment Management
- Day and week calendar views with colour-coded status
- Appointment detail page with one-click status transitions (Scheduled → Confirmed → Arrived → In Progress → Completed)
- Overlap prevention per doctor
- Quick links to invoice, prescription, and treatment from appointment

### 🦷 Clinical
- **Treatments** — catalogue with status tracking (Recommended → Completed)
- **Prescriptions** — multi-medicine digital prescriptions with **PDF print/save** via browser
- Treatment categories with estimated vs actual cost tracking

### 💰 Finance
- **Invoices** — multi-line item invoices with discount and auto-generated numbers
- **Treatment Packages** — bundle treatments at a discounted price (e.g. Cleaning + Polishing = ₹1,200)
  - Apply **multiple packages** to one invoice — items append, not replace
  - Removable package tags with savings display
- **Payments** — record against open invoices, auto-updates balance and status
- **Expenses** — categorised clinic expense tracking with monthly summary
- INR currency throughout, Indian date formatting

### 📈 Growth & Analytics
- **Analytics** — revenue trend, daily appointments, patient growth, treatment pie chart
  - 30-day / 90-day / 12-month range filter
- **Follow-ups** — schedule WhatsApp/email/SMS reminders with message templates
- **Reports** — Revenue, Patients, Appointments, Expenses with CSV export

### 🌐 Public Clinic Page
- Clinic website builder at `/settings → Clinic Website`
- Publish/unpublish toggle, tagline, about text, doctor bio, Google Maps embed
- SEO title and meta description
- One-click WhatsApp share button

### ⭐ Reviews
- Collect and approve patient testimonials
- Published reviews auto-appear on public clinic page
- Shareable link for patients + WhatsApp share

### 🔐 Security & Multi-Tenancy
- **Row Level Security** on all 19 database tables
- Complete **data isolation** — Clinic A can never read Clinic B's data
- Role-based sidebar: `clinic_owner/dentist` see full menu, `receptionist` sees limited menu
- **Audit trail** ready

---

## 👨‍⚕️ Two Separate Portals

### Clinic Dashboard (Dentist / Staff)
Full-featured management interface with sidebar navigation.

### Patient Portal (`/patient/*`)
A clean, mobile-first portal for patients to:
- Register at `yourapp.com/patient/register?clinic=your-clinic-slug`
- Book appointments (self-service)
- View their own appointment history
- View and track their own invoices
- Patients **cannot** access any clinical, financial, or staff data

---

## 🗂️ Navigation (Solo Dentist View)

```
OVERVIEW       Dashboard
CLINIC         Patients · Appointments · ⚡ Quick Book · Treatments · Prescriptions
FINANCE        Invoices · Payments · Expenses · Packages
GROWTH         Follow-ups · Analytics
REPORTS        Reports
SETTINGS       Clinic Profile · Subscription · Integrations · Account
```

---

## 🛠️ Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript 5, Vite |
| Styling | Tailwind CSS, shadcn/ui components |
| State Management | TanStack Query v5 |
| Forms | React Hook Form + Zod validation |
| Charts | Recharts |
| Backend | Supabase (PostgreSQL, Auth, Storage, Edge Functions) |
| Payments | Razorpay (Indian payment gateway) |
| Messaging | WhatsApp Business Cloud API (integration-ready) |
| PDF | Browser print API (no external library) |

---

## 💎 Subscription Plans

| Plan | Price | Doctors | Highlights |
|---|---|---|---|
| **Starter** | ₹999/month | 1 | Patient management, appointments, billing, clinic page |
| **Professional** | ₹1,499/month | 3 | + WhatsApp automation, prescriptions, inventory, analytics |
| **Premium** | ₹2,499/month | Unlimited | + Multi-branch, advanced reports, custom branding, API access |

> 14-day free trial on all plans — no credit card required.

---

## 🗄️ Database

**19 tables** with full RLS on every one:

`profiles` · `clinics` · `clinic_members` · `subscription_plans` · `subscriptions` · `patients` · `appointments` · `treatments` · `invoices` · `invoice_items` · `payments` · `prescriptions` · `prescription_items` · `expenses` · `inventory_items` · `follow_up_reminders` · `support_tickets` · `audit_logs` · `clinic_website_settings` · `treatment_packages`

---

## 🚀 Getting Started

### Prerequisites
- Node.js 18+
- A [Supabase](https://supabase.com) project (free tier works)

### 1. Clone
```bash
git clone https://github.com/harshvp072/Dentist-SaaS.git
cd Dentist-SaaS
```

### 2. Install
```bash
npm install
```

### 3. Configure environment
```bash
cp .env.example .env
```
Fill in:
```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
VITE_RAZORPAY_KEY_ID=rzp_test_xxxxxx
```

### 4. Run SQL migrations in order

Go to **Supabase → SQL Editor** and run each file:

| File | Purpose |
|---|---|
| `001_initial_schema.sql` | All 19 tables, indexes, triggers |
| `002_rls_policies.sql` | Row Level Security policies |
| `003_fix_rls_recursion.sql` | Fix clinic_members policy recursion |
| `004_fix_signup_trigger.sql` | Robust handle_new_user trigger |
| `007_grant_permissions.sql` | GRANT to authenticated/anon roles |
| `008_patient_portal.sql` | Patient role + user_id on patients |
| `009_fix_signup_trigger_role.sql` | Trigger respects role metadata |
| `010_treatment_packages.sql` | Treatment packages table |

### 5. Start
```bash
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) → **Create clinic** → start managing patients.

---

## 📁 Project Structure

```
src/
├── components/
│   ├── layout/          # Sidebar, TopBar, AppLayout, PatientLayout
│   └── ui/              # shadcn/ui components (Button, Card, Badge…)
├── contexts/
│   └── AuthContext.tsx  # Auth + clinic session + patient portal support
├── lib/
│   ├── supabase.ts       # Typed Supabase client
│   ├── utils.ts          # formatINR, formatDate, getInitials…
│   └── printPrescription.ts  # Browser print-to-PDF for prescriptions
├── pages/
│   ├── analytics/        # Revenue, appointments, patient growth charts
│   ├── appointments/     # Calendar, Book, Quick Book, Detail
│   ├── auth/             # Login, Register
│   ├── dashboard/        # KPI cards + charts + today's schedule
│   ├── expenses/         # Expense ledger
│   ├── followups/        # Reminder scheduling
│   ├── inventory/        # Stock management
│   ├── invoices/         # List, Create (with packages), Detail
│   ├── onboarding/       # First-time clinic setup
│   ├── packages/         # Treatment packages / offers
│   ├── patient-portal/   # Login, Register, Appointments, Book, Invoices
│   ├── patients/         # List, Add (3-step), Profile (4-tab)
│   ├── payments/         # Payment recording
│   ├── prescriptions/    # Prescriptions + PDF print
│   ├── reports/          # CSV export reports
│   ├── reviews/          # Collect + approve patient reviews
│   ├── settings/         # Clinic, Account, Subscription, Integrations
│   ├── staff/            # Staff management
│   ├── treatments/       # Treatment catalogue
│   └── website/          # Public clinic page builder
├── types/
│   └── database.ts       # Full Supabase type definitions
└── App.tsx               # Routes + role-based guards
supabase/
└── migrations/           # 10 SQL migration files
docs/
├── WORKFLOW.md           # Application workflow guide
├── DATABASE_AND_API.md   # Schema + API reference
└── FEATURES.md           # Feature inventory
```

---

## 🔐 Security Architecture

```
Frontend (React)
     │  Supabase Anon Key + JWT
     ▼
Supabase API
     │
     ├─ RLS: auth.uid() → clinic_members → clinic_id
     │   Every row automatically scoped to the user's clinic
     │
     ├─ Patient portal: auth.uid() → patients.user_id
     │   Patients only see their own rows
     │
     ├─ Edge Functions (server-side only)
     │   • Razorpay webhook verification
     │   • WhatsApp API calls (token never in frontend)
     │
     └─ Storage
         • Private buckets for patient documents
         • Signed URLs (1-hour expiry)
```

> ⚠️ **Never** commit `.env` to version control. Only `.env.example` is tracked.

---

## 📋 Changelog

| Commit | What was added |
|---|---|
| `1d23068` | Multiple packages on one invoice — append mode, removable tags |
| `c68a061` | Treatment Packages / Offers page with bundle pricing |
| `c0e12fd` | Quick Book page + simplified solo-dentist navigation |
| `3e65a29` | Reviews page, Subscription upgrade flow, Prescription PDF |
| `8c5dd10` | Patient portal + role-based routing (staff vs patient) |
| `19bb976` | Inventory, Follow-ups, Reports, Integrations, Clinic Website |
| `73bf190` | Analytics (5 charts), Appointment Detail, Invoice Detail, Account Settings |
| `e523415` | Treatments, Prescriptions, Expenses, Payments, Staff management |
| `9df2632` | Clinic Settings page |
| `00d320f` | Patient Profile, Book Appointment, Invoices, Onboarding |
| `6dd8f77` | Add Patient — 3-step form with duplicate detection |
| `c993ca4` | Initial scaffold — Auth, DB schema, RLS, design system |

---

## 📄 Documentation

| Document | Description |
|---|---|
| [WORKFLOW.md](docs/WORKFLOW.md) | End-to-end application workflow and user journeys |
| [DATABASE_AND_API.md](docs/DATABASE_AND_API.md) | Full schema reference, API patterns, Edge Functions |
| [FEATURES.md](docs/FEATURES.md) | Complete feature list with implementation status |

---

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/my-feature`)
3. Commit your changes (`git commit -m 'feat: add my feature'`)
4. Push to the branch (`git push origin feature/my-feature`)
5. Open a Pull Request

---

## 📋 Environment Variables

| Variable | Required | Description |
|---|---|---|
| `VITE_SUPABASE_URL` | ✅ | Your Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | ✅ | Supabase anon/public key |
| `VITE_RAZORPAY_KEY_ID` | Optional | Razorpay public key (for subscription payments) |
| `VITE_APP_URL` | Optional | App URL (used in share links) |

---

## 📜 License

This project is licensed under the [MIT License](LICENSE).

---

<div align="center">

**Built for dentists who want to focus on patients, not paperwork.**

Made with ❤️ for independent dental practices across India

[⬆ Back to top](#dentflow)

</div>
