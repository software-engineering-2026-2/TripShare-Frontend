import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Trip } from '../../../resources/api/trips/contract';
import TripList from '../components/TripList';

afterEach(cleanup);

const trips: Trip[] = [
  {
    id: '1',
    name: 'Férias de verão',
    origin: 'Campina Grande',
    startDate: '2027-01-10',
    endDate: '2027-01-20',
    durationDays: 11,
    destination: {
      id: 'lisboa',
      name: 'Lisboa',
      municipality: null,
      region: null,
      countryCode: 'PT',
    },
  },
  {
    id: '2',
    name: 'Bate e volta',
    origin: null,
    startDate: '2027-07-01',
    endDate: '2027-07-01',
    durationDays: 1,
    destination: null,
  },
];

function renderTripList({
  list = trips,
  onNewTrip = vi.fn(),
  onEditTrip = vi.fn(),
  onDeleteTrip = vi.fn(),
}: {
  list?: Trip[];
  onNewTrip?: () => void;
  onEditTrip?: (trip: Trip) => void;
  onDeleteTrip?: (trip: Trip) => void;
} = {}) {
  render(
    <MemoryRouter>
      <TripList
        trips={list}
        onNewTrip={onNewTrip}
        onEditTrip={onEditTrip}
        onDeleteTrip={onDeleteTrip}
      />
    </MemoryRouter>,
  );
}

describe('TripList', () => {
  it('mostra o estado vazio e abre o formulário pelo botão', async () => {
    const user = userEvent.setup();
    const onNewTrip = vi.fn();
    renderTripList({ list: [], onNewTrip });

    expect(screen.getByText('Você ainda não tem viagens')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Criar nova viagem' }));

    expect(onNewTrip).toHaveBeenCalledTimes(1);
  });

  it('lista as viagens com destino, origem, período e duração', () => {
    renderTripList();

    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);

    expect(
      screen.getByRole('heading', { name: 'Férias de verão' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Saindo de Campina Grande')).toBeInTheDocument();
    expect(screen.getByText('Lisboa')).toBeInTheDocument();
    expect(screen.getByText('Portugal')).toBeInTheDocument();
    expect(screen.getByText('10/01/2027 – 20/01/2027')).toBeInTheDocument();
    expect(screen.getByText('11 dias')).toBeInTheDocument();

    expect(screen.getByText('Destino a definir')).toBeInTheDocument();
    expect(screen.getByText('01/07/2027')).toBeInTheDocument();
    expect(screen.getByText('1 dia')).toBeInTheDocument();
    expect(
      screen.queryByText('Você ainda não tem viagens'),
    ).not.toBeInTheDocument();
  });

  it('abre a edição da viagem escolhida pelo botão do card', async () => {
    const user = userEvent.setup();
    const onEditTrip = vi.fn();
    renderTripList({ onEditTrip });

    await user.click(
      screen.getByRole('button', { name: 'Editar viagem Bate e volta' }),
    );

    expect(onEditTrip).toHaveBeenCalledWith(trips[1]);
  });

  it('chama onDeleteTrip com a viagem do card clicado', async () => {
    const user = userEvent.setup();
    const onDeleteTrip = vi.fn();
    renderTripList({ onDeleteTrip });

    await user.click(
      screen.getByRole('button', { name: 'Excluir viagem Bate e volta' }),
    );

    expect(onDeleteTrip).toHaveBeenCalledWith(trips[1]);
  });

  it('leva para a tela da viagem pelo nome no card', () => {
    renderTripList();

    expect(
      screen.getByRole('link', { name: 'Férias de verão' }),
    ).toHaveAttribute('href', '/minhas-viagens/1');
  });
});
