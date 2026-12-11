# Implementation Plan: DentFlow AI Dental Receptionist and Recall Agent

## Overview

Implements the AI Dental Receptionist and Recall Agent across three phases: database schema and types, Supabase Edge Functions, and React frontend. All tasks are coding, integration, or testing work. The dependency graph reflects that Phase 2 (Edge Functions) and Phase 3 (Frontend) can proceed in parallel after Phase 1 is complete, with frontend components that depend on each other following their natural order.

## Tasks

### Phase 1: Database & Types

- [x] 1. Write migration `supabase/migrations/011_ai_agent.sql`
  - [x] 1.1 Create `clinic_ai_settings` table with all columns including `quota_reset_at` defaulting to the first day of next month and `custom_faqs` as JSONB default `'[]'`
  _Requirements: 1.1_
  - [x] 1.2 Create `ai_conversations` table with `updated_at` column and `UNIQUE (clinic_id, session_id)` constraint
  _Requirements: 1.2_
  - [x] 1.3 Create `ai_messages` table with `role`, `tool_name`, `tool_payload`, and `tokens_used` columns
  _Requirements: 1.3_
  - [x] 1.4 Create `ai_book_appointment_safe` RPC: validate `p_end_time > p_start_time`, resolve doctor fallback to `owner_id`, acquire advisory lock via `pg_advisory_xact_lock`, find-or-create patient, check overlaps excluding `cancelled`/`no_show`, insert appointment, return structured JSON error codes
  _Requirements: 1.4, 9.4_
  - [x] 1.5 Apply `REVOKE ALL ON FUNCTION ai_book_appointment_safe FROM PUBLIC, anon, authenticated` and `GRANT EXECUTE TO service_role`
  _Requirements: 9.1_
  - [x] 1.6 Enable RLS on `clinic_ai_settings`, `ai_conversations`, and `ai_messages` using the `get_user_clinic_ids()` SECURITY DEFINER helper from `003_fix_rls_recursion.sql`
  _Requirements: 1.5, 9.2_
  - [x] 1.7 Create `public_clinic_ai_settings` view with 5 columns (`clinic_id`, `enabled`, `assistant_name`, `welcome_message`, `emergency_phone`); grant SELECT to both `anon` and `authenticated`
  _Requirements: 1.8_
  - [x] 1.8 Add `GRANT SELECT, INSERT, UPDATE, DELETE ON clinic_ai_settings, ai_conversations, ai_messages TO authenticated` following the `007_grant_permissions.sql` pattern
  _Requirements: 1.8_
  - [x] 1.9 Attach `set_updated_at()` trigger to `clinic_ai_settings` and `ai_conversations`; create all four indexes on `ai_conversations(clinic_id)`, `ai_conversations(session_id)`, `ai_messages(conversation_id)`, `ai_messages(clinic_id)`
  _Requirements: 1.6, 1.7_

- [x] 2. Extend `src/types/database.ts`
  - [x] 2.1 Add `clinic_ai_settings` Row, Insert, and Update types including `FAQEntry` interface and `quota_reset_at` field
  _Requirements: 1.1_
  - [x] 2.2 Add `ai_conversations` Row, Insert, and Update types
  _Requirements: 1.2_
  - [x] 2.3 Add `ai_messages` Row and Insert types
  _Requirements: 1.3_
  - [x] 2.4 Add `PublicClinicAISettings` interface matching the 5-column view shape
  _Requirements: 1.8_

### Phase 2: Edge Functions

