/* eslint-disable @typescript-eslint/no-explicit-any -- imitation volontairement souple de l’API Supabase (aperçu hors ligne) */
/**
 * Mode DÉMO HORS LIGNE — utilisé uniquement dans le fichier d’aperçu unique (VITE_SINGLE).
 * Imite les tables et fonctions Supabase dans le navigateur (localStorage) pour que
 * l’espace client et l’espace gérant soient utilisables sans Internet.
 * Les données sont fictives et n’ont aucun lien avec la vraie boutique.
 */
import { categories, products, seedReviews } from '../data/products'

type Row = Record<string, any>
interface DemoUser { id: string; email: string; password: string; blocked: boolean; created_at: string; last_sign_in_at: string | null }
interface DB {
  v: number
  users: DemoUser[]
  profiles: Row[]
  admins: string[]
  orders: Row[]
  catalog_products: Row[]
  catalog_categories: Row[]
  stock_movements: Row[]
  whatsapp_requests: Row[]
  password_reset_log: Row[]
  news_subscribers?: Row[]
  announcements?: Row[]
  product_reviews?: Row[]
  ai_actions_log?: Row[]
  payment_methods?: Row[]
  promo_codes?: Row[]
  promo_attempts?: Row[]
  seq: number
}

export const DEMO_GERANT = { email: 'yvesstore1@gmail.com' }
export const DEMO_PASSWORD = 'Client2026'
/** Démo : retrouver un compte par prénom/nom (« aya », « Aya Koné ») → e-mail de connexion */
export function demoEmailByName(q: string): string | null {
  const n = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, ' ').trim()
  const k = n(q); if (!k) return null
  const db = load()
  const hits = db.profiles.filter((p) => n(String(p.first_name ?? '')) === k || n(`${p.first_name ?? ''} ${p.last_name ?? ''}`) === k || n(`${p.last_name ?? ''} ${p.first_name ?? ''}`) === k)
  if (hits.length !== 1) return null
  return db.users.find((u) => u.id === hits[0].id)?.email ?? null
}

const KEY = 'yves-demo-db'
const SKEY = 'yves-demo-session'
const DB_VERSION = 10 // 10 : Kosmos, catalogue vide
const BASE_CATS = categories.map((c) => ({ id: c.id, name: c.name, tagline: c.tagline }))
// Instantané du catalogue AVANT toute modification (stock et prix d’origine)
const SEED = products.map((p) => ({ id: p.id, name: p.name, category: p.category, price: p.price, compare_at: p.compareAt ?? null, stock: p.stock, image: p.images[0], sizes: p.sizes, colors: p.colors }))

const iso = (msAgo = 0) => new Date(Date.now() - msAgo).toISOString()
const H = 3600_000, D = 24 * H
const uuid = () => 'demo-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
/** Journal « mot de passe oublié » (prénom + initiale, jamais de code ni de mot de passe) */
const shortName = (first?: string | null, last?: string | null) => `${first ?? ''} ${last ? last.slice(0, 1) + '.' : ''}`.trim() || 'Client'
function rlog(db: DB, user_id: string | null, name: string, channel: 'whatsapp' | 'email', event: string, detail: string, msAgo = 0) {
  db.password_reset_log.unshift({ id: db.seq++, user_id, customer_name: name, channel, event, detail, created_at: iso(msAgo) })
}

function seed(): DB {
  const db: DB = { v: DB_VERSION, users: [], profiles: [], admins: [], orders: [], catalog_products: [], catalog_categories: [], stock_movements: [], whatsapp_requests: [], password_reset_log: [], seq: 1 }
  db.catalog_categories = BASE_CATS.map((c) => ({ ...c, custom: false, created_at: iso(30 * D) }))
  db.catalog_products = SEED.map((p) => ({ id: p.id, name: p.name, category: p.category, price: p.price, compare_at: p.compare_at, active: true, stock: p.stock, low_stock_threshold: 5, updated_at: iso(10 * D) }))

  const addUser = (email: string, first: string, last: string, opt: { phone?: string; city?: string; commune?: string; method?: 'email' | 'phone'; daysAgo: number; admin?: boolean; password?: string }) => {
    const id = uuid()
    db.users.push({ id, email, password: opt.password ?? '', blocked: false, created_at: iso(opt.daysAgo * D), last_sign_in_at: iso(Math.min(opt.daysAgo * D * 0.9, Math.random() * 3 * D)) })
    db.profiles.push({ id, first_name: first, last_name: last, email: opt.method === 'phone' ? null : email, phone: opt.phone ?? null, signup_method: opt.method ?? 'email', city: opt.city ?? null, commune: opt.commune ?? null, address: null, birth_year: null, birth_date: null, contact_phone: opt.phone ?? null, newsletter: false, created_at: iso(opt.daysAgo * D) })
    if (opt.admin) db.admins.push(id)
    return id
  }
  // Compte gérant (mot de passe fixé à la première connexion dans l’aperçu)
  addUser(DEMO_GERANT.email, 'Gérant', 'Kosmos', { daysAgo: 60, admin: true, password: '', phone: '+2250140810415' })
  simulateShop(db, addUser)
  return db
}


