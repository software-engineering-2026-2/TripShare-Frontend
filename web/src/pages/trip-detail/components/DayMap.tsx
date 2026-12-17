import { useId, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import type { ScheduledActivity } from '../../../resources/api/days/contract';
import {
  formatDuration,
  getTimeOfDay,
  TIME_OF_DAY,
  toMinutes,
  type TimeOfDay,
} from '../../../resources/api/trips/itinerary';
import Icon from '../../../components/icon/Icon';
import { routes } from '../../../routes/paths';
import { NoteButton } from './VisitNoteDialog';
import {
  fitDayMap,
  hasMapLocation,
  MAP_HEIGHT,
  MAP_WIDTH,
} from './dayMapProjection';
import {
  buildRouteLegs,
  formatDistance,
  sumLegs,
  travelModeLabel,
  type LegEstimate,
} from './routeEstimate';

interface Point {
  x: number;
  y: number;
}

/** Arestas mais curtas que isso (em px do mapa) não recebem seta nem rótulo. */
const MIN_LABELED_EDGE = 70;

/**
 * Aresta em curva suave (Bézier quadrática): idas e voltas entre os mesmos
 * pontos não se sobrepõem e a direção fica mais fácil de ler.
 */
function curve(from: Point, to: Point) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  const bend = Math.min(36, length * 0.14);
  const control = {
    x: (from.x + to.x) / 2 - (dy / length) * bend,
    y: (from.y + to.y) / 2 + (dx / length) * bend,
  };
  const at = (t: number) => ({
    x: (1 - t) ** 2 * from.x + 2 * (1 - t) * t * control.x + t ** 2 * to.x,
    y: (1 - t) ** 2 * from.y + 2 * (1 - t) * t * control.y + t ** 2 * to.y,
  });
  const angleAt = (t: number) => {
    const tx = 2 * (1 - t) * (control.x - from.x) + 2 * t * (to.x - control.x);
    const ty = 2 * (1 - t) * (control.y - from.y) + 2 * t * (to.y - control.y);
    return (Math.atan2(ty, tx) * 180) / Math.PI;
  };
  return {
    d: `M ${from.x} ${from.y} Q ${control.x} ${control.y} ${to.x} ${to.y}`,
    length,
    at,
    angleAt,
  };
}

