import type {
  GeneratedItinerary,
  TripDaySummary,
} from '../../../resources/api/days/contract';
import {
  generateTripDay,
  listTripDays,
} from '../../../resources/api/days/services';
import type { CreateTripItineraryInput } from '../../../resources/api/itineraries/contract';
import { createTripItinerary } from '../../../resources/api/itineraries/services';
import type {
  ExploreCard,
  ExploreFilters,
} from '../../../resources/api/trip-discovery/contract';
import {
  addTripCartItem,
  getTripExplore,
  updateTripCartItemTimeConstraint,
} from '../../../resources/api/trip-discovery/services';
import { toMinutes } from '../../../resources/api/trips/itinerary';
import { ApiError } from '../../../resources/client/http';

/** Duração sugerida quando o catálogo não informa a estimativa da visita. */
const typeDurations: Record<string, number> = {
  MUSEUM: 120,
  CULTURAL_CENTER: 90,
  WINERY: 120,
  VENUE: 120,
  RELIGIOUS: 45,
  BEACH: 150,
  NATURE: 180,
  PARK: 90,
  LANDMARK: 60,
  SHOPPING_MALL: 120,
  MARKET: 60,
  STORE: 45,
  RESTAURANT: 90,
  SNACK_BAR: 45,
  BAR: 90,
  CAFE: 45,
  BAKERY: 30,
  DESSERT: 30,
};

const foodTypes = new Set([
  'RESTAURANT',
  'SNACK_BAR',
  'CAFE',
  'BAKERY',
  'DESSERT',
]);

export const surprisePaces = [
  { value: 3, label: 'Leve', detail: '3 atrações por dia' },
  { value: 6, label: 'Médio', detail: '6 atrações por dia' },
  { value: 10, label: 'Intenso', detail: '10 atrações por dia' },
] as const;

export type SurprisePeriod = 'morning' | 'afternoon' | 'evening';

/**
 * Janelas usadas para garantir uma visita em cada período do dia. Batem com
 * os turnos da timeline (manhã até 12h, tarde até 18h, noite depois disso).
 */
export const surprisePeriods: Record<
  SurprisePeriod,
  { label: string; start: string; end: string; anchor: string }
> = {
  morning: { label: 'manhã', start: '08:00', end: '12:00', anchor: '09:30' },
  afternoon: { label: 'tarde', start: '12:00', end: '18:00', anchor: '14:30' },
  evening: { label: 'noite', start: '18:00', end: '22:30', anchor: '19:30' },
};
const periodOrder: SurprisePeriod[] = ['morning', 'afternoon', 'evening'];

/** Tipos que combinam com cada período, usados para desempatar a escolha. */
const preferredTypes: Record<SurprisePeriod, Set<string>> = {
  morning: new Set([
    'MUSEUM',
    'CULTURAL_CENTER',
    'PARK',
    'NATURE',
    'BEACH',
    'LANDMARK',
    'RELIGIOUS',
    'MARKET',
    'BAKERY',
    'CAFE',
  ]),
  afternoon: new Set([
    'MUSEUM',
    'CULTURAL_CENTER',
    'LANDMARK',
    'SHOPPING_MALL',
    'STORE',
    'WINERY',
    'BEACH',
    'PARK',
    'RESTAURANT',
  ]),
  evening: new Set(['BAR', 'VENUE', 'RESTAURANT']),
};
/** Sem horário conhecido, só estes tipos são considerados abertos à noite. */
const nightTypes = new Set(['BAR', 'VENUE', 'RESTAURANT']);

/** Janela diária mínima para caber manhã, tarde e noite. */
export const SURPRISE_DEPARTURE = '08:00';
export const SURPRISE_RETURN = '23:00';
const TRAVEL_ALLOWANCE_MIN = 20;
const MIN_VISIT_MIN = 30;
/** Consultas extras ao Explorar, por categoria, quando faltam atrações. */
const MAX_EXTRA_QUERIES = 6;