// ───────────── Clients de test (simulation d’activité réelle) ─────────────
function rng(seedN: number) { let a = seedN; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
type AddUser = (email: string, first: string, last: string, opt: { phone?: string; city?: string; commune?: string; method?: 'email' | 'phone'; daysAgo: number; admin?: boolean; password?: string }) => string
const PAY = ['Paiement à la livraison', 'Paiement à la livraison', 'Orange Money', 'Wave', 'MTN Mobile Money', 'Moov Money']
const fmtPhone = (e164: string) => e164.replace(/^\+225(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/, '+225 $1 $2 $3 $4 $5')

function simulateShop(db: DB, addUser: AddUser) {
  const r = rng(2026)
  const pick = <T>(a: T[]) => a[Math.floor(r() * a.length)]
  // Prénom, nom, ville, commune, mode d’inscription, inscrit il y a N jours, profil d’achat (catégories préférées), nb de commandes
  const CLIENTS: [string, string, string, string, 'email' | 'phone', number, string[], number][] = [
    ['Aya', 'Koné', 'Abidjan', 'Cocody', 'email', 44, ['bijoux', 'cheveux', 'vetements'], 4],
    ['Serge', 'Kouadio', 'Abidjan', 'Yopougon', 'phone', 41, ['accessoires', 'chaussures'], 3],
    ['Fatou', 'Traoré', 'Abidjan', 'Marcory', 'phone', 38, ['vetements', 'cheveux'], 3],
    ['Jean-Marc', 'N’Guessan', 'Agboville', '', 'phone', 35, ['chaussures', 'vetements'], 2],
    ['Mariam', 'Ouattara', 'Bouaké', '', 'email', 33, ['cheveux', 'bijoux'], 2],
    ['Ange', 'Kouamé', 'Abidjan', 'Plateau', 'email', 30, ['accessoires', 'vetements'], 2],
    ['Christelle', 'Bamba', 'Abidjan', 'Abobo', 'phone', 26, ['vetements', 'bijoux'], 2],
    ['Ibrahim', 'Diabaté', 'Korhogo', '', 'phone', 22, ['accessoires'], 1],
    ['Grâce', 'Aka', 'Yamoussoukro', '', 'email', 19, ['bijoux', 'vetements'], 2],
    ['Désiré', 'Brou', 'San-Pédro', '', 'phone', 15, ['chaussures'], 1],
    ['Nadia', 'Coulibaly', 'Abidjan', 'Treichville', 'email', 12, ['cheveux', 'vetements'], 2],
    ['Paul', 'Ehui', 'Agboville', '', 'phone', 9, ['accessoires', 'chaussures'], 1],
    ['Salimata', 'Sanogo', 'Daloa', '', 'phone', 6, ['cheveux'], 1],
    ['Rachelle', 'Yapi', 'Abidjan', 'Cocody', 'email', 3, ['bijoux'], 0],
    ['Kevin', 'Assi', 'Abidjan', 'Port-Bouët', 'phone', 1, ['accessoires'], 0],
    ['Hervé', 'Zadi', 'Abidjan', 'Adjamé', 'phone', 17, ['accessoires'], 0],
  ]
  const slug = (x: string) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f’']/g, '').replace(/[^a-z]+/g, '.')
  type Ev = { t: number; run: () => void }
  const events: Ev[] = []
  const users: { id: string; first: string; last: string; phone: string; email: string | null; city: string; commune: string; cats: string[] }[] = []

  CLIENTS.forEach(([first, last, city, commune, method, days, cats, n], k) => {
    const phone = `+22507${String(10 + k).padStart(2, '0')}${String(Math.floor(r() * 900000) + 100000)}`
    const email = method === 'phone' ? `${phone.slice(1)}@tel.yvesstore.ci` : `${slug(first)}.${slug(last)}@exemple.ci`
    const id = addUser(email, first, last, { phone, city, commune: commune || undefined, method, daysAgo: days, password: 'Client2026' })
    const u = { id, first, last, phone, email: method === 'phone' ? null : email, city, commune, cats }
    users.push(u)
    if (first === 'Hervé') db.users.find((x) => x.id === id)!.blocked = true
    // commandes réparties entre l’inscription et aujourd’hui
    for (let o = 0; o < n; o++) {
      const ago = Math.max(0.05, days * D * (1 - (o + 0.4 + r() * 0.5) / Math.max(n, 1)))
      events.push({ t: ago, run: () => order(u.id, u, ago) })
    }
  })
  // Quelques commandes supplémentaires de clients inscrits (toutes les commandes exigent un compte)
  ;([['Christelle', 8 * D + 3 * H], ['Grâce', 4 * D + 5 * H], ['Paul', 0.45 * D]] as [string, number][])
    .forEach(([name, ago]) => events.push({ t: ago, run: () => { const u = users.find((x) => x.first === name)!; order(u.id, u, ago) } }))
  // Réceptions fournisseur et ventes en boutique
  events.push({ t: 20 * D, run: () => [['p07', 6], ['p01', 12], ['p04', 8]].forEach(([id, q]) => move(id as string, +q, 'entree', 'Réception fournisseur — arrivage Adjamé', 20 * D)) })
  events.push({ t: 7 * D, run: () => [['p19', 30], ['p20', 40], ['p16', 10]].forEach(([id, q]) => move(id as string, +q, 'entree', 'Réception fournisseur — cosmétiques & bijoux', 7 * D)) })
  events.push({ t: 11 * D, run: () => move('p05', -3, 'sortie', 'Vente en boutique Agboville', 11 * D) })
  events.push({ t: 2 * D, run: () => move('p24', -2, 'sortie', 'Vente en boutique', 2 * D) })
  events.push({ t: 5 * D, run: () => move('p18', -1, 'sortie', 'Article abîmé (casse)', 5 * D) })
  events.push({ t: 3 * D, run: () => move('p13', -3, 'sortie', 'Vente en boutique Agboville', 3 * D) })
  events.push({ t: 4 * D, run: () => move('p32', -6, 'sortie', 'Vente en boutique — commande salon de coiffure', 4 * D) })
  events.push({ t: 1.5 * D, run: () => move('p10', -6, 'sortie', 'Vente en boutique', 1.5 * D) })
  // Commandes du jour (nouvelles, à traiter)
  const today: [string, number][] = [['Rachelle', 2.5 * H], ['Kevin', 1.2 * H], ['Nadia', 4 * H], ['Aya', 0.3 * H]]
  for (const [name, ago] of today) events.push({ t: ago, run: () => { const u = users.find((x) => x.first === name)!; order(u.id, u, ago) } })

  history(db, addUser, events)
  events.sort((a, b) => b.t - a.t).forEach((e) => e.run())

  function move(id: string, delta: number, kind: string, note: string, ago: number, orderId: string | null = null) {
    const c = db.catalog_products.find((x) => x.id === id)
    if (!c) return // article absent (catalogue vide)
    c.stock = Math.max(0, c.stock + delta)
    db.stock_movements.push({ id: db.seq++, product_id: id, kind, qty: delta, stock_after: c.stock, note, order_id: orderId, created_by: null, created_at: iso(ago) })
  }
  function order(uid: string | null, u: (typeof users)[number], ago: number) {
    const hour = 8 + Math.floor(r() * 13)
    const d = new Date(Date.now() - ago); if (ago > 6 * H) d.setHours(hour, Math.floor(r() * 60))
    const at = Date.now() - d.getTime()
    const pool = SEED.filter((p) => u.cats.includes(p.category))
    if (!pool.length) return // aucun article : pas de commande fictive
    const nb = 1 + Math.floor(r() * (r() < 0.3 ? 3 : 2))
    const lines: Row[] = []
    for (let i = 0; i < nb; i++) {
      const s = pick(pool); const c = db.catalog_products.find((x) => x.id === s.id)!
      if (c.stock < 1 || lines.some((l) => l.id === s.id)) continue
      lines.push({ id: s.id, name: s.name, qty: r() < 0.15 && c.stock > 3 ? 2 : 1, price: c.price, image: s.image, size: s.sizes ? pick(s.sizes) : undefined, color: s.colors ? pick(s.colors).name : undefined })
    }
    if (!lines.length) return
    const subtotal = lines.reduce((a, l) => a + l.qty * l.price, 0)
    const shipping = 'livraison'
    const shipping_cost = 0
    const first = uid ? !db.orders.some((o) => o.user_id === uid) : false
    const discount = first && subtotal >= 30000 && r() < 0.6 ? 5000 : 0
    const days = at / D
    const cancelled = r() < 0.13 && days > 1
    const status = cancelled ? 'annulee' : days > 5 ? 'livree' : days > 2.5 ? (r() < 0.6 ? 'livree' : 'expediee') : days > 1 ? (r() < 0.5 ? 'expediee' : 'preparation') : days > 0.3 ? 'preparation' : 'confirmee'
    const id = 'KS-' + Math.floor(d.getTime() / 1000).toString(36).toUpperCase().slice(-5) + Math.floor(r() * 1296).toString(36).toUpperCase().padStart(2, '0')
    const o: Row = {
      id, user_id: uid, status,
      customer: { firstName: u.first, lastName: u.last, phone: fmtPhone(u.phone), email: u.email ?? '' },
      address: { city: u.city, commune: u.commune, details: pick(['Près de la pharmacie', 'Face au marché', 'Derrière l’église', 'Carrefour principal', 'Immeuble bleu, 2e étage', 'Non loin de la station']) },
      shipping, payment: pick(PAY), lines, subtotal, discount, shipping_cost, total: subtotal - discount + shipping_cost,
      created_at: d.toISOString(), cancelled_at: null, cancel_reason: null,
    }
    db.orders.push(o)
    for (const l of lines) move(l.id, -l.qty, 'vente', `Commande ${id}`, at, id)
    if (cancelled) {
      const ca = at - 3 * H
      o.status = 'annulee'; o.cancelled_at = iso(ca); o.cancel_reason = pick(['J’ai changé d’avis', 'Erreur dans ma commande (taille, couleur, quantité)', 'Délai de livraison trop long', 'Trouvé moins cher ailleurs'])
      for (const l of lines) move(l.id, l.qty, 'retour', `Annulation ${id}`, ca, id)
    }
  }

  // Messages WhatsApp en attente
  const recent = [...db.orders].sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
  const req = (kind: string, o: Row | null, u: (typeof users)[number], ago: number, motif?: string, status = 'en_attente') =>
    db.whatsapp_requests.push({ id: uuid(), kind, user_id: u.id || null, phone: u.phone, customer_name: `${u.first} ${u.last}`, order_id: o?.id ?? null,
      payload: o ? { name: `${u.first} ${u.last}`, status: o.status, total: o.total, lines: o.lines.map((l: Row) => ({ name: l.name, qty: l.qty, price: l.price, size: l.size, color: l.color })), shipping: o.shipping, address: o.address, payment: o.payment, created_at: o.created_at, source: o.user_id ? 'compte' : 'invite', motif } : {},
      status, code_expires_at: null, created_at: iso(ago), sent_at: status === 'envoye' ? iso(ago - H) : null })
  const byUser = (o: Row) => users.find((u) => u.id === o.user_id) ?? null
  const track = recent.find((o) => o.status === 'expediee' && byUser(o)); if (track) req('order_tracking', track, byUser(track)!, 2 * H, 'suivi')
  const conf = recent.find((o) => o.status === 'confirmee' && byUser(o)); if (conf) req('order_cancel', conf, byUser(conf)!, 0.5 * H, 'aide')
  const old = recent.find((o) => o.status === 'livree' && byUser(o)); if (old) req('order_tracking', old, byUser(old)!, 3 * D, 'suivi', 'traite')
  const forgot = users.find((u) => u.first === 'Mariam'); if (forgot) req('reset_password', null, forgot, 50 * 60_000)
  // Journal des réinitialisations (rapport gérant)
  const M = 60_000
  const L = (u: (typeof users)[number] | undefined, ch: 'whatsapp' | 'email', ev: [string, string, number][]) => { if (u) for (const [e, dt, ago] of ev) rlog(db, u.id || null, shortName(u.first, u.last), ch, e, dt, ago) }
  const byFirst = (f: string) => users.find((u) => u.first === f)
  L(byFirst('Grâce'), 'email', [['demande', 'Demande de lien par e-mail', 12 * D], ['envoye', 'Lien envoyé automatiquement par e-mail', 12 * D - 1000], ['reussi', 'Mot de passe changé avec le lien e-mail', 12 * D - 6 * M]])
  L(byFirst('Serge'), 'whatsapp', [['demande', 'Demande de code WhatsApp', 9 * D], ['envoye', 'Code envoyé sur WhatsApp par le gérant', 9 * D - 25 * M], ['echec', 'Code incorrect (tentative 1/5)', 9 * D - 31 * M], ['reussi', 'Mot de passe changé avec le code WhatsApp', 9 * D - 33 * M]])
  L(byFirst('Ange'), 'email', [['demande', 'Demande de lien par e-mail', 4 * D], ['envoye', 'Lien envoyé automatiquement par e-mail', 4 * D - 1000], ['reussi', 'Mot de passe changé avec le lien e-mail', 4 * D - 3 * M]])
  L(byFirst('Christelle'), 'whatsapp', [['demande', 'Demande de code WhatsApp', 2 * D], ['envoye', 'Code envoyé sur WhatsApp par le gérant', 2 * D - 40 * M], ['reussi', 'Mot de passe changé avec le code WhatsApp', 2 * D - 52 * M]])
  L(byFirst('Aya'), 'email', [['demande', 'Demande de lien par e-mail', 5 * H], ['envoye', 'Lien envoyé automatiquement par e-mail', 5 * H - 1000], ['demande', 'Demande de lien par e-mail', 4.9 * H], ['envoye', 'Lien envoyé automatiquement par e-mail', 4.9 * H - 1000], ['demande', 'Demande de lien par e-mail', 4.8 * H], ['envoye', 'Lien envoyé automatiquement par e-mail', 4.8 * H - 1000], ['limite', 'Plus de 3 demandes en 1 heure', 4.7 * H], ['reussi', 'Mot de passe changé avec le lien e-mail', 4.6 * H]])
  L(forgot, 'whatsapp', [['demande', 'Demande de code WhatsApp', 50 * M]])
  db.password_reset_log.sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
}

// ───────────── Historique (≈ 18 mois) pour les graphiques semaines / mois / années ─────────────
// Clients plus anciens, commandes livrées ou annulées, arrivages fournisseurs mensuels qui
// compensent les ventes (le stock actuel reste celui du catalogue).
function history(db: DB, addUser: AddUser, events: { t: number; run: () => void }[]) {
  const r = rng(1990)
  const pick = <T>(a: T[]) => a[Math.floor(r() * a.length)]
  const OLD: [string, string, string, string, number, string[]][] = [
    ['Adjoua', 'Kassi', 'Abidjan', 'Cocody', 545, ['bijoux', 'vetements']],
    ['Yao', 'Konan', 'Abidjan', 'Yopougon', 530, ['chaussures', 'accessoires']],
    ['Mireille', 'Gnagne', 'Agboville', '', 500, ['cheveux', 'bijoux']],
    ['Lassina', 'Fofana', 'Abidjan', 'Abobo', 470, ['accessoires']],
    ['Prisca', 'Djè', 'Abidjan', 'Marcory', 430, ['vetements', 'cheveux']],
    ['Arnaud', 'Gbagbo', 'Bouaké', '', 380, ['chaussures', 'vetements']],
    ['Edwige', 'Amani', 'Abidjan', 'Riviera', 340, ['bijoux', 'cheveux']],
    ['Moussa', 'Cissé', 'Abidjan', 'Treichville', 300, ['accessoires', 'chaussures']],
    ['Laetitia', 'Koffi', 'Yamoussoukro', '', 250, ['vetements', 'bijoux']],
    ['Habib', 'Touré', 'Abidjan', 'Plateau', 200, ['accessoires', 'vetements']],
    ['Sandrine', 'Aké', 'Agboville', '', 150, ['cheveux', 'vetements']],
    ['Wilfried', 'Dago', 'Abidjan', 'Koumassi', 100, ['chaussures']],
  ]
  const clients = OLD.map(([first, last, city, commune, days, cats], k) => {
    const phone = `+22505${String(20 + k).padStart(2, '0')}${String(Math.floor(r() * 900000) + 100000)}`
    const email = `${first.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')}.${last.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')}@exemple.ci`
    const id = addUser(email, first, last, { phone, city, commune: commune || undefined, method: 'email', daysAgo: days, password: 'Client2026' })
    return { id, first, last, phone, email, city, commune, cats, days }
  })
  const now = new Date()
  type HOrder = { at: number; o: Row }
  const list: HOrder[] = []
  const sold = new Map<string, Map<string, number>>() // mois → produit → quantité nette vendue
  // 17 mois complets avant le mois précédent
  for (let m = 18; m >= 2; m--) {
    const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - m, 1)
    const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - m + 1, 1)
    const month = new Date(start).getUTCMonth()
    const growth = 0.45 + (18 - m) / 17 * 0.75 // la boutique grandit
    const season = month === 11 ? 1.7 : month === 8 ? 1.25 : month === 7 || month === 0 ? 0.8 : 1 // fêtes, rentrée, vacances
    const n = Math.round(14 * growth * season + r() * 4)
    const key = new Date(start).toISOString().slice(0, 7)
    for (let i = 0; i < n; i++) {
      const at = start + r() * (end - start - 3600_000)
      const ago = now.getTime() - at
      const eligible = clients.filter((c) => c.days * D > ago)
      if (!eligible.length) continue
      const u = pick(eligible)
      const pool = SEED.filter((p) => u.cats.includes(p.category))
      if (!pool.length) continue
      const lines: Row[] = []
      const nb = 1 + Math.floor(r() * (r() < 0.3 ? 3 : 2))
      for (let k = 0; k < nb; k++) {
        const s = pick(pool); if (lines.some((l) => l.id === s.id)) continue
        lines.push({ id: s.id, name: s.name, qty: r() < 0.15 ? 2 : 1, price: s.price, image: s.image, size: s.sizes ? pick(s.sizes) : undefined, color: s.colors ? pick(s.colors).name : undefined })
      }
      if (!lines.length) continue
      const subtotal = lines.reduce((a, l) => a + l.qty * l.price, 0)
      const shipping = 'livraison'
      const shipping_cost = 0
      const cancelled = r() < 0.1
      const d = new Date(at)
      const id = 'KS-' + Math.floor(at / 1000).toString(36).toUpperCase().slice(-5) + Math.floor(r() * 1296).toString(36).toUpperCase().padStart(2, '0')
      const o: Row = {
        id, user_id: u.id, status: cancelled ? 'annulee' : 'livree',
        customer: { firstName: u.first, lastName: u.last, phone: fmtPhone(u.phone), email: u.email },
        address: { city: u.city, commune: u.commune, details: pick(['Près de la pharmacie', 'Face au marché', 'Carrefour principal', 'Immeuble bleu, 2e étage']) },
        shipping, payment: pick(PAY), lines, subtotal, discount: 0, shipping_cost, total: subtotal + shipping_cost,
        created_at: d.toISOString(), cancelled_at: cancelled ? new Date(at + 3 * H).toISOString() : null,
        cancel_reason: cancelled ? pick(['J’ai changé d’avis', 'Délai de livraison trop long', 'Erreur dans ma commande (taille, couleur, quantité)']) : null,
      }
      list.push({ at, o })
      if (!cancelled) { const mm = sold.get(key) ?? new Map(); lines.forEach((l) => mm.set(l.id, (mm.get(l.id) ?? 0) + l.qty)); sold.set(key, mm) }
    }
    // Arrivage du mois (au 1er), égal à ce qui sera vendu dans le mois
    events.push({ t: now.getTime() - start - 6 * H, run: () => {
      const mm = sold.get(key); if (!mm) return
      for (const [pid, q] of mm) {
        const c = db.catalog_products.find((x) => x.id === pid); if (!c) continue
        c.stock += q
        db.stock_movements.push({ id: db.seq++, product_id: pid, kind: 'entree', qty: q, stock_after: c.stock, note: 'Réception fournisseur — arrivage du mois', order_id: null, created_by: null, created_at: new Date(start + 6 * H).toISOString() })
      }
    } })
  }
  for (const { at, o } of list) events.push({ t: now.getTime() - at, run: () => {
    db.orders.push(o)
    for (const l of o.lines) {
      const c = db.catalog_products.find((x) => x.id === l.id)!; c.stock -= l.qty
      db.stock_movements.push({ id: db.seq++, product_id: l.id, kind: 'vente', qty: -l.qty, stock_after: c.stock, note: `Commande ${o.id}`, order_id: o.id, created_by: null, created_at: o.created_at })
    }
    if (o.status === 'annulee') for (const l of o.lines) {
      const c = db.catalog_products.find((x) => x.id === l.id)!; c.stock += l.qty
      db.stock_movements.push({ id: db.seq++, product_id: l.id, kind: 'retour', qty: l.qty, stock_after: c.stock, note: `Annulation ${o.id}`, order_id: o.id, created_by: null, created_at: o.cancelled_at })
    }
  } })
}

