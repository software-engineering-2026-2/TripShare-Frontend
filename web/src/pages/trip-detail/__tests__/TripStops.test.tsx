import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SessionContext } from '../../../providers/session';
import type {
  CreateTripItineraryInput,
  TripItinerary,
} from '../../../resources/api/itineraries/contract';
import type { Trip } from '../../../resources/api/trips/contract';
import { getAuthSession } from '../../../resources/auth/session';
import { requestAuthenticated } from '../../../resources/client/tripshare';
import { render } from '../../../test/render';
import TripHeader from '../components/TripHeader';
import TripSchedule from '../components/TripSchedule';

vi.mock('../../../commons/config/env', () => ({ USE_MOCKS: false }));
vi.mock('../../../resources/client/tripshare', () => ({
  requestAuthenticated: vi.fn(),
}));

const request = vi.mocked(requestAuthenticated);
const trip: Trip = {
  id: 'trip',
  name: 'Férias',
  origin: null,
  startDate: '2030-01-13',
  endDate: '2030-01-15',
  durationDays: 3,
  destination: null,
};
const paraty: TripItinerary = {
  id: 'paraty',
  tripId: 'trip',
  name: 'Paraty',
  description: null,
  destinationId: 'destination',
  startDate: '2030-01-14',
  endDate: '2030-01-15',
};
let stops: TripItinerary[];

function renderTrip(search = '') {
  render(
    <SessionContext.Provider
      value={{ ...getAuthSession(), uid: 'user', status: 'authenticated' }}
    >
      <MemoryRouter initialEntries={[`/minhas-viagens/trip${search}`]}>
        <TripHeader trip={trip} />
        <TripSchedule tripId="trip" destination={null} />
      </MemoryRouter>
    </SessionContext.Provider>,
  );
  return userEvent.setup();
}

beforeEach(() => {
  stops = [];
  request.mockReset();
  request.mockImplementation(async (path, options) => {
    const days = ['2030-01-13', '2030-01-14', '2030-01-15'].map(
      (date, index) => ({
        id: `day-${index + 1}`,
        date,
        departureTime: '08:00:00',
        returnTime: '20:00:00',
        activityCount: 0,
      }),
    );
    if (path === '/trips/trip/cart-items')
      return { unallocatedCount: 0, global: [], days: [] };
    if (path === '/trips/trip/days') return { revision: 1, days };
    if (path === '/trips/trip/itineraries') {
      if (options.method === 'POST') {
        const created = {
          ...paraty,
          id: 'new',
          destinationId: null,
          ...(options.body as CreateTripItineraryInput),
        } as TripItinerary;
        stops = [...stops, created];
        return created;
      }
      return {
        content: stops,
        page: 0,
        size: 20,
        totalElements: stops.length,
        totalPages: 1,
        last: true,
      };
    }
    const day = days.find(({ id }) => path === `/trips/trip/days/${id}`);
    return { revision: 1, day: { ...day, activities: [], warnings: [] } };
  });
});
afterEach(cleanup);

it('mostra a parada nova na capa, no dia e no diálogo, sem recarregar', async () => {
  const user = renderTrip();
  expect(await screen.findByRole('link', { name: /^Dia 1/ })).toBeVisible();
  expect(screen.queryByText('Paradas')).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Editar viagem' }));
  await user.click(screen.getByRole('button', { name: 'Adicionar parada' }));
  const form = within(screen.getByRole('dialog', { name: 'Adicionar parada' }));
  await user.type(form.getByLabelText('Nome da parada'), 'Petrópolis');
  await user.click(form.getByRole('button', { name: 'Salvar parada' }));

  expect(
    await screen.findByText('Petrópolis entrou na viagem.'),
  ).toBeInTheDocument();
  expect(
    screen.getByRole('button', { name: 'Editar parada Petrópolis' }),
  ).toBeInTheDocument();
  expect(screen.getByRole('list', { name: 'Paradas' })).toHaveTextContent(
    'Petrópolis · 13/01 · sem destino',
  );
  const [first, second] = within(
    screen.getByRole('navigation', { name: 'Dias da viagem' }),
  ).getAllByRole('link');
  expect(first).toHaveTextContent('Petrópolis');
  expect(second).not.toHaveTextContent('Petrópolis');
});

it('leva às atrações da parada pela capa e pelo dia', async () => {
  stops = [paraty];
  renderTrip('?dia=2');

  const explore = '/minhas-viagens/trip/explorar?parada=paraty';
  expect(
    await screen.findByRole('link', { name: 'Paraty · 14/01 – 15/01' }),
  ).toHaveAttribute('href', explore);
  expect(await screen.findByText('Parada: Paraty')).toBeVisible();
  await waitFor(() =>
    expect(
      screen.getByRole('link', { name: /Escolher atrações/ }),
    ).toHaveAttribute('href', explore),
  );
});
