import { ApiError, getApiMessage } from '../../client/http';

// Itinerário que ficaria fora do novo período (PATCH /trips/{id} responde 409).
export interface ItineraryConflict {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
}

// Mensagem do back-end para TripException.INVALID_PERIOD (o 400 também cobre corpo inválido).
const INVALID_PERIOD_MESSAGE = 'End date cannot be before start date';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isItineraryConflict(item: unknown): item is ItineraryConflict {
  if (!item || typeof item !== 'object') return false;
  const { id, name, startDate, endDate } = item as Record<string, unknown>;
  return (
    typeof id === 'string' &&
    typeof name === 'string' &&
    typeof startDate === 'string' &&
    DATE_PATTERN.test(startDate) &&
    typeof endDate === 'string' &&
    DATE_PATTERN.test(endDate)
  );
}

export function getPeriodConflicts(error: unknown): ItineraryConflict[] | null {
  if (!(error instanceof ApiError) || error.status !== 409) return null;
  const conflicts = (error.body as { conflicts?: unknown } | null)?.conflicts;
  return Array.isArray(conflicts) &&
    conflicts.length > 0 &&
    conflicts.every(isItineraryConflict)
    ? conflicts
    : null;
}

export function isInvalidPeriodError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.status === 400 &&
    getApiMessage(error) === INVALID_PERIOD_MESSAGE
  );
}
