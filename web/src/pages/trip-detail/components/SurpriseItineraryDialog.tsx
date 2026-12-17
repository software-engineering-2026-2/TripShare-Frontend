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
import type { TripDaySummary } from '../../../resources/api/days/contract';
import type { Destination } from '../../../resources/api/destinations/contract';
import { destinationSaveKey } from '../../../resources/api/destinations/queries';
import {
  tripItineraryKeys,
  useTripItineraries,
} from '../../../resources/api/itineraries/queries';
import { useRefreshTripDiscovery } from '../../../resources/api/trip-discovery/queries';
import { formatDayLabel } from '../../../resources/api/trips/itinerary';
import { ApiError, getApiMessage } from '../../../resources/client/http';
import { GenerationResult } from './GenerateItineraryDialog';
import {
  runSurpriseItinerary,
  SurpriseError,
  SURPRISE_DEPARTURE,
  SURPRISE_RETURN,
  surprisePaces,
  surprisePeriods,
} from './surpriseItinerary';
import {
  daysForDestination,
  explorableStops,
  formatStopPeriod,
  stopsOn,
} from './tripStops';
import '../schedule.css';

const TRIP_DESTINATION = 'trip';
const NEW_DESTINATION = 'new';

interface Props {
  tripId: string;
  tripDestination: Destination | null;
  days: TripDaySummary[];
  /** Dias já marcados ao abrir; sem eles, a viagem inteira. */
  initialDayIds?: string[];
  /** Parada sugerida como destino ao abrir. */
  initialStopId?: string;
  onClose: () => void;
  onViewResult?: (firstDayId?: string) => void;
}

