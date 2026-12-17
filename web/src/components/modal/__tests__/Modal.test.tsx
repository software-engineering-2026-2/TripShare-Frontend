import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import Modal from '../Modal';

afterEach(cleanup);

it('fecha pelo X e começa com o foco no conteúdo', async () => {
  const onClose = vi.fn();
  render(
    <Modal titleId="title" onClose={onClose}>
      <h2 id="title">Editar</h2>
      <input aria-label="Nome" />
    </Modal>,
  );

  expect(screen.getByLabelText('Nome')).toHaveFocus();
  await userEvent.click(screen.getByRole('button', { name: 'Fechar janela' }));
  expect(onClose).toHaveBeenCalledOnce();
});

it('bloqueia o X enquanto algo está sendo salvo', () => {
  render(
    <Modal titleId="title" allowClose={false} onClose={vi.fn()}>
      <h2 id="title">Editar</h2>
    </Modal>,
  );
  expect(screen.getByRole('button', { name: 'Fechar janela' })).toBeDisabled();
});