export default function DayMap({
  tripId,
  activities,
  selected,
  onSelect,
  onClear,
  onEditNote,
  fallback,
  optimized,
}: {
  tripId: string;
  activities: ScheduledActivity[];
  selected?: ScheduledActivity;
  onSelect: (activityId: string) => void;
  onClear?: () => void;
  onEditNote?: (activity: ScheduledActivity) => void;
  fallback?: ReactNode;
  /** Ordem sugerida, desenhada como percurso tracejado sobre o grafo. */
  optimized?: ScheduledActivity[];
}) {
  // O id entra em url(#...) no SVG: mantém só caracteres seguros.
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [tileError, setTileError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  /** Zoom afastado: só os pontos na cidade, sem as rotas (RF-17). */
  const [overview, setOverview] = useState(false);
  const legs = buildRouteLegs(activities);

  const visits = activities.flatMap((activity, index) =>
    hasMapLocation(activity)
      ? [
          {
            ...activity,
            number: index + 1,
            leg: legs[index],
            nextLeg: legs[index + 1] ?? null,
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

  const { tiles, positions } = fitDayMap(visits, !overview);
  const positionOf = new Map(
    visits.map((visit, index) => [visit.id, positions[index]]),
  );
  const routeEdges = visits.flatMap((visit, index) => {
    const previous = visits[index - 1];
    if (!previous || !visit.leg || visit.number !== previous.number + 1)
      return [];
    return [
      {
        key: `${previous.id}-${visit.id}`,
        fromId: previous.id,
        toId: visit.id,
        from: positions[index - 1],
        to: positions[index],
        fromShift: previous.shift,
        toShift: visit.shift,
        leg: visit.leg,
        label: `${previous.number} → ${visit.number}`,
      },
    ];
  });
  const edges = overview ? [] : routeEdges;
  const totals = sumLegs(legs);
  const shifts = [...new Set(visits.map(({ shift }) => shift))];
  const optimizedPath = optimized
    ?.map(({ id: activityId }) => positionOf.get(activityId))
    .filter((point): point is Point => Boolean(point));
  const selectedIndex = visits.findIndex(({ id: key }) => key === selected?.id);
  const selectedVisit = visits[selectedIndex];
  const selectedPosition = positions[selectedIndex];

  return (
    <section className="day-view__map" aria-label="Mapa do dia">
      <div className="day-view__map-frame">
        <div
          className={`day-view__map-canvas${selectedVisit ? ' has-selection' : ''}`}
        >
          {tiles.map((tile) => (
            <img
              key={`${tile.key}-${attempt}`}
              alt=""
              src={tile.url}
              width={tile.size}
              height={tile.size}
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
          <svg
            className="day-graph"
            viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
            aria-hidden="true"
          >
            <defs>
              {edges.map((edge, index) => (
                <linearGradient
                  key={edge.key}
                  id={`${id}-edge-${index}`}
                  gradientUnits="userSpaceOnUse"
                  x1={edge.from.x}
                  y1={edge.from.y}
                  x2={edge.to.x}
                  y2={edge.to.y}
                >
                  <stop
                    className={`day-graph__stop time-of-day--${edge.fromShift}`}
                    offset="0"
                  />
                  <stop
                    className={`day-graph__stop time-of-day--${edge.toShift}`}
                    offset="1"
                  />
                </linearGradient>
              ))}
            </defs>
            {edges.map((edge, index) => {
              const path = curve(edge.from, edge.to);
              const arrow = path.at(0.64);
              const label = path.at(0.42);
              const linked =
                selectedVisit &&
                (edge.fromId === selectedVisit.id ||
                  edge.toId === selectedVisit.id);
              return (
                <g
                  className={`day-graph__edge${linked ? ' is-linked' : ''}`}
                  key={edge.key}
                  data-edge={edge.label}
                >
                  <path className="day-graph__casing" d={path.d} />
                  <path
                    className={`day-graph__line day-graph__line--${edge.leg.mode}`}
                    stroke={`url(#${id}-edge-${index})`}
                    d={path.d}
                  />
                  {path.length >= MIN_LABELED_EDGE && (
                    <>
                      <path
                        className={`day-graph__arrow time-of-day--${edge.toShift}`}
                        d="M -7 -6 L 7 0 L -7 6 Z"
                        transform={`translate(${arrow.x} ${arrow.y}) rotate(${path.angleAt(0.64)})`}
                      />
                      <g
                        className="day-graph__label"
                        transform={`translate(${label.x} ${label.y})`}
                      >
                        <rect x="-25" y="-11" width="50" height="22" rx="11" />
                        <text textAnchor="middle" dominantBaseline="central">
                          {formatDuration(edge.leg.minutes)}
                        </text>
                      </g>
                    </>
                  )}
                </g>
              );
            })}
            {!overview && optimizedPath && optimizedPath.length > 1 && (
              <polyline
                className="day-graph__optimized"
                points={optimizedPath.map(({ x, y }) => `${x},${y}`).join(' ')}
              />
            )}
          </svg>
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
            © OpenStreetMap
          </a>
        </div>
        {selectedVisit && selectedPosition && (
          <MapPopup
            tripId={tripId}
            visit={selectedVisit}
            position={selectedPosition}
            onClose={onClear}
            onEditNote={onEditNote}
          />
        )}
      </div>
      <div className="day-view__map-bar">
        <div
          className="day-view__zoom"
          role="group"
          aria-label="Nível de zoom do mapa"
        >
          <button
            type="button"
            aria-pressed={!overview}
            onClick={() => setOverview(false)}
          >
            Rotas
          </button>
          <button
            type="button"
            aria-pressed={overview}
            onClick={() => setOverview(true)}
          >
            Cidade
          </button>
        </div>
        <MapLegend
          shifts={shifts}
          showRoutes={!overview}
          showOptimized={!overview && Boolean(optimizedPath)}
        />
      </div>

      {routeEdges.length > 0 && (
        <details className="day-view__map-legs">
          <summary>
            Percurso estimado: {formatDistance(totals.distanceKm)} ·{' '}
            {formatDuration(totals.minutes)} de deslocamento
          </summary>
          <ol aria-label="Trechos do percurso">
            {routeEdges.map((edge) => (
              <li key={edge.key}>
                {edge.label} · {formatDuration(edge.leg.minutes)}{' '}
                {travelModeLabel[edge.leg.mode]} ·{' '}
                {formatDistance(edge.leg.distanceKm)}
              </li>
            ))}
          </ol>
          <p>
            Distância calculada pelas coordenadas dos lugares, com acréscimo
            médio do traçado das ruas.
          </p>
        </details>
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
    </section>
  );
}

function MapPopup({
  tripId,
  visit,
  position,
  onClose,
  onEditNote,
}: {
  tripId: string;
  visit: ScheduledActivity & {
    number: number;
    shift: TimeOfDay;
    nextLeg: LegEstimate | null;
  };
  position: Point;
  onClose?: () => void;
  onEditNote?: (activity: ScheduledActivity) => void;
}) {
  const { pathname, search } = useLocation();
  const below = position.y < MAP_HEIGHT * 0.42;
  const align =
    position.x < MAP_WIDTH * 0.25
      ? ' is-start'
      : position.x > MAP_WIDTH * 0.75
        ? ' is-end'
        : '';

  return (
    <div
      className={`day-view__map-popup time-of-day--${visit.shift}${below ? ' is-below' : ''}${align}`}
      style={{
        left: `${(position.x / MAP_WIDTH) * 100}%`,
        top: `${(position.y / MAP_HEIGHT) * 100}%`,
      }}
      aria-live="polite"
    >
      <p className="day-view__map-popup-shift">
        <span aria-hidden="true">{visit.number}</span>
        {TIME_OF_DAY[visit.shift].label}
      </p>
      <strong>{visit.name}</strong>
      <p>
        {visit.startsAt.slice(0, 5)} · {formatDuration(visit.durationMinutes)}
      </p>
      {visit.nextLeg && (
        <p className="day-view__map-popup-next">
          Próxima visita: {formatDuration(visit.nextLeg.minutes)}{' '}
          {travelModeLabel[visit.nextLeg.mode]}
        </p>
      )}
      {visit.description && (
        <p className="day-view__map-popup-note">{visit.description}</p>
      )}
      {onEditNote && <NoteButton activity={visit} onEdit={onEditNote} />}
      {visit.placeId && (
        <Link
          className="icon-action day-view__map-popup-link"
          to={routes.place(visit.placeId, tripId)}
          state={{ backTo: pathname + search }}
        >
          <Icon name="eye" />
          Ver detalhes do lugar
        </Link>
      )}
      {onClose && (
        <button
          className="day-view__map-popup-close"
          type="button"
          aria-label="Fechar detalhes da visita"
          onClick={onClose}
        >
          <span aria-hidden="true">×</span>
        </button>
      )}
    </div>
  );
}

function MapLegend({
  shifts,
  showRoutes,
  showOptimized,
}: {
  shifts: TimeOfDay[];
  showRoutes: boolean;
  showOptimized: boolean;
}) {
  return (
    <ul className="day-graph__legend" aria-label="Legenda do mapa">
      {shifts.map((shift) => (
        <li key={shift}>
          <span
            className={`day-graph__legend-dot time-of-day--${shift}`}
            aria-hidden="true"
          />
          {TIME_OF_DAY[shift].label}
        </li>
      ))}
      {showRoutes && (
        <li>
          <span className="day-graph__legend-line" aria-hidden="true" />
          Deslocamento
        </li>
      )}
      {showOptimized && (
        <li>
          <span
            className="day-graph__legend-line day-graph__legend-line--optimized"
            aria-hidden="true"
          />
          Ordem sugerida
        </li>
      )}
    </ul>
  );
}
