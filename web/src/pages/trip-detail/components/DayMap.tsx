import { useState, type ReactNode } from 'react';
import type { ScheduledActivity } from '../../../resources/api/days/contract';
import {
  formatDuration,
  getTimeOfDay,
  TIME_OF_DAY,
  toMinutes,
} from '../../../resources/api/trips/itinerary';
import {
  fitDayMap,
  hasMapLocation,
  MAP_HEIGHT,
  MAP_WIDTH,
} from './dayMapProjection';

export default function DayMap({
  activities,
  selected,
  onSelect,
  fallback,
}: {
  activities: ScheduledActivity[];
  selected?: ScheduledActivity;
  onSelect: (activityId: string) => void;
  fallback?: ReactNode;
}) {
  const [showRoutes, setShowRoutes] = useState(true);
  const [tileError, setTileError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const visits = activities.flatMap((activity, index) =>
    hasMapLocation(activity)
      ? [
          {
            ...activity,
            number: index + 1,
            shift: getTimeOfDay(toMinutes(activity.startsAt)),
          },
        ]
      : [],
  );

  if (!visits.length) {
    return (
      <p className="day-view__map-empty">
        Nenhuma atividade com localização disponível para exibir no mapa.
      </p>
    );
  }

  const { tiles, positions } = fitDayMap(visits, showRoutes);

  return (
    <section className="day-view__map" aria-label="Mapa do dia">
      <div
        className="day-view__controls"
        role="group"
        aria-label="Zoom do mapa"
      >
        <button
          className="trip-detail__day-button"
          type="button"
          aria-pressed={showRoutes}
          onClick={() => setShowRoutes(true)}
        >
          Detalhado
        </button>
        <button
          className="trip-detail__day-button"
          type="button"
          aria-pressed={!showRoutes}
          onClick={() => setShowRoutes(false)}
        >
          Afastado
        </button>
      </div>
      <div className="day-view__map-canvas">
        {tiles.map((tile) => (
          <img
            key={`${tile.key}-${attempt}`}
            alt=""
            src={tile.url}
            referrerPolicy="strict-origin-when-cross-origin"
            style={{
              left: `${(tile.x / MAP_WIDTH) * 100}%`,
              top: `${(tile.y / MAP_HEIGHT) * 100}%`,
              width: `${(tile.size / MAP_WIDTH) * 100}%`,
              height: `${(tile.size / MAP_HEIGHT) * 100}%`,
            }}
            onError={() => setTileError(true)}
          />
        ))}
        {showRoutes && (
          <svg
            className="day-view__map-lines"
            viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
            aria-hidden="true"
          >
            {visits.map((visit, index) => {
              if (index === 0 || visit.number !== visits[index - 1].number + 1)
                return null;
              const from = positions[index - 1];
              const to = positions[index];
              return (
                <line
                  className={`time-of-day--${visit.shift}`}
                  key={visit.id}
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                />
              );
            })}
          </svg>
        )}
        {visits.map((visit, index) => (
          <button
            key={visit.id}
            className={`day-view__map-pin time-of-day--${visit.shift}`}
            type="button"
            aria-label={`${visit.number}. ${visit.name} · ${TIME_OF_DAY[visit.shift].label}`}
            aria-pressed={visit.id === selected?.id}
            style={{
              left: `${(positions[index].x / MAP_WIDTH) * 100}%`,
              top: `${(positions[index].y / MAP_HEIGHT) * 100}%`,
            }}
            onClick={() => onSelect(visit.id)}
          >
            <span aria-hidden="true">{visit.number}</span>
          </button>
        ))}
        <a
          className="day-view__map-attribution"
          href="https://www.openstreetmap.org/copyright"
        >
          © colaboradores do OpenStreetMap
        </a>
      </div>
      {showRoutes &&
        visits.some(
          (visit, index) =>
            index > 0 && visit.number === visits[index - 1].number + 1,
        ) && (
          <p className="day-view__map-caption">
            Os trajetos seguem em linha reta entre as visitas.
          </p>
        )}
      {tileError && (
        <>
          <p className="day-view__map-status" role="status">
            Não foi possível carregar a base do mapa.
          </p>
          <button
            className="form-button button-secondary"
            type="button"
            onClick={() => {
              setTileError(false);
              setAttempt((value) => value + 1);
            }}
          >
            Tentar carregar mapa novamente
          </button>
          {fallback}
        </>
      )}
      {selected && (
        <div className="day-view__map-details" aria-live="polite">
          <strong>{selected.name}</strong>
          <p>
            {selected.startsAt.slice(0, 5)} ·{' '}
            {formatDuration(selected.durationMinutes)}
          </p>
          {selected.description && <p>{selected.description}</p>}
        </div>
      )}
    </section>
  );
}
