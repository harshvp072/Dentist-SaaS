// =============================================================================
// DentFlow — AI Recall Drafts (Edge Function, Deno)
// POST { clinic_id, recall_type }
// Generates WhatsApp follow-up draft messages via Gemini and inserts them
// as pending follow_up_reminders (service role).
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
type RecallType =
  | "overdue_checkup"
  | "pending_treatment"
  | "post_visit_review_request";

const RECALL_TYPES: RecallType[] = [
  "overdue_checkup",
  "pending_treatment",
  "post_visit_review_request",
];

const REMINDER_TYPE_MAP: Record<RecallType, string> = {
  overdue_checkup: "checkup",
  pending_treatment: "treatment",
  post_visit_review_request: "custom",
};

interface CandidatePatient {
  patient_id: string;
  patient_name: string;
  patient_phone: string;
  context: string; // per-patient context for the LLM prompt
}

// -----------------------------------------------------------------------------
// Task 6.1 — Auth: extract user id from platform-verified JWT, check membership
// -----------------------------------------------------------------------------
function extractUserIdFromJwt(req: Request): string | null {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.slice("Bearer ".length).trim();
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    // Base64url-decode the payload (middle segment). The platform has already
    // verified the signature (verify_jwt = true), no signature check needed.
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded));
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

async function isClinicMember(
  admin: SupabaseClient,
  userId: string,
  clinicId: string
): Promise<boolean> {
  const { data, error } = await admin
    .from("clinic_members")
    .select("id")
    .eq("clinic_id", clinicId)
    .eq("user_id", userId)
    .eq("is_active", true)
    .limit(1);
  if (error) return false;
  return Array.isArray(data) && data.length > 0;
}

// -----------------------------------------------------------------------------
// Task 6.2 — overdue_checkup candidates
// -----------------------------------------------------------------------------
async function getOverdueCheckupCandidates(
  admin: SupabaseClient,
  clinicId: string
): Promise<CandidatePatient[]> {
  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
  const todayStr = new Date().toISOString().slice(0, 10);
  const cutoff = sixMonthsAgo.toISOString().slice(0, 10);

  const { data: patients, error: pErr } = await admin
    .from("patients")
    .select("id, full_name, phone")
    .eq("clinic_id", clinicId)
    .eq("is_active", true)
    .limit(1000);
  if (pErr || !patients) return [];

  const { data: appointments, error: aErr } = await admin
    .from("appointments")
    .select("patient_id, appointment_date, status")
    .eq("clinic_id", clinicId)
    .neq("status", "cancelled")
    .neq("status", "no_show")
    .order("appointment_date", { ascending: false })
    .limit(2000);
  if (aErr || !appointments) return [];

  const appts = appointments ?? [];

  const candidates: CandidatePatient[] = [];
  for (const p of patients as { id: string; full_name: string; phone: string }[]) {
    const patientAppts = appts.filter((a) => a.patient_id === p.id);
    // No upcoming/today appointment
    if (patientAppts.some((a) => a.appointment_date >= todayStr)) continue;
    // Must have a last appointment, and it must be older than 6 months
    const last = patientAppts[0]?.appointment_date as string | undefined;
    if (!last || last >= cutoff) continue;

    const monthsAgo = Math.max(
      6,
      Math.round(
        (Date.now() - new Date(last).getTime()) / (1000 * 60 * 60 * 24 * 30)
      )
    );
    candidates.push({
      patient_id: p.id,
      patient_name: p.full_name,
      patient_phone: p.phone,
      context: `Last dental visit was about ${monthsAgo} months ago (${last}).`,
    });
    if (candidates.length >= 50) break;
  }
  return candidates;
}

