import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExploreCard } from '../../../resources/api/trip-discovery/contract';
import {
  generateTripDay,
  listTripDays,
} from '../../../resources/api/days/services';
import { createTripItinerary } from '../../../resources/api/itineraries/services';
import {
  addTripCartItem,
  getTripExplore,
  updateTripCartItemTimeConstraint,
} from '../../../resources/api/trip-discovery/services';
import { suggestedDuration } from '../../../resources/api/trip-discovery/placeTypes';
import { ApiError } from '../../../resources/client/http';
import {
  loadSurprisePlaces,
  missingPeriods,
  pickSurprisePlaces,
  runSurpriseItinerary,
  SurpriseError,
  surprisePaces,
  visitDuration,
} from '../components/surpriseItinerary';

vi.mock('../../../resources/api/days/services', () => ({
  generateTripDay: vi.fn(),
  listTripDays: vi.fn(),
}));
vi.mock('../../../resources/api/itineraries/services', () => ({
  createTripItinerary: vi.fn(),
}));
vi.mock('../../../resources/api/trip-discovery/services', () => ({
  addTripCartItem: vi.fn(),
  getTripExplore: vi.fn(),
  updateTripCartItemTimeConstraint: vi.fn(),
}));

function card(
  externalId: string,
  placeType: string | null,
  extra: Partial<ExploreCard> = {},
): ExploreCard {
  return {
    source: 'FOURSQUARE',
    externalId,
    name: externalId,
    categories: [],
    placeType,
    openingHours: [],
    openingHoursEstimated: false,
    alreadyAdded: false,
    ...extra,
  };
}

// 2030-01-14 é uma segunda-feira (weekday 1); 2030-01-15, uma terça.
const monday = { id: 'mon', date: '2030-01-14' };
const tuesday = { id: 'tue', date: '2030-01-15' };
const firstItem = () => 0;

describe('pickSurprisePlaces', () => {
  it('não repete locais e ignora os já adicionados', () => {
    const cards = [
      card('a', 'PARK'),
      card('b', 'BEACH'),
      card('c', 'LANDMARK', { alreadyAdded: true }),
      card('d', 'MARKET'),
    ];
    const picks = pickSurprisePlaces(cards, [monday, tuesday], 2, firstItem);

    const ids = picks.map(({ card }) => card.externalId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain('c');
    expect(picks).toHaveLength(3);
  });

  it('evita locais fechados no dia e mais de uma refeição por dia', () => {
    const tuesdayToSunday = [2, 3, 4, 5, 6, 7].map((weekday) => ({
      weekday,
      opensAt: '09:00',
      closesAt: '17:00',
    }));
    const cards = [
      card('museu', 'MUSEUM', { openingHours: tuesdayToSunday }),
      card('restaurante', 'RESTAURANT'),
      card('cafe', 'CAFE'),
      card('praia', 'BEACH'),
    ];
    const picks = pickSurprisePlaces(cards, [monday], 4, firstItem);
    const ids = picks.map(({ card }) => card.externalId);

    expect(ids).not.toContain('museu');
    expect(
      ids.filter((id) => id === 'restaurante' || id === 'cafe'),
    ).toHaveLength(1);
    expect(ids).toContain('praia');
  });

  it('prefere tipos diferentes no mesmo dia', () => {
    const cards = [card('p1', 'PARK'), card('p2', 'PARK'), card('m', 'MARKET')];
    const picks = pickSurprisePlaces(cards, [monday], 2, firstItem);

    expect(picks.map(({ card }) => card.placeType).sort()).toEqual([
      'MARKET',
      'PARK',
    ]);
  });

  it('garante uma atração de manhã, à tarde e à noite', () => {
    const daytime = (weekday: number) => ({
      weekday,
      opensAt: '09:00',
      closesAt: '17:00',
    });
    const cards = [
      card('bar', 'BAR', {
        openingHours: [{ weekday: 1, opensAt: '17:00', closesAt: '24:00' }],
      }),
      card('museu', 'MUSEUM', { openingHours: [daytime(1)] }),
      card('parque', 'PARK'),
      card('loja', 'SHOPPING_MALL', {
        openingHours: [{ weekday: 1, opensAt: '10:00', closesAt: '22:00' }],
      }),
    ];
    const picks = pickSurprisePlaces(cards, [monday], 3, firstItem);
    const byPeriod = Object.fromEntries(
      picks.map(({ period, card }) => [period, card.externalId]),
    );

    expect(byPeriod.evening).toBe('bar');
    expect(['museu', 'parque']).toContain(byPeriod.morning);
    expect(byPeriod.afternoon).toBeDefined();
    expect(missingPeriods(picks, [monday], 3)).toEqual([]);
  });

  it('aponta os períodos sem atração possível', () => {
    const picks = pickSurprisePlaces(
      [
        card('museu', 'MUSEUM', {
          openingHours: [{ weekday: 1, opensAt: '09:00', closesAt: '17:00' }],
        }),
      ],
      [monday],
      3,
      firstItem,
    );
    expect(missingPeriods(picks, [monday], 3)).toEqual([
      { dayId: 'mon', periods: ['afternoon', 'evening'] },
    ]);
  });

  it('oferece os ritmos leve, médio e intenso e encaixa as visitas no dia', () => {
    expect(surprisePaces.map(({ value }) => value)).toEqual([3, 6, 10]);
    expect(visitDuration(card('n', 'NATURE'), 3)).toBe(180);
    expect(visitDuration(card('n', 'NATURE'), 10)).toBe(72);
    expect(visitDuration(card('b', 'BAKERY'), 10)).toBe(30);
  });

  it('usa a estimativa do catálogo ou a duração típica do tipo', () => {
    expect(suggestedDuration(card('a', 'MUSEUM'))).toBe(120);
    expect(
      suggestedDuration(card('b', 'MUSEUM', { estimatedDurationMinutes: 45 })),
    ).toBe(45);
    expect(suggestedDuration(card('c', null))).toBe(60);
  });
});

describe('loadSurprisePlaces', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('consulta mais categorias só quando faltam atrações', async () => {
    const withCategory = (id: string, category: string) =>
      card(id, null, { categories: [{ id: category, name: category }] });
    vi.mocked(getTripExplore).mockImplementation(async (_, filters) =>
      filters.category === 'museums'
        ? [withCategory('m1', 'museums'), withCategory('m2', 'museums')]
        : [withCategory('a', 'museums'), withCategory('b', 'parks')],
    );

    const enough = await loadSurprisePlaces('trip', {}, 2);
    expect(enough).toHaveLength(2);
    expect(getTripExplore).toHaveBeenCalledTimes(1);

    const more = await loadSurprisePlaces('trip', { itineraryId: 'stop' }, 4);
    expect(more.map(({ externalId }) => externalId)).toEqual([
      'a',
      'b',
      'm1',
      'm2',
    ]);
    expect(getTripExplore).toHaveBeenLastCalledWith('trip', {
      itineraryId: 'stop',
      category: 'museums',
    });
  });
});

