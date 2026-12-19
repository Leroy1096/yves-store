// Double authentification (2FA) par application (Google Authenticator, Authy, Microsoft Authenticator…)
// Le serveur exige le 2e facteur pour toute action de gérant dès qu'il est activé (is_admin() → aal2).
import { supabase } from './supabase'

type Mfa = typeof supabase.auth.mfa
const api = (): Mfa | null => (supabase.auth as { mfa?: Mfa }).mfa ?? null // absent dans l'aperçu démo

/** true = la session doit encore saisir le code à 6 chiffres */
export async function mfaNeeded(): Promise<boolean> {
  const m = api(); if (!m) return false
  try {
    const { data } = await m.getAuthenticatorAssuranceLevel()
    return !!data && data.nextLevel === 'aal2' && data.currentLevel !== 'aal2'
  } catch { return false }
}

export async function verifiedTotp() {
  const m = api(); if (!m) return null
  const { data } = await m.listFactors()
  return data?.totp?.find((f) => f.status === 'verified') ?? null
}

const clean = (code: string) => code.replace(/\D/g, '').slice(0, 6)

export async function verifyMfaCode(code: string): Promise<{ ok: boolean; error?: string }> {
  const m = api(); if (!m) return { ok: false, error: 'Indisponible.' }
  const c = clean(code)
  if (c.length !== 6) return { ok: false, error: 'Saisissez les 6 chiffres affichés dans votre application.' }
  const f = await verifiedTotp()
  if (!f) return { ok: false, error: 'Aucune double authentification active.' }
  const { error } = await m.challengeAndVerify({ factorId: f.id, code: c })
  return error ? { ok: false, error: 'Code incorrect ou expiré. Réessayez avec le nouveau code.' } : { ok: true }
}

/** Étape 1 : crée le facteur et renvoie le QR code à scanner */
export async function startEnroll(): Promise<{ ok: true; id: string; qr: string; secret: string } | { ok: false; error: string }> {
  const m = api(); if (!m) return { ok: false, error: 'Indisponible dans l’aperçu.' }
  // On retire d'abord les essais non terminés
  const { data: list } = await m.listFactors()
  for (const f of list?.all ?? []) if (f.status !== 'verified') await m.unenroll({ factorId: f.id })
  const { data, error } = await m.enroll({ factorType: 'totp', friendlyName: `Kosmos ${new Date().toISOString().slice(0, 16)}`, issuer: 'Kosmos' })
  if (error || !data) return { ok: false, error: 'Impossible de démarrer l’activation. Réessayez.' }
  const raw = data.totp.qr_code
  const qr = raw.startsWith('data:') ? raw : `data:image/svg+xml;utf8,${encodeURIComponent(raw)}`
  return { ok: true, id: data.id, qr, secret: data.totp.secret }
}

/** Étape 2 : confirme avec le premier code de l'application */
export async function finishEnroll(factorId: string, code: string): Promise<{ ok: boolean; error?: string }> {
  const m = api(); if (!m) return { ok: false, error: 'Indisponible.' }
  const c = clean(code)
  if (c.length !== 6) return { ok: false, error: 'Saisissez les 6 chiffres affichés dans votre application.' }
  const { error } = await m.challengeAndVerify({ factorId, code: c })
  return error ? { ok: false, error: 'Code incorrect. Vérifiez l’heure de votre téléphone puis réessayez.' } : { ok: true }
}

export async function disableMfa(): Promise<{ ok: boolean; error?: string }> {
  const m = api(); if (!m) return { ok: false, error: 'Indisponible.' }
  const f = await verifiedTotp()
  if (!f) return { ok: true }
  const { error } = await m.unenroll({ factorId: f.id })
  return error ? { ok: false, error: 'Impossible de désactiver. Reconnectez-vous puis réessayez.' } : { ok: true }
}
