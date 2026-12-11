// DentFlow AI Receptionist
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

Deno.serve(async (req: Request) => {
  console.log("boot ok", req.method);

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

  console.log("env:", !!SUPABASE_URL, !!SB_KEY, !!GEMINI_KEY, MODEL);

  const db = createClient(SUPABASE_URL, SB_KEY, { auth: { persistSession: false } });

  if (!clinic_slug) return json(400, { error: "missing_clinic_slug" });

  const { data: clinic, error: ce } = await db
    .from("clinics").select("id, name, city, phone").eq("slug", clinic_slug).maybeSingle();
  console.log("clinic:", clinic?.id, ce?.message);
  if (!clinic) return json(403, { error: "clinic_not_found" });

  // ── poll mode ──────────────────────────────────────────────────────────────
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

  // ── chat mode ──────────────────────────────────────────────────────────────
  if (!message) return json(400, { error: "missing_message" });

  const { data: aiSettings } = await db.from("clinic_ai_settings")
    .select("enabled, assistant_name, emergency_phone, monthly_message_limit, messages_used_this_month, quota_reset_at, tone")
    .eq("clinic_id", clinic.id).maybeSingle();

  console.log("ai enabled:", (aiSettings as Record<string,unknown>)?.enabled);
  if (!(aiSettings as Record<string,unknown>)?.enabled) return json(403, { error: "ai_disabled" });

  const settings = aiSettings as Record<string, unknown>;

  // quota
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

  // system prompt
  const tone = settings.tone === "formal"
    ? "Be formal and precise."
    : settings.tone === "friendly_casual"
    ? "Be casual and friendly."
    : "Be warm, friendly and professional.";

  const systemText = `You are ${settings.assistant_name ?? "DentFlow Assistant"}, the AI receptionist for ${clinic.name} dental clinic in ${clinic.city ?? "India"}.
Phone: ${clinic.phone ?? settings.emergency_phone ?? "N/A"}.
${tone}
Respond in English or Hinglish depending on the patient's language.
IMPORTANT RULES: Never diagnose conditions or prescribe medication. For dental emergencies share the phone number immediately. Keep replies concise — max 3 short paragraphs.`;

  const contents = [
    ...((history ?? []) as Array<Record<string,string>>).map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content ?? "" }],
    })),
    { role: "user", parts: [{ text: message }] },
  ];

  console.log("calling gemini:", MODEL, "history:", contents.length);

  let reply = "";
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${GEMINI_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemText }] },
          contents,
          generationConfig: { maxOutputTokens: 512, temperature: 0.7 },
        }),
      }
    );
    const data = await res.json() as Record<string, unknown>;
    console.log("gemini status:", res.status, JSON.stringify(data).slice(0, 400));

    if (!res.ok) {
      console.error("gemini error:", JSON.stringify(data));
      return json(500, { error: "ai_unavailable" });
    }

    const candidates = data.candidates as Array<Record<string, unknown>>;
    const content = candidates?.[0]?.content as Record<string, unknown>;
    const parts = content?.parts as Array<Record<string, string>>;
    reply = parts?.[0]?.text ?? `I'm sorry, I couldn't process that. Please call us at ${clinic.phone ?? "the clinic"}.`;
  } catch (e) {
    console.error("gemini fetch error:", String(e));
    return json(500, { error: "ai_unavailable" });
  }

  // persist
  await db.from("ai_messages").insert([
    { conversation_id: convId, clinic_id: clinic.id, role: "user", content: message },
    { conversation_id: convId, clinic_id: clinic.id, role: "assistant", content: reply },
  ]);
  await db.from("ai_conversations").update({ last_message_at: new Date().toISOString() }).eq("id", convId);
  await db.from("clinic_ai_settings")
    .update({ messages_used_this_month: (settings.messages_used_this_month as number ?? 0) + 1 })
    .eq("clinic_id", clinic.id);

  console.log("success, reply length:", reply.length);
  return json(200, { reply, conversation_id: convId, status: convStatus });
});
