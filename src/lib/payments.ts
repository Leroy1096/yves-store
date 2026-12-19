import { useEffect, useState } from 'react'
import { supabase } from './supabase'

/** Réseaux Mobile Money que le gérant peut ajouter (un par un) */
export const NETWORKS = {
  orange: { label: 'Orange Money', short: 'Orange', color: '#FF7900', text: '#fff' },
  mtn: { label: 'MTN Mobile Money', short: 'MTN', color: '#FFCB05', text: '#0A1A3F' },
  wave: { label: 'Wave', short: 'Wave', color: '#1DC3F0', text: '#fff' },
  moov: { label: 'Moov Money', short: 'Moov', color: '#0066B3', text: '#fff' },
  autre: { label: 'Autre moyen', short: 'Autre', color: '#56627C', text: '#fff' },
} as const
export type NetworkId = keyof typeof NETWORKS

export interface PaymentMethod {
  id: string
  network: NetworkId
  label: string
  number: string | null
  account_name: string | null
  active: boolean
  sort: number
}

/** « Orange Money, Wave et Moov Money » */
export function mmSummary(list: { network: NetworkId; label: string }[]) {
  const names = [...new Set(list.map((m) => (m.network === 'autre' ? m.label : NETWORKS[m.network]?.label ?? m.label)))]
  return names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} et ${names[names.length - 1]}`
}

/** Toujours disponible, ne peut pas être désactivé */
export const COD_LABEL = 'Paiement à la livraison'

// ───────────── Moyens ACTIVÉS (vue client) — cache partagé ─────────────
let cache: PaymentMethod[] | null = null
let inflight: Promise<PaymentMethod[]> | null = null
const subs = new Set<(m: PaymentMethod[]) => void>()

export function loadActivePayments(force = false): Promise<PaymentMethod[]> {
  if (cache && !force) return Promise.resolve(cache)
  if (inflight && !force) return inflight
  inflight = (async () => {
    const { data, error } = await supabase.from('payment_methods').select('id,network,label,number,account_name,active,sort').eq('active', true).order('sort')
    // En cas d’erreur réseau : aucun moyen électronique (le paiement à la livraison reste proposé)
    const list = error ? [] : ((data ?? []) as PaymentMethod[]).filter((m) => m.active)
    cache = list; inflight = null
    subs.forEach((cb) => cb(list))
    return list
  })()
  return inflight
}

/** Liste des moyens Mobile Money activés par le gérant ([] par défaut) */
export function useActivePayments() {
  const [list, setList] = useState<PaymentMethod[]>(cache ?? [])
  const [ready, setReady] = useState(cache !== null)
  useEffect(() => {
    let on = true
    const cb = (m: PaymentMethod[]) => { if (on) { setList(m); setReady(true) } }
    subs.add(cb)
    void loadActivePayments().then(cb)
    return () => { on = false; subs.delete(cb) }
  }, [])
  return { methods: list, ready }
}

// ───────────── Gestion (gérant) ─────────────
export async function adminListPayments() {
  const { data, error } = await supabase.from('payment_methods').select('*').order('sort')
  if (error) throw new Error(error.message)
  return (data ?? []) as PaymentMethod[]
}
export async function adminSavePayment(m: { id?: string | null; network: NetworkId; label: string; number?: string | null; account_name?: string | null; active: boolean }) {
  const { data, error } = await supabase.rpc('admin_save_payment_method', {
    p_id: m.id ?? null, p_network: m.network, p_label: m.label, p_number: m.number ?? null, p_account_name: m.account_name ?? null, p_active: m.active,
  })
  if (error) throw new Error(error.message)
  void loadActivePayments(true)
  return data as PaymentMethod
}
export async function adminDeletePayment(id: string) {
  const { error } = await supabase.rpc('admin_delete_payment_method', { p_id: id })
  if (error) throw new Error(error.message)
  void loadActivePayments(true)
}
export function paymentErrorMessage(m: string) {
  if (m.includes('DUPLICATE_LABEL')) return 'Ce moyen de paiement existe déjà (même nom).'
  if (m.includes('INVALID_LABEL')) return 'Nom invalide (2 caractères minimum).'
  if (m.includes('INVALID_NETWORK')) return 'Réseau invalide.'
  if (m.includes('FORBIDDEN')) return 'Action réservée aux gérants.'
  if (m.includes('NOT_FOUND')) return 'Ce moyen de paiement n’existe plus.'
  return 'L’enregistrement a échoué. Vérifiez votre connexion puis réessayez.'
}