// -----------------------------------------------------------------------------
// Task 6.3 — pending_treatment candidates
// -----------------------------------------------------------------------------
async function getPendingTreatmentCandidates(
  admin: SupabaseClient,
  clinicId: string
): Promise<CandidatePatient[]> {
  const cutoff = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000)
    .toISOString();

  const { data: treatments, error: tErr } = await admin
    .from("treatments")
    .select(
      "patient_id, treatment_name, category, tooth_number, status, updated_at"
    )
    .eq("clinic_id", clinicId)
    .in("status", ["recommended", "planned"])
    .lt("updated_at", cutoff)
    .limit(200);
  if (tErr || !treatments) return [];

  // Patient map in one fetch
  const { data: patients, error: pErr } = await admin
    .from("patients")
    .select("id, full_name, phone")
    .eq("clinic_id", clinicId)
    .limit(1000);
  if (pErr || !patients) return [];

  const patientMap = new Map(
    (patients as { id: string; full_name: string; phone: string }[]).map(
      (p) => [p.id, p]
    )
  );

  const byPatient = new Map<string, { name: string; phone: string; items: string[] }>();
  for (const t of treatments as Record<string, unknown>[]) {
    const pid = t.patient_id as string;
    const p = patientMap.get(pid);
    if (!p) continue;
    if (!byPatient.has(pid)) {
      byPatient.set(pid, { name: p.full_name, phone: p.phone, items: [] });
    }
    byPatient.get(pid)!.items.push(
      [t.treatment_name, t.tooth_number ? ` (tooth ${t.tooth_number})` : ""]
        .join("")
        .trim()
    );
  }

  const candidates: CandidatePatient[] = [];
  for (const [pid, info] of byPatient) {
    candidates.push({
      patient_id: pid,
      patient_name: info.name,
      patient_phone: info.phone,
      context: `Pending treatment(s): ${info.items.join(", ")}.`,
    });
    if (candidates.length >= 50) break;
  }
  return candidates;
}

// -----------------------------------------------------------------------------
// Task 6.4 — post_visit_review_request candidates
// -----------------------------------------------------------------------------
async function getPostVisitCandidates(
  admin: SupabaseClient,
  clinicId: string
): Promise<CandidatePatient[]> {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  const todayStr = new Date().toISOString().slice(0, 10);

  const { data: appointments, error: aErr } = await admin
    .from("appointments")
    .select("patient_id, appointment_date, status")
    .eq("clinic_id", clinicId)
    .eq("status", "completed")
    .gte("appointment_date", sevenDaysAgo)
    .lte("appointment_date", todayStr)
    .limit(50);
  if (aErr || !appointments) return [];

  // Recent reminders (last 7 days) — filter review-request ones in JS
  const { data: reminders, error: rErr } = await admin
    .from("follow_up_reminders")
    .select("patient_id, reminder_type, message, created_at")
    .eq("clinic_id", clinicId)
    .gte("created_at", new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString())
    .limit(500);
  if (rErr && !reminders) return [];

  const alreadyAsked = new Set(
    (reminders ?? [])
      .filter(
        (r: Record<string, unknown>) =>
          r.reminder_type === "custom" &&
          typeof r.message === "string" &&
          /review/i.test(r.message)
      )
      .map((r: Record<string, unknown>) => r.patient_id as string)
  );

  // Patient map in one fetch
  const { data: patients, error: pErr } = await admin
    .from("patients")
    .select("id, full_name, phone")
    .eq("clinic_id", clinicId)
    .limit(1000);
  if (pErr || !patients) return [];

  const patientMap = new Map(
    (patients as { id: string; full_name: string; phone: string }[]).map(
      (p) => [p.id, p]
    )
  );

  const candidates: CandidatePatient[] = [];
  const seen = new Set<string>();
  for (const a of appointments as Record<string, unknown>[]) {
    const pid = a.patient_id as string;
    if (seen.has(pid) || alreadyAsked.has(pid)) continue;
    const p = patientMap.get(pid);
    if (!p) continue;
    seen.add(pid);
    candidates.push({
      patient_id: pid,
      patient_name: p.full_name,
      patient_phone: p.phone,
      context: `Completed a dental visit on ${a.appointment_date}. Ask them to share a Google review of their experience.`,
    });
    if (candidates.length >= 50) break;
  }
  return candidates;
}

