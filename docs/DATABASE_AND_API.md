# DentFlow — Database Schema & API Reference

## Database: Supabase PostgreSQL

All tables use UUID primary keys and `created_at` / `updated_at` timestamps.
Row Level Security (RLS) is enabled on every table.

---

## Tables

### `profiles`
Extends `auth.users`. Created automatically by trigger on signup.

| Column | Type | Description |
|---|---|---|
| id | uuid PK | Matches `auth.users.id` |
| full_name | text | User's display name |
| phone | text | Contact number |
| avatar_url | text | Profile photo URL |
| role | text | `super_admin`, `clinic_owner`, `dentist`, `receptionist`, `staff` |
| created_at | timestamptz | |
| updated_at | timestamptz | |

---

### `clinics`
Root tenant entity. Each clinic is a separate workspace.

| Column | Type | Description |
|---|---|---|
| id | uuid PK | Tenant ID |
| owner_id | uuid FK→profiles | Clinic owner |
| name | text | Clinic display name |
| slug | text UNIQUE | URL slug (e.g. `sharma-dental`) |
| logo_url | text | Logo image |
| address | text | Street address |
| city | text | City (default: Faridabad) |
| state | text | State (default: Haryana) |
| pincode | text | 6-digit postal code |
| phone | text | Clinic contact |
| email | text | Clinic email |
| gstin | text | GST number |
| registration_number | text | Dental council reg. |
| working_hours | jsonb | `{"mon": {"open": "09:00", "close": "18:00"}, ...}` |
| is_active | boolean | Account status |

---

### `clinic_members`
Maps users to clinics with roles. A user can belong to multiple clinics.

| Column | Type | Description |
|---|---|---|
| id | uuid PK | |
| clinic_id | uuid FK→clinics | |
| user_id | uuid FK→profiles | |
| role | text | `clinic_owner`, `dentist`, `receptionist`, `staff` |
| is_active | boolean | |

---

### `subscription_plans`
Platform-defined plans. Seeded with Starter / Professional / Premium.

| Column | Type | Description |
|---|---|---|
| id | uuid PK | |
| name | text | Display name |
| slug | text | `starter`, `professional`, `premium` |
| monthly_price | numeric | INR per month |
| yearly_price | numeric | INR per year |
| max_doctors | int | null = unlimited |
| max_patients | int | null = unlimited |
| features | jsonb | Feature list array |

---

### `subscriptions`
One active subscription per clinic.

| Column | Type | Description |
|---|---|---|
| id | uuid PK | |
| clinic_id | uuid FK | |
| plan_id | uuid FK→subscription_plans | |
| status | text | `trial`, `active`, `past_due`, `cancelled`, `expired` |
| trial_ends_at | timestamptz | |
| current_period_start | timestamptz | |
| current_period_end | timestamptz | |
| razorpay_subscription_id | text | Razorpay subscription reference |

---

### `patients`
Core patient records. Strictly scoped to clinic.

| Column | Type | Description |
|---|---|---|
| id | uuid PK | |
| clinic_id | uuid FK | Tenant scope |
| patient_number | text | Auto: `P-0001` |
| full_name | text | |
| date_of_birth | date | |
| gender | text | `male`, `female`, `other` |
| phone | text | Primary contact (duplicate detection) |
| email | text | |
| address | text | |
| city | text | |
| emergency_contact_name | text | |
| emergency_contact_phone | text | |
| blood_group | text | |
| allergies | text | |
| medical_history | text | |
| current_medications | text | |
| notes | text | Clinical notes |
| is_active | boolean | Soft delete |

---

### `appointments`

| Column | Type | Description |
|---|---|---|
| id | uuid PK | |
| clinic_id | uuid FK | |
| patient_id | uuid FK→patients | |
| doctor_id | uuid FK→profiles | Assigned doctor |
| appointment_date | date | |
| start_time | time | |
| end_time | time | |
| duration_minutes | int | Default: 30 |
| treatment_type | text | |
| status | text | `scheduled`, `confirmed`, `arrived`, `in_progress`, `completed`, `cancelled`, `no_show` |
| notes | text | |
| created_by | uuid FK→profiles | |

