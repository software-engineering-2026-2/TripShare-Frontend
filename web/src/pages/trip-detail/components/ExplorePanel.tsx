import { useState } from 'react';
import JourneyArt from '../../../components/journey-art/JourneyArt';
import PlacePhoto from '../../../components/place-photo/PlacePhoto';
import {
  ErrorState,
  LoadingState,
} from '../../../components/request-state/RequestState';
import {
  formatDuration,
  formatWeekHours,
} from '../../../resources/api/places/placeDetailsFormat';
import { useTripItineraries } from '../../../resources/api/itineraries/queries';
import type { ExploreCard } from '../../../resources/api/trip-discovery/contract';
import { useTripExplore } from '../../../resources/api/trip-discovery/queries';
import { cartErrorMessage } from './planningCartFormat';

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
      <h2 className="trip-detail__panel-title" id="trip-explore-title">
        Explorar atrações
      </h2>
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

      {query.data?.length === 0 && (
        <div className="planning-cart__empty">
          <p role="status">Nenhuma atração encontrada.</p>
          {selectedCategory && (
            <button
              className="form-button button-secondary"
              type="button"
              onClick={() => setCategory('')}
            >
              Limpar filtro
            </button>
          )}
        </div>
      )}
      {Boolean(query.data?.length) && (
        <ul className="planning-cart__places">
          {query.data?.map((card) => (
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
  const categories = card.categories.flatMap(({ name }) =>
    name ? [name] : [],
  );
  const hours = card.openingHours.map((hours) => ({
    ...hours,
    closesNextDay: false,
  }));

  return (
    <article className="planning-cart__place">
      <PlacePhoto
        photo={card.photoUrl ? { url: card.photoUrl, altText: '' } : null}
        className="planning-cart__photo"
        fallback={
          <div className="planning-cart__photo planning-cart__photo-placeholder">
            <JourneyArt />
            <span>Foto indisponível</span>
          </div>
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
        {card.alreadyAdded && (
          <p className="planning-cart__added">Já adicionado à viagem</p>
        )}

        <details className="planning-cart__place-details">
          <summary aria-label={`Ver detalhes de ${card.name}`}>
            Ver detalhes
          </summary>
          <p>
            {card.estimatedDurationMinutes
              ? `Visita estimada de ${formatDuration(card.estimatedDurationMinutes)}`
              : 'Duração da visita não informada.'}
          </p>
          <p>Fonte das informações: Foursquare</p>
          {hours.length > 0 ? (
            <>
              <p>
                {card.openingHoursEstimated
                  ? 'Horários estimados por tipo de estabelecimento'
                  : 'Horários de funcionamento'}
              </p>
              <dl className="planning-cart__hours">
                {formatWeekHours(hours).map(({ weekday, hours }) => (
                  <div key={weekday}>
                    <dt>{weekday}</dt>
                    <dd>{hours}</dd>
                  </div>
                ))}
              </dl>
            </>
          ) : (
            <p>
              {card.openingHoursDisplay ??
                'Horário de funcionamento não informado.'}
            </p>
          )}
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
