// =============================================================================
// DentFlow — AI Dental Receptionist (Edge Function, Deno)
// Public endpoint (verify_jwt = false). Two modes:
//   Poll:  { action: 'poll', clinic_slug, session_id, after }
//   Chat:  { clinic_slug, session_id, message, channel? }
// Never trusts the caller: the clinic is resolved ONLY by clinic_slug via
// the service-role client.
// =============================================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

// -----------------------------------------------------------------------------
// CORS — required on every response, including errors
// -----------------------------------------------------------------------------
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function corsJson(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------
type Tone = "warm_professional" | "formal" | "friendly_casual";

interface Clinic {
  id: string;
  name: string;
  city: string | null;
  address: string | null;
  phone: string | null;
  working_hours: Record<string, unknown> | null;
}

interface AiSettings {
  enabled: boolean;
  assistant_name: string;
  tone: Tone;
  welcome_message: string | null;
  emergency_phone: string | null;
  auto_book_enabled: boolean;
  monthly_message_limit: number;
  messages_used_this_month: number;
  quota_reset_at: string;
  custom_faqs: unknown;
}

interface Conversation {
  id: string;
  clinic_id: string;
  status: "ai_active" | "human_takeover" | "escalated" | "closed";
  escalation_reason: string | null;
  patient_id: string | null;
  last_message_at: string | null;
}

interface ChatMessageRow {
  id: string;
  role: "user" | "assistant" | "staff" | "tool";
  content: string | null;
  tool_name: string | null;
  created_at: string;
}

interface BookingConfirmation {
  appointment_id: string;
  patient_id: string;
  date: string;
  start_time: string;
  treatment_type: string | null;
  doctor_name: string | null;
}

interface GeminiPart {
  text?: string;
  functionCall?: { name: string; args: Record<string, unknown> };
  functionResponse?: { name: string; response: Record<string, unknown> };
}

interface GeminiResponse {
  candidates?: {
    content?: { parts?: GeminiPart[] };
    finishReason?: string;
  }[];
}

// -----------------------------------------------------------------------------
// Input validation helpers
// -----------------------------------------------------------------------------
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function isValidDate(v: unknown): v is string {
  return typeof v === "string" && DATE_RE.test(v);
}

function isValidTime(v: unknown): v is string {
  return typeof v === "string" && TIME_RE.test(v);
}

function sanitizePhone(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const digits = v.replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 15 ? digits : null;
}

// -----------------------------------------------------------------------------
// Gemini call helper (same v1beta pattern as ai-recall-drafts)
// -----------------------------------------------------------------------------
async function callGemini(
  body: Record<string, unknown>
): Promise<GeminiResponse> {
  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) throw new Error("missing_gemini_key");
  const model = Deno.env.get("GEMINI_MODEL") ?? "gemini-2.5-flash";
  const url =
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`gemini_http_${res.status}`);
  return (await res.json()) as GeminiResponse;
}

// -----------------------------------------------------------------------------
// Working hours parsing (JSONB shape is free-form; be defensive)
// Expected shapes: { open: "09:00", close: "18:00" } or
// { monday: { open, close }, ... } or { days: { ... } }
// -----------------------------------------------------------------------------
interface DayWindow {
  open: string; // "HH:MM"
  close: string; // "HH:MM"
}

function parseWorkingHours(
  wh: Record<string, unknown> | null
): DayWindow | null {
  if (!wh) return null;
  const toWin = (o: unknown, c: unknown): DayWindow | null =>
    isValidTime(o) && isValidTime(c) ? { open: o, close: c } : null;

  // Single { open, close }
  const single = toWin(wh.open, wh.close);
  if (single) return single;

  // Per-day map — pick the widest window across days
  let widest: DayWindow | null = null;
  const dayKeys = [
    "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
    "mon", "tue", "wed", "thu", "fri", "sat", "sun",
  ];
  for (const map of [wh, wh.days]) {
    if (!map || typeof map !== "object") continue;
    for (const k of dayKeys) {
      const d = (map as Record<string, unknown>)[k];
      if (!d || typeof d !== "object") continue;
      const rec = d as Record<string, unknown>;
      const win = toWin(rec.open ?? rec.start, rec.close ?? rec.end);
      if (win && (!widest || win.close > widest.close)) widest = win;
    }
  }
  return widest;
}

