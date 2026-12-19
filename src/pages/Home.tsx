import { AnimatePresence, motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, Clock, Droplets, Flame, Footprints, Gem, Gift, Hash, MapPin, MessageCircle, PackageCheck, ShieldCheck, Shirt, Smartphone, Sparkles, Tag, Truck, Wallet, Zap } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CouponTicket, coupons } from '../components/Floating'
import ProductCard from '../components/ProductCard'
import { Img, Page } from '../components/ui'
import { shortCat } from '../data/nav'
import { categories, isFlash, products, type AgeGroup, type Product } from '../data/products'
import { WA_CLIENT_LINK } from '../lib/contact'
import { cn, fcfa, ONLINE_PAY_NOTE } from '../lib/format'
import { mmSummary, useActivePayments } from '../lib/payments'
import { useRecent } from '../store'

/* ───────────────────────── Carrousel principal (bannières Kosmos, sans photo produit) ───────────────────────── */
const slides = [
  { eyebrow: 'Bienvenue chez Kosmos', title: 'Tout votre style, un seul endroit', sub: 'Mode, chaussures, bijoux, accessoires de téléphone et soins cheveux, livrés partout en Côte d’Ivoire.', cta: 'Découvrir la boutique', to: '/boutique', bg: 'from-[#0A1A3F] via-[#13254F] to-[#24365F]', glow: 'bg-gold/40' },
  { eyebrow: 'Livraison', title: 'Partout en Côte d’Ivoire', sub: 'Expédié depuis Oupoyo (axe Soubré – Méagui). Frais confirmés par appel ou WhatsApp selon votre ville.', cta: 'Commander', to: '/boutique', bg: 'from-[#C2470A] via-[#EE6A10] to-[#FDB52B]', glow: 'bg-white/25' },
  { eyebrow: 'Code KOSMOS10', title: '-10 % sur votre commande', sub: 'Saisissez le code KOSMOS10 au moment de payer. Valable sur toute la boutique.', cta: 'J’en profite', to: '/boutique', bg: 'from-[#13254F] via-[#0A1A3F] to-[#3a1d0b]', glow: 'bg-gold-light/40' },
  { eyebrow: 'Paiement facile', title: 'Payez à la livraison', sub: `${ONLINE_PAY_NOTE}. Vous réglez simplement à la réception de votre colis.`, cta: 'Voir la boutique', to: '/boutique', bg: 'from-[#0A1A3F] via-[#24365F] to-[#C2470A]', glow: 'bg-gold/30' },
]

