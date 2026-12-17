import { useDeferredValue, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ErrorState,
  LoadingState,
} from '../../../components/request-state/RequestState';
import { useTripItineraries } from '../../../resources/api/itineraries/queries';
import type { TripDaySummary } from '../../../resources/api/days/contract';
import type {
  ExploreCard,
  TripCart,
} from '../../../resources/api/trip-discovery/contract';
import { placeTypeLabel } from '../../../resources/api/trip-discovery/placeTypes';
import { useTripExplore } from '../../../resources/api/trip-discovery/queries';
import { getApiMessage } from '../../../resources/client/http';
import { formatShortDay } from '../../trip-detail/components/showItinerary';
import {
  daysForDestination,
  explorableStops,
  formatStopPeriod,
  leastBusyDay,
} from '../../trip-detail/components/tripStops';
import ExploreCardItem from './ExploreCardItem';
import { cartErrorMessage } from './planningCartFormat';

/** Lugares sem tipo reconhecido pelo catálogo. */
const OTHER_TYPE = 'OUTROS';

function normalizeSearch(text: string) {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase('pt-BR')
    .trim();
}

function cardKey(card: ExploreCard) {
  return `${card.source}:${card.externalId}`;
}

function typeOf(card: ExploreCard) {
  return placeTypeLabel(card.placeType) ? card.placeType! : OTHER_TYPE;
}

/** Valores em ordem de frequência, do mais comum ao mais raro. */
function byFrequency(values: string[]) {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]).map(([value]) => value);
}

/** Dias que servem para o destino em exibição e o sugerido entre eles. */
export interface DayChoice {
  days: TripDaySummary[];
  dayId?: string;
  /** Falso na parada: a visita precisa ficar em um dos dias dela. */
  anyDay: boolean;
}

