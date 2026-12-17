import { useEffect, useRef, type ReactNode } from 'react';

interface ModalProps {
  children: ReactNode;
  titleId: string;
  descriptionId?: string;
  role?: 'dialog' | 'alertdialog';
  allowClose?: boolean;
  size?: 'default' | 'wide';
  onClose: () => void;
}

/** Primeiro controle do conteúdo, sem contar o X de fechar. */
const FIRST_CONTROL =
  ':is(input, select, textarea, button, a[href]):not(:disabled, .modal__close)';

export default function Modal({
  children,
  titleId,
  descriptionId,
  role = 'dialog',
  allowClose = true,
  size = 'default',
  onClose,
}: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const active = document.activeElement;
    dialog.showModal();
    (
      dialog.querySelector<HTMLElement>('[data-initial-focus]') ??
      dialog.querySelector<HTMLElement>(FIRST_CONTROL)
    )?.focus();
    return () => {
      dialog.close();
      if (active instanceof HTMLElement && active.isConnected) active.focus();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      role={role}
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      className={`modal card-surface${size === 'wide' ? ' modal--wide' : ''}`}
      onCancel={(event) => {
        event.preventDefault();
        if (allowClose) onClose();
      }}
    >
      <button
        className="modal__close"
        type="button"
        aria-label="Fechar janela"
        disabled={!allowClose}
        onClick={onClose}
      >
        <span aria-hidden="true">×</span>
      </button>
      {children}
    </dialog>
  );
}