// ───────────── Persistance ─────────────
let mem: DB | null = null
function load(): DB {
  if (mem) return mem
  try { const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (raw?.v === DB_VERSION) mem = raw } catch { /* */ }
  if (!mem) { mem = seed(); save() }
  if (!mem.announcements) { seedNews(mem); save() }
  if (!mem.product_reviews) { seedReviewsAndPrices(mem); save() }
  return mem
}

// ───────────── Avis clients, « Nouveau prix », options de prix ─────────────
const short2 = (full: string) => { const [f, ...r] = full.split(' '); return shortName(f, r.join(' ')) }
function seedReviewsAndPrices(db: DB) {
  db.ai_actions_log = []
  db.product_reviews = seedReviews.map((r, i) => ({
    id: db.seq++, product_id: r.productId, user_id: null, author: short2(r.author), city: r.city.split(',')[0], rating: r.rating, title: r.title, comment: r.body,
    status: 'publie', reply: null, replied_at: null, seen_by_admin: true, verified_seed: r.verified, created_at: iso((6 + ((i * 37) % 140)) * D + (i % 9) * H), updated_at: iso(6 * D),
  }))
  // Exemples : une réponse du gérant, et deux avis récents non lus (dont un négatif)
  const first = db.product_reviews.find((r) => r.product_id === 'p01'); if (first) Object.assign(first, { reply: 'Merci beaucoup pour votre confiance ! Toute l’équipe Kosmos vous souhaite une belle utilisation 🙏', replied_at: iso(5 * D) })
  const aya = db.profiles.find((p) => p.email === 'aya.kone@exemple.ci')
  const kouassi = db.profiles.find((p) => p !== aya && !db.admins.includes(p.id))
  if (aya) db.product_reviews.push({ id: db.seq++, product_id: 'p32', user_id: aya.id, rating: 5, title: 'Magnifique perruque', comment: 'La lace est vraiment invisible, les cheveux sont doux et ne s’emmêlent pas. Livrée en 24 h à Cocody. Je recommande la qualité Premium !', status: 'publie', reply: null, replied_at: null, seen_by_admin: false, created_at: iso(5 * H), updated_at: iso(5 * H) })
  if (kouassi) db.product_reviews.push({ id: db.seq++, product_id: 'p05', user_id: kouassi.id, rating: 2, title: 'Câble trop court', comment: 'Le câble charge bien mais il est plus court que ce que j’imaginais. Dommage, la description devrait préciser la longueur.', status: 'publie', reply: null, replied_at: null, seen_by_admin: false, created_at: iso(26 * H), updated_at: iso(26 * H) })
  // Perruque : prix selon la longueur et la qualité
  const wig = db.catalog_products.find((c) => c.id === 'p32')
  if (wig) wig.price_options = [
    { group: 'Longueur', choices: [{ label: '18 pouces', delta: 0 }, { label: '22 pouces', delta: 10000 }, { label: '26 pouces', delta: 20000 }] },
    { group: 'Qualité', choices: [{ label: 'Standard', delta: 0 }, { label: 'Premium (densité 250 %)', delta: 15000 }] },
  ]
  // « Nouveau prix » : le gérant a baissé deux prix cette semaine
  for (const [id, before, days] of [['p02', 12000, 3], ['p20', 9500, 1]] as const) {
    const c = db.catalog_products.find((x) => x.id === id); if (c && c.price < before) Object.assign(c, { previous_price: before, price_changed_at: iso(days * D) })
  }
}
const reviewVerified = (db: DB, r: Row) => r.user_id ? db.orders.some((o) => o.user_id === r.user_id && o.status !== 'annulee' && (o.lines ?? []).some((l: Row) => l.id === r.product_id)) : !!r.verified_seed
const reviewAuthor = (db: DB, r: Row, full = false) => { if (!r.user_id) return r.author; const p = db.profiles.find((x) => x.id === r.user_id); return full ? (`${p?.first_name ?? ''} ${p?.last_name ?? ''}`.trim() || 'Client') : shortName(p?.first_name, p?.last_name) }
const reviewCity = (db: DB, r: Row) => r.user_id ? db.profiles.find((x) => x.id === r.user_id)?.city ?? null : r.city
const optDelta = (c: Row, picks: Row | undefined): number | string => {
  if (!Array.isArray(c.price_options) || !c.price_options.length) return 0
  let d = 0
  for (const g of c.price_options) { const ch = g.choices.find((x: Row) => x.label === picks?.[g.group]); if (!ch) return g.group; d += ch.delta }
  return d
}

