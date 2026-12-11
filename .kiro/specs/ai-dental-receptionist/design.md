# Design Document

## Overview

The AI Dental Receptionist and Recall Agent is a vertical slice layered on top of the existing DentFlow architecture. It introduces three new database tables, two Supabase Edge Functions, a floating React chat widget rendered on the public clinic page, and a new `/ai-agent` dashboard page under the Growth sidebar section. The Gemini 2.5 Flash model runs exclusively on the server inside Edge Functions; no AI key ever reaches the browser.

### Key Decisions

| Decision | Choice | Rationale |
|---|---|---|
| AI model host | Supabase Edge Function (Deno) | Keeps `GEMINI_API_KEY` server-side; aligns with existing WhatsApp Edge Function pattern |
| AI model | Gemini 2.5 Flash | Already provisioned secret; fast, cheap, multilingual (English + Hinglish) |
| Conversation persistence | PostgreSQL (`ai_conversations`, `ai_messages`) | Consistent with existing RLS multi-tenancy pattern; enables inbox UI without a separate realtime service |
| Human-takeover sync | Poll `ai-receptionist` Edge Function (`action: 'poll'`) every 5 s | Direct `ai_messages` queries from the browser fail under RLS (anon has no row access); routing polls through the Edge Function lets it verify `clinic_slug + session_id` via Service Role before returning staff messages |
| Widget session | `localStorage` UUID per clinic slug | Stateless from server perspective; no auth required for anonymous visitors |
| Recall drafts | Edge Function → `follow_up_reminders` (pending) | Reuses existing table and Follow-ups page infrastructure; staff approves before anything is sent |
| Subscription gate | Frontend route guard + Edge Function check | Defense in depth; frontend guard prevents wasted API calls, Edge Function guard prevents bypass |
| anon DB access | Public view `public_clinic_ai_settings` (5 safe columns only) | Principle of least privilege; Edge Function reads full row via Service Role |
| AI-booked appointment tracking | `ai_messages` tool log rows (`role='tool'`, `tool_name='book_appointment'`) | Preserves real `treatment_type` on the appointment; avoids a sentinel value that would corrupt existing treatment analytics |
| Subscription status value | `'trial'` (not `'trialing'`) | Matches the CHECK constraint in `001_initial_schema.sql` |
| UPSERT for settings | `INSERT ... ON CONFLICT (clinic_id) DO UPDATE` | Handles new clinics that have never visited the AI Agent settings page |

---

## Architecture

```mermaid
flowchart TD
  subgraph Browser
    PCP["Public Clinic Page\n/clinic/{slug}"]
    Widget["ClinicChatWidget.tsx\n(floating chat)"]
    Dashboard["AIAgentPage.tsx\n/ai-agent"]
  end

  subgraph Supabase Edge Functions
    AIR["ai-receptionist\n(verify_jwt=false)"]
    ARD["ai-recall-drafts\n(verify_jwt=true)"]
  end

  subgraph Gemini API
    GF["Gemini 2.5 Flash\nFunction Calling"]
  end

  subgraph PostgreSQL RLS
    CAS["clinic_ai_settings"]
    AIC["ai_conversations"]
    AIM["ai_messages"]
    FUR["follow_up_reminders"]
    APP["appointments"]
    PAT["patients"]
    CLI["clinics + subscriptions"]
  end

  PCP --> Widget
  Widget -->|"POST {clinic_slug, session_id, message}"| AIR
  Dashboard -->|"POST {clinic_id, recall_type}"| ARD
  Dashboard -->|"Supabase JS SDK (authenticated)"| AIC
  Dashboard -->|"Supabase JS SDK (authenticated)"| AIM

  AIR -->|"GEMINI_API_KEY"| GF
  AIR -->|"SERVICE_ROLE_KEY reads/writes"| CAS
  AIR -->|"SERVICE_ROLE_KEY reads/writes"| AIC
  AIR -->|"SERVICE_ROLE_KEY reads/writes"| AIM
  AIR -->|"RPC ai_book_appointment_safe"| APP
  AIR -->|"find/create patient"| PAT
  AIR -->|"validate clinic + subscription"| CLI

  ARD -->|"GEMINI_API_KEY"| GF
  ARD -->|"SERVICE_ROLE_KEY writes drafts"| FUR
  ARD -->|"reads patients, treatments, appts"| PAT
```

---

## Database Design

### New Tables (`supabase/migrations/011_ai_agent.sql`)

#### `clinic_ai_settings`

