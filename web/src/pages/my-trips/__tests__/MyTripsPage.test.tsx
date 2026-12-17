import { getAuthSession } from '../../../resources/auth/session';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionContext } from '../../../providers/session';
import { tripQueryKeys } from '../../../resources/api/trips/tripQueryKeys';
import type { Trip } from '../../../resources/api/trips/contract';
import MyTripsPage from '..';

vi.hoisted(() => {
  vi.stubEnv('VITE_USE_MOCKS', 'false');
  vi.stubEnv('VITE_API_URL', 'http://api.test');
});

vi.mock('../../../resources/auth/flow', () => ({
  getIdToken: vi.fn().mockResolvedValue('firebase-id-token'),
}));

const tripId = '40000000-0000-0000-0000-000000000001';
const uid = 'firebase-uid';
const trip: Trip = {
  id: tripId,
  name: 'Mochilão',
  origin: 'Campina Grande',
  startDate: '2027-07-01',
  endDate: '2027-07-15',
  durationDays: 15,
  destination: null,
};

function tripResponse(fields: object = {}) {
  return {
    id: trip.id,
    userId: '10000000-0000-0000-0000-000000000001',
    name: trip.name,
    origin: trip.origin,
    startDate: trip.startDate,
    endDate: trip.endDate,
    durationDays: trip.durationDays,
    destination: trip.destination,
    createdAt: '2026-11-03T12:00:00Z',
    updatedAt: '2026-11-03T12:00:00Z',
    ...fields,
  };
}

const preview = {
  content: [
    {
      id: 'it-1',
      name: 'Roteiro antigo',
      startDate: '2027-07-01',
      endDate: '2027-07-03',
      dayCount: 3,
      activityCount: 4,
    },
  ],
  page: 0,
  size: 20,
  totalElements: 21,
  totalPages: 2,
  last: false,
};

const fetchMock = vi.fn();

function respond(status: number, body?: object) {
  fetchMock.mockResolvedValueOnce(
    new Response(body ? JSON.stringify(body) : null, { status }),
  );
}

function respondTrips(
  content: object[] = [],
  page = 0,
  totalElements = content.length,
) {
  const totalPages = Math.ceil(totalElements / 20);
  respond(200, {
    content,
    page,
    size: 20,
    totalElements,
    totalPages,
    last: page + 1 >= totalPages,
  });
}

function LocationProbe() {
  return <output data-testid="path">{useLocation().pathname}</output>;
}

function renderPage(
  trips: Trip[] = [],
  currentUid: string = uid,
  total = trips.length,
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  if (currentUid !== uid) {
    client.setQueryData(tripQueryKeys.page(uid, 0, 20), { content: trips });
  }
  if (currentUid === uid)
    respondTrips(
      trips.map((item) => tripResponse(item)),
      0,
      total,
    );
  else respondTrips();

  render(
    <SessionContext.Provider
      value={{
        ...getAuthSession(),
        uid: currentUid,
        ready: true,
        status: 'authenticated',
      }}
    >
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <MyTripsPage />
          <LocationProbe />
        </MemoryRouter>
      </QueryClientProvider>
    </SessionContext.Provider>,
  );
  return userEvent.setup();
}

function lastRequest(method?: string) {
  const [url, options] = fetchMock.mock.calls
    .filter(([, request]) => !method || request.method === method)
    .at(-1)!;
  return {
    url,
    method: options.method,
    headers: options.headers,
    body: options.body ? JSON.parse(options.body) : undefined,
  };
}

async function openFormForCreate() {
  const user = renderPage();
  await screen.findByText('Você ainda não tem viagens');
  await user.click(screen.getByRole('button', { name: 'Nova viagem' }));
  const dialog = within(screen.getByRole('dialog'));
  await user.type(dialog.getByLabelText('Nome'), 'Mochilão');
  return { user, dialog };
}

async function openFormForEdit() {
  const user = renderPage([trip]);
  await user.click(
    await screen.findByRole('button', { name: 'Editar viagem Mochilão' }),
  );
  return {
    user,
    dialog: within(screen.getByRole('dialog', { name: 'Editar viagem' })),
  };
}

