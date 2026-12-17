import { useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import ActionButton from '../../../components/action-button/ActionButton';
import Modal from '../../../components/modal/Modal';
import { ErrorState } from '../../../components/request-state/RequestState';
import type {
  GeneratedItinerary,
  TripDay,
  TripDaySummary,
} from '../../../resources/api/days/contract';
import {
  generateTrip,
  generateTripDay,
  getReplacementDates,
} from '../../../resources/api/days/services';
import { useRefreshTripDiscovery } from '../../../resources/api/trip-discovery/queries';
import { formatTripPeriod } from '../../../resources/api/trips/tripValidation';
import { ApiError, getApiMessage } from '../../../resources/client/http';
import '../schedule.css';

interface Props {
  tripId: string;
  revision: number;
  day: Pick<TripDay, 'id' | 'departureTime' | 'returnTime'> | null;
  /** Gera só os dias desta parada que têm itens no carrinho. */
  stop?: { name: string; days: TripDaySummary[] };
  onClose: () => void;
  /** Fecha o diálogo e leva ao roteiro gerado. */
  onViewResult?: (firstDayId?: string) => void;
}

export default function GenerateItineraryDialog({
  tripId,
  revision,
  day,
  stop,
  onClose,
  onViewResult,
}: Props) {
  const [departureTime, setDepartureTime] = useState(
    day?.departureTime.slice(0, 5) ?? '',
  );
  const [returnTime, setReturnTime] = useState(
    day?.returnTime.slice(0, 5) ?? '',
  );
  const refresh = useRefreshTripDiscovery(tripId);
  /** Dias da parada já gerados, para uma nova tentativa continuar dali. */
  const partial = useRef<GeneratedItinerary>(null);

  /** A API gera um dia por vez; cada resposta traz a revisão do próximo. */
  async function generateStop(
    stopDays: TripDaySummary[],
    confirmReplacement: boolean,
  ) {
    let current = revision;
    for (const { id, activityCount } of stopDays) {
      const done = partial.current;
      if (done?.days.some((generated) => generated.id === id)) continue;
      const result = await generateTripDay(tripId, id, {
        revision: current,
        confirmReplacement: confirmReplacement || activityCount > 0,
      });
      current = result.revision;
      partial.current = {
        revision: current,
        days: [...(done?.days ?? []), ...result.days],
        totals: [...(done?.totals ?? []), ...result.totals],
        alerts: [...(done?.alerts ?? []), ...result.alerts],
      };
    }
    return partial.current!;
  }

  const generation = useMutation({
    mutationFn: (confirmReplacement: boolean) => {
      if (stop) return generateStop(stop.days, confirmReplacement);
      const body = { revision, confirmReplacement };
      if (!day) return generateTrip(tripId, body);

      return generateTripDay(tripId, day.id, {
        ...body,
        ...(departureTime !== day.departureTime.slice(0, 5) && {
          departureTime,
        }),
        ...(returnTime !== day.returnTime.slice(0, 5) && { returnTime }),
      });
    },
    onSuccess: () => refresh('schedule'),
    // Parte dos dias da parada pode ter sido gerada antes da falha.
    onError: () => (stop ? refresh('schedule') : undefined),
  });
  const reload = useMutation({
    mutationFn: () => refresh('schedule'),
    onSuccess: onClose,
  });
  const replacement = getReplacementDates(generation.error, revision);
  const status =
    generation.error instanceof ApiError ? generation.error.status : null;
  const stale = status === 409 && !replacement;
  const denied = status === 401 || status === 403 || status === 404;
  const busyDates = (stop?.days ?? [])
    .filter(({ activityCount }) => activityCount > 0)
    .map(({ date }) => formatTripPeriod(date, date));
  const pending = generation.isPending || reload.isPending;

  return (
    <Modal
      titleId="generate-itinerary-title"
      allowClose={!pending}
      onClose={onClose}
    >
      <h2 id="generate-itinerary-title">
        {stop
          ? `Gerar roteiro de ${stop.name}`
          : day
            ? 'Gerar roteiro do dia'
            : 'Gerar roteiros da viagem'}
      </h2>
      {generation.data ? (
        <>
          <GenerationResult result={generation.data} />
          <div className="modal__actions">
            <button
              type="button"
              className="form-button button-primary"
              onClick={() =>
                onViewResult
                  ? onViewResult(generation.data.days[0]?.id)
                  : onClose()
              }
              data-initial-focus
            >
              {onViewResult ? 'Ver roteiro' : 'Fechar'}
            </button>
          </div>
        </>
      ) : (
        <form
          className="trip-schedule__form"
          onSubmit={(event) => {
            event.preventDefault();
            if (pending || stale || denied) return;
            generation.mutate(Boolean(replacement));
          }}
        >
          <p>
            {stop
              ? `O roteiro usa os itens do carrinho reservados para os dias da parada: ${stop.days.map(({ date }) => formatTripPeriod(date, date)).join(', ')}.`
              : day
                ? 'O roteiro usa os itens do carrinho atribuídos a este dia, na melhor ordem de visita.'
                : 'Os itens do carrinho sem dia definido serão distribuídos entre os dias, e cada dia terá as visitas ordenadas por proximidade e horários.'}
          </p>
          {busyDates.length > 0 && (
            <p role="status">
              {busyDates.join(', ')}{' '}
              {busyDates.length === 1 ? 'já tem visitas' : 'já têm visitas'}:
              elas serão mantidas e reorganizadas junto com as novas.
            </p>
          )}
          {day && (
            <fieldset
              className="trip-schedule__form"
              disabled={pending || Boolean(replacement)}
            >
              <div className="trip-schedule__fields">
                <label>
                  Horário de saída
                  <input
                    className="form-control"
                    type="time"
                    required
                    value={departureTime}
                    onChange={(event) => setDepartureTime(event.target.value)}
                  />
                </label>
                <label>
                  Horário de retorno
                  <input
                    className="form-control"
                    type="time"
                    required
                    value={returnTime}
                    onChange={(event) => setReturnTime(event.target.value)}
                  />
                </label>
              </div>
            </fieldset>
          )}
          {replacement ? (
            <div role="alert">
              <p>Confirme a substituição dos roteiros destas datas.</p>
              <ul>
                {replacement.map((date) => (
                  <li key={date}>{formatTripPeriod(date, date)}</li>
                ))}
              </ul>
            </div>
          ) : (
            generation.isError && (
              <ErrorState>
                {generationError(status, getApiMessage(generation.error))}
              </ErrorState>
            )
          )}
          <div className="modal__actions">
            {stale ? (
              <ActionButton
                type="button"
                className="form-button button-primary"
                pending={reload.isPending}
                pendingLabel="Recarregando…"
                onClick={() => reload.mutate()}
              >
                Recarregar roteiro
              </ActionButton>
            ) : (
              <ActionButton
                type="submit"
                className="form-button button-primary"
                disabled={denied}
                pending={generation.isPending}
                pendingLabel="Gerando…"
              >
                {replacement
                  ? 'Substituir roteiros'
                  : generation.isError
                    ? 'Tentar novamente'
                    : 'Gerar roteiro'}
              </ActionButton>
            )}
          </div>
        </form>
      )}
    </Modal>
  );
}

function generationError(status: number | null, message?: string) {
  if (status === 401)
    return 'Sua sessão expirou. Entre novamente para gerar o roteiro.';
  if (status === 403) return 'Você não tem permissão para gerar este roteiro.';
  if (status === 404) return 'Este roteiro não está disponível.';
  if (status === 409)
    return 'O roteiro foi atualizado. Recarregue antes de gerar novamente.';
  if (message === 'No cart items to generate')
    return 'Adicione itens ao carrinho antes de gerar. Para gerar um dia, atribua os itens à data.';
  if (status === 400)
    return 'Confira os horários e os itens do carrinho antes de tentar novamente.';
  return 'Não foi possível gerar o roteiro. Tente novamente.';
}

const alertMessages = {
  OUTSIDE_DAY_WINDOW:
    'A visita termina após o retorno. Ajuste os horários no roteiro.',
  CONSTRAINT_VIOLATED:
    'O horário da visita diverge da restrição. Revise o horário ou a restrição.',
  ESTIMATE_PENDING:
    'Estimativa indisponível. Confira a localização e reserve tempo para o deslocamento.',
  NOT_SCHEDULED:
    'O item ficou no carrinho. Revise sua duração, restrição ou dia preferido.',
} satisfies Record<GeneratedItinerary['alerts'][number]['code'], string>;

export function GenerationResult({ result }: { result: GeneratedItinerary }) {
  const dates = new Map(
    result.days.map(({ id, date }) => [id, formatTripPeriod(date, date)]),
  );
  return (
    <>
      <p role="status">Geração concluída.</p>
      <p>Revise cada dia no roteiro e ajuste o que precisar.</p>
      {result.totals.length > 0 && (
        <ul aria-label="Totais por dia">
          {result.totals.map((total) => (
            <li key={total.dayId}>
              {dates.get(total.dayId)} · {total.visitMinutes} min de visitas ·{' '}
              {total.travelMinutes} min de deslocamento estimado
              {total.pendingEstimates > 0 &&
                ` · ${total.pendingEstimates} sem estimativa`}
            </li>
          ))}
        </ul>
      )}
      {result.alerts.length > 0 && (
        <ul className="trip-schedule__warnings" aria-label="Alertas da geração">
          {result.alerts.map(({ code, dayId, itemName }, index) => (
            <li key={`${dayId}-${code}-${index}`}>
              {dates.get(dayId)} · {itemName}. {alertMessages[code]}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