```sql
CREATE TABLE clinic_ai_settings (
  clinic_id               UUID PRIMARY KEY REFERENCES clinics(id) ON DELETE CASCADE,
  enabled                 BOOLEAN NOT NULL DEFAULT false,
  assistant_name          TEXT NOT NULL DEFAULT 'DentFlow Assistant',
  tone                    TEXT NOT NULL DEFAULT 'warm_professional'
                            CHECK (tone IN ('warm_professional','formal','friendly_casual')),
  welcome_message         TEXT,
  emergency_phone         TEXT,
  auto_book_enabled       BOOLEAN NOT NULL DEFAULT true,
  whatsapp_enabled        BOOLEAN NOT NULL DEFAULT false,
  monthly_message_limit   INT NOT NULL DEFAULT 500,
  messages_used_this_month INT NOT NULL DEFAULT 0,
  quota_reset_at          TIMESTAMPTZ NOT NULL DEFAULT date_trunc('month', now()) + interval '1 month',
  custom_faqs             JSONB NOT NULL DEFAULT '[]',
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

#### `ai_conversations`

```sql
CREATE TABLE ai_conversations (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  clinic_id         UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  patient_id        UUID REFERENCES patients(id) ON DELETE SET NULL,
  channel           TEXT NOT NULL CHECK (channel IN ('web_widget','whatsapp')),
  session_id        TEXT NOT NULL,
  visitor_name      TEXT,
  visitor_phone     TEXT,
  status            TEXT NOT NULL DEFAULT 'ai_active'
                      CHECK (status IN ('ai_active','human_takeover','escalated','closed')),
  escalation_reason TEXT,
  last_message_at   TIMESTAMPTZ,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (clinic_id, session_id)
);
```

#### `ai_messages`

```sql
CREATE TABLE ai_messages (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  conversation_id UUID NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
  clinic_id       UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  role            TEXT NOT NULL CHECK (role IN ('user','assistant','staff','tool')),
  content         TEXT,
  tool_name       TEXT,
  tool_payload    JSONB,
  tokens_used     INT NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

### RPC Function

```sql
CREATE OR REPLACE FUNCTION ai_book_appointment_safe(
  p_clinic_id        UUID,
  p_visitor_name     TEXT,
  p_visitor_phone    TEXT,
  p_appointment_date DATE,
  p_start_time       TIME,
  p_end_time         TIME,
  p_treatment_type   TEXT DEFAULT NULL,
  p_doctor_id        UUID DEFAULT NULL   -- defaults to clinic owner_id when NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_patient_id    UUID;
  v_doctor_id     UUID;
  v_appt_id       UUID;
  v_patient_count INT;
BEGIN
  -- Validate time range
  IF p_end_time <= p_start_time THEN
    RETURN jsonb_build_object('error', 'invalid_time_range');
  END IF;

  -- Resolve doctor: use p_doctor_id or fall back to clinic owner
  IF p_doctor_id IS NULL THEN
    SELECT owner_id INTO v_doctor_id FROM clinics WHERE id = p_clinic_id;
  ELSE
    v_doctor_id := p_doctor_id;
  END IF;

  -- Acquire advisory lock to prevent concurrent booking races for the same
  -- doctor/date combination. The lock is released at transaction end.
  PERFORM pg_advisory_xact_lock(
    hashtext(p_clinic_id::text || v_doctor_id::text || p_appointment_date::text)
  );

  -- Find or create patient
  SELECT id INTO v_patient_id
  FROM patients
  WHERE clinic_id = p_clinic_id AND phone = p_visitor_phone
  LIMIT 1;

  IF v_patient_id IS NULL THEN
    SELECT COUNT(*) INTO v_patient_count FROM patients WHERE clinic_id = p_clinic_id;
    INSERT INTO patients (clinic_id, patient_number, full_name, phone)
    VALUES (
      p_clinic_id,
      'P-' || LPAD((v_patient_count + 1)::TEXT, 4, '0'),
      p_visitor_name,
      p_visitor_phone
    )
    RETURNING id INTO v_patient_id;
  END IF;

  -- Overlap check (excludes cancelled and no_show)
  IF EXISTS (
    SELECT 1 FROM appointments
    WHERE clinic_id          = p_clinic_id
      AND doctor_id          = v_doctor_id
      AND appointment_date   = p_appointment_date
      AND status NOT IN ('cancelled','no_show')
      AND (start_time, end_time) OVERLAPS (p_start_time, p_end_time)
  ) THEN
    RETURN jsonb_build_object('error', 'overlap_conflict');
  END IF;

  -- Insert appointment (preserve caller-supplied treatment_type; never overwrite with sentinel)
  INSERT INTO appointments (clinic_id, patient_id, doctor_id, appointment_date,
                             start_time, end_time, duration_minutes, treatment_type, status)
  VALUES (
    p_clinic_id, v_patient_id, v_doctor_id, p_appointment_date,
    p_start_time, p_end_time,
    EXTRACT(EPOCH FROM (p_end_time - p_start_time)) / 60,
    p_treatment_type, 'scheduled'
  )
  RETURNING id INTO v_appt_id;

  RETURN jsonb_build_object('appointment_id', v_appt_id, 'patient_id', v_patient_id);
END;
$$;

-- Restrict execution to service_role only (called only from Edge Functions)
REVOKE ALL ON FUNCTION ai_book_appointment_safe(
  UUID, TEXT, TEXT, DATE, TIME, TIME, TEXT, UUID
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION ai_book_appointment_safe(
  UUID, TEXT, TEXT, DATE, TIME, TIME, TEXT, UUID
) TO service_role;
```

### RLS Policies

Follows the non-recursive `get_user_clinic_ids()` pattern from `003_fix_rls_recursion.sql`:

```sql
-- clinic_ai_settings
ALTER TABLE clinic_ai_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ai_settings_clinic_all" ON clinic_ai_settings FOR ALL
  USING (clinic_id IN (SELECT get_user_clinic_ids()) OR is_super_admin());

-- ai_conversations
ALTER TABLE ai_conversations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ai_conv_clinic_all" ON ai_conversations FOR ALL
  USING (clinic_id IN (SELECT get_user_clinic_ids()) OR is_super_admin());

-- ai_messages
ALTER TABLE ai_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ai_msg_clinic_all" ON ai_messages FOR ALL
  USING (clinic_id IN (SELECT get_user_clinic_ids()) OR is_super_admin());
```

### Public View (anon + authenticated access)

```sql
CREATE VIEW public_clinic_ai_settings AS
  SELECT clinic_id, enabled, assistant_name, welcome_message, emergency_phone
  FROM clinic_ai_settings;

-- Both anon (widget on public clinic page) and authenticated (logged-in staff/patients
-- viewing /clinic/{slug}) need SELECT access.
GRANT SELECT ON public_clinic_ai_settings TO anon, authenticated;
```

The Edge Function reads the full `clinic_ai_settings` row via Service Role; the widget's initial fetch (to decide whether to render the bubble) uses this view through the anon key.

### Table Grants (extend `007_grant_permissions.sql` pattern)

```sql
-- Mirror the grant pattern from 007_grant_permissions.sql for new tables
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  clinic_ai_settings,
  ai_conversations,
  ai_messages
TO authenticated;

-- Sequences for UUID generation (uuid-ossp uses functions, not sequences,
-- but explicit grants future-proof against any serial columns added later)
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO authenticated;
```

### Triggers and Indexes

```sql
-- Extend existing set_updated_at trigger to new tables
CREATE TRIGGER trg_clinic_ai_settings_updated_at
  BEFORE UPDATE ON clinic_ai_settings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_ai_conversations_updated_at
  BEFORE UPDATE ON ai_conversations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Indexes
CREATE INDEX idx_ai_conversations_clinic    ON ai_conversations(clinic_id);
CREATE INDEX idx_ai_conversations_session   ON ai_conversations(session_id);
CREATE INDEX idx_ai_messages_conversation   ON ai_messages(conversation_id);
CREATE INDEX idx_ai_messages_clinic         ON ai_messages(clinic_id);
```

---

## Edge Function Design

### `supabase/functions/ai-receptionist/index.ts`

**Configuration:** `verify_jwt = false` in `supabase/config.toml`.

#### Request / Response

```typescript
// POST body — two modes disambiguated by presence of `action`
type ReceptionistRequest =
  | {
      action?:    never           // omitted → chat mode (default)
      clinic_slug: string
      session_id:  string
      message:     string
      channel:     'web_widget' | 'whatsapp'
    }
  | {
      action:      'poll'         // poll mode — returns staff messages only
      clinic_slug: string
      session_id:  string
      after:       string         // ISO timestamp — return messages created after this
    }

// Chat mode success response
interface ReceptionistResponse {
  reply:                string
  conversation_id:      string
  status:               'ai_active' | 'human_takeover' | 'escalated'
  booking_confirmation?: BookingConfirmation
}

// Poll mode success response
interface PollResponse {
  messages: Array<{ id: string; role: 'staff'; content: string; created_at: string }>
  status:   'ai_active' | 'human_takeover' | 'escalated' | 'closed'
}
```

#### Poll Mode Processing

When `action === 'poll'` the Edge Function:
1. Resolves `clinic_id` from `clinic_slug` via Service Role (no JWT needed — still verify slug is valid and `is_active = true`).
2. Finds the `ai_conversations` row by `(clinic_id, session_id)` via Service Role.
3. Returns all `ai_messages` rows where `role = 'staff'` AND `created_at > after`, plus the current `status` of the conversation.
4. Does **not** call Gemini, does **not** write any rows, does **not** touch the quota counter.

This keeps unauthenticated visitors from ever reading `ai_messages` through the anon key while still delivering staff replies to the widget.

#### Model Configuration

```typescript
// Read model name from env; allows overriding without code changes
const GEMINI_MODEL = Deno.env.get('GEMINI_MODEL') ?? 'gemini-2.5-flash'
```

#### Processing Flow

```mermaid
flowchart TD
  A[Receive POST] --> B{OPTIONS preflight?}
  B -->|yes| C[Return CORS 200]
  B -->|no| D[Validate clinic_slug → get clinic row]
  D --> E{clinic exists AND is_active?}
  E -->|no| F[Return 403]
  E -->|yes| G[Fetch clinic_ai_settings via Service Role]
  G --> H{enabled = true?}
  H -->|no| I[Return 403 'AI disabled']
  H -->|yes| J{subscription plan=professional/premium\nAND status in active/trial?}
  J -->|no| K[Return 403 'Upgrade required']
  J -->|yes| L{now >= quota_reset_at?}
  L -->|yes| M[Reset messages_used=0, advance quota_reset_at]
  M --> N{messages_used >= limit?}
  L -->|no| N
  N -->|yes| O[Return 429 quota exhausted]
  N -->|no| P[Find or create ai_conversations by session_id]
  P --> Q{status = human_takeover?}
  Q -->|yes| R[Insert user message, update last_message_at\nReturn status=human_takeover]
  Q -->|no| S[Fetch last 20 ai_messages for context]
  S --> T[Build system prompt with clinic info, services,\ntreatments, working hours, tone, FAQs, guardrails]
  T --> U[Run Gemini function-calling loop\n(max 4 iterations)]
  U --> V{Tool call?}
  V -->|check_available_slots| W[Query appointments table for free slots]
  V -->|find_patient_by_phone| X[Query patients table scoped to clinic_id]
  V -->|book_appointment\n(only if auto_book_enabled)| Y[Call ai_book_appointment_safe RPC\nLog tool result to ai_messages]
  V -->|reschedule_or_cancel| Z[Update appointments row]
  V -->|escalate_to_dentist| AA[Set conversation status=escalated]
  W --> U
  X --> U
  Y --> U
  Z --> U
  AA --> U
  V -->|no tool / final reply| AB[Insert assistant message in ai_messages\nIncrement messages_used_this_month\nUpdate last_message_at]
  AB --> AC[Return ReceptionistResponse]
```

#### System Prompt Template

```
You are {assistant_name}, the AI receptionist for {clinic_name} dental clinic in {city}.
Tone: {tone_instruction}

Clinic information:
- Address: {address}
- Phone: {emergency_phone}
- Working hours: {working_hours_json}
- Services offered: {services_list}
- Available treatments: {treatments_list}

Custom FAQs:
{custom_faqs_formatted}

RULES (never break these):
1. Never diagnose dental conditions or prescribe medication. Always say "Please consult Dr. {doctor_name} directly."
2. For dental emergencies, immediately share the emergency phone: {emergency_phone}.
3. Only book appointments if auto_book_enabled is true.
4. Respond in the same language the patient uses (English or Hindi/Hinglish).
5. Keep replies concise — no more than 3 short paragraphs.
```

Tone instructions mapped:
- `warm_professional` → "Be warm, friendly, and professional."
- `formal` → "Be formal and precise."
- `friendly_casual` → "Be casual, friendly, and use simple language."

#### Gemini Tool Schemas

The `book_appointment` tool is added to the `tools` array **only when** `auto_book_enabled === true`. When disabled, the tool is omitted entirely so Gemini cannot attempt to call it even with a creative prompt. The function-calling loop is capped at **4 iterations**; if the limit is reached without a final text reply the function returns a fallback apology message.

```typescript
const LOOP_MAX = 4

// book_appointment is conditionally included
const bookingTool = settings.auto_book_enabled ? [{
  name: 'book_appointment',
  description: 'Books an appointment for the visitor.',
  parameters: {
    type: 'object',
    properties: {
      visitor_name:     { type: 'string' },
      visitor_phone:    { type: 'string' },
      appointment_date: { type: 'string', description: 'YYYY-MM-DD' },
      start_time:       { type: 'string', description: 'HH:MM' },
      end_time:         { type: 'string', description: 'HH:MM' },
      treatment_type:   { type: 'string' },
      doctor_id:        { type: 'string', description: 'Optional doctor UUID' },
    },
    required: ['visitor_name', 'visitor_phone', 'appointment_date', 'start_time', 'end_time'],
  },
}] : []

const tools = [
  {
    name: 'check_available_slots',
    description: 'Returns available appointment slots for a given date at the clinic.',
    parameters: {
      type: 'object',
      properties: {
        date:      { type: 'string', description: 'ISO date YYYY-MM-DD' },
        doctor_id: { type: 'string', description: 'Optional doctor UUID' },
      },
      required: ['date'],
    },
  },
  {
    name: 'find_patient_by_phone',
    description: 'Looks up an existing patient in this clinic by phone number.',
    parameters: {
      type: 'object',
      properties: { phone: { type: 'string' } },
      required: ['phone'],
    },
  },
  ...bookingTool,
  {
    name: 'reschedule_or_cancel_appointment',
    description: 'Reschedules or cancels an existing appointment by ID.',
    parameters: {
      type: 'object',
      properties: {
        appointment_id: { type: 'string' },
        action:         { type: 'string', enum: ['reschedule', 'cancel'] },
        new_date:       { type: 'string' },
        new_start_time: { type: 'string' },
        new_end_time:   { type: 'string' },
      },
      required: ['appointment_id', 'action'],
    },
  },
  {
    name: 'escalate_to_dentist',
    description: 'Flags the conversation for immediate human attention and sets status to escalated.',
    parameters: {
      type: 'object',
      properties: { reason: { type: 'string' } },
      required: ['reason'],
    },
  },
]
```

#### Logging AI-Booked Appointments

When `book_appointment` is successfully executed, the Edge Function inserts a `role = 'tool'` message into `ai_messages` immediately after the RPC call returns:

```typescript
await serviceSupabase.from('ai_messages').insert({
  conversation_id: conversation.id,
  clinic_id:       clinic.id,
  role:            'tool',
  tool_name:       'book_appointment',
  tool_payload:    {
    status:         'success',
    appointment_id: rpcResult.appointment_id,
    patient_id:     rpcResult.patient_id,
    date:           args.appointment_date,
    start_time:     args.start_time,
    treatment_type: args.treatment_type ?? null,
  },
})
```

This tool log row is what `ROIMetricsStrip` queries to count AI-booked appointments — the actual `appointments.treatment_type` column is never overwritten with a sentinel value.

---

### `supabase/functions/ai-recall-drafts/index.ts`

**Configuration:** `verify_jwt = true` (staff-only endpoint).

#### Request / Response

```typescript
interface RecallRequest {
  clinic_id:   string
  recall_type: 'overdue_checkup' | 'pending_treatment' | 'post_visit_review_request'
}

interface RecallDraft {
  follow_up_id:  string   // follow_up_reminders.id
  patient_id:    string
  patient_name:  string
  patient_phone: string
  message_text:  string
  reminder_type: string
}

interface RecallResponse {
  drafts: RecallDraft[]
  count:  number
}
```

#### Patient Query Logic per `recall_type`

```typescript
// overdue_checkup
// Patients with last appointment > 6 months ago and no future appointment
SELECT p.id, p.full_name, p.phone,
       MAX(a.appointment_date) AS last_visit
FROM patients p
LEFT JOIN appointments a ON a.patient_id = p.id AND a.clinic_id = p_clinic_id
                          AND a.status NOT IN ('cancelled','no_show')
WHERE p.clinic_id = p_clinic_id
GROUP BY p.id, p.full_name, p.phone
HAVING MAX(a.appointment_date) < now() - interval '6 months'
   AND NOT EXISTS (
     SELECT 1 FROM appointments
     WHERE patient_id = p.id AND appointment_date >= CURRENT_DATE
       AND status NOT IN ('cancelled','no_show')
   )
LIMIT 50;

// pending_treatment
SELECT DISTINCT p.id, p.full_name, p.phone, t.treatment_name, t.updated_at
FROM treatments t
JOIN patients p ON p.id = t.patient_id
WHERE t.clinic_id = p_clinic_id
  AND t.status IN ('recommended','planned')
  AND t.updated_at < now() - interval '14 days'
LIMIT 50;

// post_visit_review_request
SELECT p.id, p.full_name, p.phone, a.appointment_date
FROM appointments a
JOIN patients p ON p.id = a.patient_id
WHERE a.clinic_id = p_clinic_id
  AND a.status = 'completed'
  AND a.appointment_date >= CURRENT_DATE - interval '7 days'
  AND NOT EXISTS (
    SELECT 1 FROM follow_up_reminders
    WHERE patient_id = p.id AND reminder_type = 'custom'
      AND message ILIKE '%review%'
      AND created_at >= CURRENT_DATE - interval '7 days'
  )
LIMIT 50;
```

#### Gemini Prompt for Draft Generation

```
Generate {count} WhatsApp reminder messages for the following patients of {clinic_name}.
Recall type: {recall_type_description}
Tone: {tone}

For each patient, produce a JSON object with keys: patient_id, patient_name, message_text.
Keep each message under 160 characters. Use the patient's first name. 
Do NOT include any medical advice.

Patients:
{patients_json}

Return a valid JSON array and nothing else.
```

---

## React Frontend Design

### Component Tree

```
src/
├── components/
│   └── ai/
│       ├── ClinicChatWidget.tsx       # Floating widget on public clinic page
│       ├── ChatMessage.tsx            # Individual message bubble
│       ├── BookingConfirmationCard.tsx # Structured booking result card
│       └── HumanTakeoverBanner.tsx    # Banner shown when staff joins
├── pages/
│   └── ai-agent/
│       ├── AIAgentPage.tsx            # Tab container (/ai-agent route)
│       ├── tabs/
│       │   ├── LiveInboxTab.tsx       # Conversation list + thread viewer
│       │   ├── RecallDraftsTab.tsx    # Generate + approve recall drafts
│       │   └── AgentSettingsTab.tsx   # Settings form with UPSERT save
│       └── components/
│           ├── ROIMetricsStrip.tsx    # 4-metric summary cards
│           ├── ConversationList.tsx   # Left-pane list of conversations
│           ├── MessageThread.tsx      # Right-pane message thread
│           ├── StaffReplyBox.tsx      # Input + send button for takeover
│           └── RecallDraftCard.tsx    # Individual draft card with edit area
```

### `ClinicChatWidget.tsx`

**Location:** Rendered inside the existing public clinic page component (the page served at `/clinic/{slug}`), conditionally when `clinic_ai_settings.enabled` is true.

**State:**

```typescript
interface WidgetState {
  open:           boolean
  messages:       UIMessage[]
  input:          string
  loading:        boolean
  sessionId:      string          // from localStorage or newly generated
  conversationId: string | null
  status:         'ai_active' | 'human_takeover' | 'escalated' | null
  emergencyPhone: string
  assistantName:  string
}
```

**Human Takeover Polling:**

The widget **must not** query `ai_messages` directly via the anon Supabase client — RLS policies scope `ai_messages` to authenticated clinic staff, so an unauthenticated visitor gets zero rows. Instead, polling goes through the `ai-receptionist` Edge Function using the `action: 'poll'` mode:

```typescript
// Called every 5 seconds while status === 'human_takeover'
const pollForStaffReplies = async () => {
  const res = await fetch(`${SUPABASE_FUNCTIONS_URL}/ai-receptionist`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action:      'poll',
      clinic_slug: clinicSlug,
      session_id:  sessionId,
      after:       lastPolledAt,   // ISO timestamp, updated after each poll
    }),
  })
  const data: PollResponse = await res.json()
  if (data.messages.length > 0) {
    setMessages(prev => [...prev, ...data.messages.map(m => ({
      id: m.id, role: m.role, content: m.content, createdAt: m.created_at,
    }))])
    setLastPolledAt(data.messages.at(-1)!.created_at)
  }
  // Also update local status in case staff resumed AI
  if (data.status !== 'human_takeover') {
    setStatus(data.status)
    clearInterval(pollInterval)
  }
}
```

The polling interval is started on first `human_takeover` response and cleared when the widget unmounts or `status` moves back to `ai_active`.

**Mobile layout:** At `< 640px` viewport width a CSS class swaps the fixed bottom-right bubble into a full-height bottom sheet using Tailwind `sm:` breakpoint variants.

**Initial load sequence:**
1. Fetch `public_clinic_ai_settings` via anon key to get `enabled`, `assistant_name`, `welcome_message`, `emergency_phone`.
2. If `enabled = false`, render nothing.
3. Otherwise render the chat bubble.
4. On first open, check `localStorage` for existing `session_id`; generate and store one if absent.

### `AIAgentPage.tsx`

Wraps three tabs using a simple tab state (`useState<'inbox' | 'recall' | 'settings'>`). Protected by `StaffRoute`; `receptionist` and `staff` roles see the Settings tab as read-only (enforced in `AgentSettingsTab` by checking `profile.role`).

**Route added to `App.tsx`:**
```tsx
<Route path="/ai-agent" element={<AIAgentPage />} />
```

**Sidebar entry added to `STAFF_NAV` in `Sidebar.tsx`** (Growth section, after Analytics):
```typescript
{ label: 'AI Agent', href: '/ai-agent', icon: Bot }
```
Starter-plan clinics: the entry renders with a `Lock` icon overlay and navigation is intercepted with a redirect to `/settings/subscription`.

### `ROIMetricsStrip.tsx`

Queries derived from `ai_conversations` and `ai_messages` for the current calendar month:

```typescript
const { data } = useQuery({
  queryKey: ['ai-roi', clinic?.id],
  queryFn: async () => {
    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString()
    const [convResult, apptResult, escResult, settingsResult] = await Promise.all([
      // Total AI conversations started this month
      supabase.from('ai_conversations').select('id', { count: 'exact', head: true })
        .eq('clinic_id', clinicId).gte('created_at', monthStart),
      // Appointments booked by AI — counted from tool log rows, NOT from appointments.treatment_type
      supabase.from('ai_messages').select('id', { count: 'exact', head: true })
        .eq('clinic_id', clinicId)
        .eq('role', 'tool')
        .eq('tool_name', 'book_appointment')
        .gte('created_at', monthStart),
      // Escalated conversations this month
      supabase.from('ai_conversations').select('id', { count: 'exact', head: true })
        .eq('clinic_id', clinicId).eq('status', 'escalated').gte('created_at', monthStart),
      // Quota usage from settings
      supabase.from('clinic_ai_settings')
        .select('messages_used_this_month, monthly_message_limit')
        .eq('clinic_id', clinicId).single(),
    ])
    return { conversations: convResult.count, appointments: apptResult.count,
             escalations: escResult.count, settings: settingsResult.data }
  },
})
```

> "Appointments Booked by AI" is derived from `ai_messages` rows where `role='tool'` and `tool_name='book_appointment'`. This preserves the real `treatment_type` value on the `appointments` table and avoids corrupting treatment analytics.

### `AgentSettingsTab.tsx` — UPSERT Pattern

```typescript
const handleSave = async (formData: SettingsFormData) => {
  const { error } = await supabase
    .from('clinic_ai_settings')
    .upsert({ clinic_id: clinic!.id, ...formData }, { onConflict: 'clinic_id' })
  if (!error) invalidateQueries(['ai-settings', clinic!.id])
}
```

### `RecallDraftsTab.tsx` — Approve & Share Flow

```typescript
// Normalize a 10-digit Indian mobile number to E.164 with country code 91
function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  if (digits.startsWith('91') && digits.length === 12) return digits
  if (digits.length === 10) return `91${digits}`
  return digits   // return as-is if format is unexpected
}

const handleApprove = async (draft: RecallDraft, editedText: string) => {
  // 1. Persist the edited text and mark as sent
  await supabase.from('follow_up_reminders')
    .update({ status: 'sent', message: editedText })
    .eq('id', draft.follow_up_id)
  // 2. Open WhatsApp share link using the edited text and normalized phone
  const phone   = normalizeIndianPhone(draft.patient_phone)
  const encoded = encodeURIComponent(editedText)
  window.open(`https://wa.me/${phone}?text=${encoded}`, '_blank')
  // 3. Remove card from local state
  setDrafts(prev => prev.filter(d => d.follow_up_id !== draft.follow_up_id))
}
```

`RecallDraftCard` owns the editable `<textarea>` and passes its current value as `editedText` to `onApprove`. The initial value is `draft.message_text` from the Edge Function response.

---

## Subscription Gate Implementation

### Frontend Route Guard

A `useAIAccess` hook reads the clinic's subscription from `AuthContext` and returns `{ hasAccess: boolean, planSlug: string }`. The `/ai-agent` route and the `AI Agent` sidebar item both consume this hook:

```typescript
// Sidebar: render lock icon + intercept navigation
{ label: 'AI Agent', href: hasAccess ? '/ai-agent' : '/settings/subscription',
  icon: hasAccess ? Bot : Lock, locked: !hasAccess }
