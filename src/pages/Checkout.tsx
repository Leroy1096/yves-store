import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, Check, ChevronDown, Info, Loader2, Lock, ShoppingBag, Tag, Truck, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Img, Logo, Social } from '../components/ui'
import { waLink } from '../lib/contact'
import { cn, fcfa, ONLINE_PAY_NOTE, SHIPPING, SHIPPING_NOTE, SHIPPING_TBD, type ShippingId } from '../lib/format'
import { COD_LABEL, NETWORKS, useActivePayments } from '../lib/payments'
import { cartDetailed, cartSubtotal, useCart, useOrders, type Order } from '../store'
import { useAuth } from '../store/auth'
import { supabase } from '../lib/supabase'
import { formatPhone } from '../lib/auth-utils'
import { checkPromo, promoErrorMessage, type PromoCheck } from '../lib/promos'

import SearchSelect from '../components/SearchSelect'
import { ABIDJAN_COMMUNES, CITIES, POPULAR_CITIES } from '../data/cities'
/** Le paiement à la livraison est toujours proposé ; les réseaux Mobile Money n’apparaissent que s’ils sont activés par le gérant */
type PayOption = { id: string; label: string; sub: string; color: string; text: string; mm: boolean; number?: string | null; account?: string | null }
const COD: PayOption = { id: 'cod', label: COD_LABEL, sub: 'En espèces, à la réception du colis', color: '#EE6A10', text: '#fff', mm: false }
/** Messages clairs pour les refus du serveur (stock, produit retiré, session…) */
function orderErrorMessage(msg: string) {
  const [code, name, left] = msg.split('|')
  if (code.includes('OUT_OF_STOCK')) return Number(left) > 0 ? `Stock insuffisant pour « ${name} » : ${Number(left) === 1 ? 'il n’en reste qu’un seul' : `il n’en reste que ${left}`}. Modifiez la quantité dans votre panier.` : `« ${name} » vient d’être épuisé. Retirez-le de votre panier pour continuer.`
  if (code.includes('PRODUCT_UNAVAILABLE')) return `« ${name} » n’est plus disponible. Retirez-le de votre panier pour continuer.`
  if (code.includes('OPTION_REQUIRED')) return `Les options de « ${name} » ont changé (${left}). Retirez l’article du panier puis rajoutez-le en choisissant à nouveau.`
  if (code.includes('INVALID_QTY')) return 'Une quantité de votre panier est invalide (1 à 99 par article).'
  if (code.includes('INVALID_SHIPPING')) return 'Mode de livraison invalide. Rechargez la page puis réessayez.'
  if (code.includes('PROMO_INVALID')) return `Code promo refusé : ${promoErrorMessage(msg)} Retirez-le ou essayez un autre code.`
  if (code.includes('PAYMENT_UNAVAILABLE')) return 'Ce moyen de paiement n’est plus disponible. Choisissez « Paiement à la livraison » ou un autre moyen.'
  // Protections anti-fraude du serveur (audit sécurité)
  if (code.includes('ACCOUNT_BLOCKED')) return 'Votre compte est suspendu. Contactez Kosmos sur WhatsApp au +225 01 40 81 04 15.'
  if (code.includes('TOO_MANY_PENDING')) return 'Vous avez déjà beaucoup de commandes en attente. Attendez leur traitement ou contactez-nous sur WhatsApp.'
  if (code.includes('RATE_LIMIT')) return 'Trop de commandes en peu de temps. Patientez un peu puis réessayez.'
  if (code.includes('INVALID_CUSTOMER')) return 'Vérifiez votre prénom et votre numéro de téléphone (ex. 07 08 09 10 11).'
  if (code.includes('INVALID_ADDRESS')) return 'Vérifiez votre ville de livraison.'
  if (code.includes('INVALID_ORDER_ID')) return 'Erreur technique sur la commande. Rechargez la page puis réessayez.'
  if (/jwt|auth|permission|row-level|policy/i.test(msg)) return 'Votre session a expiré. Reconnectez-vous pour valider la commande.'
  return 'La commande n’a pas pu être enregistrée. Vérifiez votre connexion puis réessayez.'
}
const phoneOk = (v: string) => /^(\+?225)?\s?(01|05|07|27|25|21)\d{8}$/.test(v.replace(/[\s.-]/g, ''))