export interface SurpriseDay {
  id: string;
  date: string;
}

export interface SurprisePick {
  dayId: string;
  card: ExploreCard;
  /** Período garantido por uma janela de horário; ausente quando livre. */
  period?: SurprisePeriod;
}

export function surpriseDuration(card: ExploreCard) {
  const typical = card.placeType ? typeDurations[card.placeType] : undefined;
  return card.estimatedDurationMinutes ?? typical ?? 60;
}

/** Limita a visita para que todas as atrações do ritmo caibam no dia. */
export function visitDuration(card: ExploreCard, perDay: number) {
  const window = toMinutes(SURPRISE_RETURN) - toMinutes(SURPRISE_DEPARTURE);
  const cap = Math.floor(
    (window - (perDay - 1) * TRAVEL_ALLOWANCE_MIN) / perDay,
  );
  return Math.max(MIN_VISIT_MIN, Math.min(surpriseDuration(card), cap));
}

/** Dia da semana ISO (1 = segunda, 7 = domingo), como em `openingHours`. */
function isoWeekday(date: string) {
  const [year, month, day] = date.split('-').map(Number);
  const weekday = new Date(year, month - 1, day).getDay();
  return weekday === 0 ? 7 : weekday;
}

function opensOn(card: ExploreCard, weekday: number) {
  return (
    card.openingHours.length === 0 ||
    card.openingHours.some((hours) => hours.weekday === weekday)
  );
}

function openAt(card: ExploreCard, weekday: number, time: string) {
  const minute = toMinutes(time);
  return card.openingHours.some(({ weekday: day, opensAt, closesAt }) => {
    if (day !== weekday) return false;
    const opens = toMinutes(opensAt);
    const closes = toMinutes(closesAt);
    return closes <= opens
      ? minute >= opens || minute < closes
      : minute >= opens && minute < closes;
  });
}

/** 0 = não serve; 1 = serve; 2 = serve e combina com o período. */
function periodScore(
  card: ExploreCard,
  weekday: number,
  period: SurprisePeriod,
) {
  const open =
    card.openingHours.length > 0
      ? openAt(card, weekday, surprisePeriods[period].anchor)
      : period !== 'evening' || nightTypes.has(card.placeType ?? '');
  if (!open) return 0;
  return card.placeType && preferredTypes[period].has(card.placeType) ? 2 : 1;
}

function shuffle<T>(items: T[], random: () => number) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const target = Math.floor(random() * (index + 1));
    [result[index], result[target]] = [result[target], result[index]];
  }
  return result;
}

/**
 * Sorteia as atrações de cada dia. Primeiro garante uma visita de manhã, à
 * tarde e à noite (quando o ritmo permite); depois completa o ritmo evitando
 * locais repetidos ou fechados, tipos repetidos e excesso de refeições.
 */
