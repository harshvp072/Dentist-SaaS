// =============================================================================
// DentFlow — Razorpay Payment Verification Edge Function
// =============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function corsJson(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: CORS_HEADERS })
  }

  if (req.method !== 'POST') {
    return corsJson(405, { error: 'method_not_allowed' })
  }

  // ── Auth: require a valid Supabase JWT ──────────────────────────────────────
  const authHeader = req.headers.get('Authorization') ?? ''
  const token = authHeader.replace('Bearer ', '').trim()
  if (!token) return corsJson(401, { error: 'missing_token' })

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
  const serviceKey  = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  const db = createClient(supabaseUrl, serviceKey)

  // Verify the JWT and extract the user
  const { data: { user }, error: authError } = await db.auth.getUser(token)
  if (authError || !user) {
    console.error('JWT error:', authError?.message)
    return corsJson(401, { error: 'invalid_token' })
  }

  // ── Parse body ──────────────────────────────────────────────────────────────
  let body: { payment_id?: string; plan_slug?: string; clinic_id?: string; billing?: string }
  try {
    body = await req.json()
  } catch {
    return corsJson(400, { error: 'invalid_json' })
  }

  const { payment_id, plan_slug, clinic_id, billing } = body
  if (!payment_id || !plan_slug || !clinic_id) {
    return corsJson(400, {
      error: 'missing_fields',
      received: { payment_id: !!payment_id, plan_slug: !!plan_slug, clinic_id: !!clinic_id },
    })
  }

  console.log('Request: user=%s clinic=%s plan=%s', user.id, clinic_id, plan_slug)

  // ── Authorisation: verify the clinic exists and the user is associated ──────
  // Strategy: check clinics.owner_id first (always set), then clinic_members.
  // Service role bypasses RLS so this always works regardless of policy state.
  const { data: clinic, error: clinicErr } = await db
    .from('clinics')
    .select('id, owner_id')
    .eq('id', clinic_id)
    .maybeSingle()

  console.log('Clinic lookup: %s | owner=%s | err=%s', clinic?.id, clinic?.owner_id, clinicErr?.message)

  if (!clinic) {
    return corsJson(403, { error: 'clinic_not_found' })
  }

  const isOwner = clinic.owner_id === user.id
  if (!isOwner) {
    const { data: mem } = await db
      .from('clinic_members')
      .select('id')
      .eq('user_id', user.id)
      .eq('clinic_id', clinic_id)
      .maybeSingle()
    console.log('Member lookup: %s', mem?.id)
    if (!mem) return corsJson(403, { error: 'forbidden' })
  }

  // ── Verify payment with Razorpay ────────────────────────────────────────────
  const rzpKeyId     = Deno.env.get('RAZORPAY_KEY_ID') ?? ''
  const rzpKeySecret = Deno.env.get('RAZORPAY_KEY_SECRET') ?? ''

  if (!rzpKeyId || !rzpKeySecret) {
    console.warn('RAZORPAY secrets not set — skipping verification (dev mode)')
  } else {
    const authB64 = btoa(`${rzpKeyId}:${rzpKeySecret}`)
    const rzpRes  = await fetch(`https://api.razorpay.com/v1/payments/${payment_id}`, {
      headers: { Authorization: `Basic ${authB64}` },
    })

    if (!rzpRes.ok) {
      const err = await rzpRes.text()
      console.error('Razorpay API error:', err)
      return corsJson(502, { error: 'razorpay_api_error' })
    }

    const payment = await rzpRes.json() as { id: string; status: string }
    console.log('Razorpay payment status: %s', payment.status)

    if (payment.status !== 'captured' && payment.status !== 'authorized') {
      return corsJson(402, { error: 'payment_not_captured', payment_status: payment.status })
    }
  }

  // ── Resolve plan UUID from slug ─────────────────────────────────────────────
  const { data: plan } = await db
    .from('subscription_plans')
    .select('id, slug')
    .eq('slug', plan_slug)
    .eq('is_active', true)
    .maybeSingle()

  if (!plan) {
    console.error('Plan not found for slug:', plan_slug)
    return corsJson(404, { error: 'plan_not_found' })
  }

  // ── Activate subscription ───────────────────────────────────────────────────
  const now         = new Date()
  const periodStart = now.toISOString()
  const periodEnd   = new Date(
    billing === 'yearly'
      ? new Date(now).setFullYear(now.getFullYear() + 1)
      : new Date(now).setMonth(now.getMonth() + 1)
  ).toISOString()

  const { data: existingSub } = await db
    .from('subscriptions')
    .select('id')
    .eq('clinic_id', clinic_id)
    .maybeSingle()

  let subError: unknown
  if (existingSub) {
    const { error } = await (db.from('subscriptions') as any)
      .update({
        plan_id:                  plan.id,
        status:                   'active',
        current_period_start:     periodStart,
        current_period_end:       periodEnd,
        trial_ends_at:            null,
        razorpay_subscription_id: payment_id,
        updated_at:               new Date().toISOString(),
      })
      .eq('id', existingSub.id)
    subError = error
  } else {
    const { error } = await (db.from('subscriptions') as any)
      .insert({
        clinic_id,
        plan_id:                  plan.id,
        status:                   'active',
        current_period_start:     periodStart,
        current_period_end:       periodEnd,
        razorpay_subscription_id: payment_id,
      })
    subError = error
  }

  if (subError) {
    console.error('DB error activating subscription:', subError)
    return corsJson(500, { error: 'db_error' })
  }

  console.log('Subscription activated: clinic=%s plan=%s', clinic_id, plan_slug)

  return corsJson(200, {
    success:    true,
    plan_slug:  plan.slug,
    status:     'active',
    period_end: periodEnd,
  })
})
