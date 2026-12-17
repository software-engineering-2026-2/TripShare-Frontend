import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionContext } from '../../../providers/session';
import type { ScheduledActivity } from '../../../resources/api/days/contract';
import type { TripCart } from '../../../resources/api/trip-discovery/contract';
import { toLocalDate } from '../../../resources/api/trips/tripStatus';
import { getAuthSession } from '../../../resources/auth/session';
import { requestAuthenticated } from '../../../resources/client/tripshare';
import { render } from '../../../test/render';
import TripSchedule from '../components/TripSchedule';

vi.mock('../../../resources/client/tripshare', () => ({
  requestAuthenticated: vi.fn(),
}));

const request = vi.mocked(requestAuthenticated);
const item = {
  id: 'item',
  name: 'Parque',
  timeConstraint: 'FREE' as const,
  durationMinutes: 60,
};
const emptyCart: TripCart = { unallocatedCount: 0, global: [], days: [] };
const museum: ScheduledActivity = {
  id: 'museum',
  name: 'Museu',
  startsAt: '09:00:00',
  endsAt: '2030-01-14T10:00:00',
  durationMinutes: 60,
  position: 0,
  locationPending: true,
  estimatePending: false,
  timeConstraint: 'FREE',
};

function mockTrip({
  cart = emptyCart,
  counts = [0, 0],
  dates = ['2030-01-13', '2030-01-14'],
}: { cart?: TripCart; counts?: number[]; dates?: string[] } = {}) {
  const days = dates.map((date, index) => ({
    id: `day-${index + 1}`,
    date,
    departureTime: '08:00:00',
    returnTime: '20:00:00',
    activityCount: counts[index],
  }));
  request.mockImplementation(async (path) => {
    if (path === '/trips/trip/cart-items') return cart;
    if (path === '/trips/trip/days') return { revision: 3, days };
    const day = days.find(({ id }) => path === `/trips/trip/days/${id}`);
    if (day)
      return {
        revision: 3,
        day: {
          ...day,
          activities: day.activityCount ? [museum] : [],
          warnings: [],
        },
      };
    return { content: [], last: true, totalElements: 0, totalPages: 0 };
  });
}

function LocationProbe() {
  return <output data-testid="search">{useLocation().search}</output>;
}

function renderSchedule(search = '') {
  render(
    <SessionContext.Provider
      value={{ ...getAuthSession(), uid: 'user', status: 'authenticated' }}
    >
      <MemoryRouter initialEntries={[`/minhas-viagens/trip${search}`]}>
        <TripSchedule tripId="trip" destination={null} />
        <LocationProbe />
      </MemoryRouter>
    </SessionContext.Provider>,
  );
  return userEvent.setup();
}

async function currentDay() {
  const days = await screen.findByRole('navigation', {
    name: 'Dias da viagem',
  });
  return within(days)
    .getAllByRole('link')
    .find((link) => link.getAttribute('aria-current'));
}

beforeEach(() => {
  request.mockReset();
});
afterEach(cleanup);

describe('TripSchedule', () => {
  it('abre o dia da URL e guarda a troca de dia, mantendo o modo', async () => {
    mockTrip({ counts: [1, 1] });
    const user = renderSchedule('?dia=2&modo=lista');

    expect(await currentDay()).toHaveTextContent('Dia 2');
    expect(
      await screen.findByRole('button', { name: 'Só lista' }),
    ).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('link', { name: /Dia 1/ }));
    expect(await currentDay()).toHaveTextContent('Dia 1');
    const search = new URLSearchParams(
      screen.getByTestId('search').textContent ?? '',
    );
    expect(search.get('dia')).toBe('1');
    expect(search.get('modo')).toBe('lista');
  });

  it('abre em hoje durante a viagem e ignora um dia inválido na URL', async () => {
    mockTrip({ dates: ['2020-01-01', toLocalDate()] });
    renderSchedule('?dia=99');
    expect(await currentDay()).toHaveTextContent('Dia 2');
  });

  it('recomenda o roteiro surpresa quando não há nada escolhido', async () => {
    mockTrip();
    const user = renderSchedule();

    expect(
      await screen.findByRole('heading', {
        name: 'Como você quer montar o roteiro?',
      }),
    ).toBeVisible();
    expect(
      screen.getByRole('link', { name: /Escolher atrações/ }),
    ).toHaveAttribute('href', '/minhas-viagens/trip/explorar');
    await user.click(
      screen.getByRole('button', { name: 'Gerar roteiro surpresa' }),
    );
    const dialog = within(
      screen.getByRole('dialog', { name: 'Roteiro surpresa' }),
    );
    expect(
      dialog
        .getAllByRole('checkbox')
        .map((box) => (box as HTMLInputElement).checked),
    ).toEqual([true, true]);
  });

  it('gera com o carrinho e, com outros dias prontos, surpreende só no dia livre', async () => {
    mockTrip({
      counts: [1, 0],
      cart: { unallocatedCount: 1, global: [item], days: [] },
    });
    const user = renderSchedule('?dia=2');

    expect(
      await screen.findByText(/Seu carrinho tem 1 atração\./),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: /Roteiro surpresa/ }));
    const dialog = within(
      screen.getByRole('dialog', { name: 'Roteiro surpresa' }),
    );
    expect(
      dialog
        .getAllByRole('checkbox')
        .map((box) => (box as HTMLInputElement).checked),
    ).toEqual([false, true]);
    await user.click(dialog.getByRole('button', { name: 'Fechar janela' }));

    await user.click(
      screen.getByRole('button', { name: 'Gerar roteiro da viagem' }),
    );
    expect(
      screen.getByRole('dialog', { name: 'Gerar roteiros da viagem' }),
    ).toBeInTheDocument();
  });

  it('oferece incluir as atrações reservadas para um dia já montado', async () => {
    mockTrip({
      counts: [1, 0],
      cart: {
        unallocatedCount: 1,
        global: [],
        days: [{ dayId: 'day-1', date: '2030-01-13', items: [item] }],
      },
    });
    const user = renderSchedule();

    await user.click(
      await screen.findByRole('button', { name: 'Incluir no roteiro' }),
    );
    expect(
      screen.getByRole('dialog', { name: 'Gerar roteiro do dia' }),
    ).toBeInTheDocument();
  });

  it('abre a montagem manual com uma visita pronta para preencher', async () => {
    mockTrip();
    const user = renderSchedule();

    await user.click(
      await screen.findByRole('button', { name: /Montar manualmente/ }),
    );
    const visit = within(screen.getByRole('group', { name: 'Nova visita 1' }));
    expect(visit.getByLabelText('Horário de início')).toHaveValue('08:00');
    expect(visit.getByLabelText('Nome')).toHaveValue('');

    // Nada foi preenchido, então fechar não pede confirmação.
    await user.click(screen.getByRole('button', { name: 'Fechar janela' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
  });
});