- [x] 3. Create `supabase/functions/ai-receptionist/index.ts` — validation and conversation management
  - [x] 3.1 Handle CORS preflight (`OPTIONS`) with correct `Access-Control-Allow-*` headers; return 200 immediately
  _Requirements: 2.2_
  - [x] 3.2 Implement request type discrimination: route `body.action === 'poll'` to poll handler, all other requests to chat handler
  _Requirements: 2.1_
  - [x] 3.3 Chat handler: validate `clinic_slug` resolves to an active clinic (`is_active = true`) via Service Role; return 403 `clinic_not_found` if not
  _Requirements: 2.3, 9.3, 9.6_
  - [x] 3.4 Fetch full `clinic_ai_settings` row via Service Role; return 403 `ai_disabled` if `enabled = false`
  _Requirements: 2.3_
  - [x] 3.5 Validate subscription plan is `professional` or `premium` and status is `active` or `trial`; return 403 `upgrade_required` if not (uses `'trial'` matching `001_initial_schema.sql` CHECK constraint)
  _Requirements: 8.4_
  - [x] 3.6 Monthly quota reset: when `now() >= quota_reset_at`, UPDATE `messages_used_this_month = 0` and advance `quota_reset_at`; then check quota; return 429 `quota_exhausted` if `messages_used >= monthly_message_limit`
  _Requirements: 2.4_
  - [x] 3.7 UPSERT `ai_conversations` by `(clinic_id, session_id)`; if `status = 'human_takeover'`, INSERT user message row and return `{ status: "human_takeover" }` without calling Gemini
  _Requirements: 2.5_

- [x] 4. Create `supabase/functions/ai-receptionist/index.ts` — Gemini loop and tool handlers
  - [x] 4.1 Fetch last 20 `ai_messages` for the conversation; build system prompt with clinic name, city, address, working hours, services, treatments list, tone instruction, custom FAQs, and 5 guardrail rules
  _Requirements: 2.6, 2.8_
  - [x] 4.2 Read model from `Deno.env.get('GEMINI_MODEL') ?? 'gemini-2.5-flash'`; build tools array conditionally omitting `book_appointment` when `auto_book_enabled = false`
  _Requirements: 2.7_
  - [x] 4.3 Implement Gemini function-calling loop capped at 4 iterations; return fallback apology message if cap is reached without a final text reply
  _Requirements: 2.7_
  - [x] 4.4 Implement `handleCheckAvailableSlots`: query `appointments` for the given date and doctor scoped to `clinic_id`; compute free 30-minute slots against `working_hours`
  _Requirements: 2.7_
  - [x] 4.5 Implement `handleFindPatientByPhone`: query `patients` by `phone` scoped to `clinic_id`
  _Requirements: 2.7_
  - [x] 4.6 Implement `handleBookAppointment`: call `ai_book_appointment_safe` RPC via Service Role; on success insert `role='tool'` message with `tool_name='book_appointment'` and full `tool_payload` including `appointment_id`; return `BookingConfirmation`
  _Requirements: 2.7, 2.9_
  - [x] 4.7 Implement `handleRescheduleOrCancel`: UPDATE `appointments` row for `cancel` (set `status='cancelled'`) or `reschedule` (set new date/time) scoped to `clinic_id`
  _Requirements: 2.7_
  - [x] 4.8 Implement `handleEscalateToDentist`: UPDATE `ai_conversations.status = 'escalated'` and set `escalation_reason`
  _Requirements: 2.7_
  - [x] 4.9 After final Gemini reply: INSERT user and assistant messages into `ai_messages`; INCREMENT `messages_used_this_month`; UPDATE `last_message_at`; return `ReceptionistResponse`; wrap all Gemini calls in try/catch and return 500 with user-friendly message on failure without exposing raw error
  _Requirements: 2.9, 2.10, 2.11_

- [x] 5. Create `supabase/functions/ai-receptionist/index.ts` — poll mode handler
  - [x] 5.1 Poll handler: resolve `clinic_id` from `clinic_slug` via Service Role; find `ai_conversations` by `(clinic_id, session_id)`; return all `ai_messages` where `role='staff'` AND `created_at > after`; return current conversation `status`; write no rows, call no Gemini
  _Requirements: 2.5, 4.5, 4.5a_