```

### Edge Function Gate

After fetching `clinic_ai_settings`, the `ai-receptionist` function performs:

```typescript
const { data: sub } = await serviceSupabase
  .from('subscriptions')
  .select('status, subscription_plans(slug)')
  .eq('clinic_id', clinic.id)
  .order('created_at', { ascending: false })
  .limit(1)
  .single()

const planSlug = sub?.subscription_plans?.slug
const subStatus = sub?.status
const allowed = ['professional','premium'].includes(planSlug)
              && ['active','trial'].includes(subStatus)   // 'trial' matches 001_initial_schema.sql CHECK constraint

if (!allowed) return new Response(JSON.stringify({ error: 'upgrade_required' }), { status: 403 })
```

---

## Error Handling

| Scenario | Edge Function Response | Widget Behavior |
|---|---|---|
| Clinic not found or inactive | 403 `clinic_not_found` | Hide widget entirely |
| AI disabled (`enabled=false`) | 403 `ai_disabled` | Hide widget |
| Subscription insufficient | 403 `upgrade_required` | Hide widget |
| Monthly quota exhausted | 429 `quota_exhausted` | Show "Please call [emergency_phone]" banner |
| Human takeover active | 200 `human_takeover` | Show takeover banner, keep input enabled, start polling via Edge Function poll mode |
| Poll mode — no new staff messages | 200 `{ messages: [], status }` | No UI change; interval continues |
| Gemini API error / timeout | 500 `ai_unavailable` | Show "Something went wrong. Please call [emergency_phone]." with retry button |
| Appointment overlap | Gemini receives `overlap_conflict` from tool | AI tells visitor the slot is taken and offers alternatives |
| `auto_book_enabled = false` | AI never calls `book_appointment` tool | AI instructs visitor to call the clinic |

---

## Data Flow: Sending a Message

```mermaid
sequenceDiagram
  participant V as Visitor (Browser)
  participant W as ClinicChatWidget
  participant EF as ai-receptionist (Edge Fn)
  participant DB as Supabase DB
  participant G as Gemini 2.5 Flash

  V->>W: Types message, clicks Send
  W->>W: Append optimistic user bubble
  W->>EF: POST { clinic_slug, session_id, message, channel }
  EF->>DB: SELECT clinic by slug (Service Role)
  EF->>DB: SELECT clinic_ai_settings (Service Role)
  EF->>DB: Quota reset check + UPDATE if needed
  EF->>DB: UPSERT ai_conversations by session_id
  EF->>DB: SELECT last 20 ai_messages
  EF->>G: generateContent(systemPrompt + history + tools)
  loop Function calling
    G-->>EF: tool_call { name, args }
    EF->>DB: Execute tool (query patients/appointments/RPC)
    EF->>G: tool_result { ... }
  end
  G-->>EF: Final text reply
  EF->>DB: INSERT ai_messages (user + assistant rows)
  EF->>DB: UPDATE messages_used_this_month + last_message_at
  EF-->>W: { reply, conversation_id, status, booking_confirmation? }
  W->>W: Replace optimistic bubble with real reply
  W->>V: Display reply (or BookingConfirmationCard)
