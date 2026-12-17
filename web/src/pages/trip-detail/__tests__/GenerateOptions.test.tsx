import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionContext } from '../../../providers/session';
import { getAuthSession } from '../../../resources/auth/session';
import { requestAuthenticated } from '../../../resources/client/tripshare';
import type { TripCart } from '../../../resources/api/trip-discovery/contract';
import { render } from '../../../test/render';
import GenerateOptions from '../components/GenerateOptions';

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

function mockTrip(cart: TripCart) {
  request.mockImplementation(async (path) => {
    if (path === '/trips/trip/cart-items') return cart;
    if (path === '/trips/trip/days')
      return {
        revision: 3,
        days: [
          {
            id: 'day',
            date: '2030-01-14',
            departureTime: '09:00:00',
            returnTime: '18:00:00',
            activityCount: 0,
          },
        ],
      };
    return { content: [], last: true, totalElements: 0, totalPages: 0 };
  });
}

function renderOptions() {
  render(
    <SessionContext.Provider
      value={{ ...getAuthSession(), uid: 'user', status: 'authenticated' }}
    >
      <GenerateOptions tripId="trip" destination={null} />
    </SessionContext.Provider>,
  );
}

beforeEach(() => {
  request.mockReset();
});
afterEach(cleanup);

describe('GenerateOptions', () => {
  it('gera com o carrinho para toda a viagem ou só um dia', async () => {
    mockTrip({ unallocatedCount: 2, global: [item, item], days: [] });
    const user = userEvent.setup();
    renderOptions();

    await user.selectOptions(
      await screen.findByRole('combobox', { name: 'Gerar para' }),
      'day',
    );
    expect(
      screen.getByText(/Nenhum item do carrinho está reservado para este dia/),
    ).toBeVisible();
    await user.click(
      screen.getByRole('button', { name: 'Gerar roteiro do dia' }),
    );
    expect(
      screen.getByRole('heading', { name: 'Gerar roteiro do dia' }),
    ).toBeInTheDocument();
  });

  it('orienta a explorar quando o carrinho está vazio e oferece o roteiro surpresa', async () => {
    mockTrip({ unallocatedCount: 0, global: [], days: [] });
    const user = userEvent.setup();
    renderOptions();

    expect(
      await screen.findByRole('link', { name: 'Explorar atrações' }),
    ).toHaveAttribute('href', '#trip-explore');
    await user.click(
      screen.getByRole('button', { name: 'Gerar roteiro surpresa' }),
    );
    expect(
      screen.getByRole('dialog', { name: 'Roteiro surpresa' }),
    ).toBeInTheDocument();
  });
});