- [x] 6. Create `supabase/functions/ai-recall-drafts/index.ts`
  - [x] 6.1 Verify JWT; extract `user_id` from token; verify user belongs to `clinic_id` via Service Role; return 403 if not
  _Requirements: 3.8_
  - [x] 6.2 Implement `overdue_checkup` patient query: patients with last non-cancelled appointment > 6 months ago and no future appointment; limit 50
  _Requirements: 3.2_
  - [x] 6.3 Implement `pending_treatment` query: treatments with status `recommended` or `planned` updated > 14 days ago; limit 50
  _Requirements: 3.3_
  - [x] 6.4 Implement `post_visit_review_request` query: completed appointments in last 7 days with no existing review-type `follow_up_reminders` row for that patient in the same period; limit 50
  _Requirements: 3.4_
  - [x] 6.5 Build Gemini prompt with patient list, clinic name, recall type description, and tone; parse Gemini response as JSON array; validate each item has `patient_id`, `patient_name`, `message_text`
  _Requirements: 3.5_
  - [x] 6.6 Bulk-insert results into `follow_up_reminders` with `status='pending'`, `channel='whatsapp'`, `scheduled_at = now() + 1 hour`, `created_by = user_id`, and `reminder_type` mapped from `recall_type`
  _Requirements: 3.6_
  - [x] 6.7 Return `RecallResponse` with created reminder ids, patient names, phones, and message texts
  _Requirements: 3.7_

- [x] 7. Update `supabase/config.toml`
  - [x] 7.1 Add `[functions.ai-receptionist]` block with `verify_jwt = false`
  _Requirements: 2.12_
  - [x] 7.2 Add `[functions.ai-recall-drafts]` block with `verify_jwt = true`
  _Requirements: 3.1_

### Phase 3: React Frontend

- [x] 8. Create shared AI component library under `src/components/ai/`
  - [x] 8.1 Create `ChatMessage.tsx`: renders a single message bubble; `user` role left-aligned with slate background; `assistant` and `staff` right-aligned with teal/blue background; shows formatted timestamp below each bubble
  _Requirements: 4.6, 5.5_
  - [x] 8.2 Create `BookingConfirmationCard.tsx`: teal card showing appointment date, start time, doctor name, and treatment type; rendered as a child of the AI message bubble when `booking_confirmation` is present in the response
  _Requirements: 4.6_
  - [x] 8.3 Create `HumanTakeoverBanner.tsx`: amber info bar reading "A clinic staff member has joined the chat"; displayed above the chat input when `status === 'human_takeover'`
  _Requirements: 4.5_

- [x] 9. Create `src/hooks/useAIAccess.ts`
  - [x] 9.1 Query the clinic's active subscription (plan slug + status) from Supabase; return `{ hasAccess: boolean, planSlug: string | null }`; `hasAccess = true` only when plan is `professional` or `premium` AND status is `active` or `trial`
  _Requirements: 8.1, 8.2, 8.3_

- [x] 10. Update `Sidebar.tsx` with AI Agent entry
  - [x] 10.1 Import `Bot` and `Lock` icons from lucide-react; add `AI Agent` entry to `GROWTH` section in `STAFF_NAV`; call `useAIAccess` and set `href` to `/ai-agent` when `hasAccess = true` or `/settings/subscription` when false; render `Lock` icon overlay when locked
  _Requirements: 8.1, 8.2_

- [x] 11. Create `src/components/ai/ClinicChatWidget.tsx`
  - [x] 11.1 On mount, fetch `public_clinic_ai_settings` via the anon Supabase client for the given `clinicSlug`; render nothing if `enabled = false` or fetch fails
  _Requirements: 4.1, 4.10_
  - [x] 11.2 Render fixed bottom-right chat bubble button; on click open the chat panel; check `localStorage` for `dentflow_chat_{slug}`; generate and persist a `crypto.randomUUID()` session ID if absent
  _Requirements: 4.1, 4.2_
  - [x] 11.3 Display `assistantName` and `welcomeMessage` as the first message bubble on first open; maintain `UIMessage[]` local state
  _Requirements: 4.3_
  - [x] 11.4 Implement send flow: append optimistic user bubble; POST to Edge Function; replace bubble on success; show typing indicator during fetch; display booking confirmation card when `booking_confirmation` is present
  _Requirements: 4.4, 4.6_
  - [x] 11.5 On `status === 'human_takeover'` response, render `HumanTakeoverBanner`; keep input field enabled; start `useConversationPolling` hook
  _Requirements: 4.5, 4.5a_
  - [x] 11.6 Implement `useConversationPolling` hook: POST `{ action:'poll', clinic_slug, session_id, after }` to Edge Function every 5 seconds; append returned staff messages; update `lastPolledAt`; clear interval when status changes away from `human_takeover` or component unmounts
  _Requirements: 4.5, 4.5a_
  - [x] 11.7 On non-2xx error, display "Something went wrong. Please call [emergency_phone]." with a retry button
  _Requirements: 4.7_
  - [x] 11.8 Apply responsive layout using Tailwind: standard bottom-right panel on `sm:` and above; full-height bottom sheet sliding up from bottom on screens narrower than 640px
  _Requirements: 4.9_

