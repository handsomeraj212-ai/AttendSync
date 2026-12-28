// Supabase Edge Function: Gemini Multimodal Permission Letter Extraction
// Deploy: supabase functions deploy extract-permission
// Set secret: supabase secrets set GEMINI_API_KEY=YOUR_KEY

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
    const geminiKey = Deno.env.get('GEMINI_API_KEY')

    if (!geminiKey) {
      return new Response(
        JSON.stringify({ error: 'GEMINI_API_KEY secret is not configured in Supabase Edge Functions.' }),
        { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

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

    const { base64Data, mimeType } = await req.json()
    if (!base64Data || !mimeType) {
      return new Response(JSON.stringify({ error: 'Missing base64Data or mimeType' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const prompt = `Extract structured permission letter fields from this university document.
Rules:
- NEVER invent or guess missing information. If a field is not clearly present, set it to null and include its name in "uncertain_fields".
- Convert dates to YYYY-MM-DD format and times to 24-hour HH:MM format.
- Extract all student roll numbers into "rolls" as uppercase strings (e.g. "22A91A0401", "DEMO001").
Return strict JSON with keys:
{
  "reference_no": string | null,
  "authority": string | null,
  "approval_date": string | null,
  "start_date": string | null,
  "end_date": string | null,
  "start_time": string | null,
  "end_time": string | null,
  "reason": string | null,
  "department": string | null,
  "rolls": string[],
  "uncertain_fields": string[],
  "raw_text": string
}`

    const geminiResp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                { inlineData: { mimeType, data: base64Data } },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.1,
          },
        }),
      }
    )

    if (!geminiResp.ok) {
      const errText = await geminiResp.text()
      return new Response(JSON.stringify({ error: `Gemini API error: ${errText}` }), {
        status: 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const geminiJson = await geminiResp.json()
    const rawJsonText = geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text || '{}'
    const extracted = JSON.parse(rawJsonText)

    return new Response(JSON.stringify({ mode: 'gemini_ocr', ...extracted }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
