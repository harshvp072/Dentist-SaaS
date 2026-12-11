# Requirements Document

## Introduction

DentFlow AI Dental Receptionist and Recall Agent adds an AI-powered layer to the existing DentFlow practice management SaaS. It enables independent dental clinics to handle inbound patient inquiries automatically through a floating web chat widget on their public clinic page, book appointments conversationally without staff involvement, run outbound recall campaigns that generate WhatsApp message drafts for one-click staff approval, and collect post-visit Google review requests. The AI is powered by Gemini 2.5 Flash running exclusively inside Supabase Edge Functions, keeping all API secrets server-side. Each clinic retains full control through a new "AI Agent" dashboard page under the Growth section of the sidebar, where staff can monitor conversations, take over from the AI, approve recall drafts, and configure agent behavior.

## Glossary

| Term | Definition |
|---|---|
| **AI Receptionist** | The Gemini 2.5 Flash-powered conversational agent that handles inbound patient messages on the public clinic page |
| **Recall Agent** | The server-side automation that identifies patients due for follow-up and generates outbound WhatsApp message drafts |
| **Clinic Chat Widget** | The floating chat bubble rendered on the published public clinic page (`/clinic/{slug}`) |
| **AI Agent Dashboard** | The staff-facing page at `/ai-agent` under the Growth section of the sidebar |
| **Conversation** | A single session of back-and-forth messages between a visitor and the AI Receptionist, stored in `ai_conversations` |
| **Message** | An individual turn within a Conversation, stored in `ai_messages` |
| **Recall Draft** | An AI-generated WhatsApp message text stored in `follow_up_reminders` awaiting staff approval before sending |
| **Human Takeover** | The state where a staff member has paused the AI and is manually replying within a Conversation |
| **Escalation** | A Conversation flagged by the AI as requiring urgent human attention, e.g. dental emergency |
| **Function Calling Loop** | The Gemini multi-turn tool-use pattern where the model calls tools (`check_available_slots`, `book_appointment`, etc.) before producing its final reply |
| **clinic_ai_settings** | The per-clinic configuration table controlling AI behavior, quotas, and channel toggles |
| **ai_conversations** | The table storing one row per visitor session |
| **ai_messages** | The table storing every individual message turn within a conversation |
| **Session ID** | A UUID generated client-side and stored in `localStorage` to persist a chat session across page reloads |
| **Monthly Message Limit** | The per-clinic cap on AI-processed messages (`messages_used_this_month < monthly_message_limit`), defaulting to 500 |
| **Quota Reset** | The monthly automatic reset of `messages_used_this_month` to 0 when `now() >= quota_reset_at`, advancing `quota_reset_at` by one calendar month |
| **public_clinic_ai_settings** | A restricted public view (or column-level grant) exposing only `clinic_id`, `enabled`, `assistant_name`, `welcome_message`, and `emergency_phone` to the `anon` role |
| **Tone** | The assistant's communication style, one of `warm_professional`, `formal`, or `friendly_casual` |
| **Tool** | A Gemini function-calling tool registered in the Edge Function (e.g. `check_available_slots`, `find_patient_by_phone`, `book_appointment`, `reschedule_or_cancel_appointment`, `escalate_to_dentist`) |
| **RLS Helper** | The `get_user_clinic_ids()` SECURITY DEFINER function used to scope all RLS policies without recursion |
| **ai_book_appointment_safe** | A PostgreSQL RPC function that atomically checks for duplicate patients and appointment overlaps before inserting |
| **Professional Plan** | The ₹1,499/month subscription tier that includes WhatsApp reminders and automated follow-ups; AI Agent is gated to this tier and above |
| **GROWTH section** | The sidebar navigation group containing Follow-ups, Analytics, and (new) AI Agent |

## Requirements

---

### Requirement 1: Database Schema for AI Agent

**User Story:** As a clinic owner, I want the AI agent's data stored in isolated, RLS-protected tables within my clinic's workspace, so that no other clinic can access my conversations or settings.

#### Acceptance Criteria

1.1 THE system SHALL create a `clinic_ai_settings` table with columns: `clinic_id` (UUID, primary key, foreign key to `clinics`), `enabled` (boolean, default false), `assistant_name` (text, default 'DentFlow Assistant'), `tone` (text, default 'warm_professional', constrained to `warm_professional | formal | friendly_casual`), `welcome_message` (text), `emergency_phone` (text), `auto_book_enabled` (boolean, default true), `whatsapp_enabled` (boolean, default false), `monthly_message_limit` (integer, default 500), `messages_used_this_month` (integer, default 0), `quota_reset_at` (timestamptz, default `date_trunc('month', now()) + interval '1 month'`), `custom_faqs` (jsonb, default '[]'), and `updated_at` (timestamptz).

