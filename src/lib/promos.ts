import { supabase } from './supabase'
import { fcfa } from './format'

/**
 * Codes promo / bons de réduction : créés UNIQUEMENT par le gérant (Espace gérant › Codes promo).
 * Aucun code n’est écrit dans le site ni listé publiquement : le client saisit le code qu’il a reçu,
 * le serveur vérifie toutes les conditions (dates, minimum, 1ʳᵉ commande, 1 fois par client, quota).
 */
export interface PromoCheck { ok: true; code: string; discount: number; label: string }
export interface PromoFail { ok: false; error: string }

export interface PromoCode {
  code: string
  kind: 'percent' | 'fixed'
  value: number
  min_subtotal: number
  max_discount: number | null
  first_order_only: boolean
  once_per_customer: boolean
  max_uses: number | null
  starts_at: string | null
  ends_at: string | null
  active: boolean
  note: string | null
  created_at: string
  updated_at: string
  uses: number
  total_discount: number
}

/** Message clair (français simple) pour un refus de code */
export function promoErrorMessage(err: string) {
  const [code, extra] = String(err || '').replace(/^.*?(PROMO_INVALID\|)/, '').split('|')
  switch (code) {
    case 'EXPIRED': return 'Ce code a expiré.'
    case 'MIN': return `Ce code est valable dès ${fcfa(Number(extra) || 0)} d’achat.`
    case 'FIRST_ORDER': return 'Ce code est réservé à la première commande.'
    case 'ALREADY_USED': return 'Vous avez déjà utilisé ce code.'
    case 'EXHAUSTED': return 'Ce code a atteint son nombre maximum d’utilisations.'
    case 'RATE_LIMIT': return 'Trop d’essais. Patientez 10 minutes puis réessayez.'
    case 'NOT_AUTH': return 'Connectez-vous pour utiliser un code promo.'
    default: return 'Code invalide.'
  }
}

/** Vérifie un code côté serveur pour le sous-total donné (le serveur revérifie à la commande) */
export async function checkPromo(code: string, subtotal: number): Promise<PromoCheck | PromoFail> {
  const c = code.trim().toUpperCase()
  if (!/^[A-Z0-9]{4,20}$/.test(c)) return { ok: false, error: 'INVALID' }
  const { data, error } = await supabase.rpc('check_promo_code', { p_code: c, p_subtotal: Math.round(subtotal) })
  if (error) return { ok: false, error: /jwt|auth/i.test(error.message) ? 'NOT_AUTH' : 'INVALID' }
  const r = data as { ok: boolean; code?: string; discount?: number; label?: string; error?: string }
  if (!r?.ok) return { ok: false, error: r?.error ?? 'INVALID' }
  return { ok: true, code: r.code!, discount: Number(r.discount) || 0, label: r.label ?? '' }
}

// ───────────── Gestion (gérant) ─────────────
export async function adminListPromos() {
  const { data, error } = await supabase.rpc('admin_list_promo_codes')
  if (error) throw new Error(error.message)
  return (data ?? []) as PromoCode[]
}

export interface PromoDraft {
  code: string; kind: 'percent' | 'fixed'; value: number; min_subtotal: number; max_discount: number | null
  first_order_only: boolean; once_per_customer: boolean; max_uses: number | null
  starts_at: string | null; ends_at: string | null; active: boolean; note: string
}

export async function adminSavePromo(d: PromoDraft, isNew: boolean) {
  const { data, error } = await supabase.rpc('admin_save_promo_code', {
    p_code: d.code.trim().toUpperCase(), p_kind: d.kind, p_value: Math.round(d.value), p_min_subtotal: Math.round(d.min_subtotal || 0),
    p_max_discount: d.max_discount ? Math.round(d.max_discount) : null, p_first_order_only: d.first_order_only,
    p_once_per_customer: d.once_per_customer, p_max_uses: d.max_uses ? Math.round(d.max_uses) : null,
    p_starts_at: d.starts_at || null, p_ends_at: d.ends_at || null, p_active: d.active, p_note: d.note.trim() || null, p_is_new: isNew,
  })
  if (error) throw new Error(error.message)
  return data as PromoCode
}

export async function adminSetPromoActive(code: string, active: boolean) {
  const { error } = await supabase.rpc('admin_set_promo_active', { p_code: code, p_active: active })
  if (error) throw new Error(error.message)
}

export async function adminDeletePromo(code: string) {
  const { error } = await supabase.rpc('admin_delete_promo_code', { p_code: code })
  if (error) throw new Error(error.message)
}

/** Erreurs de la gestion des codes (gérant) */
export function promoAdminError(msg: string) {
  if (msg.includes('FORBIDDEN')) return 'Action réservée au gérant.'
  if (msg.includes('INVALID_CODE')) return 'Le code doit contenir 4 à 20 lettres (sans accent) ou chiffres, sans espace. Ex. : NOEL2026'
  if (msg.includes('INVALID_KIND')) return 'Choisissez un type de réduction.'
  if (msg.includes('INVALID_VALUE')) return 'Montant de la réduction invalide (pourcentage entre 1 et 90 %, ou montant en FCFA).'
  if (msg.includes('INVALID_DATES')) return 'La date de fin doit être après la date de début.'
  if (msg.includes('DUPLICATE_CODE')) return 'Ce code existe déjà. Choisissez un autre nom.'
  if (/fetch|network/i.test(msg)) return 'Connexion impossible. Vérifiez Internet puis réessayez.'
  return 'Une erreur est survenue. Réessayez.'
}

/** « -15 % » / « -2 000 FCFA » */
export const promoValueLabel = (p: { kind: 'percent' | 'fixed'; value: number }) => (p.kind === 'percent' ? `-${p.value} %` : `-${fcfa(p.value)}`)