```

---

## Components and Interfaces

### Edge Function Interfaces

```typescript
// ai-receptionist — chat mode
interface ReceptionistRequest {
  clinic_slug: string
  session_id:  string
  message:     string
  channel:     'web_widget' | 'whatsapp'
}
interface ReceptionistResponse {
  reply:                string
  conversation_id:      string
  status:               'ai_active' | 'human_takeover' | 'escalated'
  booking_confirmation?: BookingConfirmation
}

// ai-receptionist — poll mode
interface PollRequest {
  action:      'poll'
  clinic_slug: string
  session_id:  string
  after:       string   // ISO timestamp
}
interface PollResponse {
  messages: Array<{ id: string; role: 'staff'; content: string; created_at: string }>
  status:   'ai_active' | 'human_takeover' | 'escalated' | 'closed'
}

interface BookingConfirmation {
  appointment_id: string
  patient_name:   string
  date:           string   // ISO date
  start_time:     string   // HH:MM
  doctor_name:    string
  treatment_type: string
}

// ai-recall-drafts
interface RecallRequest {
  clinic_id:   string
  recall_type: 'overdue_checkup' | 'pending_treatment' | 'post_visit_review_request'
}
interface RecallDraft {
  follow_up_id:  string
  patient_id:    string
  patient_name:  string
  patient_phone: string
  message_text:  string
  reminder_type: string
}
interface RecallResponse {
  drafts: RecallDraft[]
  count:  number
}
```

### React Component Interfaces

```typescript
// ClinicChatWidget props
interface ClinicChatWidgetProps {
  clinicSlug:     string
  assistantName:  string
  welcomeMessage: string
  emergencyPhone: string
}

