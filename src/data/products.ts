export type CategoryId = 'accessoires' | 'vetements' | 'chaussures' | 'bijoux' | 'cheveux' | (string & {})
export type Gender = 'Homme' | 'Femme' | 'Unisexe'
export type AgeGroup = '15-25' | '25-50' | '50-80'

export interface Category {
  id: CategoryId
  name: string
  tagline: string
  image: string
}

export interface Product {
  id: string
  slug: string
  name: string
  category: CategoryId
  price: number
  compareAt?: number
  images: string[]
  rating: number
  reviewCount: number
  gender: Gender
  ages: AgeGroup[]
  colors?: { name: string; hex: string }[]
  sizes?: string[]
  sizeLabel?: string
  badge?: 'Nouveau' | 'Best-seller' | 'Édition limitée'
  short: string
  description: string
  details: string[]
  stock: number
  addedDaysAgo: number
  featured?: boolean
  sub?: string
  sold?: number
  flash?: boolean
  hashtag?: string
  /** Options qui changent le prix (ex. perruques : Longueur, Qualité) — fixées par le gérant */
  priceOptions?: PriceOption[]
  /** Ancien prix si le gérant a baissé le prix il y a moins de 14 jours (badge « Nouveau prix ») */
  previousPrice?: number
}

export interface PriceOption { group: string; choices: { label: string; delta: number }[] }

export interface Review {
  id: string
  productId: string
  author: string
  city: string
  age: number
  rating: number
  date: string
  title: string
  body: string
  verified: boolean
}

/** Image neutre Kosmos (article ou catégorie sans photo) */
export const PLACEHOLDER_IMG = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 400"><rect width="300" height="400" fill="#ECEFF5"/><text x="150" y="212" font-family="Arial,Helvetica,sans-serif" font-weight="800" letter-spacing="4" font-size="30" fill="#0A1A3F" text-anchor="middle">KOSMOS</text><rect x="120" y="228" width="60" height="4" rx="2" fill="#EE6A10"/></svg>')

/** Les 5 catégories de base. Elles restent vides tant que le gérant n’y a pas ajouté d’articles. */
export const categories: Category[] = [
  { id: 'accessoires', name: 'Accessoires de téléphone', tagline: 'Écouteurs, coques, chargeurs, montres', image: PLACEHOLDER_IMG },
  { id: 'vetements', name: 'Vêtements', tagline: 'Homme, femme, tous les styles', image: PLACEHOLDER_IMG },
  { id: 'chaussures', name: 'Chaussures', tagline: 'Baskets, mocassins, sandales', image: PLACEHOLDER_IMG },
  { id: 'bijoux', name: 'Chaînes, bracelets & bagues', tagline: 'Colliers, bracelets, bagues', image: PLACEHOLDER_IMG },
  { id: 'cheveux', name: 'Produits pour cheveux', tagline: 'Huiles, soins, perruques', image: PLACEHOLDER_IMG },
]

export const ageGroups: { id: AgeGroup; label: string }[] = [
  { id: '15-25', label: '15 – 25 ans' },
  { id: '25-50', label: '25 – 50 ans' },
  { id: '50-80', label: '50 – 80 ans' },
]

/**
 * Catalogue : vide au départ. Les articles sont ajoutés par le gérant depuis
 * l’espace gérant (« Nouvel article ») et chargés depuis Supabase (voir lib/catalog.ts).
 */
export const products: Product[] = []

/** Avis de départ : aucun (les vrais avis des clients viennent de Supabase) */
export const seedReviews: Review[] = []

export interface SubCategory { id: string; name: string; category: CategoryId; image: string }
/** Sous-catégories : aucune pour l’instant (les articles sont classés par catégorie) */
export const subcategories: SubCategory[] = []

/** Article en vente flash = marqué « flash » ou avec un prix barré (promotion) */
export const isFlash = (p: Product) => !!p.flash || (!!p.compareAt && p.compareAt > p.price)

export const getProduct = (slug: string) => products.find((p) => p.slug === slug)
export const getCategory = (id: CategoryId): Category => categories.find((c) => c.id === id) ?? { id, name: id, tagline: '', image: PLACEHOLDER_IMG }

export function ratingDistribution(p: Product): number[] {
  // Synthetic but consistent [5★,4★,3★,2★,1★] distribution matching rating
  const five = Math.round((p.rating - 4) * 100 * 0.92)
  const four = Math.max(0, 100 - five - 6)
  return [five, four, 4, 1, 1].map((v) => Math.max(0, v))
}
