import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getTrip,
  getTripActivities,
} from '../../../resources/api/trips/services';
import type { Trip, TripActivity } from '../../../resources/api/trips/contract';
import { SessionContext } from '../../../providers/session';
import { getAuthSession } from '../../../resources/auth/session';
import TripDetailPage from '..';

const config = vi.hoisted(() => ({ USE_MOCKS: true }));
vi.mock('../../../commons/config/env', () => config);
vi.mock('../components/PlanningCart', () => ({
  default: ({ tripId }: { tripId: string }) => (
    <section aria-label="Explorar e carrinho">{tripId}</section>
  ),
}));
vi.mock('../components/PlanningSteps', () => ({
  default: () => <section aria-label="Etapas do planejamento" />,
}));
vi.mock('../components/GenerateOptions', () => ({
  default: () => <section aria-label="Gerar o roteiro" />,
}));
vi.mock('../components/TripItineraries', () => ({
  default: () => <section aria-label="Paradas da viagem" />,
}));
vi.mock('../components/TripSchedule', () => ({
  default: ({ tripId }: { tripId: string }) => (
    <section aria-label="Roteiro diário">{tripId}</section>
  ),
}));

vi.mock('../../../resources/api/trips/services', () => ({
  getTrips: vi.fn().mockResolvedValue([]),
  getTrip: vi.fn(),
  getTripActivities: vi.fn(),
}));

const getTripMock = vi.mocked(getTrip);
const getTripActivitiesMock = vi.mocked(getTripActivities);
const trip: Trip = {
  id: '1',
  name: 'Férias de verão',
  origin: 'Campina Grande',
  startDate: '2027-01-10',
  endDate: '2027-01-12',
  durationDays: 3,
  destination: null,
};

function activity(dayNumber: number, name: string, x: number): TripActivity {
  return {
    id: name,
    dayNumber,
    name,
    location: 'Centro',
    durationMinutes: 60,
    startsAt: null,
    mapPosition: { x, y: 0 },
  };
}

function renderPage(tripId = '1') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  render(
    <QueryClientProvider client={queryClient}>
      <SessionContext.Provider
        value={{ ...getAuthSession(), uid: 'user', status: 'authenticated' }}
      >
        <MemoryRouter initialEntries={[`/minhas-viagens/${tripId}`]}>
          <Routes>
            <Route
              path="/minhas-viagens/:tripId"
              element={<TripDetailPage />}
            />
          </Routes>
        </MemoryRouter>
      </SessionContext.Provider>
    </QueryClientProvider>,
  );
}

afterEach(cleanup);

beforeEach(() => {
  config.USE_MOCKS = true;
  getTripMock.mockClear();
  getTripActivitiesMock.mockClear();
  getTripMock.mockResolvedValue(trip);
  getTripActivitiesMock.mockResolvedValue({
    lodging: { name: 'Hospedagem', mapPosition: { x: 0, y: 0 } },
    activities: [
      activity(1, 'Longe', 900),
      activity(1, 'Perto', 100),
      activity(2, 'Museu', 300),
    ],
  });
});

describe('TripDetailPage', () => {
  it('mostra os dados da viagem e um botão para cada dia', async () => {
    renderPage();

    expect(
      await screen.findByRole('heading', { name: 'Férias de verão' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Saindo de Campina Grande · 10/01/2027 – 12/01/2027 · 3 dias',
      ),
    ).toBeInTheDocument();

    const days = within(
      screen.getByRole('navigation', { name: 'Dias da viagem' }),
    );
    expect(days.getAllByRole('button')).toHaveLength(3);
    expect(days.getByRole('button', { name: 'Dia 1 · 10/01' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('lista os lugares do dia na melhor sequência', async () => {
    renderPage();

    const stops = await screen.findAllByRole('heading', { level: 4 });
    expect(stops.map((stop) => stop.textContent)).toEqual(['Perto', 'Longe']);
    expect(screen.getByRole('img', { name: /2 paradas/ })).toBeInTheDocument();
  });

  it('troca o roteiro ao escolher outro dia', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(
      await screen.findByRole('button', { name: 'Dia 2 · 11/01' }),
    );
    expect(
      screen.getByRole('heading', { name: 'Roteiro do Dia 2 · 11/01' }),
    ).toBeInTheDocument();
    expect(
      screen
        .getAllByRole('heading', { level: 4 })
        .map((stop) => stop.textContent),
    ).toEqual(['Museu']);

    await user.click(screen.getByRole('button', { name: 'Dia 3 · 12/01' }));
    expect(
      screen.getByText('Nenhum lugar para visitar neste dia.'),
    ).toBeInTheDocument();
  });

  it('avisa quando a viagem ainda não tem lugares', async () => {
    getTripActivitiesMock.mockResolvedValue({
      lodging: { name: 'Hospedagem', mapPosition: { x: 0, y: 0 } },
      activities: [],
    });
    renderPage();

    expect(
      await screen.findByText('Esta viagem ainda não tem lugares para visitar'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('mostra erro quando não consegue carregar a viagem', async () => {
    getTripMock.mockRejectedValue(new Error('falha'));
    renderPage();

    expect(
      await screen.findByText('Não foi possível carregar a viagem.'),
    ).toBeInTheDocument();
  });
  it('conecta as áreas de planejamento à viagem consultada no modo real', async () => {
    config.USE_MOCKS = false;
    const tripId = '12345678-1234-4234-8234-123456789abc';
    getTripMock.mockResolvedValue({ ...trip, id: tripId });
    renderPage(tripId);

    expect(
      await screen.findByRole('region', { name: 'Roteiro diário' }),
    ).toHaveTextContent(tripId);
    expect(
      screen.getByRole('region', { name: 'Explorar e carrinho' }),
    ).toHaveTextContent(tripId);
    const regions = screen
      .getAllByRole('region')
      .map((region) => region.getAttribute('aria-label'));
    expect(regions).toEqual([
      'Roteiro diário',
      null,
      'Etapas do planejamento',
      'Explorar e carrinho',
      'Gerar o roteiro',
      'Paradas da viagem',
    ]);
    expect(
      screen.getByRole('region', { name: 'Montar e gerar o roteiro' }),
    ).toContainElement(screen.getByRole('region', { name: 'Gerar o roteiro' }));
    expect(getTripMock.mock.calls[0]?.[0]).toBe(tripId);
    expect(getTripActivitiesMock).not.toHaveBeenCalled();
  });
});
