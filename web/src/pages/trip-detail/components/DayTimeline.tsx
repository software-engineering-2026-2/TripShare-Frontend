import type { TripDay } from '../../../resources/api/days/contract';
import {
  formatDuration,
  getTimeOfDay,
  TIME_OF_DAY,
  toMinutes,
  type TimeOfDay,
} from '../../../resources/api/trips/itinerary';

import { hasMapLocation } from './dayMapProjection';
import { NoteButton } from './VisitNoteDialog';
import {
  buildRouteLegs,
  formatDistance,
  travelModeLabel,
} from './routeEstimate';

/** Minutos livres entre o fim da atividade anterior e o início da atual. */
function gapMinutes(
  day: TripDay,
  previous: TripDay['activities'][number],
  current: TripDay['activities'][number],
) {
  const previousEnd =
    toMinutes(previous.endsAt.slice(11, 16)) +
    (previous.endsAt.slice(0, 10) !== day.date ? 24 * 60 : 0);
  return toMinutes(current.startsAt) - previousEnd;
}

export default function DayTimeline({
  day,
  activeActivityId,
  onSelectActivity,
  onEditNote,
}: {
  day: TripDay;
  activeActivityId?: string;
  onSelectActivity?: (id: string) => void;
  onEditNote?: (activity: TripDay['activities'][number]) => void;
}) {
  const groups = new Map<
    TimeOfDay,
    { activity: TripDay['activities'][number]; index: number }[]
  >();
  const legs = buildRouteLegs(day.activities);
  /** Clicar só faz sentido se houver mapa ou observação para abrir. */
  const isSelectable = (activity: TripDay['activities'][number]) =>
    Boolean(onSelectActivity) &&
    (hasMapLocation(activity) || Boolean(onEditNote));
  day.activities.forEach((activity, index) => {
    const shift = getTimeOfDay(toMinutes(activity.startsAt));
    const group = groups.get(shift) ?? [];
    group.push({ activity, index });
    groups.set(shift, group);
  });

  return (
    <div className="day-itinerary">
      <div className="day-itinerary__endpoint">
        <p className="day-itinerary__endpoint-label">Saída</p>
        <time className="day-itinerary__endpoint-time">
          {day.departureTime.slice(0, 5)}
        </time>
      </div>
      {day.activities.length === 0 && (
        <p className="trip-detail__day-empty">
          Nenhuma visita programada neste dia.
        </p>
      )}
      {[...groups].map(([shift, items]) => (
        <section
          key={shift}
          className={`day-itinerary__group time-of-day--${shift}`}
          aria-label={TIME_OF_DAY[shift].label}
        >
          <header className="day-itinerary__group-header">
            <h4 className="day-itinerary__group-title">
              {TIME_OF_DAY[shift].label}
            </h4>
            <span className="day-itinerary__group-range">
              {TIME_OF_DAY[shift].range}
            </span>
          </header>
          <ol className="day-itinerary__list trip-schedule__timeline-list">
            {items.map(({ activity, index }) => (
              <li key={activity.id}>
                {index > 0 && (
                  <TravelLeg day={day} index={index} leg={legs[index]} />
                )}
                <article
                  className={`day-itinerary__card${isSelectable(activity) ? ' day-itinerary__card--selectable' : ''}`}
                  data-selected={activeActivityId === activity.id}
                >
                  <span className="day-itinerary__number">{index + 1}</span>
                  <div>
                    <p className="day-itinerary__time">
                      <time>{activity.startsAt.slice(0, 5)}</time> –{' '}
                      <time dateTime={activity.endsAt}>
                        {activity.endsAt.slice(11, 16)}
                      </time>
                      {activity.endsAt.slice(0, 10) !== day.date &&
                        ' (dia seguinte)'}
                    </p>
                    <h5 className="day-itinerary__name">
                      {isSelectable(activity) ? (
                        <button
                          className="day-view__activity-button"
                          type="button"
                          aria-pressed={activeActivityId === activity.id}
                          onClick={() => onSelectActivity?.(activity.id)}
                        >
                          {activity.name}
                        </button>
                      ) : (
                        activity.name
                      )}
                    </h5>
                    <p className="day-itinerary__details">
                      {formatDuration(activity.durationMinutes)}
                    </p>
                    {activity.description && (
                      <p className="day-itinerary__note">
                        {activity.description}
                      </p>
                    )}
                    {activity.locationPending && (
                      <span className="day-itinerary__tag">
                        Localização pendente
                      </span>
                    )}
                    {/* Com localização, a ação fica nos detalhes do mapa. */}
                    {onEditNote &&
                      activeActivityId === activity.id &&
                      !hasMapLocation(activity) && (
                        <NoteButton activity={activity} onEdit={onEditNote} />
                      )}
                  </div>
                </article>
              </li>
            ))}
          </ol>
        </section>
      ))}
      <div className="day-itinerary__endpoint">
        <p className="day-itinerary__endpoint-label">Retorno</p>
        <time className="day-itinerary__endpoint-time">
          {day.returnTime.slice(0, 5)}
        </time>
      </div>
    </div>
  );
}

function TravelLeg({
  day,
  index,
  leg,
}: {
  day: TripDay;
  index: number;
  leg: ReturnType<typeof buildRouteLegs>[number];
}) {
  const activity = day.activities[index];
  const minutes = leg?.minutes ?? activity.travelMinutes;
  if (minutes == null)
    return <p className="day-itinerary__travel">Deslocamento sem estimativa</p>;
  const gap = gapMinutes(day, day.activities[index - 1], activity);

  return (
    <p className="day-itinerary__travel">
      <span className="sr-only">Deslocamento estimado: </span>
      {formatDuration(minutes)}
      {leg &&
        ` ${travelModeLabel[leg.mode]} · ${formatDistance(leg.distanceKm)}`}
      {gap < minutes && (
        <span className="day-itinerary__tag day-itinerary__tag--warning">
          Tempo apertado:{' '}
          {gap > 0 ? `só ${formatDuration(gap)}` : 'nenhum intervalo'} entre as
          visitas
        </span>
      )}
    </p>
  );
}