- [x] 12. Integrate `ClinicChatWidget` into the public clinic page
  - [x] 12.1 Identify the public clinic page component rendered at `/clinic/{slug}`; add a `useEffect` to fetch `public_clinic_ai_settings` for the slug; conditionally render `<ClinicChatWidget>` with the fetched props when `enabled = true` and the page `is_published = true`
  _Requirements: 4.1, 4.10_

- [x] 13. Create `src/pages/ai-agent/AIAgentPage.tsx` and route
  - [x] 13.1 Create `AIAgentPage.tsx` with three-tab state (`'inbox' | 'recall' | 'settings'`); render tab strip using existing shadcn/ui pattern; call `useAIAccess` and redirect to `/settings/subscription` if `hasAccess = false`
  _Requirements: 5.1, 5.2, 8.1_
  - [x] 13.2 Add `<Route path="/ai-agent" element={<AIAgentPage />} />` inside the `StaffRoute > AppLayout` block in `src/App.tsx`
  _Requirements: 5.1_

- [x] 14. Create `src/pages/ai-agent/components/ROIMetricsStrip.tsx`
  - [x] 14.1 Use `useQuery` to fetch: conversation count this month, AI-booked appointments count from `ai_messages` where `role='tool'` AND `tool_name='book_appointment'`, escalation count from `ai_conversations` where `status='escalated'`, and quota settings from `clinic_ai_settings`
  _Requirements: 5.10_
  - [x] 14.2 Render four metric cards: "AI Conversations", "Appointments Booked by AI", "Escalations", "Quota Used" with a progress bar showing `messages_used_this_month / monthly_message_limit`
  _Requirements: 5.10_

- [x] 15. Create Live Inbox tab components
  - [x] 15.1 Create `ConversationList.tsx`: fetch `ai_conversations` sorted by `last_message_at` desc; pin `escalated` rows to the top; render visitor name, last message preview (from joined `ai_messages`), channel and status badges, time-ago label; highlight selected row
  _Requirements: 5.3, 5.4_
  - [x] 15.2 Create `MessageThread.tsx`: fetch all `ai_messages` for the selected conversation; render `ChatMessage` bubbles with role-based alignment; auto-scroll to bottom on mount and when new messages arrive
  _Requirements: 5.5_
  - [x] 15.3 Create `StaffReplyBox.tsx`: textarea + Send button; on submit INSERT `role='staff'` message into `ai_messages` and UPDATE `last_message_at` on the conversation via authenticated Supabase client; invalidate the message thread query
  _Requirements: 5.7_
  - [x] 15.4 Create `LiveInboxTab.tsx`: compose `ROIMetricsStrip`, `ConversationList`, and `MessageThread` in a two-column layout; wire "Pause AI / Take Over" (UPDATE status to `human_takeover`, show `StaffReplyBox`), "Resume AI" (UPDATE to `ai_active`, hide `StaffReplyBox`), and "Close Conversation" (UPDATE to `closed`) buttons
  _Requirements: 5.6, 5.8, 5.9, 5.10_

- [x] 16. Create `src/pages/ai-agent/components/RecallDraftCard.tsx`
  - [x] 16.1 Render patient name, relevant date (last visit or treatment date), and an editable `<textarea>` pre-filled with `draft.message_text`; track edited value in local state
  _Requirements: 6.3_
  - [x] 16.2 "Approve & Share" button: disabled until `editedText` is non-empty; calls `onApprove(draft, editedText)` where `editedText` is the current textarea value
  _Requirements: 6.4_
  - [x] 16.3 "Discard" button: calls `onDiscard(draft)` and removes the card from the parent list
  _Requirements: 6.5_

