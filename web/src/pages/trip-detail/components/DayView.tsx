import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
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
import { routes } from '../../../routes/paths';
import DayMap from './DayMap';
import { hasMapLocation } from './dayMapProjection';
import DayTimeline from './DayTimeline';
import { suggestRoute, type RouteSuggestion } from './routeOptimizer';
import { prefersReducedMotion } from './showItinerary';
import { NoteButton } from './VisitNoteDialog';
import '../day-view.css';

const modes = [
  { key: 'split', label: 'Lista e mapa', param: '' },
  { key: 'planning', label: 'Só lista', param: 'lista' },
  { key: 'map', label: 'Só mapa', param: 'mapa' },
] as const;

type Mode = (typeof modes)[number]['key'];

export default function DayView({
  day,
  tripId,
  onApplyOrder,
  onEditNote,
}: {
  day: TripDay;
  tripId: string;
  /** Abre a edição do dia com as atividades na ordem sugerida. */
  onApplyOrder?: (activities: ScheduledActivity[]) => void;
  /** Abre a observação da visita selecionada. */
  onEditNote?: (activity: ScheduledActivity) => void;
}) {
  const [params, setParams] = useSearchParams();
  const mode: Mode =
    modes.find(({ param }) => param === params.get('modo'))?.key ?? 'split';
  const [selectedId, setSelectedId] = useState<string>();
  const [showSuggestion, setShowSuggestion] = useState(false);
  const mapSlot = useRef<HTMLDivElement>(null);
  const selected = day.activities.find(({ id }) => id === selectedId);
  const selectedOnMap =
    selected && hasMapLocation(selected) ? selected : undefined;
  const hasPoints = day.activities.some(hasMapLocation);
  const suggestion = suggestRoute(day.activities);
  const showMap = mode !== 'planning';

  /** O modo fica na URL: continua o mesmo ao trocar de dia ou recarregar. */
  function setMode(next: Mode) {
    const updated = new URLSearchParams(params);
    const param = modes.find(({ key }) => key === next)?.param;
    if (param) updated.set('modo', param);
    else updated.delete('modo');
    setParams(updated, { replace: true, preventScrollReset: true });
  }

  /** Card clicado: mostra a visita no mapa, abrindo-o se preciso. */
  function selectFromList(activityId: string) {
    const activity = day.activities.find(({ id }) => id === activityId);
    // Sem localização não há ponto no mapa: os detalhes abrem no próprio card.
    if (!activity || !hasMapLocation(activity)) {
      setSelectedId(activityId === selectedId ? undefined : activityId);
      return;
    }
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
        {mode !== 'map' && (hasPoints || onEditNote) && (
          <p className="day-view__tip">
            Toque em uma visita para{' '}
            {[
              hasPoints && 'vê-la no mapa',
              onEditNote && 'anotar uma observação',
            ]
              .filter(Boolean)
              .join(' e ')}
            .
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
            onEditNote={onEditNote}
          />
        )}
        {mode === 'planning' ? (
          <UnallocatedItems tripId={tripId} dayId={day.id} />
        ) : (
          <div className="day-view__map-slot" ref={mapSlot}>
            <DayMap
              tripId={tripId}
              activities={day.activities}
              selected={selectedOnMap}
              onEditNote={onEditNote}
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
              <summary>Visitas sem localização</summary>
              <ul>
                {day.activities.map((activity, index) =>
                  hasMapLocation(activity) ? null : (
                    <li key={activity.id}>
                      {onEditNote ? (
                        <button
                          className="day-view__unlocated-visit"
                          type="button"
                          aria-pressed={selected?.id === activity.id}
                          onClick={() => selectFromList(activity.id)}
                        >
                          {index + 1}. {activity.name}
                        </button>
                      ) : (
                        `${index + 1}. ${activity.name}`
                      )}
                      {selected?.id === activity.id && onEditNote && (
                        <>
                          {activity.description && (
                            <p className="day-itinerary__note">
                              {activity.description}
                            </p>
                          )}
                          <NoteButton activity={activity} onEdit={onEditNote} />
                        </>
                      )}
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
    <section className="day-view__unallocated" aria-label="No carrinho">
      <h4>No carrinho, fora do roteiro</h4>
      {query.isPending && <LoadingState>Carregando o carrinho…</LoadingState>}
      {query.isError && (
        <ErrorState onRetry={() => void query.refetch()}>
          Não foi possível carregar o carrinho.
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
          <p>Tudo o que você escolheu já está no roteiro.</p>
        ))}
      <Link
        className="form-button button-secondary"
        to={routes.tripPlaces(tripId)}
      >
        Abrir carrinho
      </Link>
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