// "HH:MM" → minutes since midnight
function toMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

function toTime(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

// -----------------------------------------------------------------------------
// Data access helpers
// -----------------------------------------------------------------------------
async function getClinicBySlug(
  admin: SupabaseClient,
  slug: string
): Promise<Clinic | null> {
  const { data, error } = await admin
    .from("clinics")
    .select("id, name, city, address, phone, working_hours")
    .eq("slug", slug)
    .eq("is_active", true)
    .limit(1);
  if (error || !data || data.length === 0) return null;
  return data[0] as Clinic;
}

async function getAiSettings(
  admin: SupabaseClient,
  clinicId: string
): Promise<AiSettings | null> {
  const { data, error } = await admin
    .from("clinic_ai_settings")
    .select(
      "enabled, assistant_name, tone, welcome_message, emergency_phone, " +
        "auto_book_enabled, monthly_message_limit, messages_used_this_month, " +
        "quota_reset_at, custom_faqs"
    )
    .eq("clinic_id", clinicId)
    .limit(1);
  if (error || !data || data.length === 0) return null;
  return data[0] as AiSettings;
}

async function subscriptionAllowsAi(
  admin: SupabaseClient,
  clinicId: string
): Promise<boolean> {
  const { data, error } = await admin
    .from("subscriptions")
    .select(
      "status, subscription_plans(slug)"
    )
    .eq("clinic_id", clinicId)
    .order("created_at", { ascending: false })
    .limit(1);
  if (error || !data || data.length === 0) return false;
  const row = data[0] as {
    status: string;
    subscription_plans: { slug: string } | null;
  };
  const planSlug = row.subscription_plans?.slug;
  return (
    (planSlug === "professional" || planSlug === "premium") &&
    (row.status === "active" || row.status === "trial")
  );
}

async function getOrCreateConversation(
  admin: SupabaseClient,
  clinicId: string,
  sessionId: string,
  channel: string
): Promise<Conversation | null> {
  const { data: existing } = await admin
    .from("ai_conversations")
    .select(
      "id, clinic_id, status, escalation_reason, patient_id, last_message_at"
    )
    .eq("clinic_id", clinicId)
    .eq("session_id", sessionId)
    .limit(1);
  if (existing && existing.length > 0) {
    const conv = existing[0] as Conversation;
    if (conv.status === "closed") {
      await admin
        .from("ai_conversations")
        .update({ status: "ai_active" })
        .eq("id", conv.id);
      conv.status = "ai_active";
    }
    return conv;
  }

  const { data: created, error } = await admin
    .from("ai_conversations")
    .insert({
      clinic_id: clinicId,
      session_id: sessionId,
      channel,
      status: "ai_active",
    })
    .select(
      "id, clinic_id, status, escalation_reason, patient_id, last_message_at"
    )
    .limit(1);
  if (error || !created || created.length === 0) return null;
  return created[0] as Conversation;
}

async function getChatHistory(
  admin: SupabaseClient,
  conversationId: string
): Promise<ChatMessageRow[]> {
  const { data, error } = await admin
    .from("ai_messages")
    .select("id, role, content, tool_name, created_at")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true })
    .limit(50);
  if (error || !data) return [];
  const rows = data as ChatMessageRow[];
  // last 20, skipping 'tool' rows
  return rows.filter((r) => r.role !== "tool").slice(-20);
}