export default function SurpriseItineraryDialog({
  tripId,
  tripDestination,
  days,
  initialDayIds,
  initialStopId,
  onClose,
  onViewResult,
}: Props) {
  const { uid } = useSession();
  const client = useQueryClient();
  const refresh = useRefreshTripDiscovery(tripId);
  const stops = useTripItineraries(tripId);
  const stopsWithDestination = explorableStops(stops.data?.content ?? []);
  const [choice, setChoice] = useState(initialStopId ?? '');
  const [newDestination, setNewDestination] = useState<Destination | null>(
    null,
  );
  /** Dias marcados à mão; sem isso, valem os dias do destino escolhido. */
  const [pickedDayIds, setPickedDayIds] = useState<string[]>();
  const [perDay, setPerDay] = useState<number>(6);
  const [validationError, setValidationError] = useState('');
  const destinationPending =
    useIsMutating({ mutationKey: destinationSaveKey }) > 0;

  const defaultChoice = tripDestination
    ? TRIP_DESTINATION
    : (stopsWithDestination[0]?.id ?? NEW_DESTINATION);
  const isKnownChoice =
    choice === TRIP_DESTINATION ||
    choice === NEW_DESTINATION ||
    stops.isLoading ||
    stopsWithDestination.some(({ id }) => id === choice);
  const destination = (isKnownChoice && choice) || defaultChoice;
  const stop = stopsWithDestination.find(({ id }) => id === destination);
  const suggestedDays =
    destination === NEW_DESTINATION
      ? days
      : daysForDestination(days, stopsWithDestination, stop?.id);
  // Fora do período da parada não há o que visitar nela.
  const availableDays = stop ? suggestedDays : days;
  const requestedDays = availableDays.filter(({ id }) =>
    initialDayIds?.includes(id),
  );
  const dayIds =
    pickedDayIds ??
    (requestedDays.length > 0 ? requestedDays : suggestedDays).map(
      ({ id }) => id,
    );
  const selectedDays = availableDays.filter(({ id }) => dayIds.includes(id));
  const busyDays = selectedDays.filter(({ activityCount }) => activityCount);
  const dayLabel = (id: string) =>
    formatDayLabel(days[0].date, days.findIndex((day) => day.id === id) + 1);

  const surprise = useMutation({
    mutationFn: () =>
      runSurpriseItinerary({
        tripId,
        days: selectedDays,
        perDay,
        ...(destination === NEW_DESTINATION
          ? {
              newStop: {
                name: newDestination!.name,
                destinationId: newDestination!.id,
              },
            }
          : destination !== TRIP_DESTINATION && { itineraryId: destination }),
      }),
    onSettled: async (result) => {
      await Promise.all([
        refresh('schedule'),
        result?.stopCreated &&
          client.invalidateQueries({
            queryKey: tripItineraryKeys.all(uid, tripId),
          }),
      ]);
    },
  });
  const pending = surprise.isPending || destinationPending;

  function toggleDay(id: string) {
    setPickedDayIds(
      dayIds.includes(id)
        ? dayIds.filter((dayId) => dayId !== id)
        : [...dayIds, id],
    );
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const error =
      selectedDays.length === 0
        ? 'Escolha pelo menos um dia.'
        : destination === NEW_DESTINATION && !newDestination
          ? 'Busque e selecione o destino do roteiro.'
          : '';
    setValidationError(error);
    if (!error) surprise.mutate();
  }

  return (
    <Modal
      titleId="surprise-itinerary-title"
      descriptionId="surprise-itinerary-description"
      allowClose={!pending}
      onClose={onClose}
    >
      <h2 id="surprise-itinerary-title">Roteiro surpresa</h2>
      {surprise.data ? (
        <>
          <p>
            Escolhemos{' '}
            {surprise.data.added === 1
              ? '1 atração'
              : `${surprise.data.added} atrações`}{' '}
            para você.
          </p>
          {surprise.data.missing.length > 0 && (
            <p className="surprise__hint">
              {surprise.data.missing
                .map(
                  ({ dayId, periods }) =>
                    `${dayLabel(dayId)}: sem atração aberta de ${periods
                      .map((period) => surprisePeriods[period].label)
                      .join(' e de ')}`,
                )
                .join('; ')}
              . Adicione uma manualmente pelo Explorar, se quiser.
            </p>
          )}
          <GenerationResult result={surprise.data.itinerary} />
          <div className="modal__actions">
            <button
              type="button"
              className="form-button button-primary"
              onClick={() =>
                onViewResult
                  ? onViewResult(surprise.data.itinerary.days[0]?.id)
                  : onClose()
              }
              data-initial-focus
            >
              Ver roteiro
            </button>
          </div>
        </>
      ) : (
        <form className="trip-schedule__form" onSubmit={submit}>
          <p id="surprise-itinerary-description">
            Você escolhe o destino e os dias; nós sorteamos atrações variadas,
            abertas no dia da visita, com pelo menos uma de manhã, uma à tarde e
            uma à noite, e montamos a melhor ordem de visita.
          </p>
          <fieldset className="trip-schedule__form" disabled={pending}>
            <label>
              Destino
              <select
                className="form-control"
                value={destination}
                onChange={(event) => {
                  setChoice(event.target.value);
                  setPickedDayIds(undefined);
                  setValidationError('');
                }}
                data-initial-focus
              >
                {tripDestination && (
                  <option value={TRIP_DESTINATION}>
                    {tripDestination.name} (destino da viagem)
                  </option>
                )}
                {stopsWithDestination.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} (parada, {formatStopPeriod(item)})
                  </option>
                ))}
                <option value={NEW_DESTINATION}>Outro destino…</option>
              </select>
            </label>
            {stops.isLoading && (
              <LoadingState>Carregando paradas…</LoadingState>
            )}
            {destination === NEW_DESTINATION && (
              <>
                <p className="surprise__hint">
                  Vamos criar uma parada com este destino nos dias escolhidos.
                </p>
                <DestinationPicker
                  value={newDestination}
                  onChange={setNewDestination}
                  disabled={pending}
                />
              </>
            )}

            <fieldset className="surprise__group">
              <legend>Dias do roteiro</legend>
              <div className="surprise__options">
                {availableDays.map(({ id, date, activityCount }) => (
                  <label className="surprise__option" key={id}>
                    <input
                      type="checkbox"
                      checked={dayIds.includes(id)}
                      onChange={() => toggleDay(id)}
                    />
                    <span>
                      {dayLabel(id)}
                      {!stop &&
                        stopsOn(stopsWithDestination, date)
                          .slice(0, 1)
                          .map(({ name }) => (
                            <small key={name}> · {name}</small>
                          ))}
                      {activityCount > 0 && (
                        <small>
                          {' '}
                          · {activityCount}{' '}
                          {activityCount === 1 ? 'visita' : 'visitas'}
                        </small>
                      )}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="surprise__group">
              <legend>Ritmo</legend>
              <div className="surprise__options">
                {surprisePaces.map((pace) => (
                  <label className="surprise__option" key={pace.value}>
                    <input
                      type="radio"
                      name="surprise-pace"
                      checked={perDay === pace.value}
                      onChange={() => setPerDay(pace.value)}
                    />
                    <span>
                      {pace.label} <small>· {pace.detail}</small>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          </fieldset>

          {busyDays.length > 0 && (
            <p className="surprise__hint" role="status">
              {busyDays.map(({ id }) => dayLabel(id)).join(', ')}{' '}
              {busyDays.length === 1 ? 'já tem visitas' : 'já têm visitas'}:
              elas serão mantidas e reorganizadas junto com as novas atrações.
            </p>
          )}
          <p className="surprise__hint">
            Para caber manhã, tarde e noite, os dias escolhidos passam a ir pelo
            menos das {SURPRISE_DEPARTURE} às {SURPRISE_RETURN}.
          </p>
          {validationError && <ErrorState>{validationError}</ErrorState>}
          {surprise.isError && (
            <ErrorState>{surpriseErrorMessage(surprise.error)}</ErrorState>
          )}

          <div className="modal__actions">
            <ActionButton
              type="submit"
              className="form-button button-primary"
              pending={surprise.isPending}
              pendingLabel="Montando roteiro…"
              disabled={destinationPending}
            >
              {surprise.isError ? 'Tentar novamente' : 'Gerar roteiro surpresa'}
            </ActionButton>
          </div>
        </form>
      )}
    </Modal>
  );
}

function surpriseErrorMessage(error: unknown) {
  if (error instanceof SurpriseError) return error.message;
  const message = getApiMessage(error);
  if (message === 'No searchable destination for this trip')
    return 'Esta viagem ainda não tem destino. Escolha “Outro destino…”.';
  if (message === 'Select an itinerary to explore')
    return 'Escolha uma das paradas como destino.';
  if (error instanceof ApiError) {
    if (error.status === 401)
      return 'Sua sessão expirou. Entre novamente para gerar o roteiro.';
    if (error.status === 409)
      return 'As datas da parada precisam estar dentro do período da viagem.';
    if (error.status === 503)
      return 'O serviço de atrações está indisponível. Tente novamente em instantes.';
  }
  return 'Não foi possível montar o roteiro surpresa. Tente novamente.';
}