function Field({ id, label, value, error, onValue, format, ...rest }: { id: string; label: string; value: string; error?: string; onValue: (v: string) => void; format?: (v: string) => string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'id'>) {
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <input id={id} {...rest} className={cn('input', error && 'border-red-500 focus:border-red-500 focus:ring-red-500/15')} value={value} onChange={(e) => onValue(format ? format(e.target.value) : e.target.value)} />
      {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
    </div>
  )
}

export default function Checkout() {
  const { lines, promo, setPromo, clear } = useCart()
  const addOrder = useOrders((s) => s.add)
  const nav = useNavigate()
  const items = cartDetailed(lines)
  const subtotal = cartSubtotal(lines)
  const [step, setStep] = useState(1)
  const [summaryOpen, setSummaryOpen] = useState(false)
  const [code, setCode] = useState('')
  const [codeErr, setCodeErr] = useState('')
  // Code promo vérifié par le serveur (créé par le gérant) ; jamais de code écrit en dur dans le site
  const [applied, setApplied] = useState<PromoCheck | null>(null)
  const [checking, setChecking] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [f, setF] = useState({
    firstName: '', lastName: '', phone: '', email: '',
    city: '', commune: '', details: '', shipping: 'livraison' as ShippingId,
    payment: 'cod', mmPhone: '', note: '',
  })
  const user = useAuth((s) => s.user)
  const profile = useAuth((s) => s.profile)
  const authReady = useAuth((s) => s.ready)
  const [placeErr, setPlaceErr] = useState('')
  const [prefilled, setPrefilled] = useState(false)
  useEffect(() => {
    if (!profile || prefilled) return
    setPrefilled(true)
    const city = profile.city || ''
    setF((s) => ({
      ...s,
      firstName: s.firstName || profile.first_name, lastName: s.lastName || profile.last_name,
      phone: s.phone || ((profile.contact_phone || profile.phone) ? formatPhone(profile.contact_phone || profile.phone).replace('+225 ', '') : ''),
      email: s.email || profile.email || '',
      city, commune: profile.commune || s.commune, details: s.details || profile.address || '',
    }))
  }, [profile, prefilled])
  const set = (k: keyof typeof f, v: string) => { setF((s) => ({ ...s, [k]: v })); setErrors((e) => ({ ...e, [k]: '' })) }

  // Revérifie le code enregistré dans le panier dès que le montant change (ou au retour sur la page)
  useEffect(() => {
    if (!promo) { setApplied(null); return }
    if (!user) return
    let on = true
    void checkPromo(promo, subtotal).then((r) => {
      if (!on) return
      if (r.ok) setApplied(r)
      else { setApplied(null); setPromo(null); setCodeErr(promoErrorMessage(r.error)) }
    })
    return () => { on = false }
  }, [promo, subtotal, user, setPromo])
  const discount = applied && applied.code === promo ? applied.discount : 0
  // Frais de livraison : non calculés en ligne, confirmés par le gérant (appel / WhatsApp) selon la ville
  const shippingCost = 0
  const total = Math.max(0, subtotal - discount)
  const { methods } = useActivePayments()
  const payments: PayOption[] = [COD, ...methods.map((m) => {
    const n = NETWORKS[m.network] ?? NETWORKS.autre
    return { id: m.id, label: m.label, sub: m.number ? `Envoi au ${m.number}${m.account_name ? ` (${m.account_name})` : ''}` : 'Le gérant vous envoie les instructions', color: n.color, text: n.text, mm: true, number: m.number, account: m.account_name }
  })]
  // Si le gérant désactive le moyen choisi entre-temps : retour au paiement à la livraison
  const payment = payments.find((p) => p.id === f.payment) ?? COD
  // Commande sur WhatsApp — réservée aux clients connectés (la page Commande exige un compte)
  const waOrderMessage = () => {
    const list = items.map((l) => `• ${l.qty} × ${l.product.name}${l.variant ? ` (${l.variant.replace(/ · /g, ', ')})` : ''} — ${fcfa(l.qty * l.unit)}`).join('\n')
    const where = [f.details, f.city === 'Abidjan' ? f.commune : '', f.city].filter(Boolean).join(', ')
    return [
      'Bonjour Kosmos 👋',
      'Je souhaite finaliser ma commande sur WhatsApp :',
      list,
      `Sous-total : ${fcfa(subtotal)}${discount ? `\nRéduction${promo ? ` (${promo})` : ''} : −${fcfa(discount)}` : ''}`,
      `Livraison : ${SHIPPING.livraison.label} — frais à confirmer selon ma ville`,
      `Total articles : ${fcfa(total)} (hors frais de livraison)`,
      `Paiement souhaité : ${payment.label}`,
      '',
      `Client : ${[f.firstName, f.lastName].filter(Boolean).join(' ')}${profile?.email && !profile.email.endsWith('@tel.yvesstore.ci') ? ` (${profile.email})` : ''}`,
      `Téléphone : ${f.phone}`,
      `Adresse : ${where}`,
    ].join('\n')
  }

  const validate = (s: number) => {
    const e: Record<string, string> = {}
    if (s === 1) {
      if (f.firstName.trim().length < 2) e.firstName = 'Prénom requis'
      if (f.lastName.trim().length < 2) e.lastName = 'Nom requis'
      if (!phoneOk(f.phone)) e.phone = 'Numéro ivoirien invalide (ex. 07 00 00 00 00)'
      if (f.email && !/\S+@\S+\.\S+/.test(f.email)) e.email = 'E-mail invalide'
    }
    if (s === 2) {
      if (f.city.trim().length < 2) e.city = 'Choisissez votre ville'
      if (f.city === 'Abidjan' && !f.commune) e.commune = 'Choisissez votre commune'
      if (f.details.trim().length < 5) e.details = 'Précisez votre adresse (quartier, repère…)'
    }
    if (s === 3) {
      if (payment.mm && !phoneOk(f.mmPhone || f.phone)) e.mmPhone = 'Numéro Mobile Money invalide'
    }
    setErrors(e)
    return Object.keys(e).length === 0
  }
  const next = () => { if (validate(step)) { setStep(step + 1); window.scrollTo({ top: 0, behavior: 'smooth' }) } }

  const applyCode = async () => {
    const c = code.trim().toUpperCase()
    if (!c || checking) return
    if (!user) return setCodeErr(promoErrorMessage('NOT_AUTH'))
    setChecking(true); setCodeErr('')
    const r = await checkPromo(c, subtotal)
    setChecking(false)
    if (!r.ok) return setCodeErr(promoErrorMessage(r.error))
    setApplied(r); setPromo(r.code); setCode('')
  }

  const place = async () => {
    if (!validate(3)) return
    setProcessing(true)
    await new Promise((r) => setTimeout(r, 1800))
    const order: Order = {
      id: `KS-${Date.now().toString(36).slice(-4).toUpperCase()}${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
      createdAt: new Date().toISOString(),
      customer: { firstName: f.firstName.trim(), lastName: f.lastName.trim(), phone: f.phone, email: f.email },
      address: { city: f.city, commune: f.city === 'Abidjan' ? f.commune : '', details: f.details },
      shipping: 'livraison', payment: payment.label,
      lines: items.map((l) => ({ id: l.product.id, name: l.product.name, qty: l.qty, price: l.unit, image: l.product.images[0], size: l.size, color: l.color, ...(l.options ? { options: l.options } : {}) })),
      subtotal, discount, shippingCost, total,
    }
    // Seuls les clients inscrits et connectés peuvent commander (vérifié aussi par le serveur)
    if (!user) { setProcessing(false); nav('/compte?redirect=/commande&raison=commande'); return }
    setPlaceErr('')
    // Le serveur recalcule prix, remise, livraison et total, et vérifie le stock
    const { data: saved, error } = await supabase.from('orders').insert({
      id: order.id, user_id: user.id, customer: order.customer, address: { ...order.address, ...(f.note.trim() ? { note: f.note.trim().slice(0, 200) } : {}), ...(payment.mm ? { mm_phone: f.mmPhone || f.phone } : {}) }, shipping: order.shipping, payment: order.payment,
      lines: order.lines, subtotal, discount, shipping_cost: shippingCost, total, promo_code: discount > 0 && applied ? applied.code : null,
    }).select('lines, subtotal, discount, shipping_cost, total').single()
    if (error) {
      setProcessing(false)
      if (error.message.includes('PROMO_INVALID')) { setApplied(null); setPromo(null) }
      setPlaceErr(orderErrorMessage(error.message))
      return
    }
    if (saved) {
      const sl = (saved.lines ?? []) as { name: string; qty: number; price: number }[]
      order.lines = order.lines.map((l, i) => (sl[i] ? { ...l, name: sl[i].name, qty: sl[i].qty, price: sl[i].price } : l))
      order.subtotal = saved.subtotal; order.discount = saved.discount; order.shippingCost = saved.shipping_cost; order.total = saved.total
    }
    {
      if (profile && !profile.address && order.address.details) useAuth.getState().updateProfile({ address: order.address.details, city: f.city, commune: f.city === 'Abidjan' ? f.commune : null })
    }
    addOrder(order); clear()
    nav(`/commande/confirmation/${order.id}`, { replace: true })
  }

  const steps = ['Informations', 'Livraison', 'Paiement']
  const fp = (k: keyof typeof f) => ({ id: k, value: f[k], error: errors[k], onValue: (v: string) => set(k, v) })

  // Commande réservée aux personnes inscrites : connexion obligatoire avant de commander
  if (authReady && !user) return <Navigate to="/compte?redirect=/commande&raison=commande" replace />
  if (!authReady) return <main className="grid min-h-screen place-items-center"><Loader2 className="animate-spin text-gold" size={30} /></main>

  if (items.length === 0) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-ivory px-5 text-center">
        <Link to="/"><Logo /></Link>
        <ShoppingBag size={36} className="mt-12 text-gold" />
        <h1 className="h-display mt-4 text-4xl">Votre panier est vide</h1>
        <p className="mt-2 text-ink-500">Ajoutez quelques pièces avant de passer commande.</p>
        <Link to="/boutique" className="btn-dark mt-8">Découvrir la boutique</Link>
      </main>
    )
  }

  const summary = (
    <div>
      <ul className="space-y-4">
        {items.map((l) => (
          <li key={l.key} className="flex items-center gap-4">
            <div className="relative shrink-0">
              <Img src={l.product.images[0]} alt={l.product.name} className="h-20 w-16 rounded-xl object-cover" />
              <span className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full bg-ink text-[11px] font-bold text-ivory">{l.qty}</span>
            </div>
            <div className="min-w-0 flex-1"><p className="truncate font-medium">{l.product.name}</p><p className="text-xs text-ink-400">{l.variant}</p></div>
            <p className="text-sm font-semibold">{fcfa(l.qty * l.unit)}</p>
          </li>
        ))}
      </ul>
      <div className="mt-6 border-t border-ink/10 pt-5">
        {promo ? (
          <div className="flex items-center justify-between rounded-xl bg-gold/10 px-4 py-3 text-sm">
            <span className="flex items-center gap-2"><Tag size={15} className="text-gold-dark" /><b>{promo}</b>{applied && applied.code === promo ? <> — {applied.label} (−{fcfa(applied.discount)})</> : <Loader2 size={13} className="animate-spin" />}</span>
            <button onClick={() => { setPromo(null); setApplied(null) }} aria-label="Retirer le code"><X size={15} /></button>
          </div>
        ) : (
          <div>
            <div className="flex gap-2">
              <input value={code} onChange={(e) => { setCode(e.target.value); setCodeErr('') }} onKeyDown={(e) => { if (e.key === 'Enter') void applyCode() }} placeholder="Code promo (si vous en avez un)" maxLength={20} className="input uppercase" />
              <button onClick={() => void applyCode()} disabled={checking} className="rounded-xl bg-ink px-5 text-xs font-semibold uppercase tracking-[0.12em] text-ivory hover:bg-gold hover:text-ink">{checking ? <Loader2 size={14} className="animate-spin" /> : 'Appliquer'}</button>
            </div>
            {codeErr && <p className="mt-1.5 text-xs text-red-700" data-testid="promo-err">{codeErr}</p>}
          </div>
        )}
      </div>
      <dl className="mt-5 space-y-2.5 border-t border-ink/10 pt-5 text-sm">
        <div className="flex justify-between"><dt className="text-ink-500">Sous-total</dt><dd>{fcfa(subtotal)}</dd></div>
        {discount > 0 && <div className="flex justify-between text-gold-dark"><dt>Réduction</dt><dd>-{fcfa(discount)}</dd></div>}
        <div className="flex justify-between"><dt className="text-ink-500">Livraison</dt><dd className="font-medium text-ink-600">{SHIPPING_TBD}</dd></div>
        <div className="flex items-baseline justify-between border-t border-ink/10 pt-4"><dt className="font-semibold">Total articles</dt><dd className="font-display text-3xl font-semibold">{fcfa(total)}</dd></div>
      </dl>
      <p className="mt-3 flex gap-2 rounded-xl bg-ivory-200/70 px-3 py-2.5 text-xs text-ink-500"><Truck size={14} className="mt-0.5 shrink-0 text-gold" />{SHIPPING_NOTE}, puis réglés à la livraison.</p>
    </div>
  )

  return (
    <main className="min-h-screen bg-ivory">
      <header className="border-b border-ink/10 bg-ivory">
        <div className="container-x flex h-[72px] items-center justify-between">
          <Link to="/boutique" className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-ink-500 hover:text-ink"><ArrowLeft size={16} /><span className="hidden sm:inline">Continuer mes achats</span></Link>
          <Link to="/"><Logo /></Link>
          <span className="flex items-center gap-1.5 text-xs font-medium text-ink-500"><Lock size={14} className="text-gold" /><span className="hidden sm:inline">Commande sécurisée</span></span>
        </div>
      </header>

      <div className="border-b border-ink/10 bg-ivory-100 lg:hidden">
        <button onClick={() => setSummaryOpen(!summaryOpen)} className="container-x flex w-full items-center justify-between py-4 text-sm">
          <span className="flex items-center gap-2 font-medium"><ShoppingBag size={16} className="text-gold" />{summaryOpen ? 'Masquer' : 'Afficher'} le récapitulatif <ChevronDown size={15} className={cn('transition', summaryOpen && 'rotate-180')} /></span>
          <span className="font-semibold">{fcfa(total)}</span>
        </button>
        <AnimatePresence>{summaryOpen && <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden"><div className="container-x pb-6">{summary}</div></motion.div>}</AnimatePresence>
      </div>

      <div className="container-x grid gap-12 py-10 lg:grid-cols-[1fr_440px] lg:gap-16">
        <div>
          <ol className="mb-10 flex items-center gap-2">
            {steps.map((s, i) => (
              <li key={s} className="flex flex-1 items-center gap-2">
                <button onClick={() => i + 1 < step && setStep(i + 1)} disabled={i + 1 > step} className="flex items-center gap-2.5">
                  <span className={cn('grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-bold transition', step > i + 1 ? 'bg-gold text-ink' : step === i + 1 ? 'bg-ink text-ivory' : 'bg-ink/10 text-ink-400')}>{step > i + 1 ? <Check size={14} /> : i + 1}</span>
                  <span className={cn('hidden text-xs font-semibold uppercase tracking-[0.12em] sm:block', step >= i + 1 ? 'text-ink' : 'text-ink-400')}>{s}</span>
                </button>
                {i < 2 && <span className="h-px flex-1 bg-ink/10"><motion.span className="block h-px bg-gold" animate={{ width: step > i + 1 ? '100%' : '0%' }} /></span>}
              </li>
            ))}
          </ol>

          <AnimatePresence mode="wait">
            <motion.div key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.35 }}>
              {step === 1 && (
                <section>
                  <h1 className="h-display text-4xl">Vos informations</h1>
                  <p className="mt-2 text-sm text-ink-500">Nous vous appellerons pour confirmer la livraison.</p>
                  <p className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Connecté{profile ? ` en tant que ${profile.first_name}` : ''} — vos informations ont été pré-remplies et la commande sera ajoutée à votre historique.</p>
                  <div className="mt-8 grid gap-5 sm:grid-cols-2">
                    <Field {...fp('firstName')} label="Prénom *" autoComplete="given-name" placeholder="Aya" />
                    <Field {...fp('lastName')} label="Nom *" autoComplete="family-name" placeholder="Kouamé" />
                    <Field {...fp('phone')} label="Téléphone *" type="tel" autoComplete="tel" placeholder="07 00 00 00 00" />
                    <Field {...fp('email')} label="E-mail (facultatif)" type="email" autoComplete="email" placeholder="vous@exemple.ci" />
                  </div>
                  <button onClick={next} className="btn-dark mt-10 w-full sm:w-auto">Continuer vers la livraison</button>
                </section>
              )}

              {step === 2 && (
                <section>
                  <h1 className="h-display text-4xl">Livraison</h1>
                  <div className="mt-8 flex items-start gap-4 rounded-2xl border border-ink bg-white p-5 shadow-sm" data-testid="shipping-option">
                    <Truck size={20} className="mt-0.5 shrink-0 text-gold" />
                    <span className="flex-1"><span className="block font-medium">{SHIPPING.livraison.label}</span><span className="text-xs text-ink-500">{SHIPPING_NOTE}.</span></span>
                    <span className="shrink-0 text-sm font-semibold text-ink-600">{SHIPPING_TBD}</span>
                  </div>
                  <div className="mt-8 grid gap-5 sm:grid-cols-2">
                    <div>
                      <label className="label" htmlFor="city">Ville *</label>
                      <SearchSelect id="city" value={f.city} options={CITIES} popular={POPULAR_CITIES} allowCustom placeholder="Choisir votre ville" searchPlaceholder="Rechercher une ville (ex. Soubré)"
                        onChange={(c) => { setF((s) => ({ ...s, city: c })); setErrors((e) => ({ ...e, city: '' })) }} />
                      {errors.city && <p className="mt-1 text-xs text-red-700">{errors.city}</p>}
                    </div>
                    {f.city === 'Abidjan' && (
                      <div>
                        <label className="label" htmlFor="commune">Commune *</label>
                        <SearchSelect id="commune" value={f.commune} options={ABIDJAN_COMMUNES} onChange={(c) => set('commune', c)} placeholder="Choisir la commune" searchPlaceholder="Rechercher une commune" noun={{ one: 'commune', many: 'communes' }} />
                        {errors.commune && <p className="mt-1 text-xs text-red-700">{errors.commune}</p>}
                      </div>
                    )}
                    <div className="sm:col-span-2"><Field {...fp('details')} label="Adresse précise *" placeholder="Quartier, rue, repère (ex. près de la pharmacie…)" /></div>
                    <div className="sm:col-span-2"><Field {...fp('note')} label="Instructions pour le livreur (facultatif)" placeholder="Appeler avant d’arriver, portail bleu…" /></div>
                  </div>
                  <div className="mt-10 flex flex-col-reverse gap-3 sm:flex-row">
                    <button onClick={() => setStep(1)} className="btn-outline">Retour</button>
                    <button onClick={next} className="btn-dark">Continuer vers le paiement</button>
                  </div>
                </section>
              )}

              {step === 3 && (
                <section>
                  <h1 className="h-display text-4xl">Paiement</h1>
                  <p role="note" data-testid="online-pay-note" className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                    <Info size={17} className="mt-0.5 shrink-0" />
                    <span><b>{ONLINE_PAY_NOTE}.</b> {methods.length ? 'Payez à la livraison ou par l’un des moyens Mobile Money ci-dessous : le gérant confirme la réception avec vous.' : 'Vous réglez votre commande à la livraison.'}</span>
                  </p>
                  <div className="mt-6 grid gap-3 sm:grid-cols-2">
                    {payments.map((p) => (
                      <label key={p.id} className={cn('flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition', payment.id === p.id ? 'border-ink bg-white shadow-sm' : 'border-ink/10 hover:border-ink/30')}>
                        <input type="radio" name="pay" className="sr-only" checked={payment.id === p.id} onChange={() => set('payment', p.id)} />
                        <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl text-[11px] font-bold" style={{ background: p.color, color: p.text }}>{p.label[0]}</span>
                        <span className="flex-1"><span className="block text-sm font-semibold">{p.label}</span><span className="text-xs text-ink-500">{p.sub}</span></span>
                        <span className={cn('mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-full border-2', payment.id === p.id ? 'border-ink bg-ink' : 'border-ink/25')}>{payment.id === p.id && <Check size={11} className="text-ivory" />}</span>
                      </label>
                    ))}
                  </div>
                  <AnimatePresence mode="wait">
                    <motion.div key={payment.id} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                      <div className="mt-6 rounded-2xl bg-ivory-200/70 p-5">
                        {payment.mm ? (
                          <>
                            <Field {...fp('mmPhone')} label={`Votre numéro ${payment.label}`} type="tel" placeholder={f.phone || '07 00 00 00 00'} />
                            <p className="mt-3 text-xs text-ink-500">Le gérant vous appelle ou vous écrit sur WhatsApp pour confirmer la commande et les frais de livraison, puis vous indique le montant exact à envoyer{payment.number ? <> au <b>{payment.number}</b>{payment.account ? ` (${payment.account})` : ''}</> : ''}. N’envoyez rien avant cette confirmation.</p>
                          </>
                        ) : (
                          <p className="text-sm text-ink-600">Vous réglerez <b>{fcfa(total)}</b> + les frais de livraison (confirmés avec vous par appel ou WhatsApp) au livreur, en espèces. Préparez l’appoint si possible 🙏</p>
                        )}
                      </div>
                    </motion.div>
                  </AnimatePresence>

                  <div className="mt-8 rounded-2xl border border-ink/10 p-5 text-sm">
                    <div className="flex justify-between gap-4"><span className="text-ink-500">Contact</span><span className="text-right">{f.firstName} {f.lastName} · {f.phone}</span><button onClick={() => setStep(1)} className="text-xs font-semibold text-gold-dark">Modifier</button></div>
                    <div className="mt-3 flex justify-between gap-4 border-t border-ink/10 pt-3"><span className="text-ink-500">Livraison</span><span className="text-right">{`${f.details}, ${f.city === 'Abidjan' && f.commune ? f.commune + ', ' : ''}${f.city}`}</span><button onClick={() => setStep(2)} className="text-xs font-semibold text-gold-dark">Modifier</button></div>
                  </div>

                  <div className="mt-10 flex flex-col-reverse gap-3 sm:flex-row">
                    <button onClick={() => setStep(2)} className="btn-outline" disabled={processing}>Retour</button>
                    <button onClick={place} disabled={processing} className="btn-gold flex-1">
                      {processing ? <><Loader2 size={17} className="animate-spin" /> Traitement en cours…</> : <><Lock size={15} /> Confirmer la commande • {fcfa(total)} + livraison</>}
                    </button>
                  </div>
                  {placeErr && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{placeErr}</p>}
                  <div className="mt-6 flex flex-col items-center gap-3 rounded-2xl border border-[#25D366]/30 bg-[#25D366]/5 p-4 text-center sm:flex-row sm:text-left">
                    <span className="shrink-0 text-[#25D366]"><Social.WhatsApp size={26} /></span>
                    <p className="flex-1 text-sm text-ink-500"><b className="text-ink">Vous préférez commander avec un conseiller ?</b> Envoyez votre panier, votre adresse et le total sur notre WhatsApp : nous confirmons la commande avec vous.</p>
                    <a href={waLink(waOrderMessage())} target="_blank" rel="noopener noreferrer" className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[#25D366] px-4 py-2.5 text-xs font-bold uppercase tracking-[0.1em] text-white hover:brightness-95">
                      <Social.WhatsApp size={16} /> Commander sur WhatsApp
                    </a>
                  </div>
                  <p className="mt-4 text-center text-xs text-ink-400">En confirmant, vous acceptez nos <Link to="/conditions" target="_blank" rel="noopener" className="underline hover:text-ink">conditions générales de vente</Link>.</p>
                </section>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        <aside className="hidden lg:block">
          <div className="sticky top-8 rounded-3xl border border-ink/10 bg-white p-7">
            <h2 className="mb-6 font-display text-2xl">Récapitulatif</h2>
            {summary}
          </div>
        </aside>
      </div>
    </main>
  )
}