export function pickSurprisePlaces(
  cards: ExploreCard[],
  days: SurpriseDay[],
  perDay: number,
  random: () => number = Math.random,
): SurprisePick[] {
  const pool = shuffle(
    cards.filter((card) => !card.alreadyAdded),
    random,
  );
  const maxFood = perDay >= 6 ? 2 : 1;
  const chosen = days.map(() => [] as SurprisePick[]);
  const weekdays = days.map(({ date }) => isoWeekday(date));

  function allowed(dayIndex: number, card: ExploreCard) {
    const food = chosen[dayIndex].filter(
      ({ card: picked }) => picked.placeType && foodTypes.has(picked.placeType),
    ).length;
    return (
      opensOn(card, weekdays[dayIndex]) &&
      !(card.placeType && foodTypes.has(card.placeType) && food >= maxFood)
    );
  }

  function take(index: number, dayIndex: number, period?: SurprisePeriod) {
    const [card] = pool.splice(index, 1);
    chosen[dayIndex].push({ dayId: days[dayIndex].id, card, period });
  }

  // 1. Um período por rodada, dia a dia, para dividir bem as melhores opções.
  for (const period of periodOrder.slice(0, Math.min(perDay, 3))) {
    days.forEach((_, dayIndex) => {
      const types = chosen[dayIndex].map(({ card }) => card.placeType);
      let best = -1;
      let bestScore = 0;
      pool.forEach((card, index) => {
        if (!allowed(dayIndex, card)) return;
        const fit = periodScore(card, weekdays[dayIndex], period);
        if (!fit) return;
        // Variar o tipo no dia pesa mais que a afinidade com o período.
        const isNew = !card.placeType || !types.includes(card.placeType);
        const score = fit + (isNew ? 2 : 0);
        if (score > bestScore) {
          best = index;
          bestScore = score;
        }
      });
      if (best >= 0) take(best, dayIndex, period);
    });
  }

  // 2. Completa o ritmo com visitas livres, preferindo tipos novos no dia.
  for (let round = 0; round < perDay; round++) {
    days.forEach((_, dayIndex) => {
      if (chosen[dayIndex].length >= perDay) return;
      const types = chosen[dayIndex].map(({ card }) => card.placeType);
      const varied = pool.findIndex(
        (card) =>
          allowed(dayIndex, card) &&
          (!card.placeType || !types.includes(card.placeType)),
      );
      const index =
        varied >= 0
          ? varied
          : pool.findIndex((card) => allowed(dayIndex, card));
      if (index >= 0) take(index, dayIndex);
    });
  }

  return chosen.flat();
}

/** Períodos que ficaram sem visita garantida em cada dia. */
export function missingPeriods(
  picks: SurprisePick[],
  days: SurpriseDay[],
  perDay: number,
) {
  const expected = periodOrder.slice(0, Math.min(perDay, 3));
  return days.flatMap(({ id }) => {
    const covered = new Set(
      picks.filter((pick) => pick.dayId === id).map(({ period }) => period),
    );
    const missing = expected.filter((period) => !covered.has(period));
    return missing.length ? [{ dayId: id, periods: missing }] : [];
  });
}

function cardKey(card: ExploreCard) {
  return `${card.source}:${card.externalId}`;
}

/**
 * O Explorar devolve até 50 lugares por consulta. Quando isso não basta para
 * o ritmo escolhido, consulta também as categorias encontradas e junta tudo.
 */
export async function loadSurprisePlaces(
  tripId: string,
  filters: ExploreFilters,
  needed: number,
) {
  const base = await getTripExplore(tripId, filters);
  const places = new Map(base.map((card) => [cardKey(card), card]));
  const fresh = () =>
    [...places.values()].filter((card) => !card.alreadyAdded).length;
  if (fresh() >= needed) return [...places.values()];

  const counts = new Map<string, number>();
  for (const card of base)
    for (const { id } of card.categories)
      counts.set(id, (counts.get(id) ?? 0) + 1);
  const categories = [...counts]
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id)
    .slice(0, MAX_EXTRA_QUERIES);

  for (const category of categories) {
    if (fresh() >= needed) break;
    try {
      const extra = await getTripExplore(tripId, { ...filters, category });
      for (const card of extra)
        if (!places.has(cardKey(card))) places.set(cardKey(card), card);
    } catch {
      // Uma categoria indisponível não impede o sorteio com o que já veio.
    }
  }
  return [...places.values()];
}

export class SurpriseError extends Error {}

export interface SurpriseInput {
  tripId: string;
  days: SurpriseDay[];
  perDay: number;
  itineraryId?: string;
  newStop?: Omit<CreateTripItineraryInput, 'startDate' | 'endDate'>;
}

export interface SurpriseResult {
  added: number;
  stopCreated: boolean;
  itinerary: GeneratedItinerary;
  missing: ReturnType<typeof missingPeriods>;
}