1.2 THE system SHALL create an `ai_conversations` table with columns: `id` (UUID, primary key), `clinic_id` (UUID, foreign key to `clinics`), `patient_id` (UUID, nullable foreign key to `patients`), `channel` (text, constrained to `web_widget | whatsapp`), `session_id` (text), `visitor_name` (text), `visitor_phone` (text), `status` (text, constrained to `ai_active | human_takeover | escalated | closed`, default `ai_active`), `escalation_reason` (text), `last_message_at` (timestamptz), `updated_at` (timestamptz, default now()), and `created_at` (timestamptz, default now()).

1.3 THE system SHALL create an `ai_messages` table with columns: `id` (UUID, primary key), `conversation_id` (UUID, foreign key to `ai_conversations`), `clinic_id` (UUID, foreign key to `clinics`), `role` (text, constrained to `user | assistant | staff | tool`), `content` (text), `tool_name` (text), `tool_payload` (jsonb), `tokens_used` (integer, default 0), and `created_at` (timestamptz, default now()).

1.4 THE system SHALL create a PostgreSQL RPC function `ai_book_appointment_safe` that accepts `p_clinic_id`, `p_visitor_name`, `p_visitor_phone`, `p_appointment_date`, `p_start_time`, `p_end_time`, `p_treatment_type`, and `p_doctor_id` (nullable, defaulting to the clinic's `owner_id` when null), and atomically: finds or creates a patient record by phone within the given `p_clinic_id`, checks for overlapping appointments for the same `p_doctor_id` on `p_appointment_date` excluding rows with status `'cancelled'` or `'no_show'`, and inserts the appointment row, returning the new appointment id or a structured error code (`overlap_conflict | patient_create_failed | unknown_error`).

1.4a THE system SHALL ensure the Settings tab uses an UPSERT (`INSERT ... ON CONFLICT (clinic_id) DO UPDATE`) when saving `clinic_ai_settings`, so clinics that have no existing settings row receive one created automatically on first save.

1.5 THE system SHALL enable Row Level Security on `clinic_ai_settings`, `ai_conversations`, and `ai_messages` using the existing non-recursive `get_user_clinic_ids()` SECURITY DEFINER helper from `003_fix_rls_recursion.sql`.

1.6 WHEN a row is inserted or updated in `clinic_ai_settings` or `ai_conversations`, THE system SHALL automatically update the `updated_at` column via the existing `set_updated_at()` trigger function.

1.7 THE system SHALL create indexes on `ai_conversations(clinic_id)`, `ai_conversations(session_id)`, `ai_messages(conversation_id)`, and `ai_messages(clinic_id)` to support efficient lookups.

1.8 THE system SHALL expose a public view `public_clinic_ai_settings` (or equivalent column-level GRANT) that allows the `anon` role to SELECT only `clinic_id`, `enabled`, `assistant_name`, `welcome_message`, and `emergency_phone` from `clinic_ai_settings`; all other columns (quota counters, FAQs, tone, `auto_book_enabled`) remain inaccessible to unauthenticated callers because the Edge Function reads full settings via the Service Role key.

---

### Requirement 2: AI Receptionist Edge Function

**User Story:** As a patient visiting a clinic's public page, I want to send a message and receive an intelligent, helpful reply from the AI without the dentist needing to be present, so I can get answers and book appointments at any time.

#### Acceptance Criteria

2.1 THE system SHALL provide a Supabase Edge Function at `supabase/functions/ai-receptionist/index.ts` that accepts HTTP POST requests with a JSON body containing `{ clinic_slug, session_id, message, channel }` and responds with `{ reply, conversation_id, status, booking_confirmation? }`.

2.2 THE Edge Function SHALL handle HTTP OPTIONS preflight requests with appropriate CORS headers allowing cross-origin calls from the public clinic page domain.

2.3 WHEN the Edge Function receives a request, THE system SHALL validate that a clinic with the given `clinic_slug` exists and that `clinic_ai_settings.enabled` is true for that clinic; IF either check fails, THEN THE system SHALL return a 403 response with an appropriate error message.

2.4 WHEN `now() >= quota_reset_at`, THE system SHALL reset `messages_used_this_month` to 0 and advance `quota_reset_at` to `date_trunc('month', now()) + interval '1 month'` before the quota check. WHEN `messages_used_this_month >= monthly_message_limit` after any reset, THE system SHALL return a 429 response with a message indicating the clinic's AI quota is exhausted for the month, without calling the Gemini API.

2.5 WHEN a Conversation with the given `session_id` has status `human_takeover`, THE system SHALL store the incoming user message in `ai_messages` with `role = 'user'`, update `last_message_at`, and return `{ status: "human_takeover" }` without invoking Gemini.

2.6 THE Edge Function SHALL retrieve the clinic's profile, `clinic_website_settings` (name, services, working hours), active treatments and treatment packages, and the last 20 messages of the current conversation to construct the Gemini context.

2.7 THE system SHALL run a Gemini 2.5 Flash function-calling loop using `Deno.env.get("GEMINI_API_KEY")` with the following registered tools: `check_available_slots` (returns open appointment slots for a date), `find_patient_by_phone` (looks up an existing patient by phone in the clinic), `book_appointment` (calls `ai_book_appointment_safe` RPC), `reschedule_or_cancel_appointment` (updates an existing appointment status or time), and `escalate_to_dentist` (sets the conversation status to `escalated` and records a reason).

2.8 THE system SHALL enforce a system prompt guardrail that instructs Gemini never to provide medical diagnoses, prescribe medications, or give clinical advice, and to refer such questions to the dentist.

2.9 WHEN Gemini successfully returns a reply, THE system SHALL insert the assistant message into `ai_messages`, increment `messages_used_this_month` by 1, update `last_message_at` on the conversation, and return the reply to the caller.

2.10 IF Gemini returns an error or times out, THEN THE system SHALL return a 500 response with a user-friendly fallback message and log the error without exposing the raw Gemini error to the client.

2.11 THE Edge Function SHALL use `Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")` for all database writes (inserting messages, updating quota) so that unauthenticated patient callers can still trigger data mutations safely.

2.12 THE `supabase/config.toml` SHALL configure the `ai-receptionist` function with `verify_jwt = false` so unauthenticated visitors on the public clinic page can call it.

---

### Requirement 3: Recall Drafts Edge Function

**User Story:** As a dentist or receptionist, I want the system to identify patients overdue for recall and generate ready-to-send WhatsApp message drafts, so I can approve and dispatch reminders in one click without writing them myself.

#### Acceptance Criteria

3.1 THE system SHALL provide a Supabase Edge Function at `supabase/functions/ai-recall-drafts/index.ts` that accepts authenticated HTTP POST requests with a JSON body containing `{ clinic_id, recall_type }` where `recall_type` is one of `overdue_checkup | pending_treatment | post_visit_review_request`.

3.2 WHEN `recall_type` is `overdue_checkup`, THE system SHALL query patients in the clinic whose last appointment was more than 6 months ago and who have no future scheduled appointment.

3.3 WHEN `recall_type` is `pending_treatment`, THE system SHALL query treatments with status `recommended` or `planned` where the last update was more than 14 days ago.

3.4 WHEN `recall_type` is `post_visit_review_request`, THE system SHALL query appointments with status `completed` in the last 7 days where no review-request follow-up reminder already exists for that patient.

3.5 THE system SHALL pass each identified patient's name, last visit date, and clinic name to Gemini 2.5 Flash and receive a JSON array of WhatsApp message drafts in the format `{ patient_id, patient_name, message_text, reminder_type }`.

3.6 THE system SHALL insert the generated drafts into `follow_up_reminders` with `status = 'pending'` and `channel = 'whatsapp'`, setting `scheduled_at` to now plus 1 hour and `created_by` to the requesting staff user's id.

3.7 THE system SHALL return the list of created `follow_up_reminder` ids and their draft messages so the frontend can display them immediately in the Recall Drafts tab.

3.8 IF the authenticated user does not belong to the given `clinic_id`, THEN THE system SHALL return a 403 Forbidden response.

---

### Requirement 4: Public Clinic Page Chat Widget

**User Story:** As a patient on a clinic's public page, I want to see a floating chat button and have a natural conversation with the AI receptionist, so I can get information and book an appointment without calling the clinic.

#### Acceptance Criteria

4.1 THE system SHALL render a floating chat button in the bottom-right corner of the published public clinic page (`/clinic/{slug}`) WHEN `clinic_ai_settings.enabled` is true for that clinic.

4.2 WHEN a visitor opens the chat widget for the first time, THE system SHALL generate a UUID session ID and store it in `localStorage` under the key `dentflow_chat_{slug}`, so the session persists across page reloads.

4.3 THE widget SHALL display the assistant's name from `clinic_ai_settings.assistant_name` and the welcome message from `clinic_ai_settings.welcome_message` as the first message in the thread.

4.4 WHEN the visitor sends a message, THE widget SHALL POST to the `ai-receptionist` Edge Function with `{ clinic_slug, session_id, message, channel: "web_widget" }` and display a typing indicator while awaiting the response.

4.5 WHEN the Edge Function returns `{ status: "human_takeover" }`, THE widget SHALL display a banner message ("A clinic staff member has joined the chat") above the input field, keep the input field enabled so the visitor can continue typing, and poll for new `role = 'staff'` messages in the conversation at a 5-second interval, appending them to the thread as they arrive.

4.5a IF a staff reply is received during polling, THE widget SHALL append the message bubble to the thread and scroll to the bottom automatically.

4.6 WHEN the AI response includes a `booking_confirmation` object (with appointment date, time, and doctor name), THE widget SHALL render a structured booking confirmation card beneath the AI's reply instead of plain text.

4.7 IF the Edge Function returns an error (non-2xx status), THEN THE widget SHALL display a friendly error message ("Something went wrong. Please call us at [emergency_phone].") and allow the visitor to retry.

4.8 THE widget SHALL support both English and Hinglish input (mixed Hindi-English text) without any special handling, relying on Gemini's multilingual capability.

4.9 THE widget SHALL be responsive and usable on mobile screens (minimum 320px viewport width), displaying as a full-height bottom sheet on screens narrower than 640px.

4.10 WHERE the public clinic page is not published (`is_published = false`), THE system SHALL NOT render the chat widget.

---

### Requirement 5: AI Agent Dashboard — Live Inbox

**User Story:** As a dentist or receptionist, I want to monitor all AI-handled conversations in real time, take over a conversation when needed, and manually reply to patients, so I remain in control of patient communication.

#### Acceptance Criteria

5.1 THE system SHALL provide a page at `/ai-agent` accessible to users with roles `clinic_owner`, `dentist`, and `receptionist`, rendered under the `AppLayout` with `AI Agent` added to the GROWTH section of the sidebar.

5.2 THE AI Agent page SHALL contain three tabs: "Live Inbox", "Recall Drafts", and "Settings".

5.3 THE Live Inbox tab SHALL display a list of conversations sorted by `last_message_at` descending, showing visitor name, last message preview, channel badge, status badge, and time elapsed since last message.

5.4 WHEN a conversation has status `escalated`, THE system SHALL display an orange "Escalated" badge on the conversation list item and sort it to the top of the list.

5.5 WHEN a staff member selects a conversation from the list, THE system SHALL display the full message thread with role-differentiated message bubbles (visitor on the left, AI/staff on the right) and a timestamp on each message.

5.6 THE system SHALL provide a "Pause AI / Take Over" toggle button within an open conversation that, when activated, sets the conversation `status` to `human_takeover` and updates the UI to show a staff reply input box.

5.7 WHILE a conversation status is `human_takeover`, THE system SHALL display the staff reply input box and a "Send" button, and WHEN the staff sends a message, THE system SHALL insert it into `ai_messages` with `role = 'staff'` and update `last_message_at` on the conversation.

5.8 THE system SHALL provide a "Resume AI" button that sets the conversation `status` back to `ai_active` and hides the staff reply input box.

5.9 THE system SHALL provide a "Close Conversation" button that sets the conversation `status` to `closed`.

5.10 THE Live Inbox tab SHALL display an ROI metrics strip at the top showing: AI Conversations This Month, Appointments Booked by AI, Escalations This Month, and Monthly Quota Used (as a percentage with a progress bar).

---

### Requirement 6: AI Agent Dashboard — Recall Drafts

**User Story:** As a dentist, I want to generate AI-drafted recall messages and approve them in one click, so I can run effective patient recall campaigns in seconds without manually writing each message.

#### Acceptance Criteria

6.1 THE Recall Drafts tab SHALL display three "Generate" buttons, one for each recall type: "Overdue Check-up Recall", "Pending Treatment Nudge", and "Review Request".

6.2 WHEN a staff member clicks a "Generate" button, THE system SHALL call the `ai-recall-drafts` Edge Function with the appropriate `recall_type` and display a loading state while drafts are being generated.

6.3 THE system SHALL display each generated draft as a card showing patient name, last visit or treatment date, the AI-drafted WhatsApp message text, and an editable text area pre-filled with the draft text so staff can refine it before approval.

6.4 WHEN a staff member clicks "Approve & Share" on a draft card, THE system SHALL update the `follow_up_reminder` status to `sent` and open a pre-filled WhatsApp share link (`https://wa.me/{phone}?text={encoded_message}`) in a new browser tab.

6.5 WHEN a staff member clicks "Discard" on a draft card, THE system SHALL delete the `follow_up_reminder` row and remove the card from the UI.

6.6 IF no patients are found for a given recall type, THE system SHALL display an empty state message indicating no patients currently qualify.

---

### Requirement 7: AI Agent Dashboard — Settings

**User Story:** As a clinic owner, I want to configure the AI agent's personality, capabilities, and limits from a simple settings panel, so I can tailor its behavior to my clinic's needs without code changes.

#### Acceptance Criteria

7.1 THE Settings tab SHALL allow the clinic owner to toggle the AI agent on or off using an `enabled` switch, and THE system SHALL persist the change to `clinic_ai_settings.enabled` via an authenticated Supabase update.

7.2 THE Settings tab SHALL provide text inputs for `assistant_name` and `welcome_message` that are pre-populated from `clinic_ai_settings` and saved on a single "Save Settings" button click.

7.3 THE Settings tab SHALL provide a dropdown selector for `tone` with the three options: "Warm & Professional", "Formal", and "Friendly & Casual".

7.4 THE Settings tab SHALL provide a text input for `emergency_phone` that is displayed to patients when the AI is unavailable or quota is exhausted.

7.5 THE Settings tab SHALL provide an `auto_book_enabled` toggle that, when disabled, prevents the AI from calling the `book_appointment` tool and instructs the AI to ask the visitor to call the clinic instead.

7.6 THE Settings tab SHALL display the current `messages_used_this_month` and `monthly_message_limit` as a read-only quota meter.

7.7 THE Settings tab SHALL provide a custom FAQs editor where the owner can add, edit, and remove FAQ entries (each with a `question` and `answer` field), stored as a JSON array in `clinic_ai_settings.custom_faqs`, which the AI includes in its context.

7.8 IF a user with role `receptionist` or `staff` navigates to the Settings tab, THE system SHALL display the settings as read-only and hide the "Save Settings" button.

---

### Requirement 8: Subscription Gating

**User Story:** As a DentFlow platform owner, I want the AI Agent feature restricted to Professional and Premium plan subscribers, so that only paying customers at the appropriate tier can activate it.

#### Acceptance Criteria

8.1 WHEN a clinic's active subscription is on the Starter plan, THE system SHALL display the AI Agent sidebar link with a lock icon and, when clicked, redirect to the subscription upgrade page instead of the AI Agent dashboard.

8.2 WHEN a clinic's subscription is on the Professional or Premium plan, THE system SHALL grant full access to the AI Agent dashboard and the AI Receptionist widget.

8.3 IF a clinic's subscription status is `expired` or `cancelled`, THEN THE system SHALL treat it as Starter-tier for the purposes of AI Agent access.

8.4 THE `ai-receptionist` Edge Function SHALL validate that the clinic's subscription plan is `professional` or `premium` and that the subscription status is `active` or `trial`; IF either condition is not met, THEN THE system SHALL return a 403 response with an upgrade prompt message, so that clinics on a 14-day free trial of Professional or Premium can use the AI Agent without restriction.

---

### Requirement 9: Security and Multi-Tenancy

**User Story:** As a DentFlow platform owner, I want to guarantee that AI conversation data is fully isolated between clinics and that no API secrets are exposed to the browser, so that the platform remains secure and compliant.

#### Acceptance Criteria

9.1 THE system SHALL NEVER place `GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, or any other server-side secret in `VITE_*` environment variables or any frontend-accessible code.

9.2 THE system SHALL enforce Row Level Security on `clinic_ai_settings`, `ai_conversations`, and `ai_messages` such that a staff user of Clinic A cannot read or write rows belonging to Clinic B.

9.3 THE `ai-receptionist` Edge Function SHALL identify the clinic exclusively by `clinic_slug` (a public identifier) and SHALL NOT accept `clinic_id` directly from the unauthenticated caller.

9.4 THE `ai_book_appointment_safe` RPC function SHALL scope all patient and appointment lookups to the given `p_clinic_id` parameter, SHALL exclude cancelled and no-show appointments from overlap checks, and SHALL reject any insertion that would create a duplicate appointment overlap, returning a structured error code rather than raising an unhandled exception.

9.5 THE system SHALL sanitize all visitor-supplied input (visitor name, phone, message text) by passing them as parameterized values to the Gemini prompt and to database queries, never by interpolating raw strings into SQL or prompt templates.

9.6 THE Edge Function SHALL validate that `clinic_slug` resolves to an active clinic (`clinics.is_active = true`) before processing any request.
