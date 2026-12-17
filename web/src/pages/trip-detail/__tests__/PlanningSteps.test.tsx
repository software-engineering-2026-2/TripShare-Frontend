import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionContext } from '../../../providers/session';
import { getAuthSession } from '../../../resources/auth/session';
import { requestAuthenticated } from '../../../resources/client/tripshare';
import type { TripCart } from '../../../resources/api/trip-discovery/contract';
import { render } from '../../../test/render';
import PlanningSteps from '../components/PlanningSteps';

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

function mockTrip(cart: TripCart, activityCount: number) {
  request.mockImplementation(async (path) => {
    if (path === '/trips/trip/cart-items') return cart;
    if (path === '/trips/trip/days')
      return {
        revision: 3,
        days: [
          {
            id: 'day',
            date: '2030-01-13',
            departureTime: '09:00:00',
            returnTime: '18:00:00',
            activityCount,
          },
        ],
      };
    throw new Error(`Requisição inesperada: ${path}`);
  });
}

function renderSteps() {
  render(
    <SessionContext.Provider
      value={{ ...getAuthSession(), uid: 'user', status: 'authenticated' }}
    >
      <PlanningSteps tripId="trip" />
    </SessionContext.Provider>,
  );
}

function currentStep() {
  const steps = within(screen.getByRole('list')).getAllByRole('listitem');
  return steps.find((step) => step.getAttribute('aria-current') === 'step');
}

beforeEach(() => {
  request.mockReset();
});
afterEach(cleanup);

describe('PlanningSteps', () => {
  it('orienta a explorar atrações quando a viagem está vazia', async () => {
    mockTrip({ unallocatedCount: 0, global: [], days: [] }, 0);
    renderSteps();

    expect(
      await screen.findByRole('link', { name: 'Explorar atrações' }),
    ).toHaveAttribute('href', '#trip-explore');
    expect(currentStep()).toHaveTextContent('Escolha as atrações');
  });

  it('leva para a geração quando há itens no carrinho', async () => {
    mockTrip({ unallocatedCount: 2, global: [item, item], days: [] }, 0);
    renderSteps();

    expect(
      await screen.findByRole('link', { name: 'Ir para Gerar o roteiro' }),
    ).toHaveAttribute('href', '#trip-generate');
    expect(currentStep()).toHaveTextContent('Gere o roteiro');
  });

  it('marca as etapas como concluídas quando tudo está no roteiro', async () => {
    mockTrip({ unallocatedCount: 0, global: [], days: [] }, 3);
    renderSteps();

    expect(
      await screen.findByRole('link', { name: 'Ver roteiro' }),
    ).toHaveAttribute('href', '#trip-days-title');
    expect(currentStep()).toBeUndefined();
    expect(screen.getByText('3 atividades programadas.')).toBeInTheDocument();
  });
});
