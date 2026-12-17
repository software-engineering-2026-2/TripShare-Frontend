import { useEffect, useState } from 'react';
import PlaceIllustration from '../../../components/place-illustration/PlaceIllustration';
import PlacePhoto from '../../../components/place-photo/PlacePhoto';
import {
  ErrorState,
  LoadingState,
} from '../../../components/request-state/RequestState';
import { useTripItineraries } from '../../../resources/api/itineraries/queries';
import { formatTodayHours } from '../../../resources/api/places/placeFormat';
import {
  isPlaceRemovedError,
  useExternalPlace,
} from '../../../resources/api/places/usePlace';
import type { ExploreCard } from '../../../resources/api/trip-discovery/contract';
import { useTripExplore } from '../../../resources/api/trip-discovery/queries';
import PlaceDetails from '../../place-details/components/PlaceDetails';
import { cartErrorMessage } from './planningCartFormat';

function normalizeSearch(text: string) {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase('pt-BR')
    .trim();
}

export default function ExplorePanel({
  tripId,
  onAdd,
}: {
  tripId: string;
  onAdd: (place: ExploreCard) => void;
}) {
  const [itineraryId, setItineraryId] = useState('');
  const [itineraryPage, setItineraryPage] = useState(0);
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const itineraries = useTripItineraries(tripId, itineraryPage);
  const itineraryUnavailable =
    itineraryId &&
    itineraries.data &&
    !itineraries.data.content.some(
      (itinerary) => itinerary.id === itineraryId && itinerary.destinationId,
    );
  const selectedItinerary = itineraryUnavailable ? '' : itineraryId;
  const selectedCategory = itineraryUnavailable ? '' : category;
  const filters = { itineraryId: selectedItinerary || undefined };
  const all = useTripExplore(tripId, filters);
  const filtered = useTripExplore(
    tripId,
    { ...filters, category: selectedCategory },
    Boolean(selectedCategory),
  );
  const query = selectedCategory ? filtered : all;
  const cards = query.data?.filter((card) =>
    [
      card.name,
      card.neighborhood,
      ...card.categories.map(({ name }) => name),
    ].some((value) => value && normalizeSearch(value).includes(searchTerm)),
  );

  useEffect(() => {
    const timeout = window.setTimeout(
      () => setSearchTerm(normalizeSearch(search)),
      250,
    );
    return () => window.clearTimeout(timeout);
  }, [search]);

  const categories = new Map<string, string>();
  for (const card of all.data ?? []) {
    for (const item of card.categories) {
      if (!categories.has(item.id) && item.name)
        categories.set(item.id, item.name);
    }
  }

  function selectItinerary(value: string) {
    setItineraryId(value);
    setCategory('');
  }

  return (
    <section
      className="trip-detail__panel planning-cart__panel"
      id="trip-explore"
      tabIndex={-1}
      aria-labelledby="trip-explore-title"
    >
      <div>
        <p className="planning-step-label">Etapa 1 de 3</p>
        <h2 className="trip-detail__panel-title" id="trip-explore-title">
          Explorar atrações
        </h2>
        <p className="trip-detail__panel-subtitle">
          Adicione ao carrinho os lugares que você quer visitar.
        </p>
      </div>
      <label className="planning-cart__category">
        Buscar atrações
        <input
          className="form-control"
          type="search"
          placeholder="Ex.: museu, praia ou nome do bairro…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </label>
      {itineraries.data &&
        (itineraries.data.content.length > 0 || itineraryPage > 0) && (
          <div className="planning-cart__filters">
            <label>
              Destino
              <select
                className="form-control"
                name="itineraryId"
                value={selectedItinerary}
                onChange={(event) => selectItinerary(event.target.value)}
              >
                <option value="">Destino da viagem</option>
                {itineraries.data.content.map((itinerary) => (
                  <option
                    key={itinerary.id}
                    value={itinerary.id}
                    disabled={!itinerary.destinationId}
                  >
                    {itinerary.name}
                    {itinerary.destinationId ? '' : ' (sem destino)'}
                  </option>
                ))}
              </select>
            </label>
            {itineraries.data.totalPages > 1 && (
              <nav
                className="planning-cart__actions"
                aria-label="Páginas de paradas"
              >
                <button
                  className="form-button button-secondary"
                  type="button"
                  disabled={itineraryPage === 0}
                  onClick={() => {
                    selectItinerary('');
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
                    selectItinerary('');
                    setItineraryPage(itineraryPage + 1);
                  }}
                >
                  Próximas paradas
                </button>
              </nav>
            )}
          </div>
        )}
      {itineraries.isLoading && (
        <LoadingState>Carregando paradas…</LoadingState>
      )}
      {itineraries.isError && (
        <ErrorState onRetry={() => void itineraries.refetch()}>
          Não foi possível carregar as paradas.
        </ErrorState>
      )}

      {categories.size > 0 && (
        <label className="planning-cart__category">
          Categoria
          <select
            className="form-control"
            name="category"
            value={selectedCategory}
            onChange={(event) => setCategory(event.target.value)}
          >
            <option value="">Todas as categorias</option>
            {[...categories].map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      )}

      {query.isLoading && <LoadingState>Buscando atrações…</LoadingState>}
      {query.isError && (
        <ErrorState onRetry={() => void query.refetch()}>
          {cartErrorMessage(
            query.error,
            'Não foi possível consultar as atrações deste destino.',
          )}
        </ErrorState>
      )}

      {cards?.length === 0 && (
        <div className="planning-cart__empty">
          <p role="status">Nenhuma atração encontrada.</p>
          {(selectedCategory || search) && (
            <button
              className="form-button button-secondary"
              type="button"
              onClick={() => {
                setCategory('');
                setSearch('');
                setSearchTerm('');
              }}
            >
              Limpar filtro
            </button>
          )}
        </div>
      )}
      {Boolean(cards?.length) && (
        <ul className="planning-cart__places">
          {cards?.map((card) => (
            <li key={`${card.source}:${card.externalId}`}>
              <ExplorePlace card={card} onAdd={() => onAdd(card)} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ExplorePlace({
  card,
  onAdd,
}: {
  card: ExploreCard;
  onAdd: () => void;
}) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const categories = card.categories.flatMap(({ name }) =>
    name ? [name] : [],
  );
  const hours = card.openingHours.map((hours) => ({
    ...hours,
    closesNextDay: hours.closesAt < hours.opensAt,
  }));

  return (
    <article className="planning-cart__place">
      <PlacePhoto
        photo={card.photoUrl ? { url: card.photoUrl, altText: '' } : null}
        className="planning-cart__photo"
        fallback={
          <PlaceIllustration
            placeType={card.placeType}
            className="planning-cart__photo"
          />
        }
      />
      <div className="planning-cart__place-content">
        <h3>{card.name}</h3>
        <p className="planning-cart__muted">
          {categories.join(' · ') || 'Categoria não informada'}
        </p>
        <p className="planning-cart__muted">
          {card.neighborhood || 'Bairro não informado'}
        </p>
        <p className="planning-cart__muted">
          {hours.length > 0
            ? `${formatTodayHours(hours)}${card.openingHoursEstimated ? ' (estimado)' : ''}`
            : card.openingHoursDisplay ||
              'Horário de funcionamento não informado.'}
        </p>
        {card.alreadyAdded && (
          <p className="planning-cart__added">Já adicionado à viagem</p>
        )}

        <details
          className="planning-cart__place-details"
          onToggle={(event) => setDetailsOpen(event.currentTarget.open)}
        >
          <summary aria-label={`Ver detalhes de ${card.name}`}>
            Ver detalhes
          </summary>
          {detailsOpen && <ExternalPlaceDetails card={card} />}
        </details>

        <button
          className={`form-button ${card.alreadyAdded ? 'button-secondary' : 'button-primary'}`}
          type="button"
          aria-label={`Adicionar ${card.name}${card.alreadyAdded ? ' novamente' : ''}`}
          onClick={onAdd}
        >
          {card.alreadyAdded ? 'Adicionar novamente' : 'Adicionar'}
        </button>
      </div>
    </article>
  );
}

function ExternalPlaceDetails({ card }: { card: ExploreCard }) {
  const query = useExternalPlace(card.source, card.externalId);

  if (query.isLoading) {
    return <LoadingState>Carregando detalhes…</LoadingState>;
  }
  if (isPlaceRemovedError(query.error)) {
    return <p role="status">Local indisponível.</p>;
  }
  if (query.isError) {
    return (
      <ErrorState onRetry={() => void query.refetch()}>
        Não foi possível carregar os detalhes deste local.
      </ErrorState>
    );
  }
  return query.data && <PlaceDetails compact place={query.data} />;
}