async function openDeleteDialog(status = 200, body: object = preview) {
  const user = renderPage([trip]);
  respond(status, body);
  if (status === 404) respondTrips();
  await user.click(
    await screen.findByRole('button', { name: 'Excluir viagem Mochilão' }),
  );
  return { user, dialog: within(screen.getByRole('alertdialog')) };
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Minhas Viagens com o backend real', () => {
  it('recupera as viagens persistidas pelo GET /trips', async () => {
    renderPage([trip]);
    expect(
      await screen.findByRole('heading', { name: 'Mochilão' }),
    ).toBeInTheDocument();
    expect(lastRequest()).toMatchObject({
      url: 'http://api.test/trips?page=0&size=20',
      method: 'GET',
      headers: { Authorization: 'Bearer firebase-id-token' },
    });
  });

  it('não exibe viagens de outro UID no cache', async () => {
    renderPage([trip], 'outra-conta');
    expect(
      await screen.findByText('Você ainda não tem viagens'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Mochilão' }),
    ).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('mostra totais e solicita outra página de viagens', async () => {
    const user = renderPage([trip], uid, 21);
    const next = await screen.findByRole('button', { name: 'Próxima' });
    expect(screen.getByText('21 viagens')).toBeInTheDocument();
    respondTrips([tripResponse({ name: 'Viagem da segunda página' })], 1, 21);
    await user.click(next);
    expect(
      await screen.findByRole('heading', { name: 'Viagem da segunda página' }),
    ).toBeInTheDocument();
    expect(lastRequest().url).toBe('http://api.test/trips?page=1&size=20');
  });

  it('cria uma viagem com período e abre a página dela', async () => {
    const { user, dialog } = await openFormForCreate();
    fireEvent.change(dialog.getByLabelText('Data de início'), {
      target: { value: '2027-07-01' },
    });
    fireEvent.change(dialog.getByLabelText('Data de término'), {
      target: { value: '2027-07-05' },
    });
    const created = tripResponse({
      origin: null,
      endDate: '2027-07-05',
      durationDays: 5,
    });
    respond(201, created);
    respondTrips([created]);
    await user.click(dialog.getByRole('button', { name: 'Criar viagem' }));

    expect(
      await screen.findByRole('heading', { name: 'Mochilão' }),
    ).toBeInTheDocument();
    expect(screen.getByText('01/07/2027 – 05/07/2027')).toBeInTheDocument();
    expect(screen.getByText('5 dias')).toBeInTheDocument();
    expect(screen.getByText('Destino a definir')).toBeInTheDocument();
    expect(screen.getByTestId('path')).toHaveTextContent(
      `/minhas-viagens/${tripId}`,
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(lastRequest('POST')).toMatchObject({
      url: 'http://api.test/trips',
      method: 'POST',
      headers: { Authorization: 'Bearer firebase-id-token' },
    });
    expect(lastRequest('POST').body).toEqual({
      name: 'Mochilão',
      startDate: '2027-07-01',
      endDate: '2027-07-05',
    });
  });

  it('edita apenas o nome e usa a resposta para atualizar a lista', async () => {
    const { user, dialog } = await openFormForEdit();
    const name = dialog.getByLabelText('Nome');
    await user.clear(name);
    await user.type(name, 'Mochilão editado');
    const edited = tripResponse({ name: 'Mochilão editado' });
    respond(200, edited);
    respondTrips([edited]);
    await user.click(dialog.getByRole('button', { name: 'Salvar alterações' }));

    expect(
      await screen.findByRole('heading', { name: 'Mochilão editado' }),
    ).toBeInTheDocument();
    expect(lastRequest('PATCH')).toMatchObject({
      url: `http://api.test/trips/${tripId}`,
      method: 'PATCH',
    });
    expect(lastRequest('PATCH').body).toEqual({ name: 'Mochilão editado' });
  });

  it('mostra os roteiros em conflito após 409 e mantém a viagem como estava', async () => {
    const { user, dialog } = await openFormForEdit();
    fireEvent.change(dialog.getByLabelText('Data de término'), {
      target: { value: '2027-07-10' },
    });
    respond(409, {
      status: 409,
      message:
        'Cannot change trip period: itineraries fall outside the new period',
      conflicts: [
        {
          id: '60000000-0000-0000-0000-000000000002',
          name: 'Porto',
          startDate: '2027-07-11',
          endDate: '2027-07-15',
        },
      ],
    });
    await user.click(dialog.getByRole('button', { name: 'Salvar alterações' }));

    expect(
      await dialog.findByText('Porto · 11/07/2027 – 15/07/2027'),
    ).toBeInTheDocument();
    expect(lastRequest().body).toEqual({ endDate: '2027-07-10' });
    expect(screen.getByText('01/07/2027 – 15/07/2027')).toBeInTheDocument();
  });

  it('usa o UUID, pagina a prévia e remove a viagem após o DELETE confirmado', async () => {
    const { user, dialog } = await openDeleteDialog();
    expect(
      await dialog.findByText(/Serão removidos 21 roteiros/),
    ).toBeInTheDocument();
    expect(lastRequest()).toMatchObject({
      url: `http://api.test/trips/${tripId}/delete-preview?page=0&size=20`,
      method: 'GET',
    });

    respond(200, {
      ...preview,
      content: [{ ...preview.content[0], id: 'it-2', name: 'Último roteiro' }],
      page: 1,
      last: true,
    });
    await user.click(dialog.getByRole('button', { name: 'Próxima' }));
    expect(await dialog.findByText(/Último roteiro/)).toBeInTheDocument();
    expect(lastRequest().url).toBe(
      `http://api.test/trips/${tripId}/delete-preview?page=1&size=20`,
    );

    respond(204);
    respondTrips();
    await user.click(dialog.getByRole('button', { name: 'Excluir viagem' }));
    expect(
      await screen.findByText('Você ainda não tem viagens'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(lastRequest('DELETE')).toMatchObject({
      url: `http://api.test/trips/${tripId}?confirm=true`,
      method: 'DELETE',
      headers: { Authorization: 'Bearer firebase-id-token' },
    });
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it('bloqueia exclusão e recarrega a lista quando a prévia responde 404', async () => {
    const { dialog } = await openDeleteDialog(404, {
      status: 404,
      message: 'Trip not found',
    });
    expect(
      await dialog.findByText('Esta viagem não existe mais.'),
    ).toBeInTheDocument();
    expect(
      dialog.getByRole('button', { name: 'Excluir viagem' }),
    ).toBeDisabled();
    expect(
      await screen.findByText('Você ainda não tem viagens'),
    ).toBeInTheDocument();
  });

  it('salva um destino GeoNames antes de usar o UUID no PATCH', async () => {
    const { user, dialog } = await openFormForEdit();
    await user.click(dialog.getByRole('button', { name: 'Escolher destino' }));
    await user.type(dialog.getByLabelText('Buscar localidade'), 'Lisboa');
    const destination = {
      id: '90000000-0000-0000-0000-000000000001',
      name: 'Lisboa',
      municipality: 'Lisboa',
      region: null,
      countryCode: 'PT',
    };
    respond(200, [
      {
        ...destination,
        id: null,
        source: 'GEONAMES',
        externalId: '2267057',
        country: 'Portugal',
        latitude: 38.72,
        longitude: -9.14,
      },
    ]);
    await user.click(dialog.getByRole('button', { name: 'Buscar destino' }));
    expect(lastRequest('GET').url).toBe(
      'http://api.test/destinations?query=Lisboa&more=false',
    );

    respond(200, destination);
    await user.click(
      await dialog.findByRole('button', { name: 'Lisboa · PT' }),
    );
    expect(
      await dialog.findByRole('button', { name: 'Trocar destino' }),
    ).toBeEnabled();
    expect(lastRequest('POST')).toMatchObject({
      url: 'http://api.test/destinations',
      body: { source: 'GEONAMES', externalId: '2267057' },
    });

    const edited = tripResponse({ destination });
    respond(200, edited);
    respondTrips([edited]);
    await user.click(dialog.getByRole('button', { name: 'Salvar alterações' }));
    expect(await screen.findByText('Lisboa')).toBeInTheDocument();
    expect(lastRequest('PATCH').body).toEqual({
      destinationId: destination.id,
    });
  });

  it('cadastra um destino manual com coordenadas válidas e usa o UUID na criação', async () => {
    const { user, dialog } = await openFormForCreate();
    await user.type(dialog.getByLabelText('Data de início'), '2027-07-01');
    await user.type(dialog.getByLabelText('Data de término'), '2027-07-15');
    await user.click(
      dialog.getByRole('button', { name: 'Cadastrar destino manualmente' }),
    );
    await user.type(dialog.getByLabelText('Nome da localidade'), 'Vila Nova');
    await user.type(dialog.getByLabelText('Código do país'), 'br');
    await user.type(dialog.getByLabelText('Latitude'), '0');
    await user.type(dialog.getByLabelText('Longitude'), '-35.1');
    const destination = {
      id: '90000000-0000-0000-0000-000000000002',
      name: 'Vila Nova',
      municipality: null,
      region: null,
      countryCode: 'BR',
    };
    respond(200, destination);
    await user.click(dialog.getByRole('button', { name: 'Salvar destino' }));
    expect(await dialog.findByText('Vila Nova · BR')).toBeInTheDocument();
    expect(lastRequest('POST').body).toMatchObject({
      name: 'Vila Nova',
      countryCode: 'BR',
      latitude: 0,
      longitude: -35.1,
    });

    const created = tripResponse({ destination });
    respond(201, created);
    respondTrips([created]);
    await user.click(dialog.getByRole('button', { name: 'Criar viagem' }));
    expect(
      await screen.findByRole('heading', { name: 'Mochilão' }),
    ).toBeInTheDocument();
    expect(lastRequest('POST').body).toMatchObject({
      destinationId: destination.id,
    });
  });
});
