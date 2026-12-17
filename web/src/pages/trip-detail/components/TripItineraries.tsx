import { useState, type FormEvent } from 'react';
import {
  useIsMutating,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import ActionButton from '../../../components/action-button/ActionButton';
import DestinationPicker from '../../../components/destination-picker/DestinationPicker';
import Modal from '../../../components/modal/Modal';
import {
  ErrorState,
  LoadingState,
} from '../../../components/request-state/RequestState';
import { useSession } from '../../../providers/session';
import type { Destination } from '../../../resources/api/destinations/contract';
import { destinationSaveKey } from '../../../resources/api/destinations/queries';
import type { TripItinerary } from '../../../resources/api/itineraries/contract';
import {
  tripItineraryKeys,
  useTripItineraries,
  useTripItinerary,
} from '../../../resources/api/itineraries/queries';
import {
  createTripItinerary,
  deleteTripItinerary,
  updateTripItinerary,
} from '../../../resources/api/itineraries/services';
import { tripDiscoveryKeys } from '../../../resources/api/trip-discovery/queries';
import { formatTripPeriod } from '../../../resources/api/trips/tripValidation';
import { ApiError, getApiMessage } from '../../../resources/client/http';
import '../schedule.css';

interface TripPeriod {
  startDate?: string;
  endDate?: string;
}

interface TripItinerariesProps extends TripPeriod {
  tripId: string;
}

type Dialog = { type: 'create' } | { type: 'edit' | 'delete'; id: string };

export default function TripItineraries({
  tripId,
  ...period
}: TripItinerariesProps) {
  const [page, setPage] = useState(0);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState('');
  const query = useTripItineraries(tripId, page);

  return (
    <section className="trip-stops" aria-labelledby="trip-itineraries-title">
      <header className="trip-schedule__header">
        <div>
          <h3 id="trip-itineraries-title">Paradas da viagem</h3>
          <p>
            Vai passar por mais de um destino? Cadastre paradas para explorar as
            atrações de cada lugar.
          </p>
        </div>
        <button
          className="form-button button-secondary"
          type="button"
          onClick={() => setDialog({ type: 'create' })}
        >
          Adicionar parada
        </button>
      </header>
      <p className="trip-stops__notice" role="status">
        {notice}
      </p>
      {query.isPending && <LoadingState>Carregando paradas…</LoadingState>}
      {query.isError && (
        <ErrorState onRetry={() => void query.refetch()}>
          Não foi possível carregar as paradas.
        </ErrorState>
      )}
      {query.data && (
        <>
          {query.data.totalElements === 0 ? (
            <p className="trip-detail__day-empty">Nenhuma parada cadastrada.</p>
          ) : (
            <ul className="trip-schedule__stop-list">
              {query.data.content.map((stop) => (
                <li className="trip-schedule__stop" key={stop.id}>
                  <div>
                    <h4>{stop.name}</h4>
                    <p>{formatTripPeriod(stop.startDate, stop.endDate)}</p>
                    {stop.description && <p>{stop.description}</p>}
                  </div>
                  <div className="trip-schedule__actions">
                    <button
                      className="form-button button-secondary"
                      type="button"
                      aria-label={`Editar parada ${stop.name}`}
                      onClick={() => setDialog({ type: 'edit', id: stop.id })}
                    >
                      Editar
                    </button>
                    <button
                      className="form-button button-secondary"
                      type="button"
                      aria-label={`Excluir parada ${stop.name}`}
                      onClick={() => setDialog({ type: 'delete', id: stop.id })}
                    >
                      Excluir
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {(page > 0 || !query.data.last) && (
            <nav
              className="trip-schedule__actions"
              aria-label="Paginação das paradas"
            >
              <button
                className="form-button button-secondary"
                type="button"
                onClick={() => setPage(page - 1)}
                disabled={page === 0}
              >
                Anterior
              </button>
              <span>Página {page + 1}</span>
              <button
                className="form-button button-secondary"
                type="button"
                onClick={() => setPage(page + 1)}
                disabled={query.data.last}
              >
                Próxima
              </button>
            </nav>
          )}
        </>
      )}
      {dialog && (
        <ItineraryDialog
          tripId={tripId}
          dialog={dialog}
          {...period}
          onClose={() => setDialog(null)}
          onSaved={(message) => {
            setNotice(message);
            setDialog(null);
          }}
          onDeleted={() => {
            setNotice('Parada excluída.');
            if (query.data?.content.length === 1 && page > 0) setPage(page - 1);
            setDialog(null);
          }}
        />
      )}
    </section>
  );
}

function ItineraryDialog({
  tripId,
  dialog,
  onClose,
  onSaved,
  onDeleted,
  ...period
}: TripItinerariesProps & {
  dialog: Dialog;
  onClose: () => void;
  onSaved: (message: string) => void;
  onDeleted: () => void;
}) {
  const { uid } = useSession();
  const client = useQueryClient();
  const query = useTripItinerary(
    tripId,
    dialog.type === 'create' ? '' : dialog.id,
  );
  const isDeleting = dialog.type === 'delete';
  const destinationPending =
    useIsMutating({ mutationKey: destinationSaveKey }) > 0;
  async function refreshStops() {
    await client.invalidateQueries({
      queryKey: tripItineraryKeys.all(uid, tripId),
    });
    await client.invalidateQueries({
      queryKey: tripDiscoveryKeys.explore(uid, tripId),
    });
  }

  const deletion = useMutation({
    mutationFn: (id: string) => deleteTripItinerary(tripId, id),
    onSuccess: async () => {
      onDeleted();
      await refreshStops();
    },
  });
  const save = useMutation({
    mutationFn: (values: Parameters<typeof createTripItinerary>[1]) => {
      if (dialog.type === 'edit')
        return updateTripItinerary(tripId, dialog.id, values);
      return createTripItinerary(tripId, values);
    },
    onSuccess: async (stop) => {
      await refreshStops();
      onSaved(
        `${stop.name} ${dialog.type === 'edit' ? 'foi atualizada' : 'entrou na viagem'}.`,
      );
    },
  });
  const pending = save.isPending || deletion.isPending || destinationPending;

  return (
    <Modal
      titleId="trip-itinerary-dialog-title"
      role={isDeleting ? 'alertdialog' : 'dialog'}
      onClose={onClose}
      allowClose={!pending}
    >
      <h2 id="trip-itinerary-dialog-title">
        {isDeleting
          ? 'Excluir parada'
          : dialog.type === 'edit'
            ? 'Editar parada'
            : 'Adicionar parada'}
      </h2>
      {dialog.type !== 'create' && query.isPending && (
        <LoadingState>Carregando parada…</LoadingState>
      )}
      {query.isError && (
        <ErrorState onRetry={() => void query.refetch()}>
          Não foi possível carregar a parada.
        </ErrorState>
      )}
      {isDeleting && query.data && (
        <p>Confirma a exclusão da parada {query.data.name}?</p>
      )}
      {deletion.isError && (
        <ErrorState>
          Não foi possível excluir a parada. Tente novamente.
        </ErrorState>
      )}
      {dialog.type === 'create' || (dialog.type === 'edit' && query.data) ? (
        <ItineraryForm
          itinerary={query.data}
          {...period}
          onSave={(values) => save.mutate(values)}
          isSaving={save.isPending}
          destinationPending={destinationPending}
          error={save.error}
        />
      ) : (
        <div className="modal__actions">
          <button
            className="form-button button-secondary"
            type="button"
            onClick={onClose}
            disabled={pending}
            data-initial-focus
          >
            Cancelar
          </button>
          {dialog.type === 'delete' && query.data && (
            <ActionButton
              className="form-button trip-schedule__danger"
              type="button"
              onClick={() => deletion.mutate(dialog.id)}
              pending={deletion.isPending}
              pendingLabel="Excluindo…"
            >
              Excluir parada
            </ActionButton>
          )}
        </div>
      )}
    </Modal>
  );
}

function ItineraryForm({
  itinerary,
  startDate,
  endDate,
  isSaving,
  destinationPending,
  error,
  onSave,
}: TripPeriod & {
  itinerary?: TripItinerary;
  isSaving: boolean;
  destinationPending: boolean;
  error: unknown;
  onSave: (input: Parameters<typeof createTripItinerary>[1]) => void;
}) {
  const [name, setName] = useState(itinerary?.name ?? '');
  const [description, setDescription] = useState(itinerary?.description ?? '');
  const [from, setFrom] = useState(itinerary?.startDate ?? startDate ?? '');
  const [to, setTo] = useState(itinerary?.endDate ?? startDate ?? '');
  const [destination, setDestination] = useState<Destination | null>(null);
  const [validationError, setValidationError] = useState('');

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving || destinationPending) return;
    if (!name.trim()) {
      setValidationError('Informe o nome da parada.');
      return;
    }
    setValidationError('');
    onSave({
      name: name.trim(),
      description,
      startDate: from,
      endDate: to,
      ...(destination && { destinationId: destination.id }),
    });
  }

  const saveError =
    error instanceof ApiError && error.status === 409
      ? 'As datas da parada precisam estar dentro do período da viagem.'
      : getApiMessage(error) === 'Destination not found'
        ? 'O destino selecionado não está disponível.'
        : 'Não foi possível salvar a parada. Tente novamente.';

  return (
    <form className="trip-schedule__form" onSubmit={submit}>
      <label>
        Nome da parada
        <input
          className="form-control"
          value={name}
          placeholder="Ex.: Rio de Janeiro…"
          onChange={(event) => setName(event.target.value)}
          required
          maxLength={120}
          disabled={isSaving}
          data-initial-focus
        />
      </label>
      <label>
        Descrição
        <textarea
          className="form-control"
          value={description}
          placeholder="Ex.: Hospedagem em Copacabana e passeios pela Zona Sul…"
          onChange={(event) => setDescription(event.target.value)}
          disabled={isSaving}
        />
      </label>
      <div className="trip-schedule__fields">
        <label>
          Data de início
          <input
            className="form-control"
            type="date"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
            min={startDate}
            max={endDate}
            required
            disabled={isSaving}
          />
        </label>
        <label>
          Data de término
          <input
            className="form-control"
            type="date"
            value={to}
            onChange={(event) => setTo(event.target.value)}
            min={from || startDate}
            max={endDate}
            required
            disabled={isSaving}
          />
        </label>
      </div>
      {itinerary?.destinationId && !destination && (
        <p>
          Esta parada já tem um destino. Selecione outro para trocar o vínculo.
        </p>
      )}
      <DestinationPicker
        value={destination}
        onChange={(value) => {
          setDestination(value);
          if (value && !name.trim()) setName(value.name);
        }}
        disabled={isSaving}
        hint={
          itinerary?.destinationId
            ? undefined
            : 'É o destino que libera as atrações desta parada no Explorar.'
        }
      />
      {validationError && <ErrorState>{validationError}</ErrorState>}
      {Boolean(error) && <ErrorState>{saveError}</ErrorState>}
      <div className="modal__actions">
        <ActionButton
          className="form-button button-primary"
          type="submit"
          pending={isSaving}
          pendingLabel="Salvando…"
          disabled={destinationPending}
        >
          Salvar parada
        </ActionButton>
      </div>
    </form>
  );
}
