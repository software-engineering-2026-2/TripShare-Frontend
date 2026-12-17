import { useState } from 'react';
import {
  ErrorState,
  LoadingState,
} from '../../../components/request-state/RequestState';
import type { TripDay } from '../../../resources/api/days/contract';
import { useTripCart } from '../../../resources/api/trip-discovery/queries';
import DayMap from './DayMap';
import { hasMapLocation } from './dayMapProjection';
import DayTimeline from './DayTimeline';
import '../day-view.css';

const modes = [
  { key: 'planning', label: 'Planejamento' },
  { key: 'split', label: 'Dividido' },
  { key: 'map', label: 'Mapa' },
] as const;

export default function DayView({
  day,
  tripId,
}: {
  day: TripDay;
  tripId: string;
}) {
  const [mode, setMode] = useState<(typeof modes)[number]['key']>('planning');
  const [selectedId, setSelectedId] = useState<string>();
  const selected = day.activities.find(
    (activity) => activity.id === selectedId && hasMapLocation(activity),
  );
  const hasPoints = day.activities.some(hasMapLocation);

  return (
    <>
      <div
        className="day-view__controls"
        role="group"
        aria-label="Modo de visualização"
      >
        {modes.map(({ key, label }) => (
          <button
            className="trip-detail__day-button"
            key={key}
            type="button"
            aria-pressed={mode === key}
            onClick={() => setMode(key)}
          >
            {label}
          </button>
        ))}
      </div>
      <div
        className={`day-view__content${mode === 'map' && hasPoints ? '' : ' day-view__content--columns'}`}
      >
        {(mode !== 'map' || !hasPoints) && (
          <DayTimeline
            day={day}
            activeActivityId={mode === 'split' ? selected?.id : undefined}
            onSelectActivity={mode === 'split' ? setSelectedId : undefined}
          />
        )}
        {mode === 'planning' ? (
          <UnallocatedItems tripId={tripId} dayId={day.id} />
        ) : (
          <DayMap
            activities={day.activities}
            selected={selected}
            onSelect={setSelectedId}
            fallback={mode === 'map' ? <DayTimeline day={day} /> : undefined}
          />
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
    </>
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
      <h4>Itens não alocados</h4>
      {query.isPending && (
        <LoadingState>Carregando itens não alocados...</LoadingState>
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
