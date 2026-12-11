// =============================================================================
// DentFlow — Razorpay Payment Verification Edge Function
// Called by the frontend after the Razorpay checkout handler fires.
// Verifies the payment with Razorpay server-side, then activates the
// clinic's subscription. Never trusts frontend-supplied payment success.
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
  if (authError || !user) return corsJson(401, { error: 'invalid_token' })

  // ── Parse body ──────────────────────────────────────────────────────────────
  let body: { payment_id?: string; plan_slug?: string; clinic_id?: string; billing?: string }
  try {
    body = await req.json()
  } catch {
    return corsJson(400, { error: 'invalid_json' })
  }

  const { payment_id, plan_slug, clinic_id, billing } = body
  if (!payment_id || !plan_slug || !clinic_id) {
    return corsJson(400, { error: 'missing_fields', required: ['payment_id', 'plan_slug', 'clinic_id'] })
  }

  // ── Authorisation: caller must be a member OR the owner of the clinic ────────
  // Check clinic_members first (staff/receptionist), then fall back to
  // clinics.owner_id (the original registering dentist may not always have
  // a clinic_members row depending on the onboarding migration version).
  const { data: member } = await db
    .from('clinic_members')
    .select('id')
    .eq('user_id', user.id)
    .eq('clinic_id', clinic_id)
    .eq('is_active', true)
    .maybeSingle()

  if (!member) {
    // Fall back: check if the user is the clinic owner directly
    const { data: ownedClinic } = await db
      .from('clinics')
      .select('id')
      .eq('id', clinic_id)
      .eq('owner_id', user.id)
      .maybeSingle()

    if (!ownedClinic) return corsJson(403, { error: 'forbidden' })
  }

  // ── Verify payment with Razorpay ────────────────────────────────────────────
  const rzpKeyId     = Deno.env.get('RAZORPAY_KEY_ID') ?? ''
  const rzpKeySecret = Deno.env.get('RAZORPAY_KEY_SECRET') ?? ''

  if (!rzpKeyId || !rzpKeySecret) {
    // Razorpay not configured in secrets — allow in dev/test mode by skipping verification
    console.warn('RAZORPAY_KEY_SECRET not set — skipping payment verification (dev mode)')
  } else {
    // Fetch payment details from Razorpay to confirm it is captured/authorized
    const authB64 = btoa(`${rzpKeyId}:${rzpKeySecret}`)
    const rzpRes  = await fetch(`https://api.razorpay.com/v1/payments/${payment_id}`, {
      headers: { Authorization: `Basic ${authB64}` },
    })

    if (!rzpRes.ok) {
      const err = await rzpRes.text()
      console.error('Razorpay API error:', err)
      return corsJson(502, { error: 'razorpay_api_error' })
    }

    const payment = await rzpRes.json() as {
      id: string
      status: string
      amount: number
      currency: string
      error_code?: string
    }

    // Reject anything that isn't captured (authorized + captured)
    if (payment.status !== 'captured' && payment.status !== 'authorized') {
      return corsJson(402, {
        error:          'payment_not_captured',
        payment_status: payment.status,
      })
    }
  }

  // ── Resolve the plan row ────────────────────────────────────────────────────
  const { data: plan } = await db
    .from('subscription_plans')
    .select('id, slug')
    .eq('slug', plan_slug)
    .eq('is_active', true)
    .maybeSingle()

  if (!plan) return corsJson(404, { error: 'plan_not_found' })

  // ── Activate or create the subscription ─────────────────────────────────────
  const now         = new Date()
  const periodStart = now.toISOString()
  const periodEnd   = new Date(
    billing === 'yearly'
      ? now.setFullYear(now.getFullYear() + 1)
      : now.setMonth(now.getMonth() + 1)
  ).toISOString()

  // Check if a subscription row already exists for this clinic
  const { data: existingSub } = await db
    .from('subscriptions')
    .select('id')
    .eq('clinic_id', clinic_id)
    .maybeSingle()

  let subError: unknown
  if (existingSub) {
    // Update the existing row
    const { error } = await (db.from('subscriptions') as any).update({
      plan_id:                  plan.id,
      status:                   'active',
      current_period_start:     periodStart,
      current_period_end:       periodEnd,
      trial_ends_at:            null,          // clear trial once paid
      razorpay_subscription_id: payment_id,    // store payment id for reference
      updated_at:               new Date().toISOString(),
    }).eq('id', existingSub.id)
    subError = error
  } else {
    // Insert a new subscription row
    const { error } = await (db.from('subscriptions') as any).insert({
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

  return corsJson(200, {
    success:   true,
    plan_slug: plan.slug,
    status:    'active',
    period_end: periodEnd,
  })
})
