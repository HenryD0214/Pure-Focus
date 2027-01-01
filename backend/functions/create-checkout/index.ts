import Stripe from 'npm:stripe@18'
import { createClient } from 'npm:@supabase/supabase-js@2'

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, {
  httpClient: Stripe.createFetchHttpClient(),
})
const admin = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SB_SECRET_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false } },
)

const PRICES: Record<string, string> = {
  monthly: Deno.env.get('STRIPE_PRICE_MONTHLY')!,
  yearly: Deno.env.get('STRIPE_PRICE_YEARLY')!,
}
const ALLOWED = (Deno.env.get('SITE_URLS') ?? '').split(',').map((s) => s.trim()).filter(Boolean)
const pickOrigin = (o?: string) => (o && ALLOWED.includes(o) ? o : ALLOWED[0])

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const jwt = (req.headers.get('Authorization') ?? '').replace('Bearer ', '')
    const { data: { user }, error: authError } = await admin.auth.getUser(jwt)
    if (authError || !user) return json({ error: 'not_signed_in' }, 401)

    const { plan, origin } = await req.json()
    const price = PRICES[plan]
    if (!price) return json({ error: 'unknown_plan' }, 400)

    // A failed lookup must not open checkout: the person may already be paying.
    const { data: existing, error: subError } = await admin.from('pf_subscriptions')
      .select('stripe_customer_id, stripe_subscription_id, status, plan').eq('user_id', user.id).maybeSingle()
    if (subError) throw subError
    // Rows added by hand can say 'active' with no Stripe subscription behind them. Those
    // people have nothing to manage in the billing portal, so they must be able to check out.
    const live = ['active', 'trialing', 'past_due'].includes(existing?.status ?? '')
    if (live && (existing?.stripe_subscription_id || existing?.plan === 'lifetime')) {
      return json({ error: 'already_subscribed' }, 409)
    }

    const site = pickOrigin(origin)
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      line_items: [{ price, quantity: 1 }],
      client_reference_id: user.id,
      ...(existing?.stripe_customer_id
        ? { customer: existing.stripe_customer_id }
        : { customer_email: user.email ?? undefined }),
      subscription_data: { metadata: { user_id: user.id, plan } },
      allow_promotion_codes: true,
      success_url: `${site}/pro?upgraded=1`,
      cancel_url: `${site}/pro?canceled=1`,
    })
    return json({ url: session.url })
  } catch (e) {
    console.error(e)
    return json({ error: 'server_error' }, 500)
  }
})