// ChatMessage props
interface ChatMessageProps {
  role:      'user' | 'assistant' | 'staff'
  content:   string
  createdAt: string
}

// BookingConfirmationCard props
interface BookingConfirmationCardProps {
  confirmation: BookingConfirmation
}

// ROIMetricsStrip props
interface ROIMetricsStripProps {
  clinicId: string
}

// RecallDraftCard props
interface RecallDraftCardProps {
  draft:        RecallDraft
  onApprove:    (draft: RecallDraft, editedText: string) => Promise<void>
  onDiscard:    (draft: RecallDraft) => Promise<void>
}
```

### Custom Hooks

```typescript
// useAIAccess — subscription gate helper
function useAIAccess(): { hasAccess: boolean; planSlug: string | null }

// useConversationPolling — polls the ai-receptionist Edge Function (poll mode)
// for staff messages during human takeover; does NOT query ai_messages directly.
function useConversationPolling(
  clinicSlug:    string,
  sessionId:     string | null,
  enabled:       boolean,
  onNewMessages: (messages: UIMessage[], newStatus: string) => void
): void
```

---

## Data Models

### `clinic_ai_settings` Row Type

```typescript
interface ClinicAISettings {
  clinic_id:               string
  enabled:                 boolean
  assistant_name:          string
  tone:                    'warm_professional' | 'formal' | 'friendly_casual'
  welcome_message:         string | null
  emergency_phone:         string | null
  auto_book_enabled:       boolean
  whatsapp_enabled:        boolean
  monthly_message_limit:   number
  messages_used_this_month: number
  quota_reset_at:          string   // ISO timestamptz
  custom_faqs:             FAQEntry[]
  updated_at:              string
}