// -----------------------------------------------------------------------------
// Context assembly (Task 4.1)
// -----------------------------------------------------------------------------
async function buildSystemPrompt(
  admin: SupabaseClient,
  clinic: Clinic,
  settings: AiSettings,
  autoBookEnabled: boolean
): Promise<string> {
  const clinicId = clinic.id;

  // Website settings
  const { data: web } = await admin
    .from("clinic_website_settings")
    .select("tagline, about_text, services")
    .eq("clinic_id", clinicId)
    .limit(1);
  const w = (web && web[0]) as
    | { tagline: string | null; about_text: string | null; services: unknown }
    | undefined;

  // Active treatments (distinct name + cost)
  const { data: treatments } = await admin
    .from("treatments")
    .select("treatment_name, estimated_cost")
    .eq("clinic_id", clinicId)
    .neq("status", "cancelled")
    .order("updated_at", { ascending: false })
    .limit(200);
  const treatmentList = new Map<string, number | null>();
  for (const t of (treatments ?? []) as {
    treatment_name: string;
    estimated_cost: number | null;
  }[]) {
    if (!treatmentList.has(t.treatment_name)) {
      treatmentList.set(t.treatment_name, t.estimated_cost);
    }
  }

  // Treatment packages
  const { data: packages } = await admin
    .from("treatment_packages")
    .select("name, description, items, total_price, original_price")
    .eq("clinic_id", clinicId)
    .eq("is_active", true)
    .limit(20);
  const packageLines = (packages ?? []).map(
    (p: {
      name: string;
      description: string | null;
      total_price: number;
      original_price: number;
    }) =>
      `- ${p.name} (₹${p.total_price}, originally ₹${p.original_price})` +
      (p.description ? ` — ${p.description}` : "")
  );

  const toneInstructions: Record<Tone, string> = {
    warm_professional:
      "Tone: warm and professional. Courteous, caring, never stiff.",
    formal:
      "Tone: formal and precise. Use polite, structured sentences.",
    friendly_casual:
      "Tone: friendly and casual, like a helpful front-desk colleague. Light, approachable.",
  };

  const faqText =
    Array.isArray(settings.custom_faqs) && settings.custom_faqs.length > 0
      ? JSON.stringify(settings.custom_faqs, null, 1)
      : "(none)";

  const treatmentText =
    treatmentList.size > 0
      ? [...treatmentList.entries()]
          .map(
            ([n, c]) => `- ${n}${c != null ? ` (approx ₹${c})` : ""}`
          )
          .join("\n")
      : "(ask the patient to contact the clinic for the treatment list)";

  const hours = parseWorkingHours(clinic.working_hours);
  const hoursText = hours
    ? `Clinic timings: ${hours.open} to ${hours.close} (confirm exact day-wise hours with the clinic if asked).`
    : "Clinic timings: not configured — ask the patient to call the clinic.";

  return `You are "${settings.assistant_name}", the AI receptionist for the dental clinic "${clinic.name}"${clinic.city ? ` in ${clinic.city}` : ""}.
${toneInstructions[settings.tone]}

CLINIC DETAILS
- Address: ${clinic.address ?? "not available"}
- City: ${clinic.city ?? "not available"}
- Phone: ${clinic.phone ?? "not available"}
- ${hoursText}
- Tagline: ${w?.tagline ?? "not available"}
- About: ${w?.about_text ?? "not available"}
- Services: ${w?.services ? JSON.stringify(w.services) : "see treatments below"}
- Emergency phone: ${settings.emergency_phone ?? clinic.phone ?? "not available"}

TREATMENTS OFFERED
${treatmentText}

TREATMENT PACKAGES (suggest these when the patient asks about pricing or services)
${packageLines.length > 0 ? packageLines.join("\n") : "(no packages configured)"}

CLINIC FAQs
${faqText}

LANGUAGE
Reply in the SAME language the patient uses — Indian English OR natural Romanized Hinglish (e.g. "Ji, aap Monday ko 11 baje aa sakte hain?"). Match their language exactly.

HARD RULES (never break these)
1. NEVER diagnose dental conditions, prescribe medicines, or give medical or dosage advice. For any clinical question, direct the patient to the dentist.
2. For emergencies (severe pain, bleeding, swelling, trauma) share the emergency phone immediately and offer the escalate_to_dentist tool.
3. NEVER claim an appointment is confirmed or booked unless the book_appointment tool returned success. Only after a successful booking may you confirm it.
4. When the patient asks about pricing or services, suggest relevant treatment packages from the list above.
5. Keep replies to at most 3 short paragraphs.${autoBookEnabled ? "" : "\n6. Online booking is currently disabled — the patient must call the clinic to book. Do not attempt to book appointments."}`;
}