export default function ExplorePanel({
  tripId,
  hasDestination,
  days,
  cart,
  loadingDays,
  onAdded,
  onSchedule,
  onChooseDestination,
}: {
  tripId: string;
  /** A viagem tem destino próprio, além das paradas. */
  hasDestination: boolean;
  days: TripDaySummary[];
  cart?: TripCart;
  loadingDays: boolean;
  onAdded: (message: string) => void;
  /** Abre a inclusão com dia e horário. */
  onSchedule: (place: ExploreCard, choice: DayChoice) => void;
  onChooseDestination: () => void;
}) {
  const [params, setParams] = useSearchParams();
  const [itineraryPage, setItineraryPage] = useState(0);
  const [search, setSearch] = useState('');
  const searchTerm = normalizeSearch(useDeferredValue(search));
  const itineraries = useTripItineraries(tripId, itineraryPage);
  const stops = itineraries.data?.content ?? [];
  const requestedStop = params.get('parada') ?? '';
  const stop =
    !itineraries.data ||
    stops.some(({ id, destinationId }) => id === requestedStop && destinationId)
      ? requestedStop
      : '';
  const withDestination = explorableStops(stops);
  // Sem destino na viagem, a API usa o da única parada que tem um.
  const activeStop =
    stops.find(({ id }) => id === stop) ??
    (!hasDestination && withDestination.length === 1
      ? withDestination[0]
      : undefined);
  const destinationDays = daysForDestination(days, stops, activeStop?.id);
  // Se todos os dias servem, a geração distribui; senão, reservamos um deles.
  const suggestedDay =
    destinationDays.length < days.length
      ? leastBusyDay(destinationDays, cart)
      : undefined;
  const dayChoice: DayChoice = {
    days: activeStop ? destinationDays : days,
    dayId: suggestedDay?.id,
    anyDay: !activeStop || !suggestedDay,
  };
  const filters = { itineraryId: stop || undefined };
  const all = useTripExplore(tripId, filters);

  const types = byFrequency((all.data ?? []).map(typeOf));
  const requestedType = params.get('tipo') ?? '';
  const type = types.includes(requestedType) ? requestedType : '';
  // A consulta geral traz até 50 lugares; a da categoria completa o filtro.
  const category =
    type && type !== OTHER_TYPE
      ? byFrequency(
          (all.data ?? [])
            .filter((card) => typeOf(card) === type)
            .flatMap((card) => card.categories.map(({ id }) => id)),
        )[0]
      : undefined;
  const more = useTripExplore(
    tripId,
    { ...filters, category },
    Boolean(category),
  );

  const places = new Map((all.data ?? []).map((card) => [cardKey(card), card]));
  if (category)
    for (const card of more.data ?? [])
      if (!places.has(cardKey(card))) places.set(cardKey(card), card);
  const cards = [...places.values()].filter(
    (card) =>
      (!type || typeOf(card) === type) &&
      [
        card.name,
        card.neighborhood,
        placeTypeLabel(card.placeType),
        ...card.categories.map(({ name }) => name),
      ].some((value) => value && normalizeSearch(value).includes(searchTerm)),
  );
  const missingDestination =
    getApiMessage(all.error) === 'No searchable destination for this trip';

  function setFilter(name: 'tipo' | 'parada', value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    if (name === 'parada') next.delete('tipo');
    setParams(next, { replace: true, preventScrollReset: true });
  }

  return (
    <section className="explore" aria-labelledby="trip-explore-title">
      <header className="explore__header">
        <h2 id="trip-explore-title">Explorar atrações</h2>
        {all.data && (
          <p role="status">
            {cards.length === 1 ? '1 lugar' : `${cards.length} lugares`}
          </p>
        )}
      </header>

      {activeStop && (
        <p className="explore__stop">
          <strong>
            {activeStop.name} · {formatStopPeriod(activeStop)}
          </strong>{' '}
          As atrações entram nos dias desta parada.
        </p>
      )}

      <div className="explore__filters">
        <label className="explore__search">
          <span>Buscar atrações</span>
          <input
            className="form-control"
            type="search"
            name="busca"
            autoComplete="off"
            placeholder="Ex.: museu, praia ou nome do bairro…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        {itineraries.data && (stops.length > 0 || itineraryPage > 0) && (
          <label>
            <span>Destino</span>
            <select
              className="form-control"
              name="parada"
              value={stop}
              onChange={(event) => setFilter('parada', event.target.value)}
            >
              <option value="">Destino da viagem</option>
              {stops.map(({ id, name, destinationId }) => (
                <option key={id} value={id} disabled={!destinationId}>
                  {name}
                  {destinationId ? '' : ' (sem destino)'}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {itineraries.data && itineraries.data.totalPages > 1 && (
        <nav className="explore__pages" aria-label="Páginas de paradas">
          <button
            className="form-button button-secondary"
            type="button"
            disabled={itineraryPage === 0}
            onClick={() => {
              setFilter('parada', '');
              setItineraryPage(itineraryPage - 1);
            }}
          >
            Paradas anteriores
          </button>
          <button
            className="form-button button-secondary"
            type="button"
            disabled={itineraries.data.last}
            onClick={() => {
              setFilter('parada', '');
              setItineraryPage(itineraryPage + 1);
            }}
          >
            Próximas paradas
          </button>
        </nav>
      )}
      {itineraries.isError && (
        <ErrorState onRetry={() => void itineraries.refetch()}>
          Não foi possível carregar as paradas.
        </ErrorState>
      )}

      {types.length > 1 && (
        <div
          className="explore__types"
          role="group"
          aria-label="Filtrar por tipo de lugar"
        >
          {['', ...types].map((value) => (
            <button
              key={value || 'todos'}
              type="button"
              aria-pressed={type === value}
              onClick={() => setFilter('tipo', value)}
            >
              {value ? (placeTypeLabel(value) ?? 'Outros') : 'Todos'}
            </button>
          ))}
        </div>
      )}

      {all.isLoading && <LoadingState>Buscando atrações…</LoadingState>}
      {missingDestination ? (
        <div className="explore__empty">
          <h3>Para onde é a viagem?</h3>
          <p>Escolha o destino para ver o que visitar por lá.</p>
          <button
            className="form-button button-primary"
            type="button"
            onClick={onChooseDestination}
          >
            Definir destino
          </button>
        </div>
      ) : (
        all.isError && (
          <ErrorState onRetry={() => void all.refetch()}>
            {cartErrorMessage(
              all.error,
              'Não foi possível consultar as atrações deste destino.',
            )}
          </ErrorState>
        )
      )}

      {cards.length > 0 && (
        <ul className="explore__list">
          {cards.map((card) => (
            <li key={cardKey(card)}>
              <ExploreCardItem
                tripId={tripId}
                card={card}
                onAdded={onAdded}
                day={
                  suggestedDay && {
                    id: suggestedDay.id,
                    label: `dia ${days.indexOf(suggestedDay) + 1} (${formatShortDay(suggestedDay.date)})`,
                  }
                }
                disabled={loadingDays || Boolean(itineraries.isLoading)}
                onSchedule={() => onSchedule(card, dayChoice)}
              />
            </li>
          ))}
        </ul>
      )}
      {category && more.isLoading && (
        <LoadingState>Buscando mais lugares deste tipo…</LoadingState>
      )}
      {category && more.isError && (
        <ErrorState onRetry={() => void more.refetch()}>
          Não foi possível buscar mais lugares deste tipo.
        </ErrorState>
      )}

      {all.data && cards.length === 0 && (
        <div className="explore__empty">
          <h3>Nenhuma atração encontrada.</h3>
          {type || search ? (
            <>
              <p>Tente outro termo ou veja todos os tipos de lugar.</p>
              <button
                className="form-button button-secondary"
                type="button"
                onClick={() => {
                  setFilter('tipo', '');
                  setSearch('');
                }}
              >
                Limpar filtros
              </button>
            </>
          ) : (
            <p>
              Não há lugares cadastrados para este destino. Você ainda pode
              montar o roteiro manualmente.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