function HeroCarousel() {
  const [i, setI] = useState(0)
  const [paused, setPaused] = useState(false)
  useEffect(() => { if (paused) return; const t = setInterval(() => setI((x) => (x + 1) % slides.length), 5200); return () => clearInterval(t) }, [paused])
  const { methods } = useActivePayments()
  const base = slides[i]
  // Les réseaux Mobile Money ne sont cités que s’ils sont activés par le gérant
  const s = base.eyebrow === 'Paiement facile' && methods.length ? { ...base, sub: `Ou par ${mmSummary(methods)}. ${ONLINE_PAY_NOTE}.` } : base
  return (
    <div className="group relative aspect-[16/10] overflow-hidden rounded-xl bg-ink sm:aspect-[21/9] lg:aspect-auto lg:h-full" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <AnimatePresence initial={false}>
        <motion.div key={i} className={cn('absolute inset-0 bg-gradient-to-br', s.bg)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.8 }}>
          <div className={cn('absolute -right-16 -top-20 h-72 w-72 rounded-full blur-3xl sm:h-96 sm:w-96', s.glow)} />
          <div className="absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-white/10 blur-3xl" />
          <div className="absolute inset-y-0 right-[6%] hidden items-center sm:flex">
            <motion.div initial={{ opacity: 0, scale: 0.9, rotate: -4 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} transition={{ delay: 0.2, duration: 0.7 }} className="grid aspect-square h-[clamp(120px,22vw,250px)] place-items-center rounded-[28%] bg-white p-[9%] shadow-2xl shadow-black/30">
              <img src="/logo-kosmos.png" alt="Kosmos" className="h-full w-full object-contain" />
            </motion.div>
          </div>
          <div className="absolute inset-0 flex flex-col justify-center px-6 text-white sm:px-12 sm:pr-[40%] lg:px-14 lg:pr-[42%]">
            <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }} className="w-fit rounded-full bg-white px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-ink sm:text-xs">{s.eyebrow}</motion.p>
            <motion.h1 initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }} className="mt-2 text-[30px] font-black leading-[1.02] tracking-tight sm:mt-3 sm:text-5xl lg:text-[56px]">{s.title}</motion.h1>
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }} className="mt-2 max-w-[18rem] text-xs text-white/85 sm:mt-3 sm:max-w-md sm:text-[15px]">{s.sub}</motion.p>
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }}>
              <Link to={s.to} className="mt-4 inline-flex rounded-full bg-white px-5 py-2 text-xs font-bold uppercase tracking-wider text-ink transition hover:bg-gold hover:text-white sm:mt-6 sm:px-7 sm:py-3 sm:text-sm">{s.cta}</Link>
            </motion.div>
          </div>
        </motion.div>
      </AnimatePresence>
      <button onClick={() => setI((i - 1 + slides.length) % slides.length)} className="absolute left-3 top-1/2 hidden h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/80 text-ink opacity-0 shadow transition group-hover:opacity-100 sm:grid" aria-label="Précédent"><ChevronLeft size={20} /></button>
      <button onClick={() => setI((i + 1) % slides.length)} className="absolute right-3 top-1/2 hidden h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/80 text-ink opacity-0 shadow transition group-hover:opacity-100 sm:grid" aria-label="Suivant"><ChevronRight size={20} /></button>
      <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5">
        {slides.map((_, k) => <button key={k} onClick={() => setI(k)} aria-label={`Diapositive ${k + 1}`} className={cn('h-1.5 rounded-full transition-all', k === i ? 'w-6 bg-white' : 'w-1.5 bg-white/50')} />)}
      </div>
    </div>
  )
}

/* ───────────────────────── Tuiles campagnes (remplies avec les articles du gérant) ───────────────────────── */
const tiles: { title: string; sub: string; icon: typeof Flame; color: string; to: string; pick: () => Product[] }[] = [
  { title: 'Tendances', sub: 'Les plus aimés', icon: Flame, color: 'text-red-600', to: '/boutique?tri=populaires', pick: () => [...products].sort((a, b) => (b.sold ?? 0) - (a.sold ?? 0) || a.addedDaysAgo - b.addedDaysAgo) },
  { title: 'Nouveautés', sub: 'Tout juste arrivés', icon: Sparkles, color: 'text-gold', to: '/boutique?tri=nouveautes', pick: () => [...products].sort((a, b) => a.addedDaysAgo - b.addedDaysAgo) },
  { title: 'Petits prix', sub: 'Moins de 10 000 F', icon: Wallet, color: 'text-gold-dark', to: '/boutique?prix=10000', pick: () => products.filter((p) => p.price < 10000).sort((a, b) => a.price - b.price) },
]

function CampaignTiles({ className = '' }: { className?: string }) {
  if (!products.length) return <ComingSoonSide />
  return (
    <div className={cn('no-scrollbar -mx-5 flex gap-3 overflow-x-auto px-5 sm:mx-0 sm:grid sm:grid-cols-3 sm:px-0 lg:grid-cols-1 lg:gap-3', className)}>
      {tiles.map((t) => {
        const items = t.pick().slice(0, 3)
        return (
          <Link key={t.title} to={t.to} className="group w-[78%] shrink-0 rounded-xl bg-white p-3 shadow-sm ring-1 ring-ink/5 transition hover:shadow-md sm:w-auto">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-sm font-extrabold"><t.icon size={16} className={t.color} /> {t.title}</p>
              <span className="flex items-center text-[11px] text-ink-400 group-hover:text-ink">{t.sub} <ChevronRight size={13} /></span>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-1.5">
              {[0, 1, 2].map((k) => { const p = items[k]; return p ? (
                <div key={p.id}>
                  <div className="aspect-square overflow-hidden rounded-md bg-ivory-200"><Img src={p.images[0]} alt={p.name} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" /></div>
                  <p className={cn('mt-1 truncate text-[11px] font-bold lg:hidden', !!p.compareAt && 'text-red-600')}>{fcfa(p.price)}</p>
                </div>
              ) : (
                <div key={k} className="grid aspect-square place-items-center rounded-md bg-ivory-200"><t.icon size={18} className="text-ink/15" /></div>
              ) })}
            </div>
          </Link>
        )
      })}
    </div>
  )
}