// ───────────── Nouveautés (abonnés + annonces) ─────────────
const ci = (p?: string | null) => { let d = String(p ?? '').replace(/\D/g, ''); if (d.startsWith('00225')) d = d.slice(5); else if (d.startsWith('225') && d.length === 13) d = d.slice(3); return /^(01|05|07|21|25|27)\d{8}$/.test(d) ? `+225${d}` : null }
function seedNews(db: DB) {
  // ~2 clients sur 3 ont accepté les nouveautés (dont Aya)
  db.profiles.forEach((p, i) => { if (!db.admins.includes(p.id)) p.newsletter = p.email === 'aya.kone@exemple.ci' || i % 3 !== 2 })
  db.news_subscribers = [
    ['Inès', 'ines.toure@exemple.ci', null, 2], ['Bintou', null, '+2250708112233', 3], [null, 'serge.kouadio@exemple.ci', null, 5],
    ['Patricia', null, '+2250554667788', 6], ['Marc', 'marc.n@exemple.ci', '+2250102030405', 9],
  ].map(([name, email, phone, d]) => ({ id: uuid(), name, email, phone, token: uuid(), created_at: iso((d as number) * D), unsubscribed_at: null }))
  const pick = (ids: string[]) => ids.map((id) => products.find((p) => p.id === id)).filter(Boolean).map((p) => ({ id: p!.id, name: p!.name, price: p!.price, compare_at: p!.compareAt ?? null, image: null, url: `/produit/${p!.slug}`, short: p!.short?.slice(0, 120) ?? null }))
  const old = products.filter((p) => (p.addedDaysAgo ?? 99) >= 8 && (p.addedDaysAgo ?? 99) <= 11).slice(0, 1).map((p) => p.id)
  const week = products.filter((p) => (p.addedDaysAgo ?? 99) <= 7).slice(0, 8).map((p) => p.id)
  const subs = db.profiles.filter((p) => p.newsletter && ci(p.contact_phone ?? p.phone)).slice(0, 3).map((p) => 'p:' + p.id)
  db.announcements = []
  if (old.length) {
    const it = pick(old)
    db.announcements.push({ id: db.seq++, kind: 'produit', product_ids: old, title: `Nouveau : ${it[0].name}`, items: it, status: 'publiee', created_by: null, created_at: iso(9 * D), published_at: iso(9 * D), email_status: 'test', email_count: 0, email_error: null, wa_sent: subs,
      message: `✨ *NOUVEAUTÉ chez Kosmos* ✨\n\nBonjour {prénom} 👋\n\n🛍️ *${it[0].name}*\n💰 ${it[0].price.toLocaleString('fr-FR')} FCFA\n\n👉 Voir l’article : https://yves-store.vercel.app${it[0].url}\n\n📲 Répondez à ce message pour commander ou réserver.\nKosmos ❤️\n\n_Pour ne plus recevoir nos nouveautés, répondez STOP._` })
  }
  if (week.length) {
    const it = pick(week); const monday = new Date(); monday.setHours(9, 0, 0, 0); monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7))
    const f = (d: Date) => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })
    db.announcements.push({ id: db.seq++, kind: 'hebdo', product_ids: week, title: `Les nouveautés de la semaine (${f(new Date(monday.getTime() - 7 * D))} – ${f(monday)})`, items: it, status: 'brouillon', created_by: null, created_at: monday.toISOString(), published_at: null, email_status: 'a_envoyer', email_count: 0, email_error: null, wa_sent: [],
      message: ['🗓️ *Les nouveautés de la semaine chez Kosmos* 🛍️', '', 'Bonjour {prénom} 👋', '', ...it.flatMap((x, i) => [`${i + 1}. *${x.name}* — ${x.price.toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ')} FCFA`, `👉 https://yves-store.vercel.app${x.url}`, '']), '📲 Répondez à ce message pour commander ou réserver.', 'Kosmos ❤️', '', '_Pour ne plus recevoir nos nouveautés, répondez STOP._'].join('\n') })
  }
}
function newsAudience(db: DB) {
  const blocked = new Set(db.users.filter((u) => u.blocked).map((u) => u.id))
  const clients = db.profiles.filter((p) => p.newsletter && !db.admins.includes(p.id) && !blocked.has(p.id)).map((p) => ({
    key: 'p:' + p.id, name: `${p.first_name ?? ''} ${p.last_name ?? ''}`.trim() || null, email: p.email || null, phone: ci(p.contact_phone) ?? ci(p.phone), source: 'client', since: p.created_at,
  }))
  const site = (db.news_subscribers ?? []).filter((x) => !x.unsubscribed_at && !clients.some((c) => (x.email && c.email?.toLowerCase() === x.email) || (x.phone && c.phone === x.phone)))
    .map((x) => ({ key: 's:' + x.id, name: x.name, email: x.email, phone: x.phone, source: 'site', since: x.created_at }))
  return [...clients, ...site].sort((a, b) => (a.since < b.since ? 1 : -1))
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(mem)) } catch { /* quota */ } }
export function resetDemo() { mem = seed(); seedNews(mem); seedReviewsAndPrices(mem); save(); try { localStorage.removeItem(SKEY); localStorage.removeItem('yves-catalog-v2') } catch { /* */ } }

// ───────────── Session ─────────────
let session: any = null
try { session = JSON.parse(localStorage.getItem(SKEY) ?? 'null') } catch { session = null }
const listeners = new Set<(e: string, s: any) => void>()
function makeSession(u: DemoUser) {
  const p = load().profiles.find((x) => x.id === u.id)
  return { access_token: 'demo', token_type: 'bearer', user: { id: u.id, email: u.email, identities: [{}], user_metadata: { first_name: p?.first_name, last_name: p?.last_name }, app_metadata: {}, aud: 'authenticated', created_at: u.created_at } }
}
function setSession(s: any, ev: string) {
  session = s
  try { if (s) localStorage.setItem(SKEY, JSON.stringify(s)); else localStorage.removeItem(SKEY) } catch { /* */ }
  setTimeout(() => listeners.forEach((cb) => cb(ev, s)), 0)
}
const uid = () => session?.user?.id as string | undefined
const isAdmin = () => !!uid() && load().admins.includes(uid()!)
type Res = { data: any; error: { message: string } | null; count: number | null }
const ok = (data: unknown): Promise<Res> => Promise.resolve({ data, error: null, count: null })
const fail = (message: string): Promise<Res> => Promise.resolve({ data: null, error: { message }, count: null })
const delay = <T>(p: Promise<T>) => new Promise<T>((r) => setTimeout(() => r(p), 120))

// ───────────── Requêtes table ─────────────
class Query {
  private filters: ((r: Row) => boolean)[] = []
  private ord: { col: string; asc: boolean } | null = null
  private lim = 0
  private card: '' | 'maybe' | 'one' = ''
  private head = false
  private wantCount = false
  private op: 'select' | 'insert' | 'update' | 'delete' = 'select'
  private payload: Row | null = null
  constructor(private table: keyof DB) {}
  select(_cols?: string, opts?: { count?: string; head?: boolean }) { if (this.op === 'select') { this.head = !!opts?.head; this.wantCount = !!opts?.count } return this }
  eq(col: string, v: unknown) { this.filters.push((r) => r[col] === v); return this }
  neq(col: string, v: unknown) { this.filters.push((r) => r[col] !== v); return this }
  in(col: string, v: unknown[]) { this.filters.push((r) => v.includes(r[col])); return this }
  gte(col: string, v: any) { this.filters.push((r) => r[col] >= v); return this }
  order(col: string, o?: { ascending?: boolean }) { this.ord = { col, asc: o?.ascending !== false }; return this }
  limit(n: number) { this.lim = n; return this }
  maybeSingle() { this.card = 'maybe'; return this }
  single() { this.card = 'one'; return this }
  insert(p: Row) { this.op = 'insert'; this.payload = p; return this }
  update(p: Row) { this.op = 'update'; this.payload = p; return this }
  delete() { this.op = 'delete'; return this }
  then<A, B>(res: (v: any) => A, rej?: (e: any) => B) { return delay(this.exec()).then(res, rej) }

  private visible(db: DB): Row[] {
    const t = this.table
    if (t === 'catalog_products') return db.catalog_products
    if (t === 'catalog_categories') return db.catalog_categories
    if (t === 'payment_methods') return (db.payment_methods ?? []).filter((m) => m.active || isAdmin())
    if (t === 'profiles') return db.profiles.filter((p) => p.id === uid() || isAdmin())
    if (t === 'orders') return db.orders.filter((o) => isAdmin() || (uid() && o.user_id === uid()))
    if (t === 'stock_movements' || t === 'whatsapp_requests' || t === 'password_reset_log' || t === 'announcements' || t === 'news_subscribers' || t === 'ai_actions_log' || t === 'product_reviews') return isAdmin() ? ((db[t] ?? []) as Row[]) : []
    return []
  }
  private exec(): Promise<Res> {
    const db = load()
    if (this.op === 'insert') {
      if (this.table !== 'orders') return fail('permission denied')
      const o = { status: 'confirmee', cancelled_at: null, cancel_reason: null, created_at: iso(), ...this.payload } as Row
      // Commande réservée aux clients inscrits et connectés
      if (!uid() || o.user_id !== uid()) return fail('new row violates row-level security policy')
      // Comme le serveur : prix, remise, livraison et total recalculés, stock vérifié
      if (o.shipping !== 'livraison') return fail('INVALID_SHIPPING')
      if (o.payment !== 'Paiement à la livraison' && !(db.payment_methods ?? []).some((m) => m.active && m.label === o.payment)) return fail('PAYMENT_UNAVAILABLE')
      const lines: Row[] = []; let sub = 0; const need = new Map<string, number>()
      for (const l of (o.lines ?? []) as Row[]) {
        const q = Number(l.qty); if (!Number.isInteger(q) || q < 1 || q > 99) return fail('INVALID_QTY')
        const c = db.catalog_products.find((x) => x.id === l.id); if (!c || !c.active) return fail(`PRODUCT_UNAVAILABLE|${c?.name ?? l.name ?? l.id}`)
        const dl = optDelta(c, l.options); if (typeof dl === 'string') return fail(`OPTION_REQUIRED|${c.name}|${dl}`)
        const opts = Array.isArray(c.price_options) && c.price_options.length ? Object.fromEntries(c.price_options.map((g: Row) => [g.group, l.options[g.group]])) : undefined
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { options: _o, ...rest } = l
        lines.push({ ...rest, ...(opts ? { options: opts } : {}), name: c.name, price: c.price + dl, qty: q }); sub += (c.price + dl) * q; need.set(c.id, (need.get(c.id) ?? 0) + q)
      }
      if (!lines.length) return fail('EMPTY_CART')
      for (const [id, q] of need) { const c = db.catalog_products.find((x) => x.id === id)!; if (c.stock < q) return fail(`OUT_OF_STOCK|${c.name}|${c.stock}`) }
      const pe = promoEval(db, o.promo_code, uid() ?? null, sub)
      if (String(o.promo_code ?? '').trim() && !pe.code) return fail(`PROMO_INVALID|${pe.error ?? 'INVALID'}`)
      const code = pe.code; const disc = pe.discount
      const ship = 0 // frais confirmés par le gérant (appel / WhatsApp)
      Object.assign(o, { lines, subtotal: sub, discount: disc, shipping_cost: ship, total: Math.max(0, sub - disc + ship), promo_code: code })
      db.orders.push(o)
      for (const l of o.lines ?? []) {
        const c = db.catalog_products.find((x) => x.id === l.id); if (!c) continue
        c.stock = Math.max(0, c.stock - l.qty)
        db.stock_movements.push({ id: db.seq++, product_id: c.id, kind: 'vente', qty: -l.qty, stock_after: c.stock, note: `Commande ${o.id}`, order_id: o.id, created_by: null, created_at: iso() })
      }
      save(); return ok(this.card ? o : null)
    }
    let rows = this.visible(db).filter((r) => this.filters.every((f) => f(r)))
    if (this.op === 'update') {
      if (this.table !== 'profiles') return fail('permission denied')
      rows.filter((r) => r.id === uid()).forEach((r) => Object.assign(r, this.payload)); save(); return ok(null)
    }
    if (this.op === 'delete') return fail('permission denied')
    if (this.ord) { const { col, asc } = this.ord; rows = [...rows].sort((a, b) => (a[col] > b[col] ? 1 : a[col] < b[col] ? -1 : 0) * (asc ? 1 : -1)) }
    if (this.lim) rows = rows.slice(0, this.lim)
    const out = JSON.parse(JSON.stringify(rows))
    if (this.head) return Promise.resolve({ data: null, error: null, count: out.length })
    if (this.card) return ok(out[0] ?? null)
    return Promise.resolve({ data: out, error: null, count: this.wantCount ? out.length : null })
  }
}