// -----------------------------------------------------------------------------
// Tool declarations (Task 4.2)
// -----------------------------------------------------------------------------
function buildToolDeclarations(autoBookEnabled: boolean): Record<string, unknown>[] {
  const decls: Record<string, unknown>[] = [
    {
      name: "check_available_slots",
      description:
        "Check free 30-minute appointment slots at the clinic for a given date.",
      parameters: {
        type: "OBJECT",
        properties: {
          date: { type: "STRING", description: "Date to check, YYYY-MM-DD" },
          doctor_id: {
            type: "STRING",
            description: "Optional doctor UUID; omit for any doctor",
          },
        },
        required: ["date"],
      },
    },
    {
      name: "find_patient_by_phone",
      description:
        "Find an existing patient by phone number, including their upcoming appointments.",
      parameters: {
        type: "OBJECT",
        properties: {
          phone: { type: "STRING", description: "Patient phone, digits only" },
        },
        required: ["phone"],
      },
    },
    {
      name: "reschedule_or_cancel_appointment",
      description:
        "Reschedule or cancel an existing appointment by its id. Use the appointment ids from find_patient_by_phone.",
      parameters: {
        type: "OBJECT",
        properties: {
          appointment_id: { type: "STRING", description: "Appointment UUID" },
          action: { type: "STRING", description: "Either 'reschedule' or 'cancel'" },
          new_date: { type: "STRING", description: "YYYY-MM-DD (reschedule)" },
          new_start_time: { type: "STRING", description: "HH:MM (reschedule)" },
          new_end_time: { type: "STRING", description: "HH:MM (reschedule)" },
        },
        required: ["appointment_id", "action"],
      },
    },
    {
      name: "escalate_to_dentist",
      description:
        "Escalate the conversation to a human dentist/staff member for urgent or clinical matters.",
      parameters: {
        type: "OBJECT",
        properties: {
          reason: { type: "STRING", description: "Why escalation is needed" },
        },
        required: ["reason"],
      },
    },
  ];

  if (autoBookEnabled) {
    decls.push({
      name: "book_appointment",
      description:
        "Book a new appointment for a visitor at the clinic. Only confirm the booking after this tool returns success.",
      parameters: {
        type: "OBJECT",
        properties: {
          visitor_name: { type: "STRING" },
          visitor_phone: { type: "STRING", description: "Digits only" },
          appointment_date: { type: "STRING", description: "YYYY-MM-DD" },
          start_time: { type: "STRING", description: "HH:MM" },
          end_time: { type: "STRING", description: "HH:MM" },
          treatment_type: { type: "STRING" },
          doctor_id: { type: "STRING", description: "Optional doctor UUID" },
        },
        required: [
          "visitor_name",
          "visitor_phone",
          "appointment_date",
          "start_time",
          "end_time",
        ],
      },
    });
  }

  return [{ functionDeclarations: decls }];
}

// -----------------------------------------------------------------------------
// Tool handlers (Tasks 4.4–4.8)
// -----------------------------------------------------------------------------
async function toolCheckAvailableSlots(
  admin: SupabaseClient,
  clinic: Clinic,
  args: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const date = args.date;
  if (!isValidDate(date)) return { error: "invalid_date" };
  const doctorId = typeof args.doctor_id === "string" ? args.doctor_id : null;

  let query = admin
    .from("appointments")
    .select("start_time, end_time, doctor_id")
    .eq("clinic_id", clinic.id)
    .eq("appointment_date", date)
    .not("status", "in", '("cancelled","no_show")');
  if (doctorId) query = query.eq("doctor_id", doctorId);
  const { data: booked, error } = await query;
  if (error) return { error: "query_failed" };

  const hours = parseWorkingHours(clinic.working_hours);
  if (!hours) {
    return {
      date,
      slots: [],
      note: "working_hours_not_configured",
    };
  }

  const busy = (booked ?? []).map((a: { start_time: string; end_time: string }) => [
    toMinutes(a.start_time),
    toMinutes(a.end_time),
  ]);
  busy.sort((a: number[], b: number[]) => a[0] - b[0]);

  const openMin = toMinutes(hours.open);
  const closeMin = toMinutes(hours.close);
  const SLOT = 30;

  const slots: { start: string; end: string }[] = [];
  for (let t = openMin; t + SLOT <= closeMin; t += SLOT) {
    const overlap = busy.some(([s, e]) => t < e && t + SLOT > s);
    if (!overlap) {
      slots.push({ start: toTime(t), end: toTime(t + SLOT) });
    }
  }

  return { date, slots };
}

