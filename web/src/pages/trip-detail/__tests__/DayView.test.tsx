import {
  cleanup,
  fireEvent,
  render as testingRender,
  screen,
  within,
} from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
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

function render(ui: ReactElement) {
  return testingRender(ui, { wrapper: MemoryRouter });
}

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

it('combina roteiro e itens não alocados do dia e globais no modo Só lista', () => {
  render(<DayView day={day} tripId="trip" />);
  fireEvent.click(screen.getByRole('button', { name: 'Só lista' }));

  expect(screen.getByRole('button', { name: 'Só lista' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(screen.getByRole('heading', { name: 'Museu' })).toBeVisible();
  expect(
    screen.getByText(/^11 min de carro · 1,6 km/, {
      selector: '.day-itinerary__travel',
    }),
  ).toBeVisible();
  expect(screen.getByText('Deslocamento sem estimativa')).toBeVisible();
  expect(screen.getByText('Localização pendente')).toBeVisible();
  expect(screen.getByText('Item deste dia')).toBeVisible();
  expect(screen.getByText('Item global')).toBeVisible();
  expect(screen.queryByText('Item de outro dia')).not.toBeInTheDocument();
});

it('mostra lista e grafo lado a lado, com numeração, turnos e seleção compartilhada', () => {
  const { container } = render(<DayView day={day} tripId="trip" />);
  expect(screen.getByRole('button', { name: 'Lista e mapa' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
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

  const edges = container.querySelectorAll('.day-graph__edge');
  expect(edges).toHaveLength(1);
  expect(edges[0]).toHaveAttribute('data-edge', '1 → 2');
  expect(edges[0]).toHaveTextContent('11 min');
  const legend = within(map).getByRole('list', { name: 'Legenda do mapa' });
  expect(legend).toHaveTextContent('Manhã');
  expect(legend).toHaveTextContent('Tarde');
  expect(
    within(map).getByText(/Percurso estimado: 1,6 km · 11 min/),
  ).toBeVisible();
  expect(
    within(map).getByRole('list', { name: 'Trechos do percurso' }),
  ).toHaveTextContent('1 → 2 · 11 min de carro · 1,6 km');

  fireEvent.click(marketPin);
  expect(screen.getByRole('button', { name: 'Mercado' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(within(map).getByText('13:00 · 1 h')).toBeVisible();

  fireEvent.click(screen.getByRole('button', { name: 'Museu' }));
  expect(museumPin).toHaveAttribute('aria-pressed', 'true');

  fireEvent.click(screen.getByRole('button', { name: 'Só mapa' }));
  expect(
    screen.queryByRole('heading', { name: 'Museu' }),
  ).not.toBeInTheDocument();
  expect(screen.getByText('Visitas sem localização')).toBeVisible();
  expect(museumPin).toHaveAttribute('aria-pressed', 'true');
});

it('mostra a visita no mapa ao clicar no card, mesmo no modo Só lista', () => {
  const { container } = render(<DayView day={day} tripId="trip" />);
  fireEvent.click(screen.getByRole('button', { name: 'Só lista' }));
  expect(
    screen.queryByRole('region', { name: 'Mapa do dia' }),
  ).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Mercado' }));

  expect(screen.getByRole('button', { name: 'Lista e mapa' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const map = screen.getByRole('region', { name: 'Mapa do dia' });
  expect(
    within(map).getByRole('button', { name: '2. Mercado · Tarde' }),
  ).toHaveAttribute('aria-pressed', 'true');
  expect(
    within(map).getByText('Mercado', { selector: 'strong' }),
  ).toBeVisible();
  expect(container.querySelector('.day-graph__edge.is-linked')).not.toBeNull();
  expect(
    screen.queryByRole('button', { name: 'Almoço' }),
  ).not.toBeInTheDocument();

  fireEvent.click(
    within(map).getByRole('button', { name: 'Fechar detalhes da visita' }),
  );
  expect(within(map).queryByText('13:00 · 1 h')).not.toBeInTheDocument();
});

it('atualiza tempos, marcadores e seleção quando a versão salva muda', () => {
  const { rerender } = render(<DayView day={day} tripId="trip" />);
  fireEvent.click(screen.getByRole('button', { name: '2. Mercado · Tarde' }));

  rerender(
    <DayView
      day={{
        ...day,
        activities: [
          activity,
          { ...market, name: 'Novo mercado', latitude: -8.1 },
          unlocated,
        ],
      }}
      tripId="trip"
    />,
  );

  expect(
    screen.getByRole('button', { name: '2. Novo mercado · Tarde' }),
  ).toHaveAttribute('aria-pressed', 'true');
  expect(
    screen.queryByText(/11 min de carro · 1,6 km/, {
      selector: '.day-itinerary__travel',
    }),
  ).not.toBeInTheDocument();
  expect(
    screen.getByText(/21 min de carro/, { selector: '.day-itinerary__travel' }),
  ).toBeVisible();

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
  expect(screen.getByText('Deslocamento sem estimativa')).toBeVisible();
});

it('usa a estimativa salva quando falta localização e avisa sobre tempo apertado', () => {
  render(
    <DayView
      day={{
        ...day,
        activities: [
          activity,
          {
            ...market,
            latitude: -8.2,
            startsAt: '10:05:00',
            endsAt: '2030-01-12T11:05:00',
          },
          { ...unlocated, travelMinutes: 15, estimatePending: false },
        ],
      }}
      tripId="trip"
    />,
  );

  expect(
    screen.getByText(/Tempo apertado: só 5 min entre as visitas/),
  ).toBeVisible();
  expect(
    screen.getByText(/^15 min/, { selector: '.day-itinerary__travel' }),
  ).toBeVisible();
});

it('sugere uma ordem de visita mais curta e permite aplicá-la', () => {
  const onApplyOrder = vi.fn();
  const stop = (name: string, latitude: number, hour: number) => ({
    ...activity,
    id: name,
    name,
    latitude,
    longitude: -34.88,
    startsAt: `${String(hour).padStart(2, '0')}:00:00`,
    endsAt: `2030-01-12T${String(hour + 1).padStart(2, '0')}:00:00`,
  });
  const { container } = render(
    <DayView
      day={{
        ...day,
        activities: [
          stop('A', -8.0, 9),
          stop('C', -8.2, 11),
          stop('B', -8.1, 13),
          stop('D', -8.3, 15),
        ],
      }}
      tripId="trip"
      onApplyOrder={onApplyOrder}
    />,
  );

  const panel = screen.getByRole('complementary', {
    name: 'Ordem de visita sugerida',
  });
  expect(panel).toHaveTextContent('Ordem sugerida: A → B → C → D.');
  fireEvent.click(within(panel).getByRole('button', { name: 'Ver no mapa' }));
  expect(container.querySelector('.day-graph__optimized')).not.toBeNull();

  fireEvent.click(
    within(panel).getByRole('button', { name: 'Aplicar ordem sugerida' }),
  );
  const applied = onApplyOrder.mock.calls[0][0] as ScheduledActivity[];
  expect(applied.map(({ name }) => name)).toEqual(['A', 'B', 'C', 'D']);
  expect(applied[0].startsAt).toBe('09:00');
  expect(applied.map(({ position }) => position)).toEqual([0, 1, 2, 3]);
});

it('mantém a timeline quando o mapa falha e permite nova tentativa', () => {
  const { container } = render(<DayView day={day} tripId="trip" />);
  fireEvent.click(screen.getByRole('button', { name: 'Só mapa' }));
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
  fireEvent.click(screen.getByRole('button', { name: 'Só mapa' }));

  expect(
    screen.getByText(
      'Nenhuma atividade com localização disponível para exibir no mapa.',
    ),
  ).toBeVisible();
  expect(screen.getByRole('heading', { name: 'Almoço' })).toBeVisible();
  expect(container.querySelector('img')).toBeNull();
  expect(
    screen.queryByText('Deslocamento sem estimativa'),
  ).not.toBeInTheDocument();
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
    screen.getByText(/Visita fora do horário definido para ela/),
  ).toBeVisible();
  expect(
    screen.getByText(/Estimativa de deslocamento indisponível/),
  ).toBeVisible();
});

it('alterna entre as rotas e a visão afastada da cidade', () => {
  const { container } = render(<DayView day={day} tripId="trip" />);
  const map = within(screen.getByRole('region', { name: 'Mapa do dia' }));
  const tile = () => container.querySelector('img')?.getAttribute('src');
  const detailed = tile();
  expect(container.querySelectorAll('.day-graph__edge')).toHaveLength(1);

  fireEvent.click(map.getByRole('button', { name: 'Cidade' }));
  expect(container.querySelectorAll('.day-graph__edge')).toHaveLength(0);
  expect(tile()).not.toBe(detailed);
  expect(
    map.getByRole('button', { name: '1. Museu · Manhã' }),
  ).toBeInTheDocument();
  expect(map.queryByText('Deslocamento')).not.toBeInTheDocument();

  fireEvent.click(map.getByRole('button', { name: 'Rotas' }));
  expect(container.querySelectorAll('.day-graph__edge')).toHaveLength(1);
});

it('abre os detalhes do lugar do catálogo a partir do mapa', () => {
  render(
    <DayView
      day={{
        ...day,
        activities: [{ ...activity, placeId: 'place-1' }, market],
      }}
      tripId="trip"
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Museu' }));
  expect(
    screen.getByRole('link', { name: 'Ver detalhes do lugar' }),
  ).toHaveAttribute('href', '/locais/place-1?tripId=trip');

  // Visita criada pelo usuário não tem página de lugar.
  fireEvent.click(screen.getByRole('button', { name: 'Mercado' }));
  expect(
    screen.queryByRole('link', { name: 'Ver detalhes do lugar' }),
  ).not.toBeInTheDocument();
});
