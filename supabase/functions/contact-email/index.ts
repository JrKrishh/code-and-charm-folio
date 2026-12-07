import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const RESEND_ENDPOINT = 'https://api.resend.com/emails'
const FROM_ADDRESS = 'Boopathi Raja <hello@boopathiraja.dev>'
const TO_ADDRESS = 'manir1179@gmail.com'

type ContactMessage = {
  name: string
  email: string
  message: string
  created_at: string
}

const jsonHeaders = {
  ...corsHeaders,
  'Content-Type': 'application/json',
}

function jsonResponse(body: Record<string, unknown>, status = 200, headers: HeadersInit = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...jsonHeaders, ...headers },
  })
}

function formatReceivedAt(createdAt: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'long',
  }).format(new Date(createdAt))
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405, { Allow: 'POST' })
  }

  if (!req.headers.get('content-type')?.toLowerCase().includes('application/json')) {
    return jsonResponse({ error: 'Content-Type must be application/json' }, 415)
  }

  let payload: unknown
  try {
    payload = await req.json()
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400)
  }

  const id = payload && typeof payload === 'object' && !Array.isArray(payload)
    ? (payload as Record<string, unknown>).id
    : undefined

  if (typeof id !== 'string' || !UUID_RE.test(id)) {
    return jsonResponse({ error: 'A valid UUID id is required' }, 400)
  }

  const resendApiKey = Deno.env.get('RESEND_API_KEY')
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

  if (!resendApiKey || !supabaseUrl || !supabaseServiceKey) {
    console.error('contact-email is missing required environment variables')
    return jsonResponse({ error: 'Server configuration error' }, 500)
  }

  const supabase = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  // This single conditional UPDATE is the claim. Concurrent or replayed calls
  // can only claim the row when emailed_at is still null.
  const { data, error: claimError } = await supabase
    .from('contact_messages')
    .update({ emailed_at: new Date().toISOString() })
    .eq('id', id)
    .is('emailed_at', null)
    .select('name, email, message, created_at')
    .maybeSingle()

  if (claimError) {
    console.error('Failed to claim contact message', { id, error: claimError.message })
    return jsonResponse({ error: 'Could not claim contact message' }, 500)
  }

  if (!data) {
    return jsonResponse({ skipped: true })
  }

  const contact = data as ContactMessage
  const releaseClaim = async () => {
    const { error } = await supabase
      .from('contact_messages')
      .update({ emailed_at: null })
      .eq('id', id)

    if (error) {
      console.error('Failed to release contact email claim', { id, error: error.message })
    }
  }

  let resendResponse: Response
  try {
    resendResponse = await fetch(RESEND_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: FROM_ADDRESS,
        to: [TO_ADDRESS],
        reply_to: contact.email,
        subject: `Portfolio enquiry — ${contact.name}`,
        text: `${contact.message}\n\nFrom: ${contact.name} <${contact.email}>\nReceived: ${formatReceivedAt(contact.created_at)}`,
      }),
    })
  } catch (error) {
    console.error('Resend request failed', error instanceof Error ? error.message : 'Unknown fetch error')
    await releaseClaim()
    return jsonResponse({ error: 'Email delivery failed' }, 502)
  }

  if (!resendResponse.ok) {
    const errorText = await resendResponse.text()
    console.error('Resend returned an error', { status: resendResponse.status, error: errorText })
    await releaseClaim()
    return jsonResponse({ error: 'Email delivery failed' }, 502)
  }

  return jsonResponse({ sent: true })
})