async function toolFindPatientByPhone(
  admin: SupabaseClient,
  clinic: Clinic,
  args: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const phone = sanitizePhone(args.phone);
  if (!phone) return { error: "invalid_phone" };

  const { data, error } = await admin
    .from("patients")
    .select("id, full_name")
    .eq("clinic_id", clinic.id)
    .eq("phone", phone)
    .limit(1);
  if (error || !data || data.length === 0) {
    return { found: false };
  }
  const patient = data[0] as { id: string; full_name: string };

  // Upcoming appointments (never medical history)
  const today = new Date().toISOString().slice(0, 10);
  const { data: upcoming } = await admin
    .from("appointments")
    .select("id, appointment_date, start_time, end_time, status, treatment_type")
    .eq("clinic_id", clinic.id)
    .eq("patient_id", patient.id)
    .gte("appointment_date", today)
    .neq("status", "cancelled")
    .neq("status", "no_show")
    .order("appointment_date", { ascending: true })
    .limit(10);

  return {
    found: true,
    patient_id: patient.id,
    full_name: patient.full_name,
    upcoming_appointments: (upcoming ?? []).map(
      (a: {
        id: string;
        appointment_date: string;
        start_time: string;
        end_time: string;
        status: string;
        treatment_type: string | null;
      }) => ({
        appointment_id: a.id,
        date: a.appointment_date,
        start_time: a.start_time,
        end_time: a.end_time,
        status: a.status,
        treatment_type: a.treatment_type,
      })
    ),
  };
}

async function toolBookAppointment(
  admin: SupabaseClient,
  clinic: Clinic,
  conversationId: string,
  args: Record<string, unknown>
): Promise<{
  result: Record<string, unknown>;
  confirmation: BookingConfirmation | null;
}> {
  const name = typeof args.visitor_name === "string" ? args.visitor_name.trim() : "";
  const phone = sanitizePhone(args.visitor_phone);
  const date = args.appointment_date;
  const start = args.start_time;
  const end = args.end_time;
  const treatment =
    typeof args.treatment_type === "string" ? args.treatment_type : null;
  const doctorId =
    typeof args.doctor_id === "string" && args.doctor_id.length > 0
      ? args.doctor_id
      : null;

  if (!name || !phone || !isValidDate(date) || !isValidTime(start) || !isValidTime(end)) {
    return { result: { error: "invalid_arguments" }, confirmation: null };
  }

  const { data: rpc, error: rpcErr } = await admin.rpc("ai_book_appointment_safe", {
    p_clinic_id: clinic.id,
    p_visitor_name: name,
    p_visitor_phone: phone,
    p_appointment_date: date,
    p_start_time: start,
    p_end_time: end,
    p_treatment_type: treatment,
    p_doctor_id: doctorId,
  });
  if (rpcErr) {
    return { result: { error: "booking_failed" }, confirmation: null };
  }

  const res = (rpc ?? {}) as {
    error?: string;
    appointment_id?: string;
    patient_id?: string;
  };
  if (res.error || !res.appointment_id || !res.patient_id) {
    // Return the exact error string (overlap_conflict / invalid_time_range)
    return {
      result: { error: res.error ?? "booking_failed" },
      confirmation: null,
    };
  }

  // Tool log row (role 'tool')
  await admin.from("ai_messages").insert({
    conversation_id: conversationId,
    clinic_id: clinic.id,
    role: "tool",
    tool_name: "book_appointment",
    tool_payload: {
      status: "success",
      appointment_id: res.appointment_id,
      patient_id: res.patient_id,
      date,
      start_time: start,
      treatment_type: treatment,
    },
    content: "book_appointment success",
  });

  // Doctor name for the confirmation
  const { data: appt } = await admin
    .from("appointments")
    .select("doctor_id")
    .eq("id", res.appointment_id)
    .limit(1);
  let doctorName: string | null = null;
  const doctorId2 = (appt?.[0] as { doctor_id: string | null } | undefined)
    ?.doctor_id;
  if (doctorId2) {
    const { data: profile } = await admin
      .from("profiles")
      .select("full_name")
      .eq("id", doctorId2)
      .limit(1);
    doctorName = (profile?.[0] as { full_name: string } | undefined)?.full_name ?? null;
  }

  const confirmation: BookingConfirmation = {
    appointment_id: res.appointment_id,
    patient_id: res.patient_id,
    date,
    start_time: start,
    treatment_type: treatment,
    doctor_name: doctorName,
  };

  return { result: { status: "success", ...confirmation }, confirmation };
}

