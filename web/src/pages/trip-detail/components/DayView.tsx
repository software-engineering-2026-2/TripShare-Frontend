import { useRef, useState } from 'react';
import { formatDuration } from '../../../resources/api/trips/itinerary';
import {
  ErrorState,
  LoadingState,
} from '../../../components/request-state/RequestState';
import type {
  ScheduledActivity,
  TripDay,
} from '../../../resources/api/days/contract';
import { useTripCart } from '../../../resources/api/trip-discovery/queries';
import DayMap from './DayMap';
import { hasMapLocation } from './dayMapProjection';
import DayTimeline from './DayTimeline';
import { suggestRoute, type RouteSuggestion } from './routeOptimizer';
import { prefersReducedMotion } from './showItinerary';
import '../day-view.css';

const modes = [
  { key: 'split', label: 'Lista e mapa' },
  { key: 'planning', label: 'Só lista' },
  { key: 'map', label: 'Só mapa' },
] as const;

type Mode = (typeof modes)[number]['key'];

export default function DayView({
  day,
  tripId,
  onApplyOrder,
}: {
  day: TripDay;
  tripId: string;
  /** Abre a edição do dia com as atividades na ordem sugerida. */
  onApplyOrder?: (activities: ScheduledActivity[]) => void;
}) {
  const [mode, setMode] = useState<Mode>('split');
  const [selectedId, setSelectedId] = useState<string>();
  const [showSuggestion, setShowSuggestion] = useState(false);
  const mapSlot = useRef<HTMLDivElement>(null);
  const selected = day.activities.find(
    (activity) => activity.id === selectedId && hasMapLocation(activity),
  );
  const hasPoints = day.activities.some(hasMapLocation);
  const suggestion = suggestRoute(day.activities);
  const showMap = mode !== 'planning';

  /** Card clicado: mostra a visita no mapa, abrindo-o se preciso. */
  function selectFromList(activityId: string) {
    setSelectedId(activityId);
    if (mode === 'planning') setMode('split');
    requestAnimationFrame(() => {
      const slot = mapSlot.current;
      if (!slot) return;
      const { top, bottom } = slot.getBoundingClientRect();
      if (top < 0 || bottom > window.innerHeight)
        slot.scrollIntoView?.({
          block: 'nearest',
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        });
    });
  }

  return (
    <div className="day-view">
      <div className="day-view__toolbar">
        <div
          className="day-view__segmented"
          role="group"
          aria-label="Modo de visualização"
        >
          {modes.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              aria-pressed={mode === key}
              onClick={() => setMode(key)}
            >
              {label}
            </button>
          ))}
        </div>
        {hasPoints && mode !== 'map' && (
          <p className="day-view__tip">
            Toque em uma visita para vê-la no mapa.
          </p>
        )}
      </div>
      {suggestion && (
        <RouteSuggestionPanel
          suggestion={suggestion}
          showing={showSuggestion && showMap}
          onToggle={() => {
            setShowSuggestion(!(showSuggestion && showMap));
            if (!showMap) setMode('split');
          }}
          onApply={onApplyOrder && (() => onApplyOrder(suggestion.activities))}
        />
      )}
      <div
        className={`day-view__content${mode === 'map' && hasPoints ? '' : mode === 'split' && hasPoints ? ' day-view__content--split' : ' day-view__content--columns'}`}
      >
        {(mode !== 'map' || !hasPoints) && (
          <DayTimeline
            day={day}
            activeActivityId={selected?.id}
            onSelectActivity={selectFromList}
          />
        )}
        {mode === 'planning' ? (
          <UnallocatedItems tripId={tripId} dayId={day.id} />
        ) : (
          <div className="day-view__map-slot" ref={mapSlot}>
            <DayMap
              activities={day.activities}
              selected={selected}
              onSelect={setSelectedId}
              onClear={() => setSelectedId(undefined)}
              fallback={mode === 'map' ? <DayTimeline day={day} /> : undefined}
              optimized={showSuggestion ? suggestion?.activities : undefined}
            />
          </div>
        )}
        {mode === 'map' &&
          hasPoints &&
          day.activities.some((activity) => !hasMapLocation(activity)) && (
            <details className="day-view__unlocated">
              <summary>Atividades sem localização</summary>
              <ul>
                {day.activities.map((activity, index) =>
                  hasMapLocation(activity) ? null : (
                    <li key={activity.id}>
                      {index + 1}. {activity.name}
                    </li>
                  ),
                )}
              </ul>
            </details>
          )}
      </div>
    </div>
  );
}

function UnallocatedItems({
  tripId,
  dayId,
}: {
  tripId: string;
  dayId: string;
}) {
  const query = useTripCart(tripId);
  const dayItems =
    query.data?.days.find((day) => day.dayId === dayId)?.items ?? [];
  const items = [...dayItems, ...(query.data?.global ?? [])];

  return (
    <section className="day-view__unallocated" aria-label="Itens não alocados">
      <h4>Ainda fora do roteiro</h4>
      {query.isPending && (
        <LoadingState>Carregando itens não alocados…</LoadingState>
      )}
      {query.isError && (
        <ErrorState onRetry={() => void query.refetch()}>
          Não foi possível carregar os itens não alocados.
        </ErrorState>
      )}
      {query.data &&
        (items.length ? (
          <ul>
            {items.map((item) => (
              <li key={item.id}>{item.name}</li>
            ))}
          </ul>
        ) : (
          <p>Nenhum item para planejar neste dia.</p>
        ))}
      <a className="form-button button-secondary" href="#trip-cart">
        Abrir carrinho
      </a>
    </section>
  );
}

function RouteSuggestionPanel({
  suggestion,
  showing,
  onToggle,
  onApply,
}: {
  suggestion: RouteSuggestion;
  showing: boolean;
  onToggle: () => void;
  onApply?: () => void;
}) {
  const saved = suggestion.currentMinutes - suggestion.optimizedMinutes;

  return (
    <aside
      className="day-view__suggestion"
      aria-label="Ordem de visita sugerida"
    >
      <p>
        <strong>
          Dá para economizar {formatDuration(saved)} de deslocamento.
        </strong>{' '}
        Reorganizando as visitas, o percurso cai de{' '}
        {formatDuration(suggestion.currentMinutes)} para{' '}
        {formatDuration(suggestion.optimizedMinutes)}. Ordem sugerida:{' '}
        {suggestion.activities.map(({ name }) => name).join(' → ')}.
      </p>
      <div className="day-view__controls">
        <button
          className="form-button button-secondary"
          type="button"
          aria-pressed={showing}
          onClick={onToggle}
        >
          Ver no mapa
        </button>
        {onApply && (
          <button
            className="form-button button-primary"
            type="button"
            onClick={onApply}
          >
            Aplicar ordem sugerida
          </button>
        )}
      </div>
    </aside>
  );
}
