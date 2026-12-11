# DentFlow — Feature Reference

Complete feature inventory across all five development phases.

---

## Phase 1 — Foundation ✅ (Built)

### Authentication & Security
- [x] Email / password registration
- [x] Email verification flow
- [x] Login / logout
- [x] Forgot password (Supabase reset email)
- [x] JWT-based session management with auto-refresh
- [x] Role-based access: `super_admin`, `clinic_owner`, `dentist`, `receptionist`, `staff`
- [x] Supabase Row Level Security on all 17 tables
- [x] Multi-tenant data isolation via `clinic_id`
- [x] Audit log table (append-only)

### Clinic Onboarding
- [x] 2-step registration wizard (personal → clinic details)
- [x] Auto-create clinic workspace on signup
- [x] 14-day free trial activation
- [x] Clinic slug generation for public URL

### Design System
- [x] Tailwind CSS with DentFlow brand tokens (teal + navy)
- [x] shadcn/ui component library
- [x] Collapsible sidebar navigation
- [x] Responsive layout (desktop / tablet / mobile)
- [x] Loading skeletons
- [x] Empty states
- [x] Toast notifications architecture
- [x] Fade-in page animations

### Infrastructure
- [x] Vite + React 18 + TypeScript
- [x] TanStack Query for server state
- [x] React Hook Form + Zod validation
- [x] Supabase client with typed database schema
- [x] Environment variable management
- [x] SQL migration files (001 schema, 002 RLS)

---

## Phase 2 — Core Clinic Management 🔄 (In Progress)

### Dashboard
- [x] KPI cards: Total patients, Today's appointments, New this month, Monthly revenue, Outstanding invoices
- [x] Revenue area chart (7-day)
- [x] Daily patient bar chart (7-day)
- [x] Today's appointment schedule
- [x] Quick action buttons (Add Patient, Book Appointment, Create Invoice, Prescription)
- [ ] Real-time appointment status updates

### Patient Management
- [x] Patient list with search (name + phone)
- [x] Filter by date, gender
- [x] Patient number auto-generation
- [ ] Add new patient form
- [ ] Full patient profile view
- [ ] Appointment history tab
- [ ] Treatment history tab
- [ ] Invoice/payment history
- [ ] Prescription history
- [ ] Uploaded documents (X-rays, photos)
- [ ] Duplicate patient detection (by phone)
- [ ] Patient timeline view
- [ ] Export patient records (CSV/PDF)

### Appointment Management
- [x] Day view calendar
- [x] Week view calendar
- [x] Appointment status colour coding
- [x] Navigate between days/weeks
- [ ] Book new appointment form
- [ ] Appointment overlap prevention
- [ ] Reschedule appointment
- [ ] Cancel with reason
- [ ] Mark arrived / in-progress / completed / no-show
- [ ] Doctor availability configuration
- [ ] Clinic working hours configuration

### Doctor & Staff Management
- [ ] Add doctor profile
- [ ] Add receptionist / staff
- [ ] Assign roles and permissions
- [ ] Doctor availability schedule
- [ ] Doctor-specific appointment view
- [ ] Multiple doctors per clinic

### Treatment Management
- [ ] Treatment catalogue (custom + defaults)
- [ ] Treatment categories (Cleaning, RCT, Filling, Extraction, Implants, Braces, Whitening, Crowns, Dentures, Gum Treatment)
- [ ] Interactive dental chart (odontogram — 32 teeth)
- [ ] Record tooth condition and treatment per tooth
- [ ] Treatment plan creation
- [ ] Treatment progress tracking
- [ ] Unconverted treatment tracker
- [ ] Patient treatment timeline

---

## Phase 3 — Financial Management 📋 (Planned)

### Invoicing
- [ ] Create invoice with multiple line items
- [ ] Auto-generate invoice number (INV-YYYY-NNNN)
- [ ] Add discount (flat or percentage)
- [ ] Add GST / tax
- [ ] Invoice status tracking (draft → sent → paid)
- [ ] PDF invoice generation with clinic branding
- [ ] Email invoice to patient
- [ ] Invoice list with filters

### Payments
- [ ] Record payment against invoice
- [ ] Payment methods: Cash, UPI, Card, Bank Transfer, Other
- [ ] Partial payment support
- [ ] Payment receipt generation (PDF)
- [ ] Outstanding balance tracking
- [ ] Payment history per patient

### Expenses
- [ ] Add expense with category
- [ ] Expense categories: Supplies, Rent, Utilities, Salaries, Equipment, Marketing, Other
- [ ] Upload receipt photo
- [ ] Expense report by date range

### Financial Dashboard
- [ ] Daily collection summary
- [ ] Weekly/monthly revenue
- [ ] Outstanding payments total
- [ ] Net income (revenue - expenses)
- [ ] Revenue by payment method chart
- [ ] Top treatments by revenue

### Prescriptions
- [ ] Create digital prescription
- [ ] Add multiple medicines with dosage/frequency/duration
- [ ] Prescription template (clinic header + doctor details)
- [ ] Generate downloadable PDF
- [ ] Prescription history per patient
- [ ] Only authorized dentists can create/approve

---

## Phase 4 — Business Growth 📈 (Planned)

