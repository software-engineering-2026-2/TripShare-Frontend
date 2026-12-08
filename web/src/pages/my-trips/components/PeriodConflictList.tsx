import type { ItineraryConflict } from '../../../resources/api/trips/periodConflicts';
import { formatTripPeriod } from '../../../resources/api/trips/tripValidation';

interface PeriodConflictListProps {
  conflicts: ItineraryConflict[];
}

// O back-end não move nem remove itinerários ao editar: só lista os que impedem o novo período.
export default function PeriodConflictList({
  conflicts,
}: PeriodConflictListProps) {
  return (
    <div className="trip-period-conflicts" role="alert">
      <p className="trip-period-conflicts__intro">
        O novo período deixa de fora{' '}
        {conflicts.length === 1 ? 'este roteiro' : 'estes roteiros'}. Ajuste as
        datas da viagem para incluí-los ou altere os roteiros antes de salvar.
      </p>
      <ul className="trip-period-conflicts__list">
        {conflicts.map((conflict) => (
          <li key={conflict.id}>
            {conflict.name} ·{' '}
            {formatTripPeriod(conflict.startDate, conflict.endDate)}
          </li>
        ))}
      </ul>
    </div>
  );
}
