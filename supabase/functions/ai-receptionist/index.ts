// DentFlow AI Receptionist — with guided booking flow + Gemini function calling
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

// ── Gemini tool definitions ───────────────────────────────────────────────────
const TOOLS = [
  {
    name: "get_available_treatments",
    description: "Returns the list of treatments/services offered by this clinic so the patient can choose what they need.",
    parameters: { type: "object", properties: {}, required: [] },
  },
  {
    name: "get_available_slots",
    description: "Returns available appointment time slots for a given date. Call this after the patient has chosen a treatment and a preferred date.",
    parameters: {
      type: "object",
      properties: {
        date: { type: "string", description: "Date in YYYY-MM-DD format" },
      },
      required: ["date"],
    },
  },
  {
    name: "book_appointment",
    description: "Books an appointment after collecting: patient name, phone, preferred date, time slot, and treatment. Only call this when you have ALL required details confirmed by the patient.",
    parameters: {
      type: "object",
      properties: {
        patient_name:  { type: "string", description: "Full name of the patient" },
        patient_phone: { type: "string", description: "Patient's phone number (10 digits)" },
        date:          { type: "string", description: "Appointment date YYYY-MM-DD" },
        start_time:    { type: "string", description: "Start time HH:MM (24h)" },
        end_time:      { type: "string", description: "End time HH:MM (24h) — 30 min after start" },
        treatment:     { type: "string", description: "Treatment name the patient chose" },
      },
      required: ["patient_name", "patient_phone", "date", "start_time", "end_time", "treatment"],
    },
  },
  {
    name: "escalate_to_staff",
    description: "Escalates the conversation to a human staff member. Use for emergencies, complaints, or when you cannot help.",
    parameters: {
      type: "object",
      properties: {
        reason: { type: "string", description: "Why escalation is needed" },
      },
      required: ["reason"],
    },
  },
];

