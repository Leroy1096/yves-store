import { Loader2, LogOut, ShieldCheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { verifyMfaCode } from '../lib/mfa'
import { useAuth } from '../store/auth'
import { FormAlert } from './AuthFields'

/** Écran « code de vérification » : affiché après le mot de passe quand la double authentification est activée */
export default function MfaGate() {
  const { user, mfaPending, loadProfile, signOut } = useAuth()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => { if (mfaPending) setTimeout(() => input.current?.focus(), 50) }, [mfaPending])
  if (!user || !mfaPending) return null

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null); setBusy(true)
    const r = await verifyMfaCode(code)
    if (!r.ok) { setBusy(false); setErr(r.error ?? 'Code incorrect.'); setCode(''); return }
    await loadProfile()
    setBusy(false); setCode('')
  }

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="mfa-title" className="fixed inset-0 z-[300] grid place-items-center bg-ink/80 p-4 backdrop-blur-sm">
      <form onSubmit={submit} className="w-full max-w-sm rounded-3xl bg-white p-6 text-ink shadow-2xl">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-gold/15 text-gold-dark"><ShieldCheck size={28} /></span>
        <h2 id="mfa-title" className="mt-3 text-center font-display text-2xl font-semibold">Code de vérification</h2>
        <p className="mt-1 text-center text-sm text-ink/60">Ouvrez votre application d’authentification (Google Authenticator…) et saisissez le code à 6 chiffres pour Kosmos.</p>
        <div className="mt-4 space-y-3">
          {err && <FormAlert>{err}</FormAlert>}
          <input ref={input} id="mfa-code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code}
            onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ''))} placeholder="123 456"
            className="w-full rounded-2xl border border-ink/15 bg-ivory px-4 py-3 text-center font-mono text-2xl tracking-[0.4em] outline-none focus:border-gold" />
          <button disabled={busy} className="btn-dark w-full">{busy ? <Loader2 size={16} className="animate-spin" /> : 'Valider'}</button>
          <button type="button" onClick={() => void signOut()} className="flex w-full items-center justify-center gap-2 py-2 text-sm text-ink/60 hover:text-ink"><LogOut size={14} /> Se déconnecter</button>
        </div>
      </form>
    </div>
  )
}
