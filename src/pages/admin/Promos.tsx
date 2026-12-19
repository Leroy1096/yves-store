import { Check, Copy, Loader2, Lock, Pencil, Plus, Send, TicketPercent, Trash2, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { cn, fcfa } from '../../lib/format'
import { SITE_URL } from '../../lib/news'
import { adminDeletePromo, adminListPromos, adminSavePromo, adminSetPromoActive, promoAdminError, promoValueLabel, type PromoCode, type PromoDraft } from '../../lib/promos'
import { Card, Empty, ErrorBox, Loading, PageHead } from './shared'

type Draft = { code: string; kind: 'percent' | 'fixed'; value: string; min: string; cap: string; maxUses: string; first: boolean; once: boolean; start: string; end: string; active: boolean; note: string; isNew: boolean }
const blank = (): Draft => ({ code: '', kind: 'percent', value: '10', min: '', cap: '', maxUses: '', first: false, once: true, start: '', end: '', active: true, note: '', isNew: true })

/** « 2026-12-24 » ↔ ISO : début = 00:00, fin = 23:59 (heure locale) */
const dayToIso = (d: string, end = false) => (d ? new Date(`${d}T${end ? '23:59:59' : '00:00:00'}`).toISOString() : null)
const isoToDay = (s: string | null) => {
  if (!s) return ''
  const d = new Date(s); const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
const frDate = (s: string) => new Date(s).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })
const num = (s: string) => { const n = Number(String(s).replace(/\s/g, '')); return Number.isFinite(n) && n > 0 ? Math.round(n) : null }

function Toggle({ on, onChange, busy, label }: { on: boolean; onChange: (v: boolean) => void; busy?: boolean; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={busy} onClick={() => onChange(!on)}
      className={cn('relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition', on ? 'bg-emerald-500' : 'bg-ink/20', busy && 'opacity-60')}>
      <span className={cn('inline-block h-5 w-5 rounded-full bg-white shadow transition', on ? 'translate-x-6' : 'translate-x-1')} />
    </button>
  )
}

/** Résumé lisible des conditions d’un code */
function conditions(p: PromoCode) {
  const c: string[] = []
  if (p.min_subtotal > 0) c.push(`dès ${fcfa(p.min_subtotal)} d’achat`)
  if (p.kind === 'percent' && p.max_discount) c.push(`réduction plafonnée à ${fcfa(p.max_discount)}`)
  if (p.first_order_only) c.push('1ʳᵉ commande uniquement')
  if (p.once_per_customer) c.push('1 fois par client')
  if (p.max_uses) c.push(`${p.max_uses} utilisations max.`)
  if (p.starts_at) c.push(`à partir du ${frDate(p.starts_at)}`)
  if (p.ends_at) c.push(`jusqu’au ${frDate(p.ends_at)}`)
  return c
}
function status(p: PromoCode): { label: string; cls: string } {
  const now = Date.now()
  if (!p.active) return { label: 'Désactivé', cls: 'bg-ink/10 text-ink-500' }
  if (p.ends_at && now > Date.parse(p.ends_at)) return { label: 'Expiré', cls: 'bg-red-100 text-red-700' }
  if (p.starts_at && now < Date.parse(p.starts_at)) return { label: 'Programmé', cls: 'bg-sky-100 text-sky-800' }
  if (p.max_uses && p.uses >= p.max_uses) return { label: 'Épuisé', cls: 'bg-amber-100 text-amber-800' }
  return { label: 'Actif', cls: 'bg-emerald-100 text-emerald-700' }
}
/** Message prêt à envoyer au client (WhatsApp) */
function shareText(p: PromoCode) {
  const c = conditions(p).filter((x) => x !== '1 fois par client')
  return `🎁 Bonjour ! Kosmos vous offre ${promoValueLabel(p).replace('-', '')} de réduction avec le code *${p.code}*${c.length ? ` (${c.join(', ')})` : ''}.\n\nSaisissez-le au moment de commander sur ${SITE_URL}\n\nKosmos ❤️`
}

