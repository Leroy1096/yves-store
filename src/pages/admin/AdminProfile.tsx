import { Check, ExternalLink, KeyRound, Loader2, LogOut, Mail, ShieldCheck, User } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { FormAlert, MatchHint, PasswordField, PasswordMeter, TextField } from '../../components/AuthFields'
import { PhoneInput } from '../../components/ProfileFields'
import { formatPhone, initials, normalizePhone, passwordRules } from '../../lib/auth-utils'
import { supabase } from '../../lib/supabase'
import { disableMfa, finishEnroll, startEnroll, verifiedTotp } from '../../lib/mfa'
import { useAuth } from '../../store/auth'
import { Card, PageHead } from './shared'

/** Double authentification : protège l'espace gérant même si le mot de passe est volé */
function TwoFactorCard() {
  const [on, setOn] = useState<boolean | null>(null)
  const [enroll, setEnroll] = useState<{ id: string; qr: string; secret: string } | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null)
  const refresh = async () => { try { setOn(!!(await verifiedTotp())) } catch { setOn(false) } }
  useEffect(() => { void refresh() }, [])

  const begin = async () => {
    setMsg(null); setBusy(true); const r = await startEnroll(); setBusy(false)
    if (r.ok) setEnroll({ id: r.id, qr: r.qr, secret: r.secret }); else setMsg({ ok: false, t: r.error })
  }
  const confirm = async (e: React.FormEvent) => {
    e.preventDefault(); if (!enroll) return
    setMsg(null); setBusy(true); const r = await finishEnroll(enroll.id, code); setBusy(false)
    if (!r.ok) return setMsg({ ok: false, t: r.error ?? 'Code incorrect.' })
    setEnroll(null); setCode(''); setOn(true)
    setMsg({ ok: true, t: 'Double authentification activée. À chaque connexion, le code de l’application vous sera demandé.' })
  }
  const off = async () => {
    if (!window.confirm('Désactiver la double authentification ? Votre espace gérant sera moins protégé.')) return
    setMsg(null); setBusy(true); const r = await disableMfa(); setBusy(false)
    if (r.ok) { setOn(false); setMsg({ ok: true, t: 'Double authentification désactivée.' }) } else setMsg({ ok: false, t: r.error ?? 'Erreur.' })
  }

  return (
    <Card className="mt-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <span className={`grid h-10 w-10 place-items-center rounded-full ${on ? 'bg-emerald-100 text-emerald-700' : 'bg-gold/15 text-gold-dark'}`}><KeyRound size={18} /></span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Double authentification (2FA)</p>
          <p className="text-sm text-ink/60">{on === null ? 'Vérification…' : on ? 'Activée : un code de votre téléphone est demandé à chaque connexion.' : 'Recommandé : même avec votre mot de passe, personne ne pourra entrer sans votre téléphone.'}</p>
        </div>
        {on === false && !enroll && <button onClick={begin} disabled={busy} className="btn-dark">{busy ? <Loader2 size={16} className="animate-spin" /> : 'Activer'}</button>}
        {on && <button onClick={off} disabled={busy} className="btn-outline !border-red-200 !text-red-600 hover:!bg-red-600 hover:!text-white">Désactiver</button>}
      </div>
      {msg && <div className="mt-4"><FormAlert tone={msg.ok ? 'success' : 'error'}>{msg.t}</FormAlert></div>}
      {enroll && (
        <form onSubmit={confirm} className="mt-4 grid gap-4 sm:grid-cols-[180px_1fr]">
          <img src={enroll.qr} alt="QR code à scanner avec votre application d’authentification" className="h-44 w-44 rounded-2xl border border-ink/10 bg-white p-2" />
          <div className="space-y-3 text-sm">
            <p><b>1.</b> Installez <b>Google Authenticator</b> (ou Authy) sur votre téléphone.</p>
            <p><b>2.</b> Touchez « + » puis « Scanner un code QR » et scannez le code ci-contre.<br /><span className="text-ink/60">Ou saisissez la clé : </span><code className="break-all rounded bg-ivory px-1.5 py-0.5 text-xs">{enroll.secret}</code></p>
            <p><b>3.</b> Saisissez le code à 6 chiffres affiché pour « Kosmos » :</p>
            <div className="flex gap-2">
              <input id="ap-2fa" inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ''))} placeholder="123 456" className="w-40 rounded-2xl border border-ink/15 bg-ivory px-3 py-2.5 text-center font-mono text-lg tracking-[0.3em] outline-none focus:border-gold" />
              <button disabled={busy} className="btn-dark">{busy ? <Loader2 size={16} className="animate-spin" /> : 'Confirmer'}</button>
              <button type="button" onClick={() => { setEnroll(null); setCode('') }} className="btn-outline">Annuler</button>
            </div>
            <p className="text-xs text-ink/50">Gardez votre téléphone : sans lui, il faudra désactiver la 2FA depuis le tableau de bord Supabase.</p>
          </div>
        </form>
      )}
    </Card>
  )
}

