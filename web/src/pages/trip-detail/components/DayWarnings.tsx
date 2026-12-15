import type {
  TripDayWarning,
  TripDaySummary,
} from '../../../resources/api/days/contract';
import { formatTripPeriod } from '../../../resources/api/trips/tripValidation';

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
            {code === 'OVERLAP'
              ? 'Horários de atividades sobrepostos.'
              : 'Atividade fora do horário de saída e retorno.'}{' '}
            Posições {positions.map((position) => position + 1).join(', ')}.
          </li>
        );
      })}
    </ul>
  );
}