export default function Promos() {
  const [list, setList] = useState<PromoCode[] | null>(null)
  const [err, setErr] = useState('')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [formErr, setFormErr] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [flash, setFlash] = useState('')
  const [copied, setCopied] = useState('')

  const reload = useCallback(async () => {
    try { setList(await adminListPromos()); setErr('') } catch (e) { setErr(promoAdminError(String((e as Error).message))) }
  }, [])
  useEffect(() => { void reload() }, [reload])
  const notify = (t: string) => { setFlash(t); setTimeout(() => setFlash(''), 3000) }

  const save = async (e: React.FormEvent) => {
    e.preventDefault(); if (!draft) return
    const code = draft.code.trim().toUpperCase()
    const value = num(draft.value)
    if (!/^[A-Z0-9]{4,20}$/.test(code)) return setFormErr(promoAdminError('INVALID_CODE'))
    if (!value || (draft.kind === 'percent' && value > 90)) return setFormErr(promoAdminError('INVALID_VALUE'))
    if (draft.start && draft.end && draft.end < draft.start) return setFormErr(promoAdminError('INVALID_DATES'))
    const d: PromoDraft = {
      code, kind: draft.kind, value, min_subtotal: num(draft.min) ?? 0, max_discount: draft.kind === 'percent' ? num(draft.cap) : null,
      first_order_only: draft.first, once_per_customer: draft.once, max_uses: num(draft.maxUses),
      starts_at: dayToIso(draft.start), ends_at: dayToIso(draft.end, true), active: draft.active, note: draft.note,
    }
    setBusy('form'); setFormErr('')
    try {
      await adminSavePromo(d, draft.isNew)
      notify(draft.isNew ? (draft.active ? `Code ${code} créé et activé. Envoyez-le aux clients de votre choix.` : `Code ${code} créé (désactivé).`) : `Code ${code} modifié.`)
      setDraft(null); await reload()
    } catch (e2) { setFormErr(promoAdminError(String((e2 as Error).message))) }
    setBusy(null)
  }
  const toggle = async (p: PromoCode, active: boolean) => {
    setBusy(p.code)
    try { await adminSetPromoActive(p.code, active); notify(active ? `${p.code} activé : utilisable par les clients qui ont le code.` : `${p.code} désactivé : plus personne ne peut l’utiliser.`); await reload() } catch (e) { setErr(promoAdminError(String((e as Error).message))) }
    setBusy(null)
  }
  const remove = async (p: PromoCode) => {
    if (!window.confirm(`Supprimer le code « ${p.code} » ? Les commandes passées gardent leur réduction.`)) return
    setBusy(p.code)
    try { await adminDeletePromo(p.code); notify(`${p.code} supprimé.`); await reload() } catch (e) { setErr(promoAdminError(String((e as Error).message))) }
    setBusy(null)
  }
  const edit = (p: PromoCode) => {
    setDraft({ code: p.code, kind: p.kind, value: String(p.value), min: p.min_subtotal ? String(p.min_subtotal) : '', cap: p.max_discount ? String(p.max_discount) : '',
      maxUses: p.max_uses ? String(p.max_uses) : '', first: p.first_order_only, once: p.once_per_customer, start: isoToDay(p.starts_at), end: isoToDay(p.ends_at),
      active: p.active, note: p.note ?? '', isNew: false })
    setFormErr(''); window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const copy = (p: PromoCode) => { navigator.clipboard?.writeText(shareText(p)).catch(() => {}); setCopied(p.code); setTimeout(() => setCopied(''), 1800) }
  const activeCount = list?.filter((p) => status(p).label === 'Actif').length ?? 0

  return (
    <>
      <PageHead title="Codes promo" sub="Créez vos codes de réduction et bons d’achat quand vous décidez de faire une promotion. Ils ne sont affichés nulle part sur le site : seuls les clients à qui vous envoyez le code peuvent l’utiliser."
        actions={!draft && <button onClick={() => { setDraft(blank()); setFormErr('') }} className="btn-dark !py-2.5"><Plus size={16} /> Créer un code</button>} />

      {flash && <p role="status" className="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">{flash}</p>}
      {err && <div className="mb-4"><ErrorBox msg={err} /></div>}

      <Card className="mb-4 flex items-start gap-3 p-4 text-sm text-ink-600">
        <Lock size={18} className="mt-0.5 shrink-0 text-gold-dark" />
        <p>Le serveur vérifie chaque code au moment de la commande (dates, montant minimum, 1 fois par client…). Un code désactivé, expiré ou épuisé est refusé automatiquement. Après 10 codes erronés, un client est bloqué 10 minutes (protection contre ceux qui essaient de deviner).</p>
      </Card>

      {draft && (
        <Card className="mb-4 p-4 sm:p-6">
          <form onSubmit={save} className="space-y-5" aria-label="Code promo">
            <div className="flex items-center justify-between"><h2 className="font-display text-2xl">{draft.isNew ? 'Nouveau code promo' : `Modifier ${draft.code}`}</h2>
              <button type="button" onClick={() => setDraft(null)} className="rounded-full p-2 hover:bg-ink/5" aria-label="Fermer"><X size={18} /></button></div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="label" htmlFor="pc-code">Code *</label>
                <input id="pc-code" className="input uppercase" maxLength={20} placeholder="NOEL2026" disabled={!draft.isNew} value={draft.code}
                  onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })} />
                <p className="mt-1 text-[11px] text-ink-400">4 à 20 lettres ou chiffres, sans espace</p>
              </div>
              <div>
                <p className="label">Type de réduction *</p>
                <div className="flex gap-2">
                  {([['percent', 'Pourcentage %'], ['fixed', 'Montant FCFA']] as const).map(([k, l]) => (
                    <button key={k} type="button" data-kind={k} onClick={() => setDraft({ ...draft, kind: k, value: k === 'percent' ? '10' : '2000' })}
                      className={cn('flex-1 rounded-xl border px-3 py-2.5 text-sm font-semibold transition', draft.kind === k ? 'border-ink bg-ink text-ivory' : 'border-ink/15 bg-white hover:border-ink/40')}>{l}</button>
                  ))}
                </div>
              </div>
              <div>
                <label className="label" htmlFor="pc-value">{draft.kind === 'percent' ? 'Réduction (%) *' : 'Réduction (FCFA) *'}</label>
                <input id="pc-value" className="input" inputMode="numeric" value={draft.value} onChange={(e) => setDraft({ ...draft, value: e.target.value.replace(/[^\d]/g, '') })} />
                <p className="mt-1 text-[11px] text-ink-400">{draft.kind === 'percent' ? 'Entre 1 et 90 %' : 'Ex. 2000 = bon de 2 000 FCFA'}</p>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div><label className="label" htmlFor="pc-min">Achat minimum (FCFA)</label><input id="pc-min" className="input" inputMode="numeric" placeholder="Aucun" value={draft.min} onChange={(e) => setDraft({ ...draft, min: e.target.value.replace(/[^\d]/g, '') })} /></div>
              {draft.kind === 'percent' && <div><label className="label" htmlFor="pc-cap">Réduction maximum (FCFA)</label><input id="pc-cap" className="input" inputMode="numeric" placeholder="Pas de plafond" value={draft.cap} onChange={(e) => setDraft({ ...draft, cap: e.target.value.replace(/[^\d]/g, '') })} /></div>}
              <div><label className="label" htmlFor="pc-uses">Nombre d’utilisations max.</label><input id="pc-uses" className="input" inputMode="numeric" placeholder="Illimité" value={draft.maxUses} onChange={(e) => setDraft({ ...draft, maxUses: e.target.value.replace(/[^\d]/g, '') })} /></div>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div><label className="label" htmlFor="pc-start">Valable à partir du</label><input id="pc-start" type="date" className="input" value={draft.start} onChange={(e) => setDraft({ ...draft, start: e.target.value })} /></div>
              <div><label className="label" htmlFor="pc-end">Jusqu’au (inclus)</label><input id="pc-end" type="date" className="input" value={draft.end} onChange={(e) => setDraft({ ...draft, end: e.target.value })} /></div>
              <div><label className="label" htmlFor="pc-note">Note pour vous (facultatif)</label><input id="pc-note" className="input" maxLength={200} placeholder="Ex. clients fidèles, Tabaski…" value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} /></div>
            </div>
            <div className="space-y-3">
              <label className="flex items-center gap-3 text-sm"><Toggle on={draft.once} onChange={(v) => setDraft({ ...draft, once: v })} label="Une fois par client" /> Une seule utilisation par client</label>
              <label className="flex items-center gap-3 text-sm"><Toggle on={draft.first} onChange={(v) => setDraft({ ...draft, first: v })} label="Première commande uniquement" /> Réservé à la première commande du client</label>
              <label className="flex items-center gap-3 text-sm"><Toggle on={draft.active} onChange={(v) => setDraft({ ...draft, active: v })} label="Activer" /> {draft.active ? 'Activé : utilisable dès l’enregistrement' : 'Désactivé : enregistré mais refusé pour l’instant'}</label>
            </div>
            {formErr && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700" data-testid="promo-form-err">{formErr}</p>}
            <div className="flex gap-2">
              <button type="submit" disabled={busy === 'form'} className="btn-gold">{busy === 'form' ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} Enregistrer</button>
              <button type="button" onClick={() => setDraft(null)} className="btn-outline">Annuler</button>
            </div>
          </form>
        </Card>
      )}

      {list === null && !err ? <Loading /> : list && list.length === 0 ? (
        <Empty>
          <TicketPercent className="mx-auto mb-3 text-gold" size={28} />
          <b className="text-ink">Aucun code promo pour l’instant.</b><br />
          Aucune réduction n’est proposée sur le site. Le jour où vous voulez faire une promotion, cliquez sur « Créer un code »,<br />
          puis envoyez-le à vos clients (WhatsApp, réseaux sociaux…). Vous pouvez le désactiver à tout moment.
        </Empty>
      ) : (
        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-400">{activeCount} actif{activeCount > 1 ? 's' : ''} sur {list?.length ?? 0}</p>
          {list?.map((p) => {
            const st = status(p)
            return (
              <Card key={p.code} className="p-4 sm:p-5">
                <div className="flex flex-wrap items-center gap-4" data-testid={`promo-${p.code}`}>
                  <span className="grid h-12 min-w-[64px] shrink-0 place-items-center rounded-xl bg-gold/15 px-2 text-sm font-black text-gold-dark">{promoValueLabel(p)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-base font-bold tracking-wider">{p.code}</p>
                    <p className="text-xs text-ink-500">{conditions(p).join(' · ') || 'Sans condition'}</p>
                    {p.note && <p className="mt-0.5 text-xs italic text-ink-400">{p.note}</p>}
                  </div>
                  <span className={cn('rounded-full px-2.5 py-1 text-[11px] font-bold', st.cls)}>{st.label}</span>
                  <Toggle on={p.active} busy={busy === p.code} onChange={(v) => toggle(p, v)} label={`${p.active ? 'Désactiver' : 'Activer'} ${p.code}`} />
                  <button onClick={() => edit(p)} className="rounded-full p-2 text-ink-500 hover:bg-ink/5" aria-label={`Modifier ${p.code}`}><Pencil size={16} /></button>
                  <button onClick={() => remove(p)} disabled={busy === p.code} className="rounded-full p-2 text-red-600 hover:bg-red-50" aria-label={`Supprimer ${p.code}`}><Trash2 size={16} /></button>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-ink/5 pt-3 text-xs">
                  <span className="text-ink-500">Utilisé <b className="text-ink">{p.uses}</b> fois{p.max_uses ? ` / ${p.max_uses}` : ''} · réductions accordées <b className="text-ink">{fcfa(p.total_discount)}</b></span>
                  <span className="flex-1" />
                  <button onClick={() => copy(p)} className="flex items-center gap-1.5 rounded-full border border-ink/15 px-3 py-1.5 font-semibold hover:bg-ink/5">{copied === p.code ? <><Check size={13} /> Copié</> : <><Copy size={13} /> Copier le message</>}</button>
                  <a href={`https://wa.me/?text=${encodeURIComponent(shareText(p))}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 rounded-full bg-[#25D366] px-3 py-1.5 font-semibold text-white hover:bg-[#1ebe5a]"><Send size={13} /> Envoyer par WhatsApp</a>
                </div>
              </Card>
            )
          })}
        </div>
      )}
    </>
  )
}
