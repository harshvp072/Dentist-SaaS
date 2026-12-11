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

  // ── Auth: validate JWT using Supabase's built-in JWT verification ──────────
  // We use the anon client with the user's own token — this validates their
  // session without needing the service role key for the auth check.
  const authHeader = req.headers.get('Authorization') ?? ''
  const token = authHeader.replace('Bearer ', '').trim()
  if (!token) return corsJson(401, { error: 'missing_token' })

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
  const anonKey     = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SB_ANON_KEY') ?? ''

  // Use user's JWT to verify their identity (anon client + user token = user-scoped client)
  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } }
  })

  const { data: { user }, error: authError } = await userClient.auth.getUser()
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

  // ── Verify the user belongs to this clinic using their own scoped client ───
  // This uses the user's JWT so RLS applies — they can only see their own clinic_members rows.
  const { data: membership } = await userClient
    .from('clinic_members')
    .select('clinic_id')
    .eq('clinic_id', clinic_id)
    .eq('user_id', user.id)
    .maybeSingle()

  if (!membership) {
    console.error('No membership found for user=%s clinic=%s', user.id, clinic_id)
    return corsJson(403, { error: 'forbidden' })
  }

  console.log('Membership verified for clinic=%s', clinic_id)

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

  // ── Activate subscription using user's scoped client ───────────────────────
  // The user's JWT + RLS means they can only update their own clinic's subscription.
  const { data: plan } = await userClient
    .from('subscription_plans')
    .select('id, slug')
    .eq('slug', plan_slug)
    .eq('is_active', true)
    .maybeSingle()

  if (!plan) {
    console.error('Plan not found:', plan_slug)
    return corsJson(404, { error: 'plan_not_found' })
  }

  const now         = new Date()
  const periodStart = now.toISOString()
  const periodEnd   = new Date(
    billing === 'yearly'
      ? new Date(now).setFullYear(now.getFullYear() + 1)
      : new Date(now).setMonth(now.getMonth() + 1)
  ).toISOString()

  const { data: existingSub } = await userClient
    .from('subscriptions')
    .select('id')
    .eq('clinic_id', clinic_id)
    .maybeSingle()

  let subError: unknown
  if (existingSub) {
    const { error } = await (userClient.from('subscriptions') as any)
      .update({
        plan_id:                  (plan as any).id,
        status:                   'active',
        current_period_start:     periodStart,
        current_period_end:       periodEnd,
        trial_ends_at:            null,
        razorpay_subscription_id: payment_id,
        updated_at:               new Date().toISOString(),
      })
      .eq('id', (existingSub as any).id)
    subError = error
  } else {
    const { error } = await (userClient.from('subscriptions') as any)
      .insert({
        clinic_id,
        plan_id:                  (plan as any).id,
        status:                   'active',
        current_period_start:     periodStart,
        current_period_end:       periodEnd,
        razorpay_subscription_id: payment_id,
      })
    subError = error
  }

  if (subError) {
    console.error('DB error:', subError)
    return corsJson(500, { error: 'db_error', detail: String(subError) })
  }

  console.log('Subscription activated: clinic=%s plan=%s', clinic_id, plan_slug)

  return corsJson(200, {
    success:    true,
    plan_slug:  (plan as any).slug,
    status:     'active',
    period_end: periodEnd,
  })
})
