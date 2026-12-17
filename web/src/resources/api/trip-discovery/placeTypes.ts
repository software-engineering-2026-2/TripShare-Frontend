import type { ExploreCard } from './contract';

/** Nome em português e duração típica de cada `placeType` do Explorar. */
const placeTypes: Record<string, { label: string; minutes: number }> = {
  MUSEUM: { label: 'Museu', minutes: 120 },
  CULTURAL_CENTER: { label: 'Centro cultural', minutes: 90 },
  WINERY: { label: 'Vinícola', minutes: 120 },
  VENUE: { label: 'Teatro e shows', minutes: 120 },
  RELIGIOUS: { label: 'Igreja e templo', minutes: 45 },
  BEACH: { label: 'Praia', minutes: 150 },
  NATURE: { label: 'Natureza', minutes: 180 },
  PARK: { label: 'Parque e praça', minutes: 90 },
  LANDMARK: { label: 'Ponto turístico', minutes: 60 },
  SHOPPING_MALL: { label: 'Shopping', minutes: 120 },
  MARKET: { label: 'Mercado', minutes: 60 },
  STORE: { label: 'Loja', minutes: 45 },
  RESTAURANT: { label: 'Restaurante', minutes: 90 },
  SNACK_BAR: { label: 'Lanchonete', minutes: 45 },
  BAR: { label: 'Bar', minutes: 90 },
  CAFE: { label: 'Café', minutes: 45 },
  BAKERY: { label: 'Padaria', minutes: 30 },
  DESSERT: { label: 'Doces e sorvetes', minutes: 30 },
};

const DEFAULT_MINUTES = 60;

export function placeTypeLabel(type?: string | null) {
  return type ? placeTypes[type]?.label : undefined;
}

/** Duração do catálogo ou, sem ela, a típica do tipo de lugar. */
export function suggestedDuration(
  card: Pick<ExploreCard, 'placeType' | 'estimatedDurationMinutes'>,
) {
  return (
    card.estimatedDurationMinutes ??
    (card.placeType ? placeTypes[card.placeType]?.minutes : undefined) ??
    DEFAULT_MINUTES
  );
}
