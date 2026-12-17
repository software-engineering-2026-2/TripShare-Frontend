import type { TripDay } from '../../../resources/api/days/contract';
import {
  formatDuration,
  getTimeOfDay,
  TIME_OF_DAY,
  toMinutes,
  type TimeOfDay,
} from '../../../resources/api/trips/itinerary';

import { hasMapLocation } from './dayMapProjection';

export default function DayTimeline({
  day,
  activeActivityId,
  onSelectActivity,
}: {
  day: TripDay;
  activeActivityId?: string;
  onSelectActivity?: (id: string) => void;
}) {
  const groups = new Map<
    TimeOfDay,
    { activity: TripDay['activities'][number]; index: number }[]
  >();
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
          Nenhuma atividade programada neste dia.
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
                  <p className="day-itinerary__travel">
                    {activity.travelMinutes == null
                      ? 'Estimativa indisponível'
                      : `Deslocamento estimado · ${formatDuration(activity.travelMinutes)}`}
                  </p>
                )}
                <article
                  className="day-itinerary__card"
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
                      {onSelectActivity && hasMapLocation(activity) ? (
                        <button
                          className="day-view__activity-button"
                          type="button"
                          aria-pressed={activeActivityId === activity.id}
                          onClick={() => onSelectActivity(activity.id)}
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
                    {activity.description && <p>{activity.description}</p>}
                    {activity.locationPending && (
                      <span className="day-itinerary__tag">
                        Localização pendente
                      </span>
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
