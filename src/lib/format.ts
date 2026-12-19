export const fcfa = (n: number) => `${new Intl.NumberFormat('fr-FR').format(Math.round(n)).replace(/\u202f|\u00a0/g, ' ')} FCFA`
export const discount = (price: number, compareAt?: number) => (compareAt ? Math.round((1 - price / compareAt) * 100) : 0)
export const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

/** Kosmos : une seule option — livraison partout en Côte d'Ivoire.
 *  Les frais ne sont pas calculés en ligne : le gérant les confirme par appel / WhatsApp selon la ville. */
export const SHIPPING = {
  livraison: { label: 'Livraison partout en Côte d’Ivoire', eta: 'Frais et délai confirmés par appel ou WhatsApp', price: 0 },
  // Anciennes options : conservées uniquement pour afficher les commandes passées
  abidjan: { label: 'Livraison express Abidjan', eta: 'Sous 24 h', price: 2000 },
  interieur: { label: 'Livraison intérieur du pays', eta: '48 – 72 h', price: 3500 },
  retrait: { label: 'Retrait en boutique', eta: 'Retrait en boutique', price: 0 },
} as const
export const SHIPPING_NOTE = 'Frais de livraison confirmés par le gérant (appel ou WhatsApp) selon votre ville'
export const SHIPPING_TBD = 'À confirmer'
/** Retours : 2 jours après réception, quel que soit le motif, article non porté et dans son emballage */
export const RETURN_DAYS = 2
export const RETURN_SHORT = 'Retour possible sous 2 jours après réception'
export const STORE_LOCATION = 'Oupoyo, axe Soubré – Méagui'
export const ONLINE_PAY_NOTE = 'Paiement en ligne non disponible pour le moment'
export type ShippingId = keyof typeof SHIPPING

export const PROMOS: Record<string, { label: string; apply: (subtotal: number) => number }> = {
  KOSMOS10: { label: '-10 % sur la commande', apply: (s) => Math.round(s * 0.1) },
  BIENVENUE: { label: '-5 000 FCFA dès 30 000 FCFA', apply: (s) => (s >= 30000 ? 5000 : 0) },
}

/** 1234 → « 1,2k+ » (style marketplace) */
export const soldLabel = (n = 0) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace('.', ',').replace(',0', '')}k+` : n >= 100 ? `${Math.floor(n / 100) * 100}+` : `${n}`)
/** Pourcentage « vendu » pour la jauge vente flash (stable par produit) */
/** Part réellement vendue (ventes / (ventes + stock restant)) — 0 si aucune vente */
export const soldPct = (sold: number | undefined, stock: number) => (sold && sold > 0 ? Math.min(99, Math.round((sold / (sold + Math.max(0, stock))) * 100)) : 0)
