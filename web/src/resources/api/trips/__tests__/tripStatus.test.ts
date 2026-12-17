import { describe, expect, it } from 'vitest';
import { getTripStatus, toLocalDate } from '../tripStatus';

describe('getTripStatus', () => {
  it.each([
    ['2026-12-29', 'upcoming', 'Faltam 12 dias'],
    ['2027-01-09', 'upcoming', 'Começa amanhã'],
    ['2027-01-10', 'ongoing', 'Começa hoje'],
    ['2027-01-12', 'ongoing', 'Em andamento · dia 3 de 4'],
    ['2027-01-13', 'ongoing', 'Em andamento · dia 4 de 4'],
    ['2027-01-14', 'past', 'Concluída'],
  ])('em %s a viagem está %s', (today, kind, label) => {
    expect(getTripStatus('2027-01-10', '2027-01-13', today)).toEqual({
      kind,
      label,
    });
  });

  it('usa a data local, não a UTC', () => {
    expect(toLocalDate(new Date(2027, 0, 5, 23, 59))).toBe('2027-01-05');
  });
});
