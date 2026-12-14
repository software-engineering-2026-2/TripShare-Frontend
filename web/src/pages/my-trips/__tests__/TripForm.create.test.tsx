import { render } from '../../../test/render';
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import TripForm from '../components/TripForm';

afterEach(cleanup);

function renderForm(overrides: Partial<Parameters<typeof TripForm>[0]> = {}) {
  const props = {
    onSubmit: vi.fn().mockResolvedValue(undefined),
    onCancel: vi.fn(),
    ...overrides,
  };
  render(<TripForm {...props} />);
  return { user: userEvent.setup(), props };
}

async function fillForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Nome'), '  Mochilão  ');
  await user.type(screen.getByLabelText('Data de início'), '2027-07-01');
  await user.type(screen.getByLabelText('Data de término'), '2027-07-15');
}

function submit(user: ReturnType<typeof userEvent.setup>) {
  return user.click(screen.getByRole('button', { name: 'Criar viagem' }));
}

describe('TripForm em modo de criação', () => {
  it('exibe erros para todos os campos vazios e não envia', async () => {
    const { user, props } = renderForm();

    await submit(user);

    expect(screen.getByText('Informe o nome da viagem.')).toBeInTheDocument();
    expect(screen.getByText('Informe a data de início.')).toBeInTheDocument();
    expect(screen.getByText('Informe a data de término.')).toBeInTheDocument();
    expect(screen.getByLabelText('Nome')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(screen.getByLabelText('Origem (opcional)')).toHaveAttribute(
      'aria-invalid',
      'false',
    );
    expect(props.onSubmit).not.toHaveBeenCalled();
  });

  it('rejeita data de término antes do início', async () => {
    const { user, props } = renderForm();

    await user.type(screen.getByLabelText('Data de início'), '2027-07-10');
    await user.type(screen.getByLabelText('Data de término'), '2027-07-01');
    await submit(user);

    expect(
      screen.getByText(
        'A data de término não pode ser antes da data de início.',
      ),
    ).toBeInTheDocument();
    expect(props.onSubmit).not.toHaveBeenCalled();
  });

  it('mostra a duração da viagem conforme as datas', async () => {
    const { user } = renderForm();

    expect(
      screen.getByText('Escolha as datas para ver a duração.'),
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText('Data de início'), '2027-07-01');
    await user.type(screen.getByLabelText('Data de término'), '2027-07-15');

    expect(screen.getByText('Duração: 15 dias')).toBeInTheDocument();
  });

  it('envia nome sem espaços e período, omitindo a origem vazia', async () => {
    const { user, props } = renderForm();

    await fillForm(user);
    await submit(user);

    expect(props.onSubmit).toHaveBeenCalledWith({
      name: 'Mochilão',
      startDate: '2027-07-01',
      endDate: '2027-07-15',
    });
  });

  it('envia a origem informada sem espaços nas extremidades', async () => {
    const { user, props } = renderForm();

    await fillForm(user);
    await user.type(screen.getByLabelText('Origem (opcional)'), ' Recife ');
    await submit(user);

    expect(props.onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ origin: 'Recife' }),
    );
  });

  it('avisa quando a criação falha e permite tentar de novo', async () => {
    const { user, props } = renderForm({
      onSubmit: vi.fn().mockRejectedValue(new Error('500')),
    });

    await fillForm(user);
    await submit(user);

    expect(
      screen.getByText('Não foi possível criar a viagem. Tente novamente.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Criar viagem' })).toBeEnabled();
    expect(props.onSubmit).toHaveBeenCalledTimes(1);
  });

  it('desabilita os botões enquanto cria a viagem', async () => {
    let finish: () => void = () => {};
    const { user, props } = renderForm({
      onSubmit: vi.fn(() => new Promise<void>((resolve) => (finish = resolve))),
    });

    await fillForm(user);
    await submit(user);

    expect(screen.getByRole('button', { name: 'Criando...' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Criando...' }));
    expect(props.onSubmit).toHaveBeenCalledTimes(1);

    finish();
    expect(
      await screen.findByRole('button', { name: 'Criar viagem' }),
    ).toBeEnabled();
  });

  it('chama onCancel ao cancelar', async () => {
    const { user, props } = renderForm();

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(props.onCancel).toHaveBeenCalledTimes(1);
  });
});
