import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionContext } from '../../../providers/session';
import type {
  AddTripCartItem,
  TripCart,
} from '../../../resources/api/trip-discovery/contract';
import { getAuthSession } from '../../../resources/auth/session';
import { ApiError } from '../../../resources/client/http';
import { requestAuthenticated } from '../../../resources/client/tripshare';
import { render } from '../../../test/render';
import TripExplorePage from '..';

vi.mock('../../../commons/config/env', () => ({ USE_MOCKS: false }));
vi.mock('../../../resources/client/tripshare', () => ({
  requestAuthenticated: vi.fn(),
}));

const request = vi.mocked(requestAuthenticated);
const tripId = '40000000-0000-0000-0000-000000000001';
const trip = `/trips/${tripId}`;
const dates = ['2030-01-13', '2030-01-14', '2030-01-15', '2030-01-16'];
/** A parada ocupa os dias 2 e 3 de uma viagem de quatro dias. */
const stop = {
  id: 'paraty',
  tripId,
  name: 'Paraty',
  description: null,
  destinationId: 'destination',
  startDate: dates[1],
  endDate: dates[2],
};
let cart: TripCart;
let activityCounts: number[];
let failDay: string | undefined;

function reserve(dayId: string, name: string) {
  const item = {
    id: name,
    name,
    dayId,
    durationMinutes: 60,
    timeConstraint: 'FREE' as const,
  };
  const day = cart.days.find((entry) => entry.dayId === dayId);
  if (day) day.items.push(item);
  else
    cart.days.push({
      dayId,
      date: dates[Number(dayId.at(-1)) - 1],
      items: [item],
    });
  cart.unallocatedCount++;
  return item;
}

beforeEach(() => {
  cart = { unallocatedCount: 0, global: [], days: [] };
  activityCounts = [0, 0, 0, 0];
  failDay = undefined;
  let revision = 1;
  request.mockReset();
  request.mockImplementation(async (path, options) => {
    if (path === trip)
      return {
        id: tripId,
        name: 'Férias',
        origin: null,
        startDate: dates[0],
        endDate: dates[3],
        durationDays: 4,
        destination: { id: 'rio', name: 'Rio', countryCode: 'BR' },
      };
    if (path === `${trip}/itineraries`)
      return {
        content: [stop],
        page: 0,
        size: 20,
        totalElements: 1,
        totalPages: 1,
        last: true,
      };
    if (path === `${trip}/days`)
      return {
        revision,
        days: dates.map((date, index) => ({
          id: `d${index + 1}`,
          date,
          departureTime: '08:00:00',
          returnTime: '20:00:00',
          activityCount: activityCounts[index],
        })),
      };
    if (path === `${trip}/explore`)
      return ['Forte', 'Igreja', 'Praia'].map((name) => ({
        source: 'FOURSQUARE',
        externalId: name,
        name,
        categories: [],
        openingHours: [],
        openingHoursEstimated: false,
        estimatedDurationMinutes: 60,
        alreadyAdded: false,
      }));
    if (path === `${trip}/cart-items`) {
      if (options.method === 'POST') {
        const body = options.body as unknown as AddTripCartItem;
        return {
          cartItem: reserve(body.dayId ?? 'd1', String(body.externalId)),
          unallocatedCount: cart.unallocatedCount,
        };
      }
      return structuredClone(cart);
    }
    const generated = /\/days\/(d\d)\/generate$/.exec(path)?.[1];
    if (generated) {
      if (generated === failDay) throw new ApiError(503, null);
      revision++;
      cart.days = cart.days.filter(({ dayId }) => dayId !== generated);
      return {
        revision,
        days: [{ id: generated, date: dates[Number(generated[1]) - 1] }],
        totals: [],
        alerts: [],
      };
    }
    throw new Error(`Requisição inesperada: ${path}`);
  });
});
afterEach(cleanup);

function renderPage(search = '?parada=paraty') {
  render(
    <SessionContext.Provider
      value={{ ...getAuthSession(), uid: 'user', status: 'authenticated' }}
    >
      <MemoryRouter
        initialEntries={[`/minhas-viagens/${tripId}/explorar${search}`]}
      >
        <Routes>
          <Route
            path="/minhas-viagens/:tripId/explorar"
            element={<TripExplorePage />}
          />
        </Routes>
      </MemoryRouter>
    </SessionContext.Provider>,
  );
  return userEvent.setup();
}

async function addPlace(
  user: ReturnType<typeof userEvent.setup>,
  name: string,
) {
  const button = await screen.findByRole('button', {
    name: `Adicionar ${name}`,
  });
  await waitFor(() => expect(button).toBeEnabled());
  await user.click(button);
  await screen.findByText(new RegExp(`${name} entrou no carrinho`));
}

