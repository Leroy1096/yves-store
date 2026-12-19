import type { CapacitorConfig } from '@capacitor/cli'

/** Application Android Kosmos : l’appli affiche le site EN LIGNE (Vercel).
 *  → chaque mise à jour du site arrive dans l’appli sans la réinstaller.
 *  Même base Supabase que le site web (mêmes comptes, commandes, stock).
 *  Sans Internet : page locale « offline.html » (dossier dist/) avec un bouton Réessayer. */
const config: CapacitorConfig = {
  appId: 'ci.yvesstore.app',
  appName: 'Kosmos',
  webDir: 'dist',
  backgroundColor: '#FFFFFF',
  server: {
    url: 'https://yves-store.vercel.app',
    errorPath: 'offline.html',
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#FFFFFF',
  },
}

export default config