// ── Main handler ──────────────────────────────────────────────────────────────
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: CORS });
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });

  let body: Record<string, string>;
  try { body = await req.json(); }
  catch { return json(400, { error: "invalid_body" }); }

  const { clinic_slug, session_id, message, action, after } = body;

  const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
  const SB_KEY       = Deno.env.get("SB_SERVICE_KEY") ?? "";
  const GEMINI_KEY   = Deno.env.get("GEMINI_API_KEY") ?? "";
  const MODEL        = Deno.env.get("GEMINI_MODEL") ?? "gemini-flash-latest";

  const db = createClient(SUPABASE_URL, SB_KEY, { auth: { persistSession: false } });

  if (!clinic_slug) return json(400, { error: "missing_clinic_slug" });

  // ── Resolve clinic ──────────────────────────────────────────────────────────
  const { data: clinic } = await db
    .from("clinics")
    .select("id, name, city, phone, working_hours")
    .eq("slug", clinic_slug)
    .maybeSingle();
  if (!clinic) return json(403, { error: "clinic_not_found" });

  // ── Poll mode ───────────────────────────────────────────────────────────────
  if (action === "poll") {
    const { data: conv } = await db.from("ai_conversations")
      .select("id, status").eq("clinic_id", clinic.id).eq("session_id", session_id).maybeSingle();
    if (!conv) return json(404, { error: "conversation_not_found" });
    const { data: msgs } = await db.from("ai_messages")
      .select("id, role, content, created_at")
      .eq("conversation_id", (conv as Record<string,string>).id)
      .eq("role", "staff")
      .gt("created_at", after ?? "1970-01-01")
      .order("created_at");
    return json(200, { messages: msgs ?? [], status: (conv as Record<string,string>).status });
  }

  // ── Chat mode ───────────────────────────────────────────────────────────────
  if (!message) return json(400, { error: "missing_message" });

  const { data: aiSettings } = await db.from("clinic_ai_settings")
    .select("enabled, assistant_name, emergency_phone, monthly_message_limit, messages_used_this_month, quota_reset_at, auto_book_enabled, tone, custom_faqs")
    .eq("clinic_id", clinic.id).maybeSingle();

  if (!(aiSettings as Record<string,unknown>)?.enabled) return json(403, { error: "ai_disabled" });

  const settings = aiSettings as Record<string, unknown>;

  // quota reset
  const now = new Date();
  const resetAt = settings.quota_reset_at ? new Date(settings.quota_reset_at as string) : null;
  if (resetAt && resetAt <= now) {
    await db.from("clinic_ai_settings").update({
      messages_used_this_month: 0,
      quota_reset_at: new Date(now.getFullYear(), now.getMonth() + 1, 1).toISOString(),
    }).eq("clinic_id", clinic.id);
    settings.messages_used_this_month = 0;
  }
  if ((settings.messages_used_this_month as number ?? 0) >= (settings.monthly_message_limit as number ?? 500)) {
    return json(429, { error: "quota_exhausted" });
  }

  // conversation upsert
  const { data: existing } = await db.from("ai_conversations")
    .select("id, status").eq("clinic_id", clinic.id).eq("session_id", session_id).maybeSingle();

  let convId: string;
  let convStatus: string;

  if (existing) {
    convId = (existing as Record<string,string>).id;
    convStatus = (existing as Record<string,string>).status;
    if (convStatus === "closed") {
      await db.from("ai_conversations").update({ status: "ai_active" }).eq("id", convId);
      convStatus = "ai_active";
    }
  } else {
    const { data: created } = await db.from("ai_conversations").insert({
      clinic_id: clinic.id, session_id, channel: "web_widget", status: "ai_active",
    }).select("id, status").single();
    if (!created) return json(500, { error: "conversation_error" });
    convId = (created as Record<string,string>).id;
    convStatus = "ai_active";
  }

  if (convStatus === "human_takeover") {
    await db.from("ai_messages").insert({ conversation_id: convId, clinic_id: clinic.id, role: "user", content: message });
    await db.from("ai_conversations").update({ last_message_at: new Date().toISOString() }).eq("id", convId);
    return json(200, { status: "human_takeover", conversation_id: convId, reply: "" });
  }

  // history
  const { data: history } = await db.from("ai_messages")
    .select("role, content").eq("conversation_id", convId)
    .not("role", "eq", "tool").order("created_at", { ascending: true }).limit(20);

  // ── Tool executor ───────────────────────────────────────────────────────────
  async function executeTool(name: string, args: Record<string, string>): Promise<unknown> {
    console.log("tool call:", name, JSON.stringify(args));

    if (name === "get_available_treatments") {
      const { data: treatments } = await db.from("treatments")
        .select("treatment_name, estimated_cost").eq("clinic_id", clinic.id)
        .eq("status", "recommended").limit(20);
      const { data: packages } = await db.from("treatment_packages")
        .select("name, total_price").eq("clinic_id", clinic.id).eq("is_active", true).limit(10);

      const list = [
        ...(treatments ?? []).map((t: Record<string,unknown>) => `• ${t.treatment_name}${t.estimated_cost ? ` — ₹${t.estimated_cost}` : ""}`),
        ...(packages ?? []).map((p: Record<string,unknown>) => `• ${p.name} (Package) — ₹${p.total_price}`),
      ];
      return list.length > 0
        ? { treatments: list }
        : { treatments: ["• General Consultation", "• Teeth Cleaning", "• Cavity Filling", "• Root Canal Treatment", "• Tooth Extraction", "• Braces Consultation", "• Teeth Whitening"] };
    }

    if (name === "get_available_slots") {
      const date = args.date;
      if (!date) return { error: "date required" };

      const { data: booked } = await db.from("appointments")
        .select("start_time, end_time")
        .eq("clinic_id", clinic.id)
        .eq("appointment_date", date)
        .not("status", "in", '("cancelled","no_show")');

      const wh = clinic.working_hours as Record<string, { open: string; close: string }> | null;
      const dayNames = ["sun","mon","tue","wed","thu","fri","sat"];
      const day = dayNames[new Date(date).getDay()];
      const hours = wh?.[day];
      const openH  = parseInt(hours?.open  ?? "09:00");
      const closeH = parseInt(hours?.close ?? "19:00");

      const bookedTimes = new Set((booked ?? []).map((a: Record<string,string>) => a.start_time?.slice(0,5)));
      const slots: string[] = [];
      for (let h = openH; h < closeH; h++) {
        const t = `${String(h).padStart(2,"0")}:00`;
        if (!bookedTimes.has(t)) slots.push(t);
        const t30 = `${String(h).padStart(2,"0")}:30`;
        if (!bookedTimes.has(t30)) slots.push(t30);
      }
      return slots.length > 0
        ? { date, available_slots: slots.slice(0, 10) }
        : { date, available_slots: [], message: "No slots available on this date" };
    }

    if (name === "book_appointment") {
      const { patient_name, patient_phone, date, start_time, end_time, treatment } = args;
      const { data: result, error: rpcErr } = await (db as unknown as { rpc: (name: string, params: Record<string,unknown>) => Promise<{data: unknown, error: unknown}> }).rpc("ai_book_appointment_safe", {
        p_clinic_id:        clinic.id,
        p_visitor_name:     patient_name,
        p_visitor_phone:    patient_phone,
        p_appointment_date: date,
        p_start_time:       start_time,
        p_end_time:         end_time,
        p_treatment_type:   treatment,
      });
      if (rpcErr) {
        console.error("booking rpc error:", JSON.stringify(rpcErr));
        return { error: "booking_failed", detail: String(rpcErr) };
      }
      const res = result as Record<string, string>;
      if (res?.error) return { error: res.error };

      // Log the booking in ai_messages
      await db.from("ai_messages").insert({
        conversation_id: convId,
        clinic_id:       clinic.id,
        role:            "tool",
        tool_name:       "book_appointment",
        tool_payload:    { status: "success", appointment_id: res.appointment_id, patient_id: res.patient_id, date, start_time, treatment },
      });

      return {
        success: true,
        appointment_id: res.appointment_id,
        patient_name, date, start_time, treatment,
        message: `Appointment booked successfully for ${patient_name} on ${date} at ${start_time} for ${treatment}.`
      };
    }

    if (name === "escalate_to_staff") {
      await db.from("ai_conversations").update({
        status: "escalated",
        escalation_reason: args.reason,
      }).eq("id", convId);
      convStatus = "escalated";
      return { escalated: true };
    }

    return { error: "unknown_tool" };
  }

  // ── Build system prompt ─────────────────────────────────────────────────────
  const tone = settings.tone === "formal"
    ? "Be formal and precise."
    : settings.tone === "friendly_casual"
    ? "Be casual, friendly, and use simple language. Use Hinglish if the patient does."
    : "Be warm, friendly and professional. Use Hinglish if the patient writes in Hindi/Hinglish.";

  const faqs = Array.isArray(settings.custom_faqs) && (settings.custom_faqs as Array<{question:string;answer:string}>).length > 0
    ? "\n\nFrequently Asked Questions:\n" + (settings.custom_faqs as Array<{question:string;answer:string}>).map(f => `Q: ${f.question}\nA: ${f.answer}`).join("\n\n")
    : "";

  const autoBook = settings.auto_book_enabled !== false;

  const systemText = `You are ${settings.assistant_name ?? "DentFlow Assistant"}, the AI receptionist for ${clinic.name} dental clinic in ${clinic.city ?? "India"}.
Phone: ${clinic.phone ?? settings.emergency_phone ?? "N/A"}.
${tone}

${autoBook ? `BOOKING WORKFLOW — follow this exact sequence when a patient wants to book:
1. Call get_available_treatments to show them what services are available.
2. Ask which treatment they want.
3. Ask for their preferred date (suggest tomorrow or this week if unsure).
4. Call get_available_slots(date) and show the available time slots.
5. Ask them to pick a slot.
6. Ask for their full name and 10-digit phone number.
7. Confirm all details and call book_appointment.
8. Share the confirmation with appointment details.` : "Booking is currently disabled. Ask patients to call the clinic to book."}

HARD RULES:
- Never diagnose or prescribe medication. Always refer to Dr. for clinical advice.
- For dental emergencies (severe pain/bleeding/swelling), share the phone immediately: ${clinic.phone ?? settings.emergency_phone ?? "N/A"}
- Never claim an appointment is booked without calling book_appointment first.
- Keep replies concise — max 3 short paragraphs.
- If the patient writes in Hindi or Hinglish, reply in Hinglish.${faqs}`;

  // ── Gemini function-calling loop ────────────────────────────────────────────
  const contents: Array<{ role: string; parts: Array<Record<string,unknown>> }> = [
    ...((history ?? []) as Array<Record<string,string>>).map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content ?? "" }],
    })),
    { role: "user", parts: [{ text: message }] },
  ];

  let reply = "";
  let bookingConfirmation: Record<string, string> | null = null;
  const MAX_LOOPS = 5;

  for (let loop = 0; loop < MAX_LOOPS; loop++) {
    console.log("gemini loop", loop, "contents:", contents.length);

    let res: Response;
    try {
      res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${GEMINI_KEY}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: systemText }] },
            contents,
            tools: [{ functionDeclarations: TOOLS }],
            generationConfig: { maxOutputTokens: 1024, temperature: 0.4 },
          }),
        }
      );
    } catch (e) {
      console.error("gemini fetch error:", String(e));
      return json(500, { error: "ai_unavailable" });
    }

    const data = await res.json() as Record<string, unknown>;
    console.log("gemini status:", res.status, JSON.stringify(data).slice(0, 300));

    if (!res.ok) {
      console.error("gemini error:", JSON.stringify(data));
      return json(500, { error: "ai_unavailable" });
    }

    const candidates = data.candidates as Array<Record<string,unknown>>;
    const candidate  = candidates?.[0];
    const content    = candidate?.content as Record<string, unknown>;
    const parts      = content?.parts as Array<Record<string, unknown>>;

    // Check for function call
    const fnCall = parts?.find(p => p.functionCall);
    if (fnCall?.functionCall) {
      const fc = fnCall.functionCall as Record<string, unknown>;
      const toolName = fc.name as string;
      const toolArgs = (fc.args ?? {}) as Record<string, string>;

      // Add model's function call to contents
      contents.push({ role: "model", parts: [{ functionCall: fc }] });

      // Execute the tool
      const toolResult = await executeTool(toolName, toolArgs);
      console.log("tool result:", JSON.stringify(toolResult).slice(0, 200));

      // Store booking confirmation if successful
      if (toolName === "book_appointment" && (toolResult as Record<string,unknown>)?.success) {
        bookingConfirmation = toolResult as Record<string, string>;
      }

      // Add function response back to contents
      contents.push({
        role: "user",
        parts: [{ functionResponse: { name: toolName, response: { content: toolResult } } }],
      });
      continue; // loop again for Gemini to generate next response
    }

    // No function call — this is the final text reply
    const textParts = parts?.filter(p => p.text);
    reply = textParts?.map(p => p.text as string).join("") ?? "";
    break;
  }

  if (!reply) {
    reply = `I'm sorry, I had trouble processing that. Please call us at ${clinic.phone ?? settings.emergency_phone ?? "the clinic"} for assistance.`;
  }

  // ── Persist messages ────────────────────────────────────────────────────────
  await db.from("ai_messages").insert([
    { conversation_id: convId, clinic_id: clinic.id, role: "user",      content: message },
    { conversation_id: convId, clinic_id: clinic.id, role: "assistant", content: reply },
  ]);
  await db.from("ai_conversations").update({ last_message_at: new Date().toISOString() }).eq("id", convId);
  await db.from("clinic_ai_settings")
    .update({ messages_used_this_month: (settings.messages_used_this_month as number ?? 0) + 1 })
    .eq("clinic_id", clinic.id);

  const response: Record<string, unknown> = {
    reply,
    conversation_id: convId,
    status: convStatus,
  };

  if (bookingConfirmation) {
    response.booking_confirmation = {
      appointment_id: bookingConfirmation.appointment_id,
      patient_name:   bookingConfirmation.patient_name,
      date:           bookingConfirmation.date,
      start_time:     bookingConfirmation.start_time,
      doctor_name:    clinic.name,
      treatment_type: bookingConfirmation.treatment,
    };
  }

  return json(200, response);
});
