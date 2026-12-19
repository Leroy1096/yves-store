import { Banknote, Check, Loader2, Pencil, Plus, Smartphone, Trash2, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { cn } from '../../lib/format'
import { adminDeletePayment, adminListPayments, adminSavePayment, COD_LABEL, NETWORKS, paymentErrorMessage, type NetworkId, type PaymentMethod } from '../../lib/payments'
import { Card, Empty, ErrorBox, Loading, PageHead } from './shared'

type Draft = { id?: string; network: NetworkId; label: string; number: string; account_name: string; active: boolean }
const blank = (network: NetworkId = 'orange'): Draft => ({ network, label: NETWORKS[network].label, number: '', account_name: '', active: true })

function Toggle({ on, onChange, busy, label }: { on: boolean; onChange: (v: boolean) => void; busy?: boolean; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={busy} onClick={() => onChange(!on)}
      className={cn('relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition', on ? 'bg-emerald-500' : 'bg-ink/20', busy && 'opacity-60')}>
      <span className={cn('inline-block h-5 w-5 rounded-full bg-white shadow transition', on ? 'translate-x-6' : 'translate-x-1')} />
    </button>
  )
}

export default function Payments() {
  const [list, setList] = useState<PaymentMethod[] | null>(null)
  const [err, setErr] = useState('')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [formErr, setFormErr] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [flash, setFlash] = useState('')

  const reload = useCallback(async () => {
    try { setList(await adminListPayments()); setErr('') } catch (e) { setErr(paymentErrorMessage(String((e as Error).message))) }
  }, [])
  useEffect(() => { void reload() }, [reload])
  const notify = (t: string) => { setFlash(t); setTimeout(() => setFlash(''), 2500) }

  const save = async (e: React.FormEvent) => {
    e.preventDefault(); if (!draft) return
    if (draft.label.trim().length < 2) return setFormErr('Donnez un nom au moyen de paiement.')
    setBusy('form'); setFormErr('')
    try {
      await adminSavePayment({ ...draft, id: draft.id ?? null })
      notify(draft.id ? 'Moyen de paiement modifié.' : draft.active ? `${draft.label} ajouté et activé : il est maintenant proposé aux clients.` : `${draft.label} ajouté (désactivé).`)
      setDraft(null); await reload()
    } catch (e2) { setFormErr(paymentErrorMessage(String((e2 as Error).message))) }
    setBusy(null)
  }
  const toggle = async (m: PaymentMethod, active: boolean) => {
    setBusy(m.id)
    try { await adminSavePayment({ ...m, active }); notify(active ? `${m.label} activé : visible par les clients.` : `${m.label} désactivé : masqué pour les clients.`); await reload() } catch (e) { setErr(paymentErrorMessage(String((e as Error).message))) }
    setBusy(null)
  }
  const remove = async (m: PaymentMethod) => {
    if (!window.confirm(`Supprimer « ${m.label} » ?`)) return
    setBusy(m.id)
    try { await adminDeletePayment(m.id); notify(`${m.label} supprimé.`); await reload() } catch (e) { setErr(paymentErrorMessage(String((e as Error).message))) }
    setBusy(null)
  }
  const activeCount = list?.filter((m) => m.active).length ?? 0

  return (
    <>
      <PageHead title="Moyens de paiement" sub="Ajoutez un par un les réseaux Mobile Money dont vous disposez, puis activez-les. Un moyen désactivé n’est jamais montré aux clients."
        actions={!draft && <button onClick={() => { setDraft(blank()); setFormErr('') }} className="btn-dark !py-2.5"><Plus size={16} /> Ajouter un moyen</button>} />

      {flash && <p role="status" className="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">{flash}</p>}
      {err && <div className="mb-4"><ErrorBox msg={err} /></div>}

      <Card className="mb-4 flex items-center gap-4 p-4 sm:p-5">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gold/15 text-gold-dark"><Banknote size={20} /></span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{COD_LABEL}</p>
          <p className="text-xs text-ink-500">Toujours proposé aux clients (espèces à la réception). Ne peut pas être désactivé.</p>
        </div>
        <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-700">Toujours actif</span>
      </Card>

      {draft && (
        <Card className="mb-4 p-4 sm:p-6">
          <form onSubmit={save} className="space-y-5" aria-label="Moyen de paiement">
            <div className="flex items-center justify-between"><h2 className="font-display text-2xl">{draft.id ? 'Modifier le moyen' : 'Nouveau moyen de paiement'}</h2>
              <button type="button" onClick={() => setDraft(null)} className="rounded-full p-2 hover:bg-ink/5" aria-label="Fermer"><X size={18} /></button></div>
            <div>
              <p className="label">Réseau</p>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(NETWORKS) as NetworkId[]).map((n) => (
                  <button key={n} type="button" data-network={n}
                    onClick={() => setDraft((d) => d && ({ ...d, network: n, label: !d.label || Object.values(NETWORKS).some((x) => x.label === d.label) ? NETWORKS[n].label : d.label }))}
                    className={cn('flex items-center gap-2 rounded-full border px-3.5 py-2 text-sm font-semibold transition', draft.network === n ? 'border-ink bg-ink text-ivory' : 'border-ink/15 bg-white hover:border-ink/40')}>
                    <span className="h-3 w-3 rounded-full" style={{ background: NETWORKS[n].color }} />{NETWORKS[n].short}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div><label className="label" htmlFor="pm-label">Nom affiché aux clients *</label><input id="pm-label" className="input" maxLength={40} value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} /></div>
              <div><label className="label" htmlFor="pm-number">Numéro de réception (facultatif)</label><input id="pm-number" className="input" type="tel" maxLength={30} placeholder="07 00 00 00 00" value={draft.number} onChange={(e) => setDraft({ ...draft, number: e.target.value })} /></div>
              <div><label className="label" htmlFor="pm-name">Nom du compte (facultatif)</label><input id="pm-name" className="input" maxLength={60} placeholder="Kosmos" value={draft.account_name} onChange={(e) => setDraft({ ...draft, account_name: e.target.value })} /></div>
            </div>
            <label className="flex items-center gap-3 text-sm"><Toggle on={draft.active} onChange={(v) => setDraft({ ...draft, active: v })} label="Activer" /> {draft.active ? 'Activé : proposé aux clients dès l’enregistrement' : 'Désactivé : enregistré mais masqué pour les clients'}</label>
            {formErr && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{formErr}</p>}
            <div className="flex gap-2">
              <button type="submit" disabled={busy === 'form'} className="btn-gold">{busy === 'form' ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} Enregistrer</button>
              <button type="button" onClick={() => setDraft(null)} className="btn-outline">Annuler</button>
            </div>
          </form>
        </Card>
      )}

      {list === null && !err ? <Loading /> : list && list.length === 0 ? (
        <Empty>
          <Smartphone className="mx-auto mb-3 text-gold" size={28} />
          <b className="text-ink">Aucun moyen Mobile Money pour l’instant.</b><br />
          Les clients voient seulement « {COD_LABEL} » et la mention « Paiement en ligne non disponible pour le moment ».<br />
          Cliquez sur « Ajouter un moyen » pour proposer Orange Money, MTN, Wave ou Moov.
        </Empty>
      ) : (
        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-400">{activeCount} activé{activeCount > 1 ? 's' : ''} sur {list?.length ?? 0}</p>
          {list?.map((m) => {
            const net = NETWORKS[m.network] ?? NETWORKS.autre
            return (
              <Card key={m.id} className="flex flex-wrap items-center gap-4 p-4 sm:p-5">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-sm font-bold" style={{ background: net.color, color: net.text }}>{net.short[0]}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{m.label}</p>
                  <p className="text-xs text-ink-500">{[net.short, m.number, m.account_name].filter(Boolean).join(' · ')}</p>
                </div>
                <span className={cn('rounded-full px-2.5 py-1 text-[11px] font-bold', m.active ? 'bg-emerald-100 text-emerald-700' : 'bg-ink/10 text-ink-500')}>{m.active ? 'Activé' : 'Désactivé'}</span>
                <Toggle on={m.active} busy={busy === m.id} onChange={(v) => toggle(m, v)} label={`${m.active ? 'Désactiver' : 'Activer'} ${m.label}`} />
                <button onClick={() => { setDraft({ id: m.id, network: m.network, label: m.label, number: m.number ?? '', account_name: m.account_name ?? '', active: m.active }); setFormErr(''); window.scrollTo({ top: 0, behavior: 'smooth' }) }} className="rounded-full p-2 text-ink-500 hover:bg-ink/5" aria-label={`Modifier ${m.label}`}><Pencil size={16} /></button>
                <button onClick={() => remove(m)} disabled={busy === m.id} className="rounded-full p-2 text-red-600 hover:bg-red-50" aria-label={`Supprimer ${m.label}`}><Trash2 size={16} /></button>
              </Card>
            )
          })}
        </div>
      )}
    </>
  )
}
