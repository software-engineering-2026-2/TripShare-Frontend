import { describe, expect, it } from 'vitest';
import {
  formatActivityCount,
  formatDayCount,
  formatItineraryCount,
  formatTripPeriod,
  getTripDays,
  validateEndDate,
  validateName,
  validateOrigin,
  validateStartDate,
} from '../tripValidation';

describe('getTripDays', () => {
  it('conta o primeiro e o último dia', () => {
    expect(getTripDays('2026-11-10', '2026-11-12')).toBe(3);
  });

  it('retorna 1 quando início e término são no mesmo dia', () => {
    expect(getTripDays('2026-11-10', '2026-11-10')).toBe(1);
  });

  it('conta dias entre meses diferentes', () => {
    expect(getTripDays('2026-01-30', '2026-02-02')).toBe(4);
  });

  it('retorna 0 quando falta alguma data', () => {
    expect(getTripDays('', '2026-11-12')).toBe(0);
    expect(getTripDays('2026-11-10', '')).toBe(0);
  });

  it('retorna 0 quando o término é antes do início', () => {
    expect(getTripDays('2026-11-12', '2026-11-10')).toBe(0);
  });
});

describe('formatTripPeriod', () => {
  it('formata o período no padrão brasileiro', () => {
    expect(formatTripPeriod('2026-11-10', '2026-11-12')).toBe(
      '10/11/2026 – 12/11/2026',
    );
  });

  it('mostra uma única data quando a viagem tem um dia', () => {
    expect(formatTripPeriod('2026-11-10', '2026-11-10')).toBe('10/11/2026');
  });
});

describe('formatDayCount', () => {
  it('usa singular e plural', () => {
    expect(formatDayCount(1)).toBe('1 dia');
    expect(formatDayCount(4)).toBe('4 dias');
  });
});

describe('formatActivityCount', () => {
  it('usa singular e plural', () => {
    expect(formatActivityCount(1)).toBe('1 atividade');
    expect(formatActivityCount(3)).toBe('3 atividades');
  });
});

describe('validateName', () => {
  it('rejeita nome vazio ou só com espaços', () => {
    expect(validateName('')).toBe('Informe o nome da viagem.');
    expect(validateName('   ')).toBe('Informe o nome da viagem.');
  });

  it('rejeita nome acima de 120 caracteres', () => {
    expect(validateName('a'.repeat(121))).toBe(
      'O nome deve ter no máximo 120 caracteres.',
    );
  });

  it('aceita nome preenchido', () => {
    expect(validateName('Férias em família')).toBeUndefined();
    expect(validateName('a'.repeat(120))).toBeUndefined();
  });
});

describe('validateOrigin', () => {
  it('aceita origem vazia, pois é opcional', () => {
    expect(validateOrigin('')).toBeUndefined();
    expect(validateOrigin('Campina Grande')).toBeUndefined();
  });

  it('rejeita origem acima de 120 caracteres', () => {
    expect(validateOrigin('a'.repeat(121))).toBe(
      'A origem deve ter no máximo 120 caracteres.',
    );
  });
});

describe('validateStartDate', () => {
  it('rejeita data vazia', () => {
    expect(validateStartDate('')).toBe('Informe a data de início.');
  });

  it('aceita data preenchida', () => {
    expect(validateStartDate('2026-11-10')).toBeUndefined();
  });
});

describe('validateEndDate', () => {
  it('rejeita data vazia', () => {
    expect(validateEndDate('', '2026-11-10')).toBe(
      'Informe a data de término.',
    );
  });

  it('rejeita término antes do início', () => {
    expect(validateEndDate('2026-11-09', '2026-11-10')).toBe(
      'A data de término não pode ser antes da data de início.',
    );
  });

  it('aceita término igual ou depois do início', () => {
    expect(validateEndDate('2026-11-10', '2026-11-10')).toBeUndefined();
    expect(validateEndDate('2026-11-12', '2026-11-10')).toBeUndefined();
  });
});

describe('contagens do resumo de exclusão', () => {
  it('usa singular para 1 e plural para os demais', () => {
    expect(formatItineraryCount(0)).toBe('0 roteiros');
    expect(formatItineraryCount(1)).toBe('1 roteiro');
    expect(formatItineraryCount(2)).toBe('2 roteiros');
  });
});