interface FAQEntry {
  question: string
  answer:   string
}
```

### `ai_conversations` Row Type

```typescript
interface AIConversation {
  id:               string
  clinic_id:        string
  patient_id:       string | null
  channel:          'web_widget' | 'whatsapp'
  session_id:       string
  visitor_name:     string | null
  visitor_phone:    string | null
  status:           'ai_active' | 'human_takeover' | 'escalated' | 'closed'
  escalation_reason: string | null
  last_message_at:  string | null
  updated_at:       string
  created_at:       string
}
```

### `ai_messages` Row Type

```typescript
interface AIMessage {
  id:              string
  conversation_id: string
  clinic_id:       string
  role:            'user' | 'assistant' | 'staff' | 'tool'
  content:         string | null
  tool_name:       string | null
  tool_payload:    Record<string, unknown> | null
  tokens_used:     number
  created_at:      string
}
```

### UI-only Message Type (widget local state)

```typescript
interface UIMessage {
  id:        string   // local or DB id
  role:      'user' | 'assistant' | 'staff'
  content:   string
  createdAt: string
  booking_confirmation?: BookingConfirmation
  optimistic?: boolean
}
```

### `public_clinic_ai_settings` View Type (anon-readable)

```typescript
interface PublicClinicAISettings {
  clinic_id:      string
  enabled:        boolean
  assistant_name: string
  welcome_message: string | null
  emergency_phone: string | null
}
```

---

## `supabase/config.toml` Changes

```toml
[functions.ai-receptionist]
verify_jwt = false