// ───────────── Fonctions (RPC) ─────────────
function moveStock(db: DB, id: string, delta: number, kind: string, note: string | null, orderId: string | null) {
  const c = db.catalog_products.find((x) => x.id === id); if (!c) return
  c.stock = Math.max(0, c.stock + delta); c.updated_at = iso()
  db.stock_movements.push({ id: db.seq++, product_id: id, kind, qty: delta, stock_after: c.stock, note, order_id: orderId, created_by: uid() ?? null, created_at: iso() })
}
function cancelOrder(db: DB, o: Row, reason: string | null) {
  o.status = 'annulee'; o.cancelled_at = iso(); o.cancel_reason = reason
  for (const l of o.lines ?? []) if (l.id) moveStock(db, l.id, l.qty, 'retour', `Annulation ${o.id}`, o.id)
}
/** Codes promo (créés par le gérant) — même logique que private.promo_eval côté serveur */
function promoEval(db: DB, raw: unknown, user: string | null, sub: number): { code: string | null; discount: number; error: string | null; label: string | null } {
  const code = String(raw ?? '').trim().toUpperCase()
  const none = (error: string | null) => ({ code: null, discount: 0, error, label: null })
  if (!code) return none(null)
  const r = (db.promo_codes ?? []).find((x) => x.code === code)
  const now = Date.now()
  if (!r || !r.active || (r.starts_at && now < Date.parse(r.starts_at))) return none('INVALID')
  if (r.ends_at && now > Date.parse(r.ends_at)) return none('EXPIRED')
  if (sub < Number(r.min_subtotal || 0)) return none(`MIN|${r.min_subtotal}`)
  const live = db.orders.filter((o) => o.status !== 'annulee')
  if (r.first_order_only && live.some((o) => o.user_id === user)) return none('FIRST_ORDER')
  if (r.once_per_customer && live.some((o) => o.user_id === user && o.promo_code === code)) return none('ALREADY_USED')
  if (r.max_uses && live.filter((o) => o.promo_code === code).length >= r.max_uses) return none('EXHAUSTED')
  let d = r.kind === 'percent' ? Math.round((sub * r.value) / 100) : Number(r.value)
  if (r.max_discount) d = Math.min(d, Number(r.max_discount))
  d = Math.max(0, Math.min(d, sub))
  return { code, discount: d, error: null, label: r.kind === 'percent' ? `-${r.value} %` : `-${new Intl.NumberFormat('fr-FR').format(r.value).replace(/\u202f|\u00a0/g, ' ')} FCFA` }
}
const digits = (s?: string | null) => (s ?? '').replace(/\D/g, '').slice(-10)