- [x] 17. Create `src/pages/ai-agent/tabs/RecallDraftsTab.tsx`
  - [x] 17.1 Render three "Generate" buttons for `overdue_checkup`, `pending_treatment`, and `post_visit_review_request`; show per-button loading spinner during Edge Function call
  _Requirements: 6.1, 6.2_
  - [x] 17.2 On generate click, call `ai-recall-drafts` Edge Function with the clinic's JWT (from Supabase session); parse `RecallResponse`; populate `drafts` state for that recall type
  _Requirements: 6.2_
  - [x] 17.3 Implement `handleApprove(draft, editedText)`: UPDATE `follow_up_reminders` with `status='sent'` and the `editedText`; normalize phone with `91` prefix (`normalizeIndianPhone` utility); open `https://wa.me/{phone}?text={encoded}` in a new tab; remove card from state
  _Requirements: 6.4_
  - [x] 17.4 Implement `handleDiscard(draft)`: DELETE `follow_up_reminders` row; remove card from state
  _Requirements: 6.5_
  - [x] 17.5 Render empty state card when no drafts have been generated or no patients qualify for the selected recall type
  _Requirements: 6.6_

- [x] 18. Create `src/pages/ai-agent/tabs/AgentSettingsTab.tsx`
  - [x] 18.1 Fetch `clinic_ai_settings` on mount via authenticated client using `useQuery`; populate form with existing values or sensible defaults
  _Requirements: 7.1, 7.2_
  - [x] 18.2 Render `enabled` toggle, `assistant_name` input, `welcome_message` textarea, `tone` dropdown (3 options), `emergency_phone` input, and `auto_book_enabled` toggle
  _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_
  - [x] 18.3 Render read-only quota meter: progress bar showing `messages_used_this_month / monthly_message_limit` with numeric label
  _Requirements: 7.6_
  - [x] 18.4 Render custom FAQs editor: list of `{ question, answer }` pairs with Add, Edit (inline), and Remove controls; serialize to `custom_faqs` JSONB on save
  _Requirements: 7.7_
  - [x] 18.5 "Save Settings" button runs UPSERT (`onConflict: 'clinic_id'`) on `clinic_ai_settings`; invalidates `['ai-settings', clinic.id]` query; check `profile.role` — render all fields `readOnly` and hide Save button for `receptionist` and `staff` roles
  _Requirements: 1.4a, 7.1, 7.8_

## Notes

- The dependency graph uses only leaf subtask IDs (no parent task IDs). Subtasks within a parent are listed sequentially and can be implemented in order.
- Tasks 3–7 (Edge Functions) and Tasks 8–18 (React Frontend) can be developed in parallel after Tasks 1–2 (database) are complete.
- The public clinic page component (`/clinic/{slug}`) must be identified and confirmed before starting Task 12; if it does not yet exist as a named component, it needs to be located in the routing setup first.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3"] },
    { "id": 1, "tasks": ["1.4", "1.5", "1.6", "1.7", "1.8", "1.9"] },
    { "id": 2, "tasks": ["2.1", "2.2", "2.3", "2.4", "7.1", "7.2"] },
    { "id": 3, "tasks": ["3.1", "3.2", "3.3", "3.4", "3.5", "3.6", "3.7", "6.1", "8.1", "8.2", "8.3", "9.1"] },
    { "id": 4, "tasks": ["4.1", "4.2", "4.3", "6.2", "6.3", "6.4", "10.1", "13.1", "13.2"] },
    { "id": 5, "tasks": ["4.4", "4.5", "4.6", "4.7", "4.8", "6.5", "6.6", "6.7", "11.1", "11.2", "11.3", "14.1", "14.2", "15.1", "15.2", "15.3", "16.1", "16.2", "16.3", "17.1", "17.2", "18.1", "18.2", "18.3", "18.4"] },
    { "id": 6, "tasks": ["4.9", "5.1", "11.4", "11.5", "11.6", "11.7", "11.8", "15.4", "17.3", "17.4", "17.5", "18.5"] },
    { "id": 7, "tasks": ["12.1"] }
  ]
}
```