[functions.ai-recall-drafts]
verify_jwt = true
```

---

## Testing Strategy

### Unit Tests (Vitest)

- `ai_book_appointment_safe` logic: overlap detection excludes cancelled/no-show; `p_end_time <= p_start_time` returns `invalid_time_range`; `p_doctor_id = NULL` falls back to clinic `owner_id`; advisory lock is acquired.
- System prompt builder: correct interpolation of tone, FAQs, clinic info; `book_appointment` tool absent when `auto_book_enabled = false`.
- Quota reset logic: `now >= quota_reset_at` triggers reset and advances `quota_reset_at` by one month.
- `normalizeIndianPhone`: 10-digit number gets `91` prefix; already-prefixed 12-digit number is unchanged; non-numeric characters are stripped.
- Gemini loop cap: loop exits with fallback message after 4 iterations without a final text reply.

### Integration Tests (Vitest + Supabase local)

- Full Edge Function chat-mode request/response cycle against a local Supabase instance.
- Edge Function poll mode: returns only `role='staff'` messages created after `after`; returns current `status`.
- Subscription gate: Starter plan → 403; Professional `trial` → 200; expired → 403.
- Human takeover: second chat-mode message on a `human_takeover` conversation returns `status: "human_takeover"` without calling Gemini.
- UPSERT: saving settings for a clinic with no prior row creates it; saving again updates it.
- Booking tool log: successful `book_appointment` call inserts a `role='tool'` row in `ai_messages` with correct `tool_payload`.
- `UNIQUE(clinic_id, session_id)`: second request with same `session_id` upserts the existing conversation row.

### Component Tests (Vitest + React Testing Library)

- `ClinicChatWidget`: renders nothing when `enabled = false`; shows bubble when `enabled = true`.
- `ClinicChatWidget`: human takeover banner appears and input remains enabled after `human_takeover` status.
- `ClinicChatWidget`: polling calls Edge Function poll endpoint, not `supabase.from('ai_messages')` directly.
- `BookingConfirmationCard`: renders date, time, and doctor name correctly.
- `AgentSettingsTab`: Save button hidden for `receptionist` role; visible for `clinic_owner`.
- `ROIMetricsStrip`: "Appointments Booked by AI" card queries `ai_messages` with `role='tool'` and `tool_name='book_appointment'`.
- `RecallDraftCard`: edited textarea value (not original draft text) is passed to `onApprove`.

### Manual / E2E Checklist

- Widget on a published clinic page books an appointment end-to-end; `appointments.treatment_type` is the actual treatment, not a sentinel.
- During human takeover, staff reply in the inbox appears in the visitor's widget within ~5 seconds via poll mode.
- Recall draft generation produces parseable JSON for all three recall types.
- Approve & Share: `wa.me` URL uses edited text and correctly prefixes 10-digit phone with `91`.
- Starter plan clinic: sidebar item shows lock icon and redirects to subscription page.
- Monthly quota exhaustion shows the emergency phone fallback.
- `auto_book_enabled = false`: `book_appointment` tool is absent from Gemini context; AI correctly instructs visitor to call the clinic.
