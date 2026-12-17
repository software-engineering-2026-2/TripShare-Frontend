import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getExternalPlace } from '../../../resources/api/places/services';
import type {
  ExploreCard,
  ExploreFilters,
} from '../../../resources/api/trip-discovery/contract';
import { addTripCartItem } from '../../../resources/api/trip-discovery/services';
import { ApiError } from '../../../resources/client/http';
import { render } from '../../../test/render';
import ExplorePanel from '../components/ExplorePanel';

const explore = vi.hoisted(() => ({
  result: (() => ({})) as (filters: object) => object,
}));
const refresh = vi.hoisted(() => vi.fn());

vi.mock('../../../providers/session', () => ({
  useSession: () => ({ uid: 'user-1' }),
}));
vi.mock('../../../resources/api/itineraries/queries', () => ({
  useTripItineraries: () => ({}),
}));
vi.mock('../../../resources/api/trip-discovery/queries', () => ({
  useTripExplore: (_: string, filters: ExploreFilters) =>
    explore.result(filters),
  useRefreshTripDiscovery: () => refresh,
}));
vi.mock('../../../resources/api/trip-discovery/services', () => ({
  addTripCartItem: vi.fn(),
}));
vi.mock('../../../resources/api/places/services', () => ({
  getExternalPlace: vi.fn(),
}));

const museum: ExploreCard = {
  source: 'FOURSQUARE',
  externalId: 'museum',
  name: 'Museu do Amanhã',
  placeType: 'MUSEUM',
  categories: [{ id: 'cat-museum', name: 'Science Museum' }],
  openingHours: [],
  openingHoursEstimated: false,
  alreadyAdded: false,
};
const park: ExploreCard = {
  ...museum,
  externalId: 'park',
  name: 'Parque Lage',
  placeType: 'PARK',
  categories: [{ id: 'cat-park', name: 'Park' }],
  alreadyAdded: true,
};
const extraMuseum: ExploreCard = {
  ...museum,
  externalId: 'extra',
  name: 'Museu Naval',
};
const getExternalPlaceMock = vi.mocked(getExternalPlace);
const addMock = vi.mocked(addTripCartItem);

function renderExplore() {
  const callbacks = {
    onAdded: vi.fn(),
    onSchedule: vi.fn(),
    onChooseDestination: vi.fn(),
  };
  render(
    <MemoryRouter>
      <ExplorePanel
        tripId="trip-1"
        hasDestination
        days={[]}
        loadingDays={false}
        {...callbacks}
      />
    </MemoryRouter>,
  );
  return { user: userEvent.setup(), ...callbacks };
}

function placeNames() {
  return screen
    .getAllByRole('heading', { level: 3 })
    .map((heading) => heading.textContent);
}

beforeEach(() => {
  vi.clearAllMocks();
  explore.result = () => ({ data: [museum, park] });
});
afterEach(cleanup);

