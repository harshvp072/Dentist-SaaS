import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'

export interface AIAccessResult {
  hasAccess: boolean
  planSlug: string | null
  loading: boolean
}

const ACCESSIBLE_PLANS = ['professional', 'premium']
const ACCESSIBLE_STATUSES = ['active', 'trial']

interface SubscriptionRow {
  status: string
  subscription_plans: { slug: string } | null
}

/**
 * Determines whether the current clinic has access to AI Receptionist
 * features, based on their latest subscription and its plan.
 *
 * Access requires:
 *  - plan slug of 'professional' or 'premium'
 *  - subscription status of 'active' or 'trial'
 *
 * While the query is in flight, returns hasAccess: false, loading: true
 * so guards don't flash the upgrade page.
 */
export function useAIAccess(): AIAccessResult {
  const { clinic } = useAuth()

  const { data, isLoading } = useQuery({
    queryKey: ['ai-access', clinic?.id],
    enabled: !!clinic?.id,
    queryFn: async (): Promise<SubscriptionRow | null> => {
      const { data: row, error } = await supabase
        .from('subscriptions')
        .select('status, subscription_plans(slug)')
        .eq('clinic_id', clinic!.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (error) throw error
      return (row as SubscriptionRow | null) ?? null
    },
  })

  // Query is disabled (no clinic) — nothing to load
  const loading = !!clinic?.id && isLoading

  if (loading || !data) {
    return { hasAccess: false, planSlug: null, loading }
  }

  const planSlug = data.subscription_plans?.slug ?? null
  const hasAccess =
    planSlug !== null &&
    ACCESSIBLE_PLANS.includes(planSlug) &&
    ACCESSIBLE_STATUSES.includes(data.status)

  return { hasAccess, planSlug, loading: false }
}