/** Colonne de droite tant que la boutique n’a pas encore d’articles */
function ComingSoonSide() {
  const perks = [
    { icon: Truck, t: 'Livraison', d: 'Partout en Côte d’Ivoire' },
    { icon: Wallet, t: 'Paiement à la livraison', d: 'Paiement en ligne bientôt' },
    { icon: Gift, t: 'Code KOSMOS10', d: '-10 % sur votre commande' },
  ]
  return (
    <div className="hidden flex-col gap-3 rounded-xl bg-white p-4 shadow-sm ring-1 ring-ink/5 lg:flex">
      <p className="text-sm font-extrabold">Kosmos arrive ✨</p>
      {perks.map((x) => (
        <div key={x.t} className="flex items-center gap-3 rounded-lg bg-ivory-100 p-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink text-gold-light"><x.icon size={17} /></span>
          <div className="min-w-0"><p className="text-xs font-bold">{x.t}</p><p className="truncate text-[11px] text-ink-500">{x.d}</p></div>
        </div>
      ))}
      <Link to="/compte?mode=inscription" className="mt-auto rounded-full bg-ink px-4 py-2.5 text-center text-xs font-bold uppercase tracking-wider text-ivory transition hover:bg-gold">Être prévenu(e)</Link>
    </div>
  )
}

/* ───────────────────────── Icônes catégories ───────────────────────── */
const CAT_ICONS: Record<string, typeof Tag> = { accessoires: Smartphone, vetements: Shirt, chaussures: Footprints, bijoux: Gem, cheveux: Droplets }

function CategoryCircles() {
  const extra = [
    { id: 'promo', name: 'Promos', to: '/boutique?promo=1', badge: '%' },
    { id: 'new', name: 'Nouveautés', to: '/boutique?tri=nouveautes', badge: 'NEW' },
  ]
  return (
    <section className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-ink/5 sm:p-5">
      <div className="no-scrollbar -mx-4 overflow-x-auto px-4 sm:-mx-5 sm:px-5">
        <div className="flex w-max gap-x-3 sm:gap-x-5">
          {extra.map((e) => (
            <Link key={e.id} to={e.to} className="group flex w-[68px] flex-col items-center text-center sm:w-[84px]">
              <span className={cn('grid h-[60px] w-[60px] place-items-center rounded-full text-sm font-black sm:h-[76px] sm:w-[76px]', e.id === 'promo' ? 'bg-gradient-to-br from-gold-dark to-gold-light text-white' : 'bg-ink text-gold-light')}>{e.badge}</span>
              <span className="mt-1.5 line-clamp-2 text-[11px] leading-tight sm:text-xs">{e.name}</span>
            </Link>
          ))}
          {categories.map((c) => {
            const first = products.find((p) => p.category === c.id)
            const Icon = CAT_ICONS[c.id] ?? Tag
            return (
              <Link key={c.id} to={`/boutique?cat=${c.id}`} className="group flex w-[68px] flex-col items-center text-center sm:w-[84px]">
                <span className="grid h-[60px] w-[60px] place-items-center overflow-hidden rounded-full bg-ivory-200 ring-2 ring-transparent transition group-hover:ring-gold sm:h-[76px] sm:w-[76px]">
                  {first ? <Img src={first.images[0]} alt="" className="h-full w-full object-cover" /> : <Icon size={26} className="text-ink" strokeWidth={1.6} />}
                </span>
                <span className="mt-1.5 line-clamp-2 text-[11px] leading-tight group-hover:text-gold-dark sm:text-xs">{shortCat[c.id] ?? c.name}</span>
              </Link>
            )
          })}
        </div>
      </div>
    </section>
  )
}

/* ───────────────────────── Ventes flash ───────────────────────── */
function useCountdown() {
  const end = useMemo(() => { const d = new Date(); d.setHours(23, 59, 59, 999); return d.getTime() }, [])
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  const left = Math.max(0, end - now)
  return [Math.floor(left / 3.6e6), Math.floor((left / 6e4) % 60), Math.floor((left / 1000) % 60)].map((n) => String(n).padStart(2, '0'))
}