describe('Explorar atrações', () => {
  it('adiciona com um clique usando a duração sugerida pelo tipo', async () => {
    addMock.mockResolvedValue({} as never);
    const { user, onAdded, onSchedule } = renderExplore();

    expect(screen.getByText('Visita de 2h')).toBeVisible();
    await user.click(
      screen.getByRole('button', { name: 'Adicionar Museu do Amanhã' }),
    );

    expect(addMock).toHaveBeenCalledWith('trip-1', {
      source: 'FOURSQUARE',
      externalId: 'museum',
      durationMinutes: 120,
    });
    await waitFor(() =>
      expect(onAdded).toHaveBeenCalledWith(
        'Museu do Amanhã entrou no carrinho.',
      ),
    );
    expect(refresh).toHaveBeenCalledWith('explore');
    expect(onSchedule).not.toHaveBeenCalled();
  });

  it('abre a inclusão completa quando a API pede confirmação', async () => {
    addMock.mockRejectedValue(
      new ApiError(409, {
        confirmation: 'token',
        warnings: [{ code: 'DUPLICATE_PLACE', dayId: null, positions: [] }],
      }),
    );
    const { user, onSchedule } = renderExplore();

    await user.click(
      screen.getByRole('button', { name: 'Adicionar Museu do Amanhã' }),
    );
    await waitFor(() =>
      expect(onSchedule).toHaveBeenCalledWith(museum, expect.anything()),
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('não adiciona de novo sem passar pela confirmação', async () => {
    const { user, onSchedule } = renderExplore();

    expect(
      screen.queryByRole('button', { name: 'Adicionar Parque Lage' }),
    ).not.toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: 'Adicionar Parque Lage novamente' }),
    );
    expect(onSchedule).toHaveBeenCalledWith(park, expect.anything());
    expect(addMock).not.toHaveBeenCalled();
  });

  it('filtra por texto sem acentos e em português', async () => {
    const { user } = renderExplore();
    const search = screen.getByRole('searchbox', { name: 'Buscar atrações' });

    await user.type(search, 'amanha');
    await waitFor(() => expect(placeNames()).toEqual(['Museu do Amanhã']));

    await user.clear(search);
    await user.type(search, 'parque e praça');
    await waitFor(() => expect(placeNames()).toEqual(['Parque Lage']));

    await user.clear(search);
    await user.type(search, 'xyz');
    await user.click(
      await screen.findByRole('button', { name: 'Limpar filtros' }),
    );
    await waitFor(() => expect(placeNames()).toHaveLength(2));
  });

  it('completa o filtro por tipo com a consulta da categoria', async () => {
    explore.result = (filters) =>
      'category' in filters && filters.category === 'cat-museum'
        ? { data: [museum, extraMuseum] }
        : { data: [museum, park] };
    const { user } = renderExplore();

    const types = within(
      screen.getByRole('group', { name: 'Filtrar por tipo de lugar' }),
    );
    await user.click(types.getByRole('button', { name: 'Museu' }));
    expect(placeNames()).toEqual(['Museu do Amanhã', 'Museu Naval']);

    await user.click(types.getByRole('button', { name: 'Todos' }));
    expect(placeNames()).toEqual(['Museu do Amanhã', 'Parque Lage']);
  });

  it('oferece definir o destino quando a viagem ainda não tem um', async () => {
    explore.result = () => ({
      isError: true,
      error: new ApiError(409, {
        message: 'No searchable destination for this trip',
      }),
    });
    const { user, onChooseDestination } = renderExplore();

    await user.click(screen.getByRole('button', { name: 'Definir destino' }));
    expect(onChooseDestination).toHaveBeenCalledOnce();
  });

  it('consulta os detalhes só ao abrir, sem mostrar coordenadas', async () => {
    getExternalPlaceMock.mockResolvedValue({
      id: null,
      name: museum.name,
      description: 'Museu dedicado às ciências.',
      categories: ['MUSEUM'],
      neighborhood: 'Centro',
      openingHours: [],
      photo: null,
      coordinates: { latitude: -22.8944, longitude: -43.1795 },
    });
    const { user, onSchedule } = renderExplore();
    expect(getExternalPlaceMock).not.toHaveBeenCalled();

    await user.click(
      screen.getByRole('button', { name: 'Ver detalhes de Museu do Amanhã' }),
    );
    const dialog = within(screen.getByRole('dialog'));
    expect(
      await dialog.findByText('Museu dedicado às ciências.'),
    ).toBeInTheDocument();
    expect(dialog.queryByText(/-22\.8944/)).not.toBeInTheDocument();
    expect(getExternalPlaceMock).toHaveBeenCalledWith(
      'FOURSQUARE',
      'museum',
      expect.any(AbortSignal),
    );

    await user.click(
      dialog.getByRole('button', { name: 'Adicionar à viagem' }),
    );
    expect(onSchedule).toHaveBeenCalledWith(museum, expect.anything());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('avisa quando o local foi removido da fonte', async () => {
    getExternalPlaceMock.mockRejectedValue(
      new ApiError(404, { message: 'Place not found' }),
    );
    const { user } = renderExplore();

    await user.click(
      screen.getByRole('button', { name: 'Ver detalhes de Parque Lage' }),
    );
    expect(await screen.findByText('Local indisponível.')).toBeInTheDocument();
  });
});
