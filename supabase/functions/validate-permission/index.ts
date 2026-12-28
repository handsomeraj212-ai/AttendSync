// Supabase Edge Function: Server-side Permission Draft Validation
// Deploy with: supabase functions deploy validate-permission
// Verifies authenticated HOD JWT via Supabase Auth and validates permission payload structure.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!

    const client = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })

    const { data: { user }, error: authErr } = await client.auth.getUser()
    if (authErr || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized staff session' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const { data: profile, error: profErr } = await client
      .from('profiles')
      .select('role, department, is_active')
      .eq('id', user.id)
      .single()

    if (profErr || !profile || !profile.is_active || profile.role !== 'hod') {
      return new Response(JSON.stringify({ error: 'HOD authorization required' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const body = await req.json()
    const errors: string[] = []

    if (!body?.authority?.trim()) errors.push('Approving authority is required.')
    if (!body?.reason?.trim()) errors.push('Reason is required.')
    if (!body?.start_date || !body?.end_date || body.start_date > body.end_date) {
      errors.push('Valid chronological start and end dates are required.')
    }
    if (!body?.start_time || !body?.end_time || body.start_time >= body.end_time) {
      errors.push('End time must be after start time.')
    }
    if (!Array.isArray(body?.rolls) || body.rolls.length === 0) {
      errors.push('At least one student roll number is required.')
    }

    return new Response(
      JSON.stringify({
        valid: errors.length === 0,
        department: profile.department,
        errors,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    )
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