// -----------------------------------------------------------------------------
// Task 6.5 — Gemini draft generation
// -----------------------------------------------------------------------------
interface GeminiDraft {
  patient_id: string;
  patient_name: string;
  message_text: string;
}

async function generateDrafts(
  candidates: CandidatePatient[],
  clinicName: string,
  recallType: RecallType
): Promise<GeminiDraft[]> {
  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) throw new Error("missing_gemini_key");
  const model = Deno.env.get("GEMINI_MODEL") ?? "gemini-2.5-flash";

  const intentDescription: Record<RecallType, string> = {
    overdue_checkup:
      "Their routine dental check-up is overdue (6+ months since last visit). Invite them to book a check-up appointment.",
    pending_treatment:
      "They have a recommended or planned treatment that has been pending for over 2 weeks. Gently remind them to schedule it.",
    post_visit_review_request:
      "They completed a dental visit in the last 7 days. Politely request them to leave a Google review about their experience.",
  };

  const patientList = candidates
    .map(
      (c) =>
        `- patient_id: ${c.patient_id} | name: ${c.patient_name} | context: ${c.context}`
    )
    .join("\n");

  const prompt = `You are drafting WhatsApp recall messages for a dental clinic named "${clinicName}".

Intent: ${intentDescription[recallType]}

Rules for every message:
- Under 160 characters (WhatsApp-friendly, single message).
- Address the patient by first name only.
- Warm, professional tone.
- ABSOLUTELY NO medical advice, no diagnosis, no medication suggestions.
- Write in Indian English OR natural Romanized Hinglish (whichever feels more natural for Indian dental patients). Example style: "Hi Rahul, aapki dental check-up 6 mahine pehle hui thi. Dr. ${clinicName} visit book karein? Reply STOP to opt out."
- Mention the clinic name "${clinicName}".
- End with a gentle opt-out note like "Reply STOP to opt out" where it fits.

Patients:
${patientList}

Return ONLY a pure JSON array (no markdown fences, no extra text) with exactly one object per patient above:
[{"patient_id": "...", "patient_name": "...", "message_text": "..."}]`;

  const url =
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.7,
        responseMimeType: "application/json",
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`gemini_http_${res.status}`);
  }

  const json = await res.json();
  const text: string | undefined =
    json?.candidates?.[0]?.content?.parts
      ?.map((p: { text?: string }) => p.text ?? "")
      .join("");
  if (!text) throw new Error("gemini_empty_response");

  // Defensive parse: strip markdown fences, then JSON.parse
  let cleaned = text.trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  const start = cleaned.indexOf("[");
  const end = cleaned.lastIndexOf("]");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("gemini_unparseable");
  }
  cleaned = cleaned.slice(start, end + 1);

  let parsed: GeminiDraft[];
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error("gemini_unparseable");
  }
  if (!Array.isArray(parsed)) throw new Error("gemini_unparseable");

  // Keep only well-formed drafts for known patients
  const knownIds = new Set(candidates.map((c) => c.patient_id));
  return parsed.filter(
    (d) =>
      d &&
      typeof d.patient_id === "string" &&
      knownIds.has(d.patient_id) &&
      typeof d.patient_name === "string" &&
      typeof d.message_text === "string" &&
      d.message_text.length > 0
  );
}