### Public Clinic Website
- [ ] No-code page editor
- [ ] Clinic branding (logo, colours, tagline)
- [ ] Doctor profile section (photo, bio, qualifications)
- [ ] Services list with descriptions
- [ ] Working hours display
- [ ] Google Maps embed
- [ ] Patient testimonials section
- [ ] Photo gallery
- [ ] Online appointment booking form
- [ ] WhatsApp contact button
- [ ] Mobile-optimised layout
- [ ] SEO meta tags per clinic
- [ ] Public URL: `dentflow.in/clinic/{slug}`
- [ ] Share via WhatsApp / social media

### Patient Retention & Automation
- [ ] Appointment reminder (WhatsApp + email, 24h + 1h before)
- [ ] Missed appointment follow-up
- [ ] Post-treatment follow-up (3 days / 7 days)
- [ ] Dental cleaning reminder (every 6 months)
- [ ] Routine check-up reminder (annual)
- [ ] Birthday greeting message
- [ ] Pending treatment nudge
- [ ] Google review request (post-visit)
- [ ] Configurable message templates
- [ ] Message delivery status (Pending / Sent / Delivered / Failed)
- [ ] WhatsApp opt-in tracking

### WhatsApp Integration
- [ ] WhatsApp Business Cloud API (server-side Edge Function)
- [ ] Template message management
- [ ] Message log per patient
- [ ] Delivery receipt webhooks
- [ ] Opt-out handling

### Reviews
- [ ] Patient review collection
- [ ] Star rating + text
- [ ] Admin approval before publishing
- [ ] Display on public clinic page

---

## Phase 5 — Advanced Features 🚀 (Planned)

### Inventory Management
- [ ] Add/edit inventory items
- [ ] Category management
- [ ] Stock quantity tracking
- [ ] Low-stock alerts (badge + dashboard notification)
- [ ] Minimum stock level per item
- [ ] Expiry date tracking
- [ ] Supplier information
- [ ] Stock adjustment history
- [ ] Purchase history

### Analytics & Reports
- [ ] Monthly revenue report (chart + PDF)
- [ ] Daily collection report
- [ ] Patient growth (new vs returning)
- [ ] Treatment popularity chart
- [ ] Doctor performance report
- [ ] Appointment cancellation/no-show rate
- [ ] Outstanding payments ageing report
- [ ] Pending treatment value report
- [ ] Date range filter on all reports
- [ ] Export: PDF and CSV

### Multi-Branch Support (Premium)
- [ ] Add clinic branches
- [ ] Branch-level staff and doctor assignment
- [ ] Consolidated owner dashboard
- [ ] Per-branch revenue tracking
- [ ] Cross-branch patient records

### Subscription System
- [x] Plan definitions (Starter ₹999, Professional ₹1499, Premium ₹2499)
- [x] Pricing page with monthly/yearly toggle
- [ ] Razorpay Checkout integration
- [ ] Subscription webhook verification (Edge Function)
- [ ] Billing history page
- [ ] Subscription status enforcement (read-only on expiry)
- [ ] Subscription upgrade/downgrade
- [ ] Payment failure handling

### Super Admin Panel
- [ ] Platform metrics dashboard (MRR, ARR, total clinics, churn)
- [ ] Clinic management (activate/suspend)
- [ ] Subscription management
- [ ] Plan configuration
- [ ] Trial period adjustment
- [ ] Support ticket management
- [ ] Platform announcements
- [ ] Audit log viewer

### Support System
- [ ] Submit support ticket
- [ ] Ticket categories (Billing, Technical, Feature Request, Other)
- [ ] Priority levels
- [ ] Admin response interface
- [ ] Email notification on status change
- [ ] File attachment support

---

## Security Features (All Phases)

| Feature | Status |
|---|---|
| RLS on all 17 database tables | ✅ |
| Multi-tenant isolation via `clinic_id` | ✅ |
| No service role key in frontend | ✅ |
| No Razorpay secret in frontend | ✅ |
| No WhatsApp token in frontend | ✅ |
| Input validation (Zod + server-side) | ✅ |
| File type/size restrictions on uploads | Planned |
| Signed URLs for private documents | Planned |
| Audit logs for sensitive operations | Schema ready |
| DPDP Act alignment (data minimisation) | Architecture compliant |

---

## Subscription Plan Features Matrix

| Feature | Starter ₹999/mo | Professional ₹1,499/mo | Premium ₹2,499/mo |
|---|:---:|:---:|:---:|
| Patient management | ✅ | ✅ | ✅ |
| Appointment calendar | ✅ | ✅ | ✅ |
| Basic billing | ✅ | ✅ | ✅ |
| Public clinic page | ✅ | ✅ | ✅ |
| Doctors | 1 | 3 | Unlimited |
| Staff accounts | 1 | 5 | Unlimited |
| Digital prescriptions | — | ✅ | ✅ |
| Treatment management | — | ✅ | ✅ |
| WhatsApp reminders | — | ✅ | ✅ |
| Inventory management | — | ✅ | ✅ |
| Advanced analytics | — | ✅ | ✅ |
| PDF reports + exports | — | ✅ | ✅ |
| Multi-branch | — | — | ✅ |
| Advanced automation | — | — | ✅ |
| Priority support | — | — | ✅ |
| API access | — | — | ✅ |
