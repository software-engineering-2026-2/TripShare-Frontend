import type {
  DayWarningCode,
  TripDayWarning,
  TripDaySummary,
} from '../../../resources/api/days/contract';
import { formatTripPeriod } from '../../../resources/api/trips/tripValidation';

const messages: Record<DayWarningCode, string> = {
  OVERLAP: 'Horários de visitas sobrepostos.',
  OUTSIDE_DAY_WINDOW: 'Visita fora do horário de saída e retorno.',
  CONSTRAINT_VIOLATED: 'Visita fora do horário definido para ela.',
  ESTIMATE_PENDING: 'Estimativa de deslocamento indisponível.',
};

export default function DayWarnings({
  warnings,
  days,
}: {
  warnings: TripDayWarning[];
  days: TripDaySummary[];
}) {
  if (!warnings.length) return null;

  return (
    <ul className="trip-schedule__warnings">
      {warnings.map(({ code, dayId, positions }, index) => {
        const day = days.find(({ id }) => id === dayId);
        return (
          <li key={`${dayId}-${code}-${index}`}>
            {day && `${formatTripPeriod(day.date, day.date)} · `}
            {messages[code]} {positions.length === 1 ? 'Visita' : 'Visitas'}{' '}
            {positions.map((position) => position + 1).join(', ')}.
          </li>
        );
      })}
    </ul>
  );
}