// -----------------------------------------------------------------------------
// Task 6.6 — Insert drafts into follow_up_reminders
// -----------------------------------------------------------------------------
async function insertDrafts(
  admin: SupabaseClient,
  clinicId: string,
  userId: string,
  recallType: RecallType,
  drafts: GeminiDraft[]
): Promise<{ follow_up_id: string; patient_id: string }[]> {
  const scheduledAt = new Date(Date.now() + 3600_000).toISOString();
  const reminderType = REMINDER_TYPE_MAP[recallType];

  const rows = drafts.map((d) => ({
    clinic_id: clinicId,
    patient_id: d.patient_id,
    reminder_type: reminderType,
    channel: "whatsapp",
    status: "pending",
    message: d.message_text,
    scheduled_at: scheduledAt,
    created_by: userId,
  }));

  if (rows.length === 0) return [];

  const { data, error } = await admin
    .from("follow_up_reminders")
    .insert(rows)
    .select("id, patient_id");
  if (error || !data) throw new Error("insert_failed");
  return (data as { id: string; patient_id: string }[]).map((r) => ({
    follow_up_id: r.id,
    patient_id: r.patient_id,
  }));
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

  // --- Task 6.1: auth ---
  const userId = extractUserIdFromJwt(req);
  if (!userId) {
    return corsJson(401, { error: "unauthorized" });
  }

  let body: { clinic_id?: unknown; recall_type?: unknown };
  try {
    body = await req.json();
  } catch {
    return corsJson(400, { error: "invalid_body" });
  }

  const clinicId = body.clinic_id;
  const recallType = body.recall_type;
  if (
    typeof clinicId !== "string" ||
    clinicId.length === 0 ||
    typeof recallType !== "string" ||
    !RECALL_TYPES.includes(recallType as RecallType)
  ) {
    return corsJson(400, { error: "invalid_request" });
  }
  const typedRecallType = recallType as RecallType;

  // Clinic membership check via service role
  const memberOk = await isClinicMember(admin, userId, clinicId);
  if (!memberOk) {
    return corsJson(403, { error: "forbidden" });
  }

  // Clinic name for the prompt
  const { data: clinic, error: clinicErr } = await admin
    .from("clinics")
    .select("name")
    .eq("id", clinicId)
    .limit(1);
  if (clinicErr || !clinic || clinic.length === 0) {
    return corsJson(404, { error: "clinic_not_found" });
  }
  const clinicName = (clinic[0] as { name: string }).name;

  // --- Tasks 6.2 / 6.3 / 6.4: candidate selection ---
  let candidates: CandidatePatient[];
  try {
    if (typedRecallType === "overdue_checkup") {
      candidates = await getOverdueCheckupCandidates(admin, clinicId);
    } else if (typedRecallType === "pending_treatment") {
      candidates = await getPendingTreatmentCandidates(admin, clinicId);
    } else {
      candidates = await getPostVisitCandidates(admin, clinicId);
    }
  } catch {
    return corsJson(500, { error: "candidate_query_failed" });
  }

  if (candidates.length === 0) {
    // --- Task 6.7: empty result ---
    return corsJson(200, { drafts: [], count: 0 });
  }

  // --- Task 6.5: Gemini ---
  let drafts: GeminiDraft[];
  try {
    drafts = await generateDrafts(candidates, clinicName, typedRecallType);
  } catch {
    return corsJson(502, { error: "draft_generation_failed" });
  }

  if (drafts.length === 0) {
    return corsJson(502, { error: "draft_generation_failed" });
  }

  // --- Task 6.6: insert drafts ---
  let inserted: { follow_up_id: string; patient_id: string }[];
  try {
    inserted = await insertDrafts(
      admin,
      clinicId,
      userId,
      typedRecallType,
      drafts
    );
  } catch {
    return corsJson(500, { error: "drafts_not_saved" });
  }

  // --- Task 6.7: response ---
  const byId = new Map(candidates.map((c) => [c.patient_id, c]));
  const draftMap = new Map(drafts.map((d) => [d.patient_id, d.message_text]));

  const responseDrafts = inserted
    .map(({ follow_up_id, patient_id }) => {
      const p = byId.get(patient_id);
      const message = draftMap.get(patient_id);
      if (!p || !message) return null;
      return {
        follow_up_id,
        patient_id,
        patient_name: p.patient_name,
        patient_phone: p.patient_phone,
        message_text: message,
        reminder_type: REMINDER_TYPE_MAP[typedRecallType],
      };
    })
    .filter((d): d is NonNullable<typeof d> => d !== null);

  return corsJson(200, {
    drafts: responseDrafts,
    count: responseDrafts.length,
  });
});
