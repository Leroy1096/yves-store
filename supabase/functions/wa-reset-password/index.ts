// Kosmos — réinitialisation du mot de passe avec un code reçu sur WhatsApp
// (copie de la version déployée, pour que tout le code serveur soit dans le dépôt)
// Sécurité : code à 6 chiffres haché (bcrypt), valable 30 min, 5 essais maximum,
// 3 demandes / heure par compte ; mot de passe : 8 caractères, une lettre et un chiffre.
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const MESSAGES: Record<string, string> = {
  INVALID_CODE: 'Code incorrect.',
  NO_CODE: 'Aucun code actif pour ce compte. Demandez un nouveau code.',
  EXPIRED: 'Ce code a expiré (30 min). Demandez un nouveau code.',
  TOO_MANY_ATTEMPTS: 'Trop d’essais. Demandez un nouveau code.',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ ok: false, error: 'Méthode non autorisée' }, 405)
  let body: { identifier?: string; code?: string; password?: string }
  try { body = await req.json() } catch { return json({ ok: false, error: 'Requête invalide' }, 400) }
  const identifier = String(body.identifier ?? '').trim().slice(0, 120)
  const code = String(body.code ?? '').replace(/\D/g, '')
  const password = String(body.password ?? '')
  if (!identifier || code.length !== 6) return json({ ok: false, error: 'Saisissez votre identifiant et le code à 6 chiffres.' }, 400)
  if (password.length < 8 || !/[A-Za-zÀ-ÿ]/.test(password) || !/\d/.test(password)) {
    return json({ ok: false, error: '8 caractères minimum, avec une lettre et un chiffre.' }, 400)
  }
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const { data, error } = await admin.rpc('consume_reset_code', { p_identifier: identifier, p_code: code })
  if (error) return json({ ok: false, error: 'Erreur serveur, réessayez.' }, 500)
  if (!data?.ok) {
    const msg = MESSAGES[data?.error] ?? 'Code incorrect.'
    return json({ ok: false, code: data?.error, error: data?.error === 'INVALID_CODE' && data?.left != null ? `${msg} Il vous reste ${data.left} essai(s).` : msg }, 400)
  }
  const { error: upErr } = await admin.auth.admin.updateUserById(data.user_id, { password })
  if (upErr) return json({ ok: false, error: 'Impossible de mettre à jour le mot de passe.' }, 500)
  return json({ ok: true })
})
