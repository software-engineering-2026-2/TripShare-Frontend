import { getTripDays } from './tripValidation';

export interface TripStatus {
  kind: 'upcoming' | 'ongoing' | 'past';
  label: string;
}

/** Data local em AAAA-MM-DD, o mesmo formato das datas da viagem. */
export function toLocalDate(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

/** Situação da viagem em relação a hoje, calculada só pelas datas. */
export function getTripStatus(
  startDate: string,
  endDate: string,
  today = toLocalDate(),
): TripStatus {
  if (today > endDate) return { kind: 'past', label: 'Concluída' };
  if (today === startDate) return { kind: 'ongoing', label: 'Começa hoje' };
  if (today > startDate)
    return {
      kind: 'ongoing',
      label: `Em andamento · dia ${getTripDays(startDate, today)} de ${getTripDays(startDate, endDate)}`,
    };
  const days = getTripDays(today, startDate) - 1;
  return {
    kind: 'upcoming',
    label: days === 1 ? 'Começa amanhã' : `Faltam ${days} dias`,
  };
}
