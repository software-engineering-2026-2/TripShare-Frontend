import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import ActionButton from '../../../components/action-button/ActionButton';
import Icon from '../../../components/icon/Icon';
import Modal from '../../../components/modal/Modal';
import { ErrorState } from '../../../components/request-state/RequestState';
import type { ScheduledActivity } from '../../../resources/api/days/contract';
import {
  getDayConfirmation,
  getTripDay,
  saveTripDays,
} from '../../../resources/api/days/services';
import { ApiError } from '../../../resources/client/http';
import { buildNoteSave } from './dayDraft';
import '../schedule.css';

const MAX_LENGTH = 500;

class MissingVisitError extends Error {}

/**
 * Salva só a observação. Parte da versão atual do dia, para não desfazer
 * mudanças de horário feitas em outra aba. Como nenhum horário muda, os avisos
 * que o dia já tinha são confirmados sem perguntar de novo.
 */
async function saveNote(
  tripId: string,
  dayId: string,
  activityId: string,
  note: string,
) {
  const source = await getTripDay(tripId, dayId);
  if (!source.day.activities.some(({ id }) => id === activityId))
    throw new MissingVisitError();
  const input = buildNoteSave(source, activityId, note);
  try {
    await saveTripDays(tripId, input);
  } catch (failure) {
    const confirmation = getDayConfirmation(failure, input.revision);
    if (!confirmation) throw failure;
    await saveTripDays(tripId, { ...input, confirmation: confirmation.token });
  }
}

export default function VisitNoteDialog({
  tripId,
  dayId,
  activity,
  onClose,
  onRefresh,
}: {
  tripId: string;
  dayId: string;
  activity: ScheduledActivity;
  onClose: () => void;
  onRefresh: () => Promise<unknown>;
}) {
  const saved = activity.description?.trim() ?? '';
  const [note, setNote] = useState(saved);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const changed = note.trim() !== saved;
  const save = useMutation({
    mutationFn: () => saveNote(tripId, dayId, activity.id, note.trim()),
    onSuccess: async () => {
      await onRefresh();
      onClose();
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending) return;
    if (changed) save.mutate();
    else onClose();
  }

  return (
    <Modal
      titleId="visit-note-title"
      onClose={() => (changed ? setConfirmingDiscard(true) : onClose())}
      allowClose={!save.isPending}
    >
      <h2 id="visit-note-title">Observação</h2>
      <form className="trip-schedule__form" onSubmit={submit}>
        <label>
          {activity.name}
          <textarea
            className="form-control visit-note__field"
            name="note"
            maxLength={MAX_LENGTH}
            placeholder="Ex.: comprar ingresso antes, levar casaco…"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            disabled={save.isPending}
            data-initial-focus
          />
        </label>
        {save.isError && <ErrorState>{noteError(save.error)}</ErrorState>}
        {confirmingDiscard ? (
          <div className="modal__actions" role="alert">
            <p>Descartar o que você escreveu?</p>
            <button
              className="form-button button-secondary"
              type="button"
              onClick={() => setConfirmingDiscard(false)}
              autoFocus
            >
              Continuar escrevendo
            </button>
            <button
              className="form-button trip-schedule__danger"
              type="button"
              onClick={onClose}
            >
              Descartar
            </button>
          </div>
        ) : (
          <div className="modal__actions">
            <ActionButton
              className="form-button button-primary"
              type="submit"
              pending={save.isPending}
              pendingLabel="Salvando…"
            >
              {saved && !note.trim()
                ? 'Remover observação'
                : 'Salvar observação'}
            </ActionButton>
          </div>
        )}
      </form>
    </Modal>
  );
}

function noteError(error: unknown) {
  if (
    error instanceof MissingVisitError ||
    (error instanceof ApiError && error.status === 404)
  )
    return 'Esta visita não está mais neste dia. Feche a janela e recarregue a página.';
  if (error instanceof ApiError && error.status === 409)
    return 'O roteiro mudou enquanto você escrevia. Tente salvar de novo.';
  return 'Não foi possível salvar a observação. Tente novamente.';
}

/** Só aparece na visita selecionada, dentro dos detalhes dela. */
export function NoteButton({
  activity,
  onEdit,
}: {
  activity: ScheduledActivity;
  onEdit: (activity: ScheduledActivity) => void;
}) {
  return (
    <button
      className="icon-action visit-note__button"
      type="button"
      onClick={() => onEdit(activity)}
    >
      <Icon name="pencil" />
      {activity.description?.trim()
        ? 'Editar observação'
        : 'Adicionar observação'}
    </button>
  );
}
