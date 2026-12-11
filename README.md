<div align="center">

<img src="https://img.shields.io/badge/DentFlow-Dental%20SaaS-0d9488?style=for-the-badge&logo=data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyNCIgaGVpZ2h0PSIyNCIgdmlld0JveD0iMCAwIDI0IDI0IiBmaWxsPSJ3aGl0ZSI+PHBhdGggZD0iTTEyIDJjLTIuNzkgMC01IDIuMjQtNSA1IDAgMi42NiAxLjk2IDQuODMgNC41IDUuMzFWMjBoMXYtNy42OUMxNS4wNCA2LjgzIDE3IDQuNjYgMTcgMmMwLTIuNzYtMi4yNC01LTUtNXoiLz48L3N2Zz4=" alt="DentFlow" />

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

DentFlow is a **subscription-based, multi-tenant SaaS platform** built specifically for dental clinics in Faridabad, Haryana, and across India. It goes beyond basic appointment booking — it's a complete clinic operating system.

Each registered clinic gets its own **fully isolated workspace** with patient records, appointments, billing, prescriptions, and a customisable public website, all secured by database-level Row Level Security.

---

## ✨ Key Features

### 🏥 Clinic Management
- **Patient Management** — Complete patient profiles with medical history, allergies, dental records, and document uploads
- **Appointment Calendar** — Interactive day/week/month view with overlap prevention
- **Treatment Module** — Dental chart (odontogram), treatment catalogue, and progress tracking
- **Digital Prescriptions** — Generate PDF prescriptions with clinic branding

### 💰 Financial Management
- **Invoicing** — Multi-item invoices with discounts, GST, and partial payments
- **Payment Tracking** — Cash, UPI, card, and bank transfer support
- **Expense Management** — Categorised clinic expense recording
- **Financial Dashboard** — Daily/monthly revenue, outstanding balances, net income

### 📈 Business Growth
- **Public Clinic Page** — `dentflow.in/clinic/your-clinic` — no-code website builder
- **WhatsApp Automation** — Appointment reminders, follow-ups, birthday greetings
- **Patient Retention** — Automated recall for cleaning, check-ups, and pending treatments
- **Analytics** — Charts and reports for treatment popularity, doctor performance, and revenue

### 🔒 Security & Multi-Tenancy
- **Row Level Security** on all 17 database tables
- Complete **data isolation** — Clinic A can never read Clinic B's data
- **Role-based access** — Owner, Dentist, Receptionist, Staff
- **Audit logs** for all sensitive operations
- **DPDP Act** compliant architecture

---

## 🛠️ Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript, Vite |
| Styling | Tailwind CSS, shadcn/ui |
| State Management | TanStack Query |
| Forms | React Hook Form + Zod |
| Charts | Recharts |
| Backend | Supabase (PostgreSQL, Auth, Storage, Edge Functions) |
| Payments | Razorpay (Indian payment gateway) |
| Messaging | WhatsApp Business Cloud API |
| Maps | Google Maps Embed API |
| PDF | Supabase Edge Functions + PDF generation |

---

## 💎 Subscription Plans

| Plan | Price | Doctors | Highlights |
|---|---|---|---|
| **Starter** | ₹999/month | 1 | Patient management, appointments, billing, clinic page |
| **Professional** | ₹1,499/month | 3 | + WhatsApp automation, prescriptions, inventory, analytics |
| **Premium** | ₹2,499/month | Unlimited | + Multi-branch, advanced reports, custom branding, API access |

> 14-day free trial on all plans — no credit card required.

---

## 🚀 Getting Started

### Prerequisites

- Node.js 18+
- A [Supabase](https://supabase.com) project (free tier works)
- npm or pnpm

### 1. Clone the repository

```bash
git clone https://github.com/harshvp072/Dentist-SaaS.git
cd Dentist-SaaS
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

```bash
cp .env.example .env
```

Open `.env` and fill in:

```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
VITE_RAZORPAY_KEY_ID=rzp_test_xxxxxx
```

### 4. Set up the database

In your Supabase project → SQL Editor, run these in order:

```
supabase/migrations/001_initial_schema.sql
supabase/migrations/002_rls_policies.sql
```

### 5. Start the development server

```bash
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) and register your first clinic.

---

## 📁 Project Structure

```
dentist/
├── src/
│   ├── components/
│   │   ├── layout/          # Sidebar, TopBar, AppLayout
│   │   └── ui/              # shadcn/ui components
│   ├── contexts/
│   │   └── AuthContext.tsx  # Auth + clinic session
│   ├── lib/
│   │   ├── supabase.ts      # Supabase client
│   │   └── utils.ts         # formatINR, formatDate, cn()
│   ├── pages/
│   │   ├── auth/            # Login, Register
│   │   ├── dashboard/       # Main dashboard
│   │   ├── patients/        # Patient management
│   │   ├── appointments/    # Appointment calendar
│   │   └── settings/        # Subscription, clinic profile
│   ├── types/
│   │   └── database.ts      # Full Supabase type definitions
│   └── App.tsx              # Route definitions
├── supabase/
│   └── migrations/
│       ├── 001_initial_schema.sql
│       └── 002_rls_policies.sql
├── docs/
│   ├── WORKFLOW.md          # Application workflow guide
│   ├── DATABASE_AND_API.md  # Schema + API reference
│   └── FEATURES.md          # Complete feature inventory
├── .env.example
└── README.md
```

---

## 🗺️ Development Roadmap

| Phase | Status | Contents |
|---|---|---|
| Phase 1 — Foundation | ✅ Done | Auth, DB schema, RLS, design system, layout |
| Phase 2 — Core Clinic | 🔄 Active | Patient forms, appointment booking, doctor/staff management, treatment module |
| Phase 3 — Finance | 📋 Planned | Invoices, payments, expenses, PDF generation, prescriptions |
| Phase 4 — Growth | 📋 Planned | Public clinic page, WhatsApp automation, follow-ups, reviews |
| Phase 5 — Advanced | 📋 Planned | Inventory, analytics, multi-branch, Razorpay subscriptions, admin panel |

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
     ├─ Edge Functions (server-side only)
     │   • Razorpay webhook verification
     │   • WhatsApp API calls
     │   • PDF generation
     │   • Service role operations
     │
     └─ Storage
         • Private buckets for patient documents
         • Signed URLs (1-hour expiry)
         • Public buckets only for clinic logos/gallery
```

Sensitive credentials (Razorpay secret, WhatsApp access token, Supabase service role key) are **never** present in frontend code.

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
2. Create a feature branch (`git checkout -b feature/appointment-booking`)
3. Commit your changes (`git commit -m 'feat: add appointment booking form'`)
4. Push to the branch (`git push origin feature/appointment-booking`)
5. Open a Pull Request

---

## 📋 Environment Variables Reference

| Variable | Required | Description |
|---|---|---|
| `VITE_SUPABASE_URL` | ✅ | Your Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | ✅ | Supabase anon/public key |
| `VITE_RAZORPAY_KEY_ID` | Optional | Razorpay public key (payments) |
| `VITE_APP_URL` | Optional | App URL for email links |

> ⚠️ Never commit `.env` to version control. Only `.env.example` is tracked.

---

## 📜 License

This project is licensed under the [MIT License](LICENSE).

---

<div align="center">

**Built for dentists who want to focus on patients, not paperwork.**

Made with ❤️ for independent dental practices across India

[⬆ Back to top](#dentflow)

</div>