async function rpc(name: string, a: Row = {}): Promise<Res> {
  const db = load()
  const admin = isAdmin()
  const need = () => (admin ? null : fail('FORBIDDEN'))
  const out = (data: unknown) => { save(); return delay(ok(JSON.parse(JSON.stringify(data ?? null)))) }
  switch (name) {
    case 'is_admin': return delay(ok(admin))
    case 'news_subscribe': {
      const e = String(a.p_email ?? '').trim().toLowerCase() || null; const ph = ci(a.p_phone); const name = String(a.p_name ?? '').trim().slice(0, 60) || null
      if (e && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(e)) return fail('INVALID_EMAIL')
      if (String(a.p_phone ?? '').trim() && !ph) return fail('INVALID_PHONE')
      if (!e && !ph) return fail('EMPTY')
      const list = (db.news_subscribers ??= [])
      for (const [col, v] of [['email', e], ['phone', ph]] as const) {
        if (!v) continue
        const ex = list.find((x) => x[col] === v)
        if (ex) { ex.unsubscribed_at = null; ex.name = name ?? ex.name } else list.push({ id: uuid(), email: col === 'email' ? v : null, phone: col === 'phone' ? v : null, name, token: uuid(), created_at: iso(), unsubscribed_at: null })
      }
      return out('ok')
    }
    case 'news_unsubscribe': {
      const s = (db.news_subscribers ?? []).find((x) => x.token === a.p_token); const p = db.profiles.find((x) => x.news_token === a.p_token)
      if (s) s.unsubscribed_at = s.unsubscribed_at ?? iso(); if (p) p.newsletter = false
      return out(!!(s || p))
    }
    case 'admin_news_audience': return need() ?? out(newsAudience(db))
    case 'public_announcements': return out((db.announcements ?? []).filter((x) => x.status === 'publiee' && x.published_at).sort((x, y) => (x.published_at < y.published_at ? 1 : -1)).slice(0, Math.min(50, Number(a.p_limit) || 20)).map((x) => ({ id: x.id, kind: x.kind, title: x.title, items: x.items, published_at: x.published_at })))
    case 'admin_news_unsubscribe': {
      const n = need(); if (n) return n
      const k = String(a.p_key ?? ''); const id = k.slice(2)
      if (k.startsWith('p:')) { const p = db.profiles.find((x) => x.id === id); if (p) p.newsletter = false }
      if (k.startsWith('s:')) { const x = (db.news_subscribers ?? []).find((y) => y.id === id); if (x) x.unsubscribed_at = iso() }
      return out(null)
    }
    case 'admin_publish_announcement': {
      const n = need(); if (n) return n
      const ids = (a.p_product_ids ?? []) as string[]
      if (!['produit', 'hebdo'].includes(a.p_kind)) return fail('INVALID_KIND')
      if (!ids.length) return fail('NO_PRODUCT'); if (ids.length > 12) return fail('TOO_MANY')
      if (String(a.p_message ?? '').trim().length < 10) return fail('Le message est trop court.')
      const list = (db.announcements ??= [])
      let r = a.p_draft_id ? list.find((x) => x.id === a.p_draft_id && x.status === 'brouillon') : null
      const patch = { product_ids: ids, title: String(a.p_title ?? '').trim().slice(0, 140), message: a.p_message, items: a.p_items ?? [], status: 'publiee', published_at: iso() }
      if (r) Object.assign(r, patch)
      else { r = { id: db.seq++, kind: a.p_kind, created_by: uid(), created_at: iso(), email_status: 'a_envoyer', email_count: 0, email_error: null, wa_sent: [], ...patch }; list.unshift(r) }
      return out(r)
    }
    case 'admin_mark_announcement_wa': {
      const n = need(); if (n) return n
      const r = (db.announcements ?? []).find((x) => x.id === a.p_id); if (!r) return out([])
      r.wa_sent = a.p_sent === false ? r.wa_sent.filter((k: string) => k !== a.p_key) : [...new Set([...r.wa_sent, a.p_key])]
      return out(r.wa_sent)
    }
    case 'phone_exists': return ok(db.profiles.some((p) => p.phone === a.p))
    case 'admin_list_clients': {
      if (!admin) return need()!
      return out(db.users.map((u) => {
        const p = db.profiles.find((x) => x.id === u.id) ?? {}
        const os = db.orders.filter((o) => o.user_id === u.id)
        const valid = os.filter((o) => o.status !== 'annulee')
        return { id: u.id, first_name: p.first_name ?? null, last_name: p.last_name ?? null, email: u.email.endsWith('@tel.yvesstore.ci') ? null : u.email, phone: p.phone ?? null, contact_phone: p.contact_phone ?? null, signup_method: p.signup_method ?? null, city: p.city ?? null, commune: p.commune ?? null, created_at: u.created_at, last_sign_in_at: u.last_sign_in_at, blocked: u.blocked, is_admin: db.admins.includes(u.id), orders_count: os.length, total_spent: valid.reduce((s, o) => s + o.total, 0), last_order_at: os.map((o) => o.created_at).sort().pop() ?? null }
      }).sort((x, y) => (x.created_at < y.created_at ? 1 : -1)))
    }
    case 'admin_update_order': case 'admin_set_order_status': {
      if (!admin) return need()!
      const o = db.orders.find((x) => x.id === a.p_order); if (!o) return fail('ORDER_NOT_FOUND')
      if (o.status === 'annulee') return fail('ALREADY_CANCELLED')
      if (a.p_status === 'annulee') cancelOrder(db, o, a.p_reason ?? null); else o.status = a.p_status
      return out(o)
    }
    case 'admin_update_product': {
      if (!admin) return need()!
      const c = db.catalog_products.find((x) => x.id === a.p_id); if (!c) return fail('NOT_FOUND')
      if (a.p_price != null && a.p_price !== c.price) {
        // Baisse → badge « Nouveau prix » 14 jours (on garde le prix le plus haut d’avant) ; hausse → badge retiré
        if (a.p_price < c.price) { const recent = c.price_changed_at && Date.now() - new Date(c.price_changed_at).getTime() < 14 * D; c.previous_price = Math.max(c.price, recent ? c.previous_price ?? 0 : 0); c.price_changed_at = iso() }
        else { c.previous_price = null; c.price_changed_at = null }
        c.price = a.p_price
      }
      c.compare_at = a.p_compare_at ?? null
      if (a.p_active != null) c.active = a.p_active
      if (a.p_low != null) c.low_stock_threshold = a.p_low
      c.updated_at = iso(); return out(c)
    }
    case 'admin_set_price_options': {
      if (!admin) return need()!
      const c = db.catalog_products.find((x) => x.id === a.p_id); if (!c) return fail('Produit introuvable')
      const opts = Array.isArray(a.p_options) ? a.p_options : []
      if (!opts.length) { c.price_options = null; c.updated_at = iso(); return out(c) }
      if (opts.length > 3) return fail('Maximum 3 options (ex. Longueur, Qualité, Couleur)')
      for (const g of opts) {
        const gn = String(g.group ?? '').trim(); if (!gn || gn.length > 30) return fail('Nom d’option invalide')
        if (!Array.isArray(g.choices) || g.choices.length < 2 || g.choices.length > 12) return fail(`Chaque option doit avoir entre 2 et 12 choix (« ${gn} »)`)
        const seen = new Set<string>()
        for (const ch of g.choices) {
          const l = String(ch.label ?? '').trim(); if (!l || l.length > 30) return fail(`Choix invalide dans « ${gn} »`)
          if (seen.has(l)) return fail(`Choix en double dans « ${gn} »`); seen.add(l)
          if (!Number.isInteger(ch.delta) || ch.delta > 1000000 || c.price + ch.delta < 100) return fail(`Supplément invalide pour « ${l} »`)
        }
      }
      c.price_options = opts.map((g: Row) => ({ group: String(g.group).trim(), choices: g.choices.map((ch: Row) => ({ label: String(ch.label).trim(), delta: ch.delta })) }))
      c.updated_at = iso(); return out(c)
    }
    case 'public_product_reviews': {
      const me = uid()
      return out((db.product_reviews ?? []).filter((r) => r.product_id === a.p_product && (r.status === 'publie' || (me && r.user_id === me)))
        .sort((x, y) => Number(y.user_id === me && !!me) - Number(x.user_id === me && !!me) || (x.created_at < y.created_at ? 1 : -1))
        .map((r) => ({ id: r.id, author: reviewAuthor(db, r), city: reviewCity(db, r), rating: r.rating, title: r.title, comment: r.comment, verified: reviewVerified(db, r), reply: r.reply, replied_at: r.replied_at, created_at: r.created_at, mine: !!me && r.user_id === me, hidden: r.status === 'masque' })))
    }
    case 'product_review_stats': {
      const m = new Map<string, number[]>()
      for (const r of db.product_reviews ?? []) if (r.status === 'publie') { const x = m.get(r.product_id) ?? []; x.push(r.rating); m.set(r.product_id, x) }
      return out([...m.entries()].map(([id, rs]) => ({ product_id: id, avg_rating: Math.round((rs.reduce((t, v) => t + v, 0) / rs.length) * 10) / 10, review_count: rs.length, dist: [5, 4, 3, 2, 1].map((n) => rs.filter((v) => v === n).length) })))
    }
    case 'submit_review': {
      const me = uid(); if (!me) return fail('NOT_AUTHENTICATED')
      if (admin) return fail('ADMIN_CANNOT_REVIEW')
      if (!db.catalog_products.some((c) => c.id === a.p_product && c.active)) return fail('PRODUCT_UNAVAILABLE')
      const rating = Number(a.p_rating); if (!Number.isInteger(rating) || rating < 1 || rating > 5) return fail('INVALID_RATING')
      const comment = String(a.p_comment ?? '').trim(); if (comment.length < 10 || comment.length > 1000) return fail('INVALID_COMMENT')
      const title = String(a.p_title ?? '').trim().slice(0, 80) || null
      const list = (db.product_reviews ??= [])
      const ex = list.find((r) => r.product_id === a.p_product && r.user_id === me)
      if (ex) Object.assign(ex, { rating, title, comment, updated_at: iso(), seen_by_admin: false })
      else list.push({ id: db.seq++, product_id: a.p_product, user_id: me, rating, title, comment, status: 'publie', reply: null, replied_at: null, seen_by_admin: false, created_at: iso(), updated_at: iso() })
      return out(ex?.id ?? list[list.length - 1].id)
    }
    case 'delete_my_review': { const me = uid(); db.product_reviews = (db.product_reviews ?? []).filter((r) => !(r.product_id === a.p_product && me && r.user_id === me)); return out(null) }
    case 'admin_list_reviews': {
      if (!admin) return need()!
      return out([...(db.product_reviews ?? [])].sort((x, y) => (x.created_at < y.created_at ? 1 : -1)).slice(0, 500).map((r) => ({
        id: r.id, product_id: r.product_id, product_name: db.catalog_products.find((c) => c.id === r.product_id)?.name ?? r.product_id, author: reviewAuthor(db, r, true), rating: r.rating, title: r.title, comment: r.comment,
        status: r.status, reply: r.reply, replied_at: r.replied_at, created_at: r.created_at, seen: r.seen_by_admin, verified: reviewVerified(db, r) })))
    }
    case 'admin_review_action': {
      if (!admin) return need()!
      if (a.p_status != null && !['publie', 'masque'].includes(a.p_status)) return fail('INVALID_STATUS')
      const r = (db.product_reviews ?? []).find((x) => x.id === a.p_id)
      if (r) {
        if (a.p_status) r.status = a.p_status
        if (a.p_reply != null) { const t = String(a.p_reply).trim().slice(0, 600); r.reply = t || null; r.replied_at = t ? iso() : null }
        r.seen_by_admin = true
      }
      return out(null)
    }
    case 'admin_mark_reviews_seen': { if (!admin) return need()!; (db.product_reviews ?? []).forEach((r) => { r.seen_by_admin = true }); return out(null) }
    case 'admin_log_ai_action': {
      if (!admin) return need()!
      ;(db.ai_actions_log ??= []).unshift({ id: db.seq++, action: String(a.p_action).slice(0, 40), summary: String(a.p_summary).slice(0, 600), auto: !!a.p_auto, ok: a.p_ok !== false, created_by: uid(), created_at: iso() })
      return out(null)
    }
    case 'admin_stats_series': {
      if (!admin) return ok([])
      const g = ['day', 'month', 'year'].includes(a.p_group) ? a.p_group : 'day'
      const key = (iso: string) => (g === 'day' ? iso.slice(0, 10) : g === 'month' ? iso.slice(0, 7) + '-01' : iso.slice(0, 4) + '-01-01')
      const inR = (iso: string) => iso.slice(0, 10) >= a.p_from && iso.slice(0, 10) <= a.p_to
      const m = new Map<string, Row>()
      const get = (b: string) => { let x = m.get(b); if (!x) { x = { bucket: b, revenue: 0, n_orders: 0, n_cancelled: 0, qty_in: 0, qty_out: 0 }; m.set(b, x) } return x }
      for (const o of db.orders) if (inR(o.created_at)) { const x = get(key(o.created_at)); if (o.status === 'annulee') x.n_cancelled++; else { x.n_orders++; x.revenue += o.total } }
      for (const mv of db.stock_movements) if (inR(mv.created_at)) { const x = get(key(mv.created_at)); if (mv.qty > 0) x.qty_in += mv.qty; else x.qty_out -= mv.qty }
      return delay(ok([...m.values()].sort((x, y) => (x.bucket < y.bucket ? -1 : 1))))
    }
    case 'admin_stats_hours': {
      if (!admin) return ok([])
      const day = String(a.p_day)
      const m = new Map<number, Row>()
      const get = (h: number) => { let x = m.get(h); if (!x) { x = { hour: h, revenue: 0, n_orders: 0, n_cancelled: 0, qty_in: 0, qty_out: 0 }; m.set(h, x) } return x }
      for (const o of db.orders) if (o.created_at.slice(0, 10) === day) { const x = get(Number(o.created_at.slice(11, 13))); if (o.status === 'annulee') x.n_cancelled++; else { x.n_orders++; x.revenue += o.total } }
      for (const mv of db.stock_movements) if (mv.created_at.slice(0, 10) === day) { const x = get(Number(mv.created_at.slice(11, 13))); if (mv.qty > 0) x.qty_in += mv.qty; else x.qty_out -= mv.qty }
      return delay(ok([...m.values()].sort((x, y) => x.hour - y.hour)))
    }
    case 'admin_stats_first_date': {
      if (!admin) return ok(null)
      const all = [...db.orders.map((o) => o.created_at), ...db.stock_movements.map((m) => m.created_at)].sort()
      return ok(all[0]?.slice(0, 10) ?? null)
    }
    case 'admin_save_payment_method': {
      if (!admin) return need()!
      const list = (db.payment_methods ??= [])
      const net = String(a.p_network ?? ''); const label = String(a.p_label ?? '').trim().slice(0, 40)
      if (!['orange', 'mtn', 'moov', 'wave', 'autre'].includes(net)) return fail('INVALID_NETWORK')
      if (label.length < 2 || label.toLowerCase() === 'paiement à la livraison') return fail('INVALID_LABEL')
      if (list.some((m) => m.id !== a.p_id && String(m.label).toLowerCase() === label.toLowerCase())) return fail('DUPLICATE_LABEL')
      const fields = { network: net, label, number: String(a.p_number ?? '').trim().slice(0, 30) || null, account_name: String(a.p_account_name ?? '').trim().slice(0, 60) || null, updated_at: iso() }
      if (!a.p_id) {
        const m = { id: uuid(), ...fields, active: !!a.p_active, sort: list.reduce((x, y) => Math.max(x, Number(y.sort) + 1), 0), created_at: iso() }
        list.push(m); return out(m)
      }
      const m = list.find((x) => x.id === a.p_id); if (!m) return fail('NOT_FOUND')
      Object.assign(m, fields, a.p_active == null ? {} : { active: !!a.p_active }); return out(m)
    }
    case 'check_promo_code': {
      const me = uid(); if (!me) return delay(ok({ ok: false, error: 'NOT_AUTH' }))
      const att = (db.promo_attempts ??= []).filter((x) => Date.parse(x.at) > Date.now() - 86400000)
      db.promo_attempts = att
      if (att.filter((x) => x.user_id === me && Date.parse(x.at) > Date.now() - 600000).length >= 10) return delay(ok({ ok: false, error: 'RATE_LIMIT' }))
      const pe = promoEval(db, String(a.p_code ?? '').slice(0, 30), me, Math.max(0, Math.round(Number(a.p_subtotal) || 0)))
      if (!pe.code) { att.push({ user_id: me, at: iso() }); return out({ ok: false, error: pe.error ?? 'INVALID' }) }
      return out({ ok: true, code: pe.code, discount: pe.discount, label: pe.label })
    }
    case 'admin_list_promo_codes': {
      if (!admin) return need()!
      const live = db.orders.filter((o) => o.status !== 'annulee')
      const list = [...(db.promo_codes ?? [])].sort((x, y) => Number(y.active) - Number(x.active) || String(y.created_at).localeCompare(String(x.created_at)))
      return out(list.map((pc) => { const os = live.filter((o) => o.promo_code === pc.code); return { ...pc, uses: os.length, total_discount: os.reduce((t, o) => t + Number(o.discount || 0), 0) } }))
    }
    case 'admin_save_promo_code': {
      if (!admin) return need()!
      const list = (db.promo_codes ??= [])
      const code = String(a.p_code ?? '').trim().toUpperCase(); const kind = String(a.p_kind ?? ''); const value = Math.round(Number(a.p_value) || 0)
      if (!/^[A-Z0-9]{4,20}$/.test(code)) return fail('INVALID_CODE')
      if (!['percent', 'fixed'].includes(kind)) return fail('INVALID_KIND')
      if (value <= 0 || (kind === 'percent' && value > 90) || value > 1000000) return fail('INVALID_VALUE')
      if (a.p_starts_at && a.p_ends_at && Date.parse(a.p_ends_at) <= Date.parse(a.p_starts_at)) return fail('INVALID_DATES')
      const ex = list.find((x) => x.code === code)
      if (ex && a.p_is_new !== false) return fail('DUPLICATE_CODE')
      const fields = { code, kind, value, min_subtotal: Math.max(0, Math.round(Number(a.p_min_subtotal) || 0)), max_discount: Number(a.p_max_discount) || null,
        first_order_only: !!a.p_first_order_only, once_per_customer: a.p_once_per_customer !== false, max_uses: Number(a.p_max_uses) || null,
        starts_at: a.p_starts_at || null, ends_at: a.p_ends_at || null, active: a.p_active !== false, note: String(a.p_note ?? '').trim().slice(0, 200) || null, updated_at: iso() }
      if (ex) { Object.assign(ex, fields); return out(ex) }
      const r = { ...fields, created_at: iso() }; list.push(r); return out(r)
    }
    case 'admin_set_promo_active': {
      if (!admin) return need()!
      const r = (db.promo_codes ?? []).find((x) => x.code === String(a.p_code ?? '').trim().toUpperCase())
      if (r) { r.active = !!a.p_active; r.updated_at = iso() }
      return out(!!r)
    }
    case 'admin_delete_promo_code': {
      if (!admin) return need()!
      const list = (db.promo_codes ??= []); const i = list.findIndex((x) => x.code === String(a.p_code ?? '').trim().toUpperCase())
      if (i >= 0) list.splice(i, 1)
      return out(i >= 0)
    }
    case 'admin_delete_payment_method': {
      if (!admin) return need()!
      const list = (db.payment_methods ??= []); const i = list.findIndex((x) => x.id === a.p_id)
      if (i >= 0) list.splice(i, 1)
      return out(i >= 0)
    }
    case 'admin_create_category': {
      if (!admin) return need()!
      const id = String(a.p_id ?? ''); const nm = String(a.p_name ?? '').trim()
      if (!/^[a-z0-9][a-z0-9-]{1,39}$/.test(id) || nm.length < 2 || nm.length > 60) return fail('INVALID_CATEGORY')
      if (db.catalog_categories.some((c) => c.id === id || String(c.name).toLowerCase() === nm.toLowerCase())) return fail('CATEGORY_EXISTS')
      const c = { id, name: nm, tagline: String(a.p_tagline ?? '').trim(), custom: true, created_at: iso() }
      db.catalog_categories.push(c); return out(c)
    }
    case 'admin_create_product': {
      if (!admin) return need()!
      const nm = String(a.p_name ?? '').trim(); const imgs: string[] = a.p_images ?? []
      if (nm.length < 2 || nm.length > 90) return fail('INVALID_NAME')
      if (!db.catalog_categories.some((c) => c.id === a.p_category)) return fail('INVALID_CATEGORY')
      if (!(a.p_price >= 100 && a.p_price <= 10000000)) return fail('INVALID_PRICE')
      if (a.p_compare_at != null && a.p_compare_at <= a.p_price) return fail('INVALID_COMPARE_AT')
      if (!(a.p_stock >= 0 && a.p_stock <= 100000)) return fail('INVALID_STOCK')
      if (imgs.length < 1 || imgs.length > 6) return fail('INVALID_IMAGES')
      const n = db.catalog_products.filter((x) => x.custom).length + 1
      const id = 'n' + String(n).padStart(3, '0')
      const slug = (String(a.p_slug ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 70).replace(/^-+|-+$/g, '') || 'produit') + '-' + id
      const c: Row = { id, name: nm, category: a.p_category, price: a.p_price, compare_at: a.p_compare_at ?? null, active: true, stock: 0, low_stock_threshold: a.p_low ?? 5, updated_at: iso(),
        custom: true, slug, description: String(a.p_description ?? '').trim(), images: imgs, sizes: a.p_sizes?.length ? a.p_sizes : null, colors: a.p_colors?.length ? a.p_colors : null, gender: a.p_gender ?? 'Unisexe', created_at: iso() }
      db.catalog_products.push(c)
      if (a.p_stock > 0) moveStock(db, id, a.p_stock, 'entree', 'Nouveau produit ajouté à la boutique', null)
      return out(c)
    }
    case 'admin_stock_move': {
      if (!admin) return need()!
      const c = db.catalog_products.find((x) => x.id === a.p_id); if (!c) return fail('NOT_FOUND')
      const delta = a.p_kind === 'entree' ? a.p_qty : a.p_kind === 'sortie' ? -a.p_qty : a.p_qty - c.stock
      if (a.p_kind === 'sortie' && a.p_qty > c.stock) return fail('INSUFFICIENT_STOCK')
      moveStock(db, c.id, delta, a.p_kind, a.p_note ?? null, null); return out(c)
    }
    case 'admin_set_client_blocked': {
      if (!admin) return need()!
      const u = db.users.find((x) => x.id === a.p_user); if (!u || u.id === uid() || db.admins.includes(u.id)) return fail('NOT_ALLOWED')
      u.blocked = !!a.p_blocked; return out(null)
    }
    case 'admin_set_admin': {
      if (!admin) return need()!
      if (a.p_user === uid()) return fail('NOT_ALLOWED')
      db.admins = db.admins.filter((x) => x !== a.p_user); if (a.p_admin) db.admins.push(a.p_user); return out(null)
    }
    case 'admin_delete_client': {
      if (!admin) return need()!
      if (a.p_user === uid() || db.admins.includes(a.p_user)) return fail('NOT_ALLOWED')
      db.users = db.users.filter((x) => x.id !== a.p_user); db.profiles = db.profiles.filter((x) => x.id !== a.p_user)
      db.orders.forEach((o) => { if (o.user_id === a.p_user) o.user_id = null }); return out(null)
    }
    case 'admin_set_request_status': {
      if (!admin) return need()!
      const r = db.whatsapp_requests.find((x) => x.id === a.p_request); if (r) { r.status = a.p_status; if (a.p_status === 'envoye') r.sent_at = iso() }
      return out(null)
    }
    case 'admin_prepare_reset': {
      if (!admin) return need()!
      const r = db.whatsapp_requests.find((x) => x.id === a.p_request); if (!r || r.status !== 'en_attente') return fail('ALREADY')
      const code = String(Math.floor(100000 + Math.random() * 900000)); const exp = iso(-30 * 60_000)
      Object.assign(r, { status: 'envoye', sent_at: iso(), code_expires_at: exp, code })
      const pp = db.profiles.find((x) => x.id === r.user_id); rlog(db, r.user_id, shortName(pp?.first_name, pp?.last_name), 'whatsapp', 'envoye', 'Code envoyé sur WhatsApp par le gérant')
      return out({ code, expires_at: exp })
    }
    case 'cancel_order': {
      const o = db.orders.find((x) => x.id === a.p_order_id && x.user_id === uid()); if (!o) return fail('ORDER_NOT_FOUND')
      if (o.status === 'annulee') return fail('ALREADY_CANCELLED')
      if (['expediee', 'livree'].includes(o.status)) return fail('ALREADY_SHIPPED')
      if (Date.now() - new Date(o.created_at).getTime() > D) return fail('CANCEL_WINDOW_EXPIRED')
      cancelOrder(db, o, a.p_reason ?? null); return out({ id: o.id, status: o.status, cancelled_at: o.cancelled_at, cancel_reason: o.cancel_reason })
    }
    case 'cancel_guest_order': {
      const o = db.orders.find((x) => x.id === a.p_order_id && digits(x.customer?.phone) === digits(a.p_phone))
      if (!o) return out({ ok: false, error: 'ORDER_NOT_FOUND' })
      if (o.status === 'annulee') return out({ ok: false, error: 'ALREADY_CANCELLED' })
      if (['expediee', 'livree'].includes(o.status)) return out({ ok: false, error: 'ALREADY_SHIPPED' })
      if (Date.now() - new Date(o.created_at).getTime() > D) return out({ ok: false, error: 'CANCEL_WINDOW_EXPIRED' })
      cancelOrder(db, o, a.p_reason ?? null); return out({ ok: true, status: o.status, cancelled_at: o.cancelled_at, cancel_reason: o.cancel_reason })
    }
    case 'request_order_whatsapp': {
      const p = uid() ? db.profiles.find((x) => x.id === uid()) : null
      const phone = a.p_phone || p?.contact_phone || p?.phone
      if (!phone) return out({ ok: false, error: 'NO_PHONE' })
      db.whatsapp_requests.unshift({ id: uuid(), kind: a.p_kind, user_id: uid() ?? null, phone, customer_name: a.p_payload?.name ?? (p ? `${p.first_name} ${p.last_name}` : null), order_id: a.p_order_id, payload: { ...a.p_payload, source: uid() ? 'compte' : 'invite' }, status: 'en_attente', code_expires_at: null, created_at: iso(), sent_at: null })
      return out({ ok: true, phone })
    }
    case 'request_password_reset_whatsapp': {
      const id = String(a.p_identifier ?? '').trim().toLowerCase()
      const d = digits(id)
      const p = db.profiles.find((x) => (x.email && x.email === id) || (d.length === 10 && (digits(x.phone) === d || digits(x.contact_phone) === d)))
      if (p) {
        const u = db.users.find((x) => x.id === p.id)
        if (p.contact_phone || p.phone) rlog(db, p.id, shortName(p.first_name, p.last_name), 'whatsapp', 'demande', 'Demande de code WhatsApp')
        if (p.contact_phone || p.phone) db.whatsapp_requests.unshift({ id: uuid(), kind: 'reset_password', user_id: p.id, phone: p.contact_phone || p.phone, customer_name: `${p.first_name} ${p.last_name}`, order_id: null, payload: { email: u?.email }, status: 'en_attente', code_expires_at: null, created_at: iso(), sent_at: null })
        else return out({ ok: true, no_whatsapp: true })
      }
      return out({ ok: true })
    }
    default: return fail(`Fonction indisponible en démo : ${name}`)
  }
}

