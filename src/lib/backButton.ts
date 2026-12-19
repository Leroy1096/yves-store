import { useEffect, useRef } from 'react'

/**
 * Pile des fenêtres ouvertes (panier, filtres, zoom photo, menus…).
 * Le bouton « retour » d’Android ferme d’abord la DERNIÈRE fenêtre ouverte,
 * avant de revenir à la page précédente.
 */
type Entry = { id: number; close: () => void }
const stack: Entry[] = []
let seq = 0

/** À appeler dans chaque composant qui affiche une fenêtre / un panneau par-dessus la page. */
export function useBackClose(open: boolean, close: () => void) {
  const ref = useRef(close)
  ref.current = close
  useEffect(() => {
    if (!open) return
    const entry: Entry = { id: ++seq, close: () => ref.current() }
    stack.push(entry)
    return () => {
      const i = stack.findIndex((e) => e.id === entry.id)
      if (i >= 0) stack.splice(i, 1)
    }
  }, [open])
}

/** Ferme la fenêtre la plus récente. Renvoie false s’il n’y en a aucune. */
export function closeTopOverlay(): boolean {
  const top = stack[stack.length - 1]
  if (!top) return false
  top.close()
  return true
}

export const openOverlays = () => stack.length