function Scroller({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const by = (d: number) => ref.current?.scrollBy({ left: d * ref.current.clientWidth * 0.8, behavior: 'smooth' })
  return (
    <div className="group/s relative">
      <div ref={ref} className={cn('no-scrollbar flex snap-x gap-2.5 overflow-x-auto sm:gap-3', className)}>{children}</div>
      <button onClick={() => by(-1)} className="absolute -left-3 top-[38%] hidden h-9 w-9 place-items-center rounded-full bg-white shadow-lg ring-1 ring-ink/5 transition hover:bg-ink hover:text-ivory lg:grid lg:opacity-0 lg:group-hover/s:opacity-100" aria-label="Précédent"><ChevronLeft size={18} /></button>
      <button onClick={() => by(1)} className="absolute -right-3 top-[38%] hidden h-9 w-9 place-items-center rounded-full bg-white shadow-lg ring-1 ring-ink/5 transition hover:bg-ink hover:text-ivory lg:grid lg:opacity-0 lg:group-hover/s:opacity-100" aria-label="Suivant"><ChevronRight size={18} /></button>
    </div>
  )
}

function FlashSale() {
  const [h, m, s] = useCountdown()
  const flash = products.filter(isFlash)
  if (!flash.length) return null
  return (
    <section className="overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-ink/5">
      <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-red-600 via-red-500 to-orange-400 px-4 py-2.5 text-white sm:px-5">
        <div className="flex items-center gap-2 sm:gap-4">
          <p className="flex items-center gap-1 text-base font-black italic tracking-tight sm:text-xl"><Zap size={20} className="fill-yellow-300 text-yellow-300" /> VENTES FLASH</p>
          <div className="flex items-center gap-1 text-xs font-semibold">
            <span className="hidden sm:inline">Se termine dans</span>
            {[h, m, s].map((v, k) => <span key={k} className="flex items-center gap-1"><span className="rounded bg-ink px-1.5 py-0.5 font-mono text-[13px] font-bold tabular-nums">{v}</span>{k < 2 && ':'}</span>)}
          </div>
        </div>
        <Link to="/boutique?flash=1" className="flex shrink-0 items-center text-xs font-bold hover:underline">Tout voir <ChevronRight size={15} /></Link>
      </div>
      <div className="p-3 sm:p-4">
        <Scroller>
          {flash.map((p) => <ProductCard key={p.id} p={p} flash className="w-[38%] shrink-0 snap-start sm:w-[23%] lg:w-[15.5%]" />)}
        </Scroller>
      </div>
    </section>
  )
}

/* ───────────────────────── Coupons ───────────────────────── */
function CouponBar() {
  return (
    <section className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-ink/5 sm:p-5">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm font-extrabold sm:text-base">🎁 Coupons du jour</p>
        <Link to="/compte?mode=inscription" className="text-xs font-semibold text-ink-500 hover:text-ink">Récupérer plus ›</Link>
      </div>
      <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-3 sm:px-0">
        {coupons.map((c) => <CouponTicket key={c.code} c={c} />)}
      </div>
    </section>
  )
}

/* ───────────────────────── Blocs promo « ACHETER » ───────────────────────── */
const promoBlocks: { title: string; sub: string; to: string; bg: string; f: (p: Product) => boolean }[] = [
  { title: 'Élégance Femme', sub: 'Notre sélection pour elle', to: '/boutique?genre=Femme', bg: 'bg-[#FDE9DA]', f: (p) => p.gender === 'Femme' },
  { title: 'Style Homme', sub: 'Notre sélection pour lui', to: '/boutique?genre=Homme', bg: 'bg-[#E3E8F2]', f: (p) => p.gender === 'Homme' },
  { title: 'Tech du quotidien', sub: 'Accessoires de téléphone', to: '/boutique?cat=accessoires', bg: 'bg-[#FFF1D6]', f: (p) => p.category === 'accessoires' },
]

function PromoBlocks() {
  const blocks = promoBlocks.map((b) => ({ ...b, list: products.filter(b.f) })).filter((b) => b.list.length > 0)
  if (!blocks.length) return null
  return (
    <section className={cn('grid gap-3', blocks.length === 2 ? 'md:grid-cols-2' : blocks.length === 3 && 'md:grid-cols-3')}>
      {blocks.map((b) => {
        const items = b.list.length >= 3 ? b.list.slice(1, 3) : b.list.slice(0, 2)
        return (
          <div key={b.title} className={cn('flex min-h-[200px] gap-2.5 rounded-xl p-2.5', b.bg)}>
            <Link to={b.to} className="group relative w-[42%] shrink-0 overflow-hidden rounded-lg bg-ink">
              <Img src={b.list[0].images[0]} alt={b.title} className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-3 text-white">
                <p className="text-lg font-extrabold leading-tight">{b.title}</p>
                <p className="mt-1 text-[10px] text-white/80">{b.sub}</p>
                <span className="mt-2 inline-block rounded-full bg-white px-3 py-1 text-[10px] font-black tracking-wider text-ink group-hover:bg-gold group-hover:text-white">ACHETER</span>
              </div>
            </Link>
            <div className="grid flex-1 grid-cols-2 gap-2">
              {items.map((p) => (
                <Link key={p.id} to={`/produit/${p.slug}`} className="group flex flex-col rounded-lg bg-white p-1.5">
                  <div className="relative aspect-[3/4] overflow-hidden rounded-md bg-ivory-200">
                    <Img src={p.images[0]} alt={p.name} className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                    {p.compareAt && p.compareAt > p.price && <span className="absolute left-0 top-1.5 rounded-r bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">-{Math.round((1 - p.price / p.compareAt) * 100)}%</span>}
                  </div>
                  <p className="mt-1.5 truncate text-[11.5px] text-ink-700">{p.name}</p>
                  <p className={cn('text-[13px] font-extrabold', !!p.compareAt && 'text-red-600')}>{fcfa(p.price)}</p>
                </Link>
              ))}
            </div>
          </div>
        )
      })}
    </section>
  )
}

/* ───────────────────────── Top tendances ───────────────────────── */
function TopTrends() {
  const trend = [...products].sort((a, b) => (b.sold ?? 0) - (a.sold ?? 0) || a.addedDaysAgo - b.addedDaysAgo).slice(0, 12)
  const tags = [...new Set(trend.map((p) => p.hashtag).filter((h): h is string => !!h))]
  const [tag, setTag] = useState<string | null>(null)
  const list = tag ? trend.filter((p) => p.hashtag === tag) : trend
  if (!trend.length) return null
  return (
    <section className="rounded-xl bg-gradient-to-b from-[#FFF1E4] to-white p-4 shadow-sm ring-1 ring-ink/5 sm:p-5">
      <div className="mb-3 flex items-center justify-between">
        <p className="flex items-center gap-1.5 text-base font-black italic sm:text-lg"><Sparkles size={18} className="text-gold" /> TOP TENDANCES</p>
        <Link to="/boutique?tri=populaires" className="flex items-center text-xs font-semibold text-ink-500 hover:text-ink">Voir plus <ChevronRight size={14} /></Link>
      </div>
      {tags.length > 0 && <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <button onClick={() => setTag(null)} className={cn('shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition', !tag ? 'bg-ink text-gold-light' : 'bg-white ring-1 ring-ink/10 hover:ring-ink')}>Tout</button>
        {tags.map((h) => (
          <button key={h} onClick={() => setTag(h)} className={cn('flex shrink-0 items-center gap-0.5 rounded-full px-3 py-1.5 text-xs font-bold transition', tag === h ? 'bg-ink text-gold-light' : 'bg-white text-gold-dark ring-1 ring-gold/30 hover:ring-gold')}>
            <Hash size={12} />{h.replace(/^#/, '')}
          </button>
        ))}
      </div>}
      <Scroller>
        {list.map((p, k) => <ProductCard key={p.id} p={p} trend rank={!tag && k < 3 ? k + 1 : undefined} className="w-[38%] shrink-0 snap-start sm:w-[23%] lg:w-[15.5%]" />)}
      </Scroller>
    </section>
  )
}

/* ───────────────────────── Récemment consultés ───────────────────────── */
function RecentlyViewed() {
  const ids = useRecent((s) => s.ids)
  const clear = useRecent((s) => s.clear)
  const list = ids.map((id) => products.find((p) => p.id === id)).filter(Boolean) as Product[]
  if (!list.length) return null
  return (
    <section className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-ink/5 sm:p-5">
      <div className="mb-3 flex items-center justify-between">
        <p className="flex items-center gap-1.5 text-sm font-extrabold sm:text-base"><Clock size={16} /> Récemment consultés</p>
        <button onClick={clear} className="text-xs font-semibold text-ink-400 hover:text-red-600">Effacer</button>
      </div>
      <Scroller>
        {list.map((p) => <ProductCard key={p.id} p={p} className="w-[30%] shrink-0 snap-start sm:w-[18%] lg:w-[12%]" />)}
      </Scroller>
    </section>
  )
}

/* ───────────────────────── Fil « Pour vous » ───────────────────────── */
const feedTabs: { id: string; label: string; filter?: (p: Product) => boolean; sort?: (a: Product, b: Product) => number }[] = [
  { id: 'reco', label: 'Pour vous', sort: (a, b) => Number(!!b.featured) - Number(!!a.featured) || (b.sold ?? 0) * b.rating - (a.sold ?? 0) * a.rating },
  { id: 'new', label: 'Nouveautés', sort: (a, b) => a.addedDaysAgo - b.addedDaysAgo },
  { id: 'promo', label: 'Promos', filter: (p) => !!p.compareAt },
  ...(['15-25', '25-50', '50-80'] as AgeGroup[]).map((a) => ({ id: a, label: `${a.replace('-', '–')} ans`, filter: (p: Product) => p.ages.includes(a) })),
  { id: 'cheap', label: 'Moins de 10 000 F', filter: (p) => p.price < 10000, sort: (a, b) => a.price - b.price },
]
const PAGE = 15

function ForYouFeed() {
  const [tab, setTab] = useState('reco')
  const [n, setN] = useState(PAGE)
  const sentinel = useRef<HTMLDivElement>(null)
  const t = feedTabs.find((x) => x.id === tab)!
  const filtered = products.filter(t.filter ?? (() => true))
  const list = t.sort ? [...filtered].sort(t.sort) : filtered
  useEffect(() => setN(PAGE), [tab])
  useEffect(() => {
    const el = sentinel.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) setN((x) => Math.min(x + 10, list.length)) }, { rootMargin: '400px' })
    io.observe(el)
    return () => io.disconnect()
  }, [list.length])

  return (
    <section>
      <div className="sticky top-[96px] z-20 -mx-5 bg-ivory-100/95 px-5 py-2.5 backdrop-blur sm:top-[112px] lg:top-[116px]">
        <div className="no-scrollbar flex gap-2 overflow-x-auto">
          {feedTabs.map((f) => (
            <button key={f.id} onClick={() => setTab(f.id)} className={cn('shrink-0 rounded-full px-4 py-2 text-[13px] font-semibold transition', tab === f.id ? 'bg-ink text-gold-light' : 'bg-white text-ink-700 ring-1 ring-ink/10 hover:ring-ink')}>
              {f.id === 'reco' && '✨ '}{f.label}
            </button>
          ))}
        </div>
      </div>
      {!list.length && <p className="mt-6 rounded-xl bg-white p-6 text-center text-sm text-ink-500 ring-1 ring-ink/5">Aucun article dans cette sélection pour l’instant.</p>}
      <motion.div key={tab} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-3 grid grid-cols-2 gap-x-2.5 gap-y-5 sm:grid-cols-3 sm:gap-x-3 md:grid-cols-4 xl:grid-cols-5">
        {list.slice(0, n).map((p) => <ProductCard key={p.id} p={p} />)}
      </motion.div>
      {!list.length ? null : n < list.length ? (
        <div ref={sentinel} className="mt-6 flex justify-center">
          <button onClick={() => setN((x) => x + 10)} className="rounded-full border border-ink px-8 py-2.5 text-xs font-bold uppercase tracking-wider hover:bg-ink hover:text-ivory">Voir plus</button>
        </div>
      ) : (
        <div className="mt-8 text-center">
          <p className="text-xs text-ink-400">Vous avez tout vu ✨ — {list.length} articles</p>
          <Link to="/boutique" className="mt-3 inline-block rounded-full bg-ink px-8 py-3 text-xs font-bold uppercase tracking-wider text-ivory hover:bg-gold hover:text-ink">Explorer toute la boutique</Link>
        </div>
      )}
    </section>
  )
}