// ───────────── Auth ─────────────
const auth = {
  getSession: () => Promise.resolve({ data: { session }, error: null }),
  onAuthStateChange: (cb: (e: string, s: any) => void) => { listeners.add(cb); return { data: { subscription: { unsubscribe: () => listeners.delete(cb) } } } },
  signInWithPassword: async ({ email, password }: { email: string; password: string }) => {
    await new Promise((r) => setTimeout(r, 250))
    const db = load(); const e = email.toLowerCase()
    let u = db.users.find((x) => x.email === e)
    // Connexion avec le numéro de téléphone d’un compte créé par e-mail (ex. Aya : 07 …)
    if (!u && e.endsWith('@tel.yvesstore.ci')) {
      const d = e.split('@')[0].slice(-10)
      const p = db.profiles.find((x) => [x.phone, x.contact_phone].some((ph) => String(ph ?? '').replace(/\D/g, '').slice(-10) === d))
      if (p) u = db.users.find((x) => x.id === p.id)
    }
    // Aperçu hors ligne : l’e-mail gérant est accepté avec le mot de passe saisi (rien n’est envoyé sur Internet)
    if (u && u.password === '' && password.length > 0) u.password = password
    // Compte de démonstration modifié/supprimé/suspendu lors d’essais (ex. Aya) : réparé avec Client2026
    if ((!u || u.password !== password || u.blocked) && password.trim().toLowerCase() === DEMO_PASSWORD.toLowerCase()) {
      const fresh = seed(); let fu = fresh.users.find((x) => x.email === e)
      if (!fu && u) fu = fresh.users.find((x) => x.email === u!.email)
      if (fu && fu.password === DEMO_PASSWORD) {
        if (!u) { db.users.push({ ...fu }); const fp = fresh.profiles.find((x) => x.id === fu!.id); if (fp && !db.profiles.some((x) => x.id === fp.id)) db.profiles.push({ ...fp }); u = db.users.find((x) => x.id === fu!.id) }
        if (u) { u.password = password; u.blocked = false }
      }
    }
    if (!u || u.password !== password) return { data: { session: null, user: null }, error: { message: 'Invalid login credentials' } }
    if (u.blocked) return { data: { session: null, user: null }, error: { message: 'User is banned' } }
    u.last_sign_in_at = iso(); save()
    const s = makeSession(u); setSession(s, 'SIGNED_IN'); return { data: { session: s, user: s.user }, error: null }
  },
  signUp: async ({ email, password, options }: { email: string; password: string; options?: { data?: Row } }) => {
    await new Promise((r) => setTimeout(r, 250))
    const db = load(); const e = email.toLowerCase()
    if (db.users.some((x) => x.email === e)) return { data: { user: { identities: [] }, session: null }, error: null }
    const m = options?.data ?? {}
    const u: DemoUser = { id: uuid(), email: e, password, blocked: false, created_at: iso(), last_sign_in_at: iso() }
    db.users.push(u)
    db.profiles.push({ id: u.id, first_name: m.first_name ?? '', last_name: m.last_name ?? '', email: m.signup_method === 'phone' ? null : e, phone: m.phone ?? null, signup_method: m.signup_method ?? 'email', city: null, commune: null, address: null, birth_year: null, birth_date: null, contact_phone: m.phone ?? null, newsletter: !!m.newsletter, created_at: iso() })
    if (e === DEMO_GERANT.email) db.admins.push(u.id)
    save()
    const s = makeSession(u); setSession(s, 'SIGNED_IN'); return { data: { user: s.user, session: s }, error: null }
  },
  signOut: async () => { setSession(null, 'SIGNED_OUT'); return { error: null } },
  updateUser: async ({ password }: { password?: string }) => {
    const u = load().users.find((x) => x.id === uid()); if (!u) return { data: null, error: { message: 'not authenticated' } }
    if (password) { if (password === u.password) return { data: null, error: { message: 'same password' } }; u.password = password; save() }
    return { data: { user: session.user }, error: null }
  },
  resetPasswordForEmail: async () => ({ data: {}, error: null }),
}