/** Amplia a janela do dia, se preciso, para caber manhã, tarde e noite. */
function widenWindow(day: TripDaySummary | undefined) {
  const departure = day?.departureTime?.slice(0, 5) ?? SURPRISE_DEPARTURE;
  const back = day?.returnTime?.slice(0, 5) ?? SURPRISE_RETURN;
  return {
    ...(toMinutes(departure) > toMinutes(SURPRISE_DEPARTURE) && {
      departureTime: SURPRISE_DEPARTURE,
    }),
    ...(toMinutes(back) < toMinutes(SURPRISE_RETURN) && {
      returnTime: SURPRISE_RETURN,
    }),
  };
}

/** Cria a parada (se preciso), sorteia, inclui no carrinho e gera cada dia. */
export async function runSurpriseItinerary({
  tripId,
  days,
  perDay,
  itineraryId,
  newStop,
}: SurpriseInput): Promise<SurpriseResult> {
  const dates = days.map(({ date }) => date).sort();
  const stop = newStop
    ? await createTripItinerary(tripId, {
        ...newStop,
        startDate: dates[0],
        endDate: dates[dates.length - 1],
      })
    : undefined;
  const cards = await loadSurprisePlaces(
    tripId,
    { itineraryId: stop?.id ?? itineraryId },
    days.length * perDay,
  );
  const picks = pickSurprisePlaces(cards, days, perDay);
  if (picks.length === 0)
    throw new SurpriseError(
      'Não encontramos atrações novas para este destino. Escolha outro destino ou explore as atrações manualmente.',
    );

  const filledDays = new Set<string>();
  const saved: SurprisePick[] = [];
  for (const pick of picks) {
    const { dayId, card, period } = pick;
    try {
      const result = await addTripCartItem(tripId, {
        source: card.source,
        externalId: card.externalId,
        durationMinutes: visitDuration(card, perDay),
        dayId,
      });
      filledDays.add(dayId);
      if (!period || !('cartItem' in result)) {
        saved.push({ dayId, card });
        continue;
      }
      const window = surprisePeriods[period];
      try {
        await updateTripCartItemTimeConstraint(tripId, result.cartItem.id, {
          type: 'WINDOW',
          start: window.start,
          end: window.end,
        });
        saved.push(pick);
      } catch {
        // Sem a janela, a visita continua no dia, só que em horário livre.
        saved.push({ dayId, card });
      }
    } catch (failure) {
      // 409 pede confirmação de duplicidade: o sorteio só pula o local.
      if (!(failure instanceof ApiError && failure.status === 409))
        throw failure;
    }
  }
  const added = saved.length;
  if (added === 0)
    throw new SurpriseError(
      'As atrações sorteadas já estão na viagem. Tente novamente ou escolha outro destino.',
    );

  const current = await listTripDays(tripId);
  let revision = current.revision;
  const summaries = new Map<string, TripDaySummary>(
    current.days.map((day) => [day.id, day]),
  );
  const itinerary: GeneratedItinerary = {
    revision,
    days: [],
    totals: [],
    alerts: [],
  };
  try {
    for (const { id } of days) {
      if (!filledDays.has(id)) continue;
      const summary = summaries.get(id);
      const result = await generateTripDay(tripId, id, {
        revision,
        confirmReplacement: (summary?.activityCount ?? 0) > 0,
        ...widenWindow(summary),
      });
      revision = result.revision;
      itinerary.revision = revision;
      itinerary.days.push(...result.days);
      itinerary.totals.push(...result.totals);
      itinerary.alerts.push(...result.alerts);
    }
  } catch {
    throw new SurpriseError(
      `Incluímos ${added} ${added === 1 ? 'atração' : 'atrações'} no carrinho, mas não foi possível gerar todos os dias. Use "Gerar roteiro do dia" no roteiro diário para tentar de novo.`,
    );
  }

  return {
    added,
    stopCreated: Boolean(stop),
    itinerary,
    missing: missingPeriods(saved, days, perDay),
  };
}
