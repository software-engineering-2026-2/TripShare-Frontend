import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type {
  ScheduledActivity,
  TripDay,
} from '../../../resources/api/days/contract';
import DayView from '../components/DayView';
import DayWarnings from '../components/DayWarnings';

vi.mock('../../../resources/api/trip-discovery/queries', () => ({
  useTripCart: () => ({
    data: {
      global: [{ id: 'global', name: 'Item global' }],
      days: [
        { dayId: 'day', items: [{ id: 'daily', name: 'Item deste dia' }] },
        { dayId: 'other', items: [{ id: 'other', name: 'Item de outro dia' }] },
      ],
    },
  }),
}));

afterEach(cleanup);

const activity: ScheduledActivity = {
  id: 'first',
  name: 'Museu',
  latitude: -8.055,
  longitude: -34.881,
  startsAt: '09:00:00',
  endsAt: '2030-01-12T10:00:00',
  durationMinutes: 60,
  position: 4,
  locationPending: false,
  estimatePending: false,
  timeConstraint: 'FREE',
};

const market: ScheduledActivity = {
  ...activity,
  id: 'second',
  name: 'Mercado',
  latitude: -8.065,
  longitude: -34.877,
  startsAt: '13:00:00',
  endsAt: '2030-01-12T14:00:00',
  position: 8,
  travelMinutes: 12,
};

const unlocated: ScheduledActivity = {
  ...activity,
  id: 'third',
  name: 'Almoço',
  latitude: null,
  longitude: null,
  startsAt: '15:00:00',
  endsAt: '2030-01-12T16:00:00',
  position: 12,
  locationPending: true,
  travelMinutes: null,
  estimatePending: true,
};

const day: TripDay = {
  id: 'day',
  date: '2030-01-12',
  departureTime: '08:00:00',
  returnTime: '20:00:00',
  activities: [activity, market, unlocated],
  warnings: [],
};

it('combina roteiro e itens não alocados do dia e globais no modo Planejamento', () => {
  render(<DayView day={day} tripId="trip" />);

  expect(screen.getByRole('button', { name: 'Planejamento' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(screen.getByRole('heading', { name: 'Museu' })).toBeVisible();
  expect(screen.getByText('Deslocamento estimado · 12 min')).toBeVisible();
  expect(screen.getByText('Estimativa indisponível')).toBeVisible();
  expect(screen.getByText('Localização pendente')).toBeVisible();
  expect(screen.getByText('Item deste dia')).toBeVisible();
  expect(screen.getByText('Item global')).toBeVisible();
  expect(screen.queryByText('Item de outro dia')).not.toBeInTheDocument();
});

it('mantém seleção, numeração e turnos entre mapa e timeline', () => {
  const { container } = render(<DayView day={day} tripId="trip" />);
  fireEvent.click(screen.getByRole('button', { name: 'Dividido' }));
  const map = screen.getByRole('region', { name: 'Mapa do dia' });
  const museumPin = within(map).getByRole('button', {
    name: '1. Museu · Manhã',
  });
  const marketPin = within(map).getByRole('button', {
    name: '2. Mercado · Tarde',
  });
  expect(
    within(map).queryByRole('button', { name: /Almoço/ }),
  ).not.toBeInTheDocument();
  expect(container.querySelectorAll('line')).toHaveLength(1);

  fireEvent.click(marketPin);
  expect(screen.getByRole('button', { name: 'Mercado' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(within(map).getByText('13:00 · 1 h')).toBeVisible();

  fireEvent.click(screen.getByRole('button', { name: 'Museu' }));
  expect(museumPin).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(within(map).getByRole('button', { name: 'Afastado' }));
  expect(container.querySelectorAll('line')).toHaveLength(0);
  expect(museumPin).toBeVisible();

  fireEvent.click(screen.getByRole('button', { name: 'Mapa' }));
  expect(
    screen.queryByRole('heading', { name: 'Museu' }),
  ).not.toBeInTheDocument();
  expect(screen.getByText('Atividades sem localização')).toBeVisible();
  expect(museumPin).toHaveAttribute('aria-pressed', 'true');
});

it('atualiza tempos, marcadores e seleção quando a versão salva muda', () => {
  const { rerender } = render(<DayView day={day} tripId="trip" />);
  fireEvent.click(screen.getByRole('button', { name: 'Dividido' }));
  fireEvent.click(screen.getByRole('button', { name: '2. Mercado · Tarde' }));

  rerender(
    <DayView
      day={{
        ...day,
        activities: [
          activity,
          {
            ...market,
            name: 'Novo mercado',
            travelMinutes: 22,
          },
          unlocated,
        ],
      }}
      tripId="trip"
    />,
  );

  expect(
    screen.getByRole('button', { name: '2. Novo mercado · Tarde' }),
  ).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByText('Deslocamento estimado · 22 min')).toBeVisible();
  expect(
    screen.queryByText('Deslocamento estimado · 12 min'),
  ).not.toBeInTheDocument();

  rerender(
    <DayView
      day={{ ...day, activities: [activity, unlocated] }}
      tripId="trip"
    />,
  );
  expect(
    screen.queryByRole('button', { name: /mercado/i }),
  ).not.toBeInTheDocument();
  expect(
    screen.getByRole('button', { name: '1. Museu · Manhã' }),
  ).toHaveAttribute('aria-pressed', 'false');
  expect(screen.getByText('Estimativa indisponível')).toBeVisible();
});

it('mantém a timeline quando o mapa falha e permite nova tentativa', () => {
  const { container } = render(<DayView day={day} tripId="trip" />);
  fireEvent.click(screen.getByRole('button', { name: 'Mapa' }));
  const tile = container.querySelector('img');
  expect(tile).not.toBeNull();
  fireEvent.error(tile!);

  expect(
    screen.getByText('Não foi possível carregar a base do mapa.'),
  ).toBeVisible();
  expect(screen.getByRole('heading', { name: 'Museu' })).toBeVisible();
  fireEvent.click(
    screen.getByRole('button', { name: 'Tentar carregar mapa novamente' }),
  );
  expect(
    screen.queryByRole('heading', { name: 'Museu' }),
  ).not.toBeInTheDocument();
});

it('mantém a timeline e não solicita mapa para atividades sem coordenadas', () => {
  const { container } = render(
    <DayView day={{ ...day, activities: [unlocated] }} tripId="trip" />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Mapa' }));

  expect(
    screen.getByText(
      'Nenhuma atividade com localização disponível para exibir no mapa.',
    ),
  ).toBeVisible();
  expect(screen.getByRole('heading', { name: 'Almoço' })).toBeVisible();
  expect(container.querySelector('img')).toBeNull();
  expect(screen.queryByText('Estimativa indisponível')).not.toBeInTheDocument();
});

it('exibe mensagens próprias para restrições e estimativas pendentes', () => {
  render(
    <DayWarnings
      days={[{ ...day, activityCount: day.activities.length }]}
      warnings={[
        { dayId: day.id, positions: [4], code: 'CONSTRAINT_VIOLATED' },
        { dayId: day.id, positions: [12], code: 'ESTIMATE_PENDING' },
      ]}
    />,
  );

  expect(
    screen.getByText(/Atividade fora do horário definido pela restrição/),
  ).toBeVisible();
  expect(
    screen.getByText(/Estimativa de deslocamento indisponível/),
  ).toBeVisible();
});