async function toolRescheduleOrCancel(
  admin: SupabaseClient,
  clinic: Clinic,
  args: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const apptId = args.appointment_id;
  const action = args.action;
  if (typeof apptId !== "string" || apptId.length === 0) {
    return { error: "invalid_appointment_id" };
  }
  if (action !== "reschedule" && action !== "cancel") {
    return { error: "invalid_action" };
  }

  // Verify the appointment belongs to this clinic
  const { data: appt, error: findErr } = await admin
    .from("appointments")
    .select("id, clinic_id, status, appointment_date, start_time, end_time")
    .eq("id", apptId)
    .limit(1);
  if (findErr || !appt || appt.length === 0) {
    return { error: "appointment_not_found" };
  }
  if ((appt[0] as { clinic_id: string }).clinic_id !== clinic.id) {
    return { error: "appointment_not_found" };
  }

  if (action === "cancel") {
    const { error: updErr } = await admin
      .from("appointments")
      .update({ status: "cancelled" })
      .eq("id", apptId)
      .eq("clinic_id", clinic.id);
    if (updErr) return { error: "update_failed" };
    return { status: "cancelled", appointment_id: apptId };
  }

  // Reschedule
  const newDate = args.new_date;
  const newStart = args.new_start_time;
  const newEnd = args.new_end_time;
  if (!isValidDate(newDate) || !isValidTime(newStart) || !isValidTime(newEnd)) {
    return { error: "invalid_new_time" };
  }
  if (newEnd <= newStart) return { error: "invalid_time_range" };

  const duration =
    (toMinutes(newEnd as string) - toMinutes(newStart as string)) || 30;
  const { error: updErr } = await admin
    .from("appointments")
    .update({
      appointment_date: newDate,
      start_time: newStart,
      end_time: newEnd,
      duration_minutes: duration,
      status: "scheduled",
    })
    .eq("id", apptId)
    .eq("clinic_id", clinic.id);
  if (updErr) return { error: "update_failed" };
  return {
    status: "rescheduled",
    appointment_id: apptId,
    new_date: newDate,
    new_start_time: newStart,
    new_end_time: newEnd,
  };
}

async function toolEscalateToDentist(
  admin: SupabaseClient,
  conversationId: string,
  reason: string
): Promise<Record<string, unknown>> {
  const { error } = await admin
    .from("ai_conversations")
    .update({ status: "escalated", escalation_reason: reason })
    .eq("id", conversationId);
  if (error) return { error: "escalation_failed" };
  return { status: "success", message: "The conversation has been escalated to the clinic staff." };
}

// -----------------------------------------------------------------------------
// Poll mode handler (Task 5.1)
// -----------------------------------------------------------------------------
async function handlePoll(
  admin: SupabaseClient,
  body: Record<string, unknown>
): Promise<Response> {
  const clinicSlug = body.clinic_slug;
  const sessionId = body.session_id;
  const after = body.after; // ISO timestamp
  if (
    typeof clinicSlug !== "string" ||
    clinicSlug.length === 0 ||
    typeof sessionId !== "string" ||
    sessionId.length === 0
  ) {
    return corsJson(400, { error: "invalid_request" });
  }

  const clinic = await getClinicBySlug(admin, clinicSlug);
  if (!clinic) return corsJson(403, { error: "clinic_not_found" });

  const { data: conv, error: convErr } = await admin
    .from("ai_conversations")
    .select("id, status")
    .eq("clinic_id", clinic.id)
    .eq("session_id", sessionId)
    .limit(1);
  if (convErr || !conv || conv.length === 0) {
    return corsJson(404, { error: "conversation_not_found" });
  }
  const conversation = conv[0] as { id: string; status: string };

  let query = admin
    .from("ai_messages")
    .select("id, role, content, created_at")
    .eq("conversation_id", conversation.id)
    .eq("role", "staff");
  if (typeof after === "string" && after.length > 0) {
    query = query.gt("created_at", after);
  }
  const { data: msgs, error: mErr } = await query.order("created_at", {
    ascending: true,
  }).limit(100);
  if (mErr) {
    return corsJson(500, { error: "poll_failed" });
  }

  return corsJson(200, {
    messages: (msgs ?? []).map((m: { id: string; content: string | null; created_at: string }) => ({
      id: m.id,
      role: "staff",
      content: m.content,
      created_at: m.created_at,
    })),
    status: conversation.status,
  });
}