const functions = {
  invoke: async (name: string, { body }: { body: Row }) => {
    if (name === 'announce-news') {
      // Aperçu hors ligne : aucun e-mail réel — comme le vrai site sans domaine vérifié (aperçu au gérant)
      await new Promise((r) => setTimeout(r, 400))
      if (!isAdmin()) return { data: null, error: { message: 'FORBIDDEN' } }
      const db = load(); const r = (db.announcements ?? []).find((x) => x.id === body.id)
      if (!r || r.status !== 'publiee') return { data: { ok: false, error: 'NOT_FOUND' }, error: null }
      const n = newsAudience(db).filter((x) => x.email).length
      if (r.email_status !== 'envoye') { r.email_status = 'test'; r.email_count = 0; r.email_error = null }
      save(); return { data: { ok: true, mode: 'test', audience: n }, error: null }
    }
    if (name === 'email-reset-password') {
      const db = load()
      if (body.action === 'done') {
        const me = uid(); const p = db.profiles.find((x) => x.id === me); if (!me) return { data: { ok: false }, error: null }
        const sent = db.password_reset_log.find((x) => x.user_id === me && x.channel === 'email' && x.event === 'envoye' && Date.now() - new Date(x.created_at).getTime() < 3 * H)
        if (!sent) return { data: { ok: false }, error: null }
        rlog(db, me, shortName(p?.first_name, p?.last_name), 'email', 'reussi', 'Mot de passe changé avec le lien e-mail'); save()
        return { data: { ok: true }, error: null }
      }
      await new Promise((r) => setTimeout(r, 500))
      const e = String(body.email ?? '').trim().toLowerCase(); const p = db.profiles.find((x) => x.email && x.email === e)
      if (!p) return { data: { ok: true, configured: true }, error: null }
      const n = shortName(p.first_name, p.last_name)
      const recent = db.password_reset_log.filter((x) => x.user_id === p.id && x.channel === 'email' && x.event === 'demande' && Date.now() - new Date(x.created_at).getTime() < H).length
      if (recent >= 3) { rlog(db, p.id, n, 'email', 'limite', 'Plus de 3 demandes en 1 heure'); save(); return { data: { ok: false, error: 'Trop de demandes. Réessayez dans une heure ou demandez un code sur WhatsApp.' }, error: null } }
      rlog(db, p.id, n, 'email', 'demande', 'Demande de lien par e-mail'); rlog(db, p.id, n, 'email', 'envoye', 'Lien envoyé automatiquement par e-mail'); save()
      return { data: { ok: true, configured: true }, error: null }
    }
    if (name !== 'wa-reset-password') return { data: null, error: { message: 'unknown' } }
    const db = load(); const id = String(body.identifier ?? '').trim().toLowerCase(); const d = digits(id)
    const p = db.profiles.find((x) => (x.email && x.email === id) || (d.length === 10 && (digits(x.phone) === d || digits(x.contact_phone) === d)))
    const r = p && db.whatsapp_requests.find((x) => x.kind === 'reset_password' && x.user_id === p.id && x.code === body.code && x.status === 'envoye' && new Date(x.code_expires_at).getTime() > Date.now())
    if (!p || !r) {
      const open = p && db.whatsapp_requests.find((x) => x.kind === 'reset_password' && x.user_id === p.id && x.status === 'envoye')
      if (p && open) { open.attempts = (open.attempts ?? 0) + 1; rlog(db, p.id, shortName(p.first_name, p.last_name), 'whatsapp', 'echec', `Code incorrect (tentative ${open.attempts}/5)`); save() }
      return { data: { ok: false, error: 'Code incorrect ou expiré. Demandez un nouveau code.' }, error: null }
    }
    const u = db.users.find((x) => x.id === p.id)!; u.password = body.password; r.status = 'traite'; r.code = null
    rlog(db, p.id, shortName(p.first_name, p.last_name), 'whatsapp', 'reussi', 'Mot de passe changé avec le code WhatsApp'); save()
    return { data: { ok: true }, error: null }
  },
}

// Photos envoyées depuis le back-office : gardées en mémoire (data URL) dans l’aperçu
const files = new Map<string, string>()
const storage = {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  from: (_bucket: string) => ({
    upload: (path: string, blob: Blob) => new Promise<{ data: unknown; error: { message: string } | null }>((res) => {
      if (!isAdmin()) return res({ data: null, error: { message: 'new row violates row-level security policy' } })
      const fr = new FileReader(); fr.onload = () => { files.set(path, String(fr.result)); res({ data: { path }, error: null }) }; fr.onerror = () => res({ data: null, error: { message: 'Lecture impossible' } }); fr.readAsDataURL(blob)
    }),
    getPublicUrl: (path: string) => ({ data: { publicUrl: files.get(path) ?? '' } }),
  }),
}

export function createDemoClient() {
  return { from: (t: string) => new Query(t as keyof DB), rpc, auth, functions, storage }
}
