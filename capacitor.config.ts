import type { CapacitorConfig } from '@capacitor/cli'

/** Application Android Kosmos : le même site (dossier dist/) embarqué dans l’appli,
 *  connecté à la MÊME base Supabase que le site web (mêmes comptes, commandes, stock). */
const config: CapacitorConfig = {
  appId: 'ci.yvesstore.app',
  appName: 'Kosmos',
  webDir: 'dist',
  backgroundColor: '#FFFFFF',
  android: {
    allowMixedContent: false,
    backgroundColor: '#FFFFFF',
  },
}

export default config