const addedDays = () =>
  request.mock.calls
    .filter(
      ([path, { method }]) =>
        path === `${trip}/cart-items` && method === 'POST',
    )
    .map(([, { body }]) => (body as unknown as AddTripCartItem).dayId);
const generatedDays = () =>
  request.mock.calls.flatMap(([path, { body }]) => {
    const id = /\/days\/(d\d)\/generate$/.exec(path)?.[1];
    return id ? [[id, body]] : [];
  });

describe('roteiro de uma parada', () => {
  it('reserva as atrações da parada só nos dias dela', async () => {
    const user = renderPage();
    expect(
      await screen.findByText(/As atrações entram nos dias desta parada/),
    ).toBeVisible();

    await addPlace(user, 'Forte');
    await addPlace(user, 'Igreja');
    await addPlace(user, 'Praia');
    expect(addedDays()).toEqual(['d2', 'd3', 'd2']);
  });

  it('deixa as atrações do destino da viagem fora dos dias da parada', async () => {
    const user = renderPage('');
    await addPlace(user, 'Forte');
    await addPlace(user, 'Igreja');
    expect(addedDays()).toEqual(['d1', 'd4']);
  });

  it('só oferece os dias da parada ao escolher o dia', async () => {
    const user = renderPage();
    const schedule = await screen.findByRole('button', {
      name: 'Escolher dia e horário para Forte',
    });
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Adicionar Forte' }),
      ).toBeEnabled(),
    );
    await user.click(schedule);
    const field = within(screen.getByRole('dialog')).getByLabelText(
      'Dia da visita',
    );
    expect(
      within(field)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['14/01/2030', '15/01/2030']);
  });

  it('gera apenas os dias da parada, encadeando as revisões', async () => {
    activityCounts = [0, 0, 2, 0];
    reserve('d1', 'Cristo');
    reserve('d2', 'Forte');
    reserve('d3', 'Igreja');
    const user = renderPage();

    expect(
      await screen.findByRole('combobox', { name: 'Gerar para' }),
    ).toHaveValue('paraty');
    await user.click(screen.getByRole('button', { name: 'Gerar roteiro' }));
    const dialog = within(
      screen.getByRole('dialog', { name: 'Gerar roteiro de Paraty' }),
    );
    expect(dialog.getByText(/15\/01\/2030 já tem visitas/)).toBeVisible();
    await user.click(dialog.getByRole('button', { name: 'Gerar roteiro' }));

    await dialog.findByText('Geração concluída.');
    expect(generatedDays()).toEqual([
      ['d2', { revision: 1, confirmReplacement: false }],
      ['d3', { revision: 2, confirmReplacement: true }],
    ]);
  });

  it('continua do dia que falhou ao tentar novamente', async () => {
    reserve('d2', 'Forte');
    reserve('d3', 'Igreja');
    failDay = 'd3';
    const user = renderPage();

    await user.click(
      await screen.findByRole('button', { name: 'Gerar roteiro' }),
    );
    const dialog = within(screen.getByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Gerar roteiro' }));
    const retry = await dialog.findByRole('button', {
      name: 'Tentar novamente',
    });
    failDay = undefined;
    await user.click(retry);

    await dialog.findByText('Geração concluída.');
    expect(generatedDays()).toEqual([
      ['d2', { revision: 1, confirmReplacement: false }],
      ['d3', { revision: 2, confirmReplacement: false }],
      ['d3', { revision: 2, confirmReplacement: false }],
    ]);
  });

  it('abre o roteiro surpresa com os dias do destino escolhido', async () => {
    const user = renderPage();
    const surprise = await screen.findByRole('button', {
      name: 'Roteiro surpresa',
    });
    await waitFor(() => expect(surprise).toBeEnabled());
    await user.click(surprise);
    const dialog = within(screen.getByRole('dialog'));
    const checked = () =>
      dialog
        .getAllByRole('checkbox')
        .map((box) => [
          box.closest('label')?.textContent,
          (box as HTMLInputElement).checked,
        ]);

    expect(dialog.getByRole('combobox', { name: 'Destino' })).toHaveValue(
      'paraty',
    );
    expect(checked()).toEqual([
      ['Dia 2 · 14/01', true],
      ['Dia 3 · 15/01', true],
    ]);

    await user.selectOptions(
      dialog.getByRole('combobox', { name: 'Destino' }),
      'trip',
    );
    expect(checked()).toEqual([
      ['Dia 1 · 13/01', true],
      ['Dia 2 · 14/01 · Paraty', false],
      ['Dia 3 · 15/01 · Paraty', false],
      ['Dia 4 · 16/01', true],
    ]);
  });
});