/* ───────────────────────── Réassurance ───────────────────────── */
function TrustBar() {
  const { methods } = useActivePayments()
  const items = [
    { icon: Truck, t: 'Livraison', d: 'Partout en Côte d’Ivoire' },
    { icon: Wallet, t: 'Paiement à la livraison', d: methods.length ? `ou ${mmSummary(methods)}` : 'Paiement en ligne bientôt' },
    { icon: PackageCheck, t: 'Retour sous 2 jours', d: 'Quel que soit le motif' },
    { icon: ShieldCheck, t: 'Achat sécurisé', d: 'Produits vérifiés' },
    { icon: MapPin, t: 'Notre boutique', d: 'Oupoyo, axe Soubré – Méagui' },
    { icon: MessageCircle, t: 'Service client', d: 'Sur WhatsApp, 7 j/7' },
  ]
  return (
    <section className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 sm:mx-0 sm:grid sm:grid-cols-3 sm:px-0 lg:grid-cols-6">
      {items.map((i) => (
        <div key={i.t} className="flex min-w-[170px] items-center gap-2.5 rounded-xl bg-white p-3 ring-1 ring-ink/5">
          <i.icon size={22} className="shrink-0 text-gold-dark" />
          <div className="min-w-0"><p className="text-xs font-bold">{i.t}</p><p className="truncate text-[11px] text-ink-500">{i.d}</p></div>
        </div>
      ))}
    </section>
  )
}

