import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Capacitor } from '@capacitor/core'
import { App as NativeApp } from '@capacitor/app'
import { closeTopOverlay } from '../lib/backButton'
import { useUI } from '../store'

/**
 * Bouton « retour » du téléphone (appli Android) — retour PAS À PAS :
 *  1. ferme la fenêtre ouverte (panier, filtres, photo, menu…)
 *  2. sinon revient à la page précédente
 *  3. sinon remonte à l’accueil (ou au tableau de bord gérant)
 *  4. sur l’accueil : « Appuyez encore sur retour pour quitter » (2 appuis en 2 s)
 */
export default function AndroidBack() {
  const nav = useNavigate()
  const { pathname } = useLocation()
  const path = useRef(pathname)
  path.current = pathname
  const lastPress = useRef(0)

  useEffect(() => {
    const test = import.meta.env.VITE_BACK_TEST === '1' // tests automatiques uniquement
    if (!Capacitor.isNativePlatform() && !test) return
    const onBack = () => {
      if (closeTopOverlay()) return
      ;(document.activeElement as HTMLElement | null)?.blur?.()

      const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
      const p = path.current
      if (idx > 0) { nav(-1); return }
      if (p.startsWith('/gerant/')) { nav('/gerant', { replace: true }); return }
      if (p !== '/') { nav('/', { replace: true }); return }

      const now = Date.now()
      if (now - lastPress.current < 2000) { if (test) document.title = 'EXIT'; else void NativeApp.exitApp(); return }
      lastPress.current = now
      useUI.getState().notify('Appuyez encore sur retour pour quitter')
    }
    if (test) { (window as unknown as { __back: () => void }).__back = onBack; return }
    const handle = NativeApp.addListener('backButton', onBack)
    return () => { void handle.then((h) => h.remove()) }
  }, [nav])

  return null
}