---

### `treatments`

| Column | Type | Description |
|---|---|---|
| id | uuid PK | |
| clinic_id | uuid FK | |
| patient_id | uuid FK | |
| appointment_id | uuid FK | Optional link |
| doctor_id | uuid FK | |
| treatment_name | text | e.g. "Root Canal" |
| category | text | e.g. "Endodontics" |
| tooth_number | text | FDI notation, e.g. "26" |
| status | text | `recommended`, `planned`, `in_progress`, `completed`, `cancelled` |
| estimated_cost | numeric | INR |
| actual_cost | numeric | INR |
| notes | text | |
| treatment_date | date | |

---

### `invoices`

| Column | Type | Description |
|---|---|---|
| id | uuid PK | |
| clinic_id | uuid FK | |
| patient_id | uuid FK | |
| invoice_number | text UNIQUE/clinic | `INV-2024-0001` |
| invoice_date | date | |
| due_date | date | |
| subtotal | numeric | Before discount/tax |
| discount_amount | numeric | |
| tax_amount | numeric | GST |
| total_amount | numeric | Final amount |
| paid_amount | numeric | Running total |
| balance_amount | numeric | total - paid |
| status | text | `draft`, `sent`, `paid`, `partial`, `overdue`, `cancelled` |

---

### `invoice_items`

| Column | Type | Description |
|---|---|---|
| id | uuid PK | |
| invoice_id | uuid FK | |
| clinic_id | uuid FK | |
| description | text | Treatment / service name |
| quantity | int | |
| unit_price | numeric | INR |
| total_price | numeric | qty × unit_price |

---

### `payments`

| Column | Type | Description |
|---|---|---|
| id | uuid PK | |
| clinic_id | uuid FK | |
| invoice_id | uuid FK | |
| patient_id | uuid FK | |
| amount | numeric | INR |
| payment_method | text | `cash`, `upi`, `card`, `bank_transfer`, `other` |
| payment_date | date | |
| reference_number | text | UPI ref / card last 4 |

---

### `prescriptions`

| Column | Type | Description |
|---|---|---|
| id | uuid PK | |
| clinic_id | uuid FK | |
| patient_id | uuid FK | |
| doctor_id | uuid FK | |
| appointment_id | uuid FK | |
| prescription_date | date | |
| diagnosis | text | |
| notes | text | |

---

### `prescription_items`

| Column | Type | Description |
|---|---|---|
| id | uuid PK | |
| prescription_id | uuid FK | |
| clinic_id | uuid FK | |
| medicine_name | text | |
| dosage | text | e.g. "500mg" |
| frequency | text | e.g. "Twice daily" |
| duration | text | e.g. "5 days" |
| instructions | text | e.g. "Take after food" |

---

### `expenses`

| Column | Type | Description |
|---|---|---|
| id | uuid PK | |
| clinic_id | uuid FK | |
| category | text | e.g. "Supplies", "Utilities" |
| description | text | |
| amount | numeric | INR |
| payment_method | text | |
| expense_date | date | |
| receipt_url | text | Storage URL |

---

### `inventory_items`

| Column | Type | Description |
|---|---|---|
| id | uuid PK | |
| clinic_id | uuid FK | |
| name | text | Product name |
| category | text | e.g. "Consumables", "Equipment" |
| quantity | numeric | Current stock |
| unit | text | e.g. "pcs", "boxes" |
| purchase_price | numeric | INR |
| selling_price | numeric | INR |
| supplier | text | Vendor name |
| minimum_stock | numeric | Low-stock alert threshold |
| expiry_date | date | |

---

### `follow_up_reminders`

| Column | Type | Description |
|---|---|---|
| id | uuid PK | |
| clinic_id | uuid FK | |
| patient_id | uuid FK | |
| reminder_type | text | `appointment`, `treatment`, `cleaning`, `checkup`, `birthday`, `custom` |
| message | text | Message body |
| scheduled_at | timestamptz | When to send |
| status | text | `pending`, `sent`, `delivered`, `failed` |
| channel | text | `whatsapp`, `email`, `sms` |

---