/* ───────────────────────── Boutique encore vide ───────────────────────── */
function ComingSoon() {
  return (
    <section className="overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-ink/5">
      <div className="grid items-center gap-6 p-6 sm:grid-cols-[auto_1fr] sm:p-10">
        <div className="mx-auto grid h-28 w-28 place-items-center rounded-[28%] bg-ivory-100 p-3 ring-1 ring-ink/5 sm:h-36 sm:w-36"><img src="/logo-kosmos.png" alt="Kosmos" className="h-full w-full object-contain" /></div>
        <div className="text-center sm:text-left">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold-dark">Bientôt en ligne</p>
          <h2 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">Nos articles arrivent bientôt</h2>
          <p className="mt-2 max-w-xl text-sm text-ink-500">Kosmos prépare sa collection : vêtements, chaussures, bijoux, accessoires de téléphone et soins cheveux. Créez votre compte pour être prévenu(e) dès la mise en ligne, ou écrivez-nous sur WhatsApp pour toute demande.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2 sm:justify-start">
            <Link to="/compte?mode=inscription" className="rounded-full bg-ink px-6 py-3 text-xs font-bold uppercase tracking-wider text-ivory transition hover:bg-gold">Créer mon compte</Link>
            <a href={WA_CLIENT_LINK} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full border border-ink px-6 py-3 text-xs font-bold uppercase tracking-wider transition hover:bg-ink hover:text-ivory"><MessageCircle size={15} /> Nous écrire</a>
          </div>
        </div>
      </div>
    </section>
  )
}

export default function Home() {
  useEffect(() => { document.title = 'Kosmos — Mode, bijoux, accessoires & soins | Côte d’Ivoire' }, [])
  const empty = products.length === 0
  return (
    <Page>
      <div className="bg-ivory-100">
        <div className="container-x space-y-3 pb-10 pt-3 sm:space-y-4 sm:pt-4">
          <div className="grid gap-3 lg:h-[430px] lg:grid-cols-[1fr_280px] lg:gap-4">
            <HeroCarousel />
            <CampaignTiles />
          </div>
          <CategoryCircles />
          {empty ? (
            <>
              <ComingSoon />
              <CouponBar />
              <TrustBar />
            </>
          ) : (
            <>
              <FlashSale />
              <CouponBar />
              <PromoBlocks />
              <TopTrends />
              <RecentlyViewed />
              <TrustBar />
              <div className="pt-3">
                <h2 className="mb-1 text-center text-lg font-black tracking-tight sm:text-xl">✦ Pour vous ✦</h2>
                <ForYouFeed />
              </div>
            </>
          )}
        </div>
      </div>
    </Page>
  )
}