const EVENTS: Record<string, string> = {
  rate_limit_reset_global: 'Beaucoup de demandes « mot de passe oublié » (toute la boutique)',
  rate_limit_reset: 'Trop de demandes de code mot de passe pour un compte',
  rate_limit_email_reset: 'Beaucoup de demandes de lien par e-mail',
  rate_limit_whatsapp: 'Trop de demandes WhatsApp pour une commande',
  rate_limit_whatsapp_global: 'Beaucoup de demandes WhatsApp anonymes (toute la boutique)',
  rate_limit_news: 'Beaucoup d’abonnements aux nouveautés',
  reset_code_locked: 'Code mot de passe bloqué après 5 essais',
  admin_granted: 'Droits de gérant donnés',
  admin_revoked: 'Droits de gérant retirés',
  client_blocked: 'Client bloqué',
  client_unblocked: 'Client débloqué',
  client_deleted: 'Client supprimé',
}
/** Journal de sécurité : activités suspectes et actions sensibles (90 derniers jours) */
function SecurityLog() {
  const [rows, setRows] = useState<{ id: number; created_at: string; event: string; detail: string | null }[] | null>(null)
  useEffect(() => {
    void (async () => {
      try {
        const { data, error } = await supabase.from('security_log').select('id,created_at,event,detail').order('created_at', { ascending: false }).limit(30)
        setRows(error ? [] : (data ?? []))
      } catch { setRows([]) }
    })()
  }, [])
  return (
    <Card className="mt-5 p-5 sm:p-6">
      <p className="flex items-center gap-2 font-semibold"><ShieldCheck size={16} className="text-gold-dark" /> Journal de sécurité</p>
      <p className="text-sm text-ink/60">Activités suspectes (robots, essais répétés) et actions sensibles. Conservé 90 jours.</p>
      {rows === null ? <Loader2 size={18} className="mt-4 animate-spin text-gold" /> : rows.length === 0 ? (
        <p className="mt-4 rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Rien à signaler ✅</p>
      ) : (
        <ul className="mt-4 divide-y divide-ink/5 text-sm">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap gap-x-3 py-2">
              <span className="w-36 shrink-0 text-ink/50">{new Date(r.created_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</span>
              <span className="min-w-0 flex-1"><b>{EVENTS[r.event] ?? r.event}</b>{r.detail ? <span className="text-ink/60"> — {r.detail}</span> : null}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

export default function AdminProfile() {
  const { user, profile, updateProfile, changePassword, signOut } = useAuth()
  const nav = useNavigate()
  const [first, setFirst] = useState('')
  const [last, setLast] = useState('')
  const [wa, setWa] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [cur, setCur] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; t: string } | null>(null)
  const [pwBusy, setPwBusy] = useState(false)

  useEffect(() => {
    if (!profile) return
    setFirst(profile.first_name ?? ''); setLast(profile.last_name ?? '')
    setWa((profile.contact_phone ?? '').replace('+225', ''))
  }, [profile])

  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg(null)
    if (!first.trim()) return setMsg({ ok: false, t: 'Le prénom est obligatoire.' })
    const phone = wa.trim() ? normalizePhone(wa) : null
    if (wa.trim() && !phone) return setMsg({ ok: false, t: 'Numéro WhatsApp invalide (10 chiffres, ex. 07 08 09 10 11).' })
    setSaving(true)
    const r = await updateProfile({ first_name: first.trim(), last_name: last.trim(), contact_phone: phone })
    setSaving(false)
    setMsg(r.ok ? { ok: true, t: 'Profil enregistré.' } : { ok: false, t: r.error })
  }
  const savePw = async (e: React.FormEvent) => {
    e.preventDefault(); setPwMsg(null)
    if (!cur) return setPwMsg({ ok: false, t: 'Saisissez votre mot de passe actuel.' })
    if (!passwordRules.every((r) => r.test(pw))) return setPwMsg({ ok: false, t: '8 caractères minimum, avec une lettre et un chiffre.' })
    if (pw !== pw2) return setPwMsg({ ok: false, t: 'Les deux mots de passe ne correspondent pas.' })
    setPwBusy(true); const r = await changePassword(cur, pw); setPwBusy(false)
    if (r.ok) { setCur(''); setPw(''); setPw2(''); setPwMsg({ ok: true, t: 'Mot de passe modifié.' }) } else setPwMsg({ ok: false, t: r.error })
  }

  return (
    <>
      <PageHead title="Mon profil gérant" sub="Vos informations de gérant, distinctes de l’espace client." />
      <Card className="mb-5 flex flex-wrap items-center gap-4 !bg-ink p-5 text-ivory">
        <span className="grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-gold-light to-gold-dark font-display text-2xl font-semibold text-ink">{initials(profile?.first_name, profile?.last_name)}</span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-2xl font-semibold">{[profile?.first_name, profile?.last_name].filter(Boolean).join(' ') || 'Gérant'}</p>
          <p className="flex items-center gap-2 text-sm text-ivory/60"><ShieldCheck size={14} className="text-gold-light" /> Gérant Kosmos · {user?.email}</p>
          {profile?.contact_phone && <p className="text-sm text-ivory/60">WhatsApp : {formatPhone(profile.contact_phone)}</p>}
        </div>
      </Card>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5 sm:p-6">
          <p className="font-semibold">Informations</p>
          <form onSubmit={save} className="mt-4 space-y-4">
            {msg && <FormAlert tone={msg.ok ? 'success' : 'error'}>{msg.t}</FormAlert>}
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField id="ap-first" label="Prénom" value={first} onChange={(e) => setFirst(e.target.value)} icon={<User size={16} />} />
              <TextField id="ap-last" label="Nom" value={last} onChange={(e) => setLast(e.target.value)} />
            </div>
            <TextField id="ap-email" label="E-mail de connexion" value={user?.email ?? ''} disabled icon={<Mail size={16} />} />
            <PhoneInput id="ap-wa" label="Mon numéro WhatsApp" value={wa} onChange={setWa} hint="Pour recevoir un code si vous oubliez votre mot de passe." />
            <button disabled={saving} className="btn-dark w-full">{saving ? <Loader2 size={16} className="animate-spin" /> : <><Check size={16} /> Enregistrer</>}</button>
          </form>
        </Card>
        <Card className="p-5 sm:p-6">
          <p className="font-semibold">Changer mon mot de passe</p>
          <form onSubmit={savePw} className="mt-4 space-y-4">
            {pwMsg && <FormAlert tone={pwMsg.ok ? 'success' : 'error'}>{pwMsg.t}</FormAlert>}
            <PasswordField id="ap-cur" label="Mot de passe actuel" value={cur} onChange={setCur} autoComplete="current-password" />
            <div><PasswordField id="ap-pw" label="Nouveau mot de passe" value={pw} onChange={setPw} autoComplete="new-password" /><PasswordMeter password={pw} /></div>
            <div><PasswordField id="ap-pw2" label="Répéter le mot de passe" value={pw2} onChange={setPw2} autoComplete="new-password" /><MatchHint a={pw} b={pw2} /></div>
            <button disabled={pwBusy} className="btn-dark w-full">{pwBusy ? <Loader2 size={16} className="animate-spin" /> : 'Modifier le mot de passe'}</button>
          </form>
        </Card>
      </div>
      <TwoFactorCard />
      <SecurityLog />
      <div className="mt-5 flex flex-wrap gap-3">
        <Link to="/" className="btn-outline"><ExternalLink size={16} /> Voir la boutique</Link>
        <button onClick={async () => { await signOut(); nav('/') }} className="btn-outline !border-red-200 !text-red-600 hover:!bg-red-600 hover:!text-white"><LogOut size={16} /> Se déconnecter</button>
      </div>
    </>
  )
}