### `support_tickets`

| Column | Type | Description |
|---|---|---|
| id | uuid PK | |
| clinic_id | uuid FK | |
| created_by | uuid FK | |
| subject | text | |
| category | text | e.g. "Billing", "Technical" |
| priority | text | `low`, `medium`, `high`, `urgent` |
| status | text | `open`, `in_progress`, `resolved`, `closed` |

---

### `audit_logs`
Append-only compliance log.

| Column | Type | Description |
|---|---|---|
| id | uuid PK | |
| clinic_id | uuid FK | Nullable |
| user_id | uuid FK | Who acted |
| action | text | e.g. `UPDATE_PATIENT`, `DELETE_INVOICE` |
| table_name | text | Affected table |
| record_id | uuid | Affected record |
| old_data | jsonb | Before state |
| new_data | jsonb | After state |
| ip_address | inet | Client IP |

---

### `clinic_website_settings`

| Column | Type | Description |
|---|---|---|
| id | uuid PK | |
| clinic_id | uuid UNIQUE FK | One per clinic |
| tagline | text | |
| about_text | text | |
| services | jsonb | `[{name, description, price}]` |
| testimonials | jsonb | `[{name, rating, text}]` |
| gallery_urls | text[] | |
| doctor_photo_url | text | |
| doctor_bio | text | |
| doctor_qualifications | text | |
| google_maps_embed | text | Embed URL |
| is_published | boolean | Public visibility |
| seo_title | text | |
| seo_description | text | |

---

## Supabase Client API Patterns

All calls go through `src/lib/supabase.ts`. RLS automatically scopes results.

### Read patients
```typescript
const { data } = await supabase
  .from('patients')
  .select('*')
  .eq('clinic_id', clinicId)
  .order('created_at', { ascending: false })
```

### Create appointment
```typescript
const { data, error } = await supabase
  .from('appointments')
  .insert({ clinic_id, patient_id, doctor_id, appointment_date, start_time, end_time, ... })
  .select()
  .single()
```

### Record payment + update invoice (use RPC for atomicity)
```sql
-- supabase/functions/record-payment/index.ts (Edge Function)
-- Runs as SECURITY DEFINER to bypass RLS for atomic transaction
```

### Real-time subscription (appointment updates)
```typescript
const channel = supabase
  .channel('appointments')
  .on('postgres_changes', {
    event: '*',
    schema: 'public',
    table: 'appointments',
    filter: `clinic_id=eq.${clinicId}`
  }, (payload) => updateCache(payload))
  .subscribe()
```

---

## Supabase Edge Functions

| Function | Trigger | Purpose |
|---|---|---|
| `create-clinic` | POST | Creates clinic, member, subscription rows after email verification |
| `generate-invoice-pdf` | POST | Generates PDF, uploads to Storage, returns signed URL |
| `generate-prescription-pdf` | POST | Same for prescriptions |
| `razorpay-webhook` | POST | Verifies Razorpay signature, updates subscription status |
| `send-whatsapp` | POST | Sends WhatsApp message via Business Cloud API |
| `send-reminders` | Cron | Processes pending follow_up_reminders |

---

## Supabase Storage Buckets

| Bucket | Access | Contents |
|---|---|---|
| `clinic-logos` | Public | Clinic logo images |
| `patient-documents` | Private | X-rays, photos, reports |
| `invoices` | Private | Generated PDF invoices |
| `prescriptions` | Private | Generated PDF prescriptions |
| `expense-receipts` | Private | Receipt uploads |
| `clinic-gallery` | Public | Clinic website photos |

Private buckets require a signed URL (1-hour expiry) generated server-side.

---

## Indexes

| Table | Index | Purpose |
|---|---|---|
| patients | `(clinic_id)` | All patient queries |
| patients | `(clinic_id, phone)` | Duplicate detection |
| patients | `GIN(full_name)` | Full-text search |
| appointments | `(clinic_id, appointment_date)` | Calendar queries |
| invoices | `(clinic_id)` | Billing dashboard |
| payments | `(clinic_id)` | Revenue reports |
| audit_logs | `(created_at DESC)` | Audit queries |