// -----------------------------------------------------------------------------
// Chat mode
// -----------------------------------------------------------------------------
async function handleChat(
  admin: SupabaseClient,
  body: Record<string, unknown>
): Promise<Response> {
  const clinicSlug = body.clinic_slug;
  const sessionId = body.session_id;
  const message = body.message;
  const channel =
    body.channel === "whatsapp" ? "whatsapp" : "web_widget";

  if (
    typeof clinicSlug !== "string" ||
    clinicSlug.length === 0 ||
    typeof sessionId !== "string" ||
    sessionId.length === 0 ||
    typeof message !== "string" ||
    message.trim().length === 0 ||
    message.length > 2000
  ) {
    return corsJson(400, { error: "invalid_request" });
  }

  // 3.3 — Clinic lookup
  const clinic = await getClinicBySlug(admin, clinicSlug);
  if (!clinic) return corsJson(403, { error: "clinic_not_found" });

  // 3.4 — AI settings
  const settings = await getAiSettings(admin, clinic.id);
  if (!settings || !settings.enabled) {
    return corsJson(403, { error: "ai_disabled" });
  }

  // 3.5 — Subscription gate
  const allowed = await subscriptionAllowsAi(admin, clinic.id);
  if (!allowed) return corsJson(403, { error: "upgrade_required" });

  // 3.6 — Quota (reset if needed, then check)
  const now = new Date();
  const quotaReset = new Date(settings.quota_reset_at);
  if (now >= quotaReset) {
    await admin
      .from("clinic_ai_settings")
      .update({
        messages_used_this_month: 0,
        quota_reset_at: new Date(
          new Date(now.getFullYear(), now.getMonth() + 1, 1)
        ).toISOString(),
      })
      .eq("clinic_id", clinic.id);
    settings.messages_used_this_month = 0;
  }
  if (settings.messages_used_this_month >= settings.monthly_message_limit) {
    return corsJson(429, { error: "quota_exhausted" });
  }

  // 3.7 — Conversation upsert
  const conversation = await getOrCreateConversation(
    admin,
    clinic.id,
    sessionId,
    channel
  );
  if (!conversation) {
    return corsJson(500, { error: "conversation_failed" });
  }

  // Human takeover: log the message, never call Gemini
  if (conversation.status === "human_takeover") {
    await admin.from("ai_messages").insert({
      conversation_id: conversation.id,
      clinic_id: clinic.id,
      role: "user",
      content: message,
    });
    await admin
      .from("ai_conversations")
      .update({ last_message_at: new Date().toISOString() })
      .eq("id", conversation.id);
    return corsJson(200, { status: "human_takeover" });
  }

  // 4.1 — Context assembly
  const systemPrompt = await buildSystemPrompt(
    admin,
    clinic,
    settings,
    settings.auto_book_enabled
  );

  const history = await getChatHistory(admin, conversation.id);
  const contents: Record<string, unknown>[] = history.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content ?? "" }],
  }));
  contents.push({ role: "user", parts: [{ text: message }] });

  // 4.2 — Tools
  const tools = buildToolDeclarations(settings.auto_book_enabled);

  let bookingConfirmation: BookingConfirmation | null = null;
  let finalReply: string | null = null;
  const MAX_ITERATIONS = 4;

  for (let i = 0; i < MAX_ITERATIONS; i++) {
    let response: GeminiResponse;
    try {
      response = await callGemini({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        tools,
        generationConfig: { temperature: 0.7 },
      });
    } catch {
      return corsJson(500, { error: "ai_unavailable" });
    }

    const parts =
      response.candidates?.[0]?.content?.parts ?? [];
    const fnCall = parts.find((p) => p.functionCall)?.functionCall;
    const text = parts
      .map((p) => p.text ?? "")
      .join("")
      .trim();

    if (!fnCall) {
      finalReply = text || null;
      break;
    }

    // 4.3 — Execute the tool
    let toolResult: Record<string, unknown>;
    try {
      switch (fnCall.name) {
        case "check_available_slots":
          toolResult = await toolCheckAvailableSlots(admin, clinic, fnCall.args);
          break;
        case "find_patient_by_phone":
          toolResult = await toolFindPatientByPhone(admin, clinic, fnCall.args);
          break;
        case "book_appointment": {
          if (!settings.auto_book_enabled) {
            toolResult = {
              error: "booking_disabled",
              note: "Booking must be done by calling the clinic.",
            };
          } else {
            const out = await toolBookAppointment(
              admin,
              clinic,
              conversation.id,
              fnCall.args
            );
            toolResult = out.result;
            if (out.confirmation) bookingConfirmation = out.confirmation;
          }
          break;
        }
        case "reschedule_or_cancel_appointment":
          toolResult = await toolRescheduleOrCancel(admin, clinic, fnCall.args);
          break;
        case "escalate_to_dentist": {
          const reason =
            typeof fnCall.args?.reason === "string" ? fnCall.args.reason : "";
          toolResult = await toolEscalateToDentist(
            admin,
            conversation.id,
            reason
          );
          break;
        }
        default:
          toolResult = { error: "unknown_tool" };
      }
    } catch {
      toolResult = { error: "tool_execution_failed" };
    }

    // Append model's function-call turn and the function response
    contents.push({
      role: "model",
      parts: [{ functionCall: fnCall }],
    });
    contents.push({
      role: "user",
      parts: [
        {
          functionResponse: {
            name: fnCall.name,
            response: toolResult,
          },
        },
      ],
    });
  }

  // 4.3 — fallback when no final text reply emerged
  if (!finalReply) {
    finalReply =
      "Sorry, I could not process that right now. Please try again in a moment, or call the clinic directly and our team will help you.";
  }

  // 4.9 — Finalize: persist messages
  await admin.from("ai_messages").insert([
    {
      conversation_id: conversation.id,
      clinic_id: clinic.id,
      role: "user",
      content: message,
    },
    {
      conversation_id: conversation.id,
      clinic_id: clinic.id,
      role: "assistant",
      content: finalReply,
    },
  ]);

  await admin
    .from("clinic_ai_settings")
    .update({
      messages_used_this_month: settings.messages_used_this_month + 1,
    })
    .eq("clinic_id", clinic.id);

  await admin
    .from("ai_conversations")
    .update({ last_message_at: new Date().toISOString() })
    .eq("id", conversation.id);

  // Read back the (possibly escalated) status
  const { data: convNow } = await admin
    .from("ai_conversations")
    .select("status")
    .eq("id", conversation.id)
    .limit(1);
  const currentStatus =
    (convNow?.[0] as { status: string } | undefined)?.status ??
    conversation.status;

  const responseBody: Record<string, unknown> = {
    reply: finalReply,
    conversation_id: conversation.id,
    status: currentStatus,
  };
  if (bookingConfirmation) {
    responseBody.booking_confirmation = bookingConfirmation;
  }
  return corsJson(200, responseBody);
}

// -----------------------------------------------------------------------------
// Handler
// -----------------------------------------------------------------------------
Deno.serve(async (req: Request) => {
  // CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: CORS_HEADERS });
  }
  if (req.method !== "POST") {
    return corsJson(405, { error: "method_not_allowed" });
  }

  // Env (server-side only, never exposed)
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return corsJson(500, { error: "server_misconfigured" });
  }
  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return corsJson(400, { error: "invalid_body" });
  }

  try {
    if (body?.action === "poll") {
      return await handlePoll(admin, body);
    }
    return await handleChat(admin, body);
  } catch {
    return corsJson(500, { error: "ai_unavailable" });
  }
});