describe('runSurpriseItinerary', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('cria a parada, inclui as atrações nos dias e gera cada dia', async () => {
    vi.mocked(createTripItinerary).mockResolvedValue({
      id: 'stop',
    } as Awaited<ReturnType<typeof createTripItinerary>>);
    vi.mocked(getTripExplore).mockResolvedValue([
      card('a', 'PARK'),
      card('b', 'BEACH'),
    ]);
    vi.mocked(addTripCartItem).mockResolvedValue({
      cartItem: { id: 'cart-item' } as never,
      unallocatedCount: 1,
    });
    vi.mocked(updateTripCartItemTimeConstraint).mockResolvedValue({} as never);
    vi.mocked(listTripDays).mockResolvedValue({
      revision: 4,
      days: [
        {
          ...monday,
          departureTime: '07:30:00',
          returnTime: '23:30:00',
          activityCount: 2,
        },
        {
          ...tuesday,
          departureTime: '09:00:00',
          returnTime: '18:00:00',
          activityCount: 0,
        },
      ],
    });
    vi.mocked(generateTripDay).mockImplementation(async (_, dayId, body) => ({
      revision: body.revision + 1,
      days: [],
      totals: [
        { dayId, visitMinutes: 60, travelMinutes: 10, pendingEstimates: 0 },
      ],
      alerts: [],
    }));

    const result = await runSurpriseItinerary({
      tripId: 'trip',
      days: [tuesday, monday],
      perDay: 1,
      newStop: { name: 'Rio', destinationId: 'dest' },
    });

    expect(createTripItinerary).toHaveBeenCalledWith('trip', {
      name: 'Rio',
      destinationId: 'dest',
      startDate: '2030-01-14',
      endDate: '2030-01-15',
    });
    expect(getTripExplore).toHaveBeenCalledWith('trip', {
      itineraryId: 'stop',
    });
    expect(addTripCartItem).toHaveBeenCalledTimes(2);
    expect(updateTripCartItemTimeConstraint).toHaveBeenCalledWith(
      'trip',
      'cart-item',
      { type: 'WINDOW', start: '08:00', end: '12:00' },
    );
    expect(vi.mocked(generateTripDay).mock.calls).toEqual([
      [
        'trip',
        'tue',
        {
          revision: 4,
          confirmReplacement: false,
          departureTime: '08:00',
          returnTime: '23:00',
        },
      ],
      ['trip', 'mon', { revision: 5, confirmReplacement: true }],
    ]);
    expect(result).toMatchObject({ added: 2, stopCreated: true });
    expect(result.itinerary.revision).toBe(6);
    expect(result.itinerary.totals).toHaveLength(2);
  });

  it('pula locais duplicados e avisa quando não sobra nenhuma atração', async () => {
    vi.mocked(getTripExplore).mockResolvedValue([card('a', 'PARK')]);
    vi.mocked(addTripCartItem).mockRejectedValue(
      new ApiError(409, { status: 409, message: 'Cart item warnings' }),
    );

    await expect(
      runSurpriseItinerary({ tripId: 'trip', days: [monday], perDay: 2 }),
    ).rejects.toBeInstanceOf(SurpriseError);
    expect(generateTripDay).not.toHaveBeenCalled();
  });

  it('avisa quando o destino não tem atrações novas', async () => {
    vi.mocked(getTripExplore).mockResolvedValue([
      card('a', 'PARK', { alreadyAdded: true }),
    ]);

    await expect(
      runSurpriseItinerary({ tripId: 'trip', days: [monday], perDay: 2 }),
    ).rejects.toThrow('Não encontramos atrações novas');
    expect(addTripCartItem).not.toHaveBeenCalled();
  });
});
