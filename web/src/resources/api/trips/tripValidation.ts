const DAY_IN_MS = 24 * 60 * 60 * 1000;

export const END_BEFORE_START_MESSAGE =
  'A data de término não pode ser antes da data de início.';

// Datas chegam como AAAA-MM-DD; convertemos em UTC para não sofrer com fuso horário.
function toUtcTime(date: string): number {
  const [year, month, day] = date.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

function formatDate(date: string): string {
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year}`;
}

export function getTripDays(
  startDate: string | null,
  endDate: string | null,
): number {
  if (!startDate || !endDate) {
    return 0;
  }

  const difference = toUtcTime(endDate) - toUtcTime(startDate);

  if (difference < 0) {
    return 0;
  }

  return Math.round(difference / DAY_IN_MS) + 1;
}

export function formatTripPeriod(startDate: string, endDate: string): string {
  if (startDate === endDate) {
    return formatDate(startDate);
  }

  return `${formatDate(startDate)} – ${formatDate(endDate)}`;
}

export function formatDayCount(days: number): string {
  return days === 1 ? '1 dia' : `${days} dias`;
}

export function formatActivityCount(count: number): string {
  return count === 1 ? '1 atividade' : `${count} atividades`;
}

export function formatItineraryCount(count: number): string {
  return count === 1 ? '1 roteiro' : `${count} roteiros`;
}

// Limite de name e origin no back-end, validado antes de trim().
export const TRIP_TEXT_MAX_LENGTH = 120;

export function validateName(value: string): string | undefined {
  if (!value.trim()) {
    return 'Informe o nome da viagem.';
  }

  if (value.length > TRIP_TEXT_MAX_LENGTH) {
    return `O nome deve ter no máximo ${TRIP_TEXT_MAX_LENGTH} caracteres.`;
  }

  return undefined;
}

export function validateOrigin(value: string): string | undefined {
  if (value.length > TRIP_TEXT_MAX_LENGTH) {
    return `A origem deve ter no máximo ${TRIP_TEXT_MAX_LENGTH} caracteres.`;
  }

  return undefined;
}

export function validateStartDate(value: string): string | undefined {
  if (!value) {
    return 'Informe a data de início.';
  }

  return undefined;
}

export function validateEndDate(
  value: string,
  startDate: string,
): string | undefined {
  if (!value) {
    return 'Informe a data de término.';
  }

  if (startDate && value < startDate) {
    return END_BEFORE_START_MESSAGE;
  }

  return undefined;
}
