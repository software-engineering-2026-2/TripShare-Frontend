import { useState } from 'react';
import {
  ErrorState,
  LoadingState,
} from '../../../components/request-state/RequestState';
import { useTripDays } from '../../../resources/api/days/queries';
import type { Destination } from '../../../resources/api/destinations/contract';
import { useTripCart } from '../../../resources/api/trip-discovery/queries';
import GenerateItineraryDialog from './GenerateItineraryDialog';
import { formatShortDay, showItinerary } from './showItinerary';
import SurpriseItineraryDialog from './SurpriseItineraryDialog';

const WHOLE_TRIP = '';

export default function GenerateOptions({
  tripId,
  destination,
}: {
  tripId: string;
  destination: Destination | null;
}) {
  const days = useTripDays(tripId);
  const cart = useTripCart(tripId);
  const [scope, setScope] = useState(WHOLE_TRIP);
  const [dialog, setDialog] = useState<'cart' | 'surprise' | null>(null);
  const tripDays = days.data?.days ?? [];
  const scopedDay = tripDays.find(({ id }) => id === scope) ?? null;
  const cartCount = cart.data?.unallocatedCount ?? 0;
  const dayItems = scopedDay
    ? (cart.data?.days.find(({ dayId }) => dayId === scopedDay.id)?.items
        .length ?? 0)
    : cartCount;

  function finish() {
    setDialog(null);
    showItinerary();
  }

  return (
    <section
      className="trip-detail__panel trip-generate"
      id="trip-generate"
      tabIndex={-1}
      aria-labelledby="trip-generate-title"
    >
      <div>
        <p className="planning-step-label">Etapa 3 de 3</p>
        <h2 className="trip-detail__panel-title" id="trip-generate-title">
          Gerar o roteiro
        </h2>
        <p className="trip-detail__panel-subtitle">
          Escolha como gerar. O resultado aparece em “Seu roteiro”, no topo da
          página, e você pode editar cada dia depois.
        </p>
      </div>

      {days.isPending && (
        <LoadingState>Carregando dias da viagem…</LoadingState>
      )}
      {days.isError && (
        <ErrorState onRetry={() => void days.refetch()}>
          Não foi possível carregar os dias da viagem.
        </ErrorState>
      )}

      {tripDays.length > 0 && (
        <div className="trip-generate__options">
          <article className="trip-generate__option">
            <span className="trip-generate__icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M3 4h2l2.4 10.2a1 1 0 0 0 1 .8h8.9a1 1 0 0 0 1-.8L20 7H6.2" />
                <circle cx="9.5" cy="19" r="1.5" />
                <circle cx="16.5" cy="19" r="1.5" />
              </svg>
            </span>
            <h3>Com as atrações do carrinho</h3>
            <p>
              {cartCount > 0
                ? `${cartCount} ${cartCount === 1 ? 'atração escolhida será organizada' : 'atrações escolhidas serão organizadas'} por proximidade e horário.`
                : 'Seu carrinho está vazio. Escolha atrações nas etapas 1 e 2.'}
            </p>
            {cartCount > 0 ? (
              <>
                <label className="trip-generate__field">
                  Gerar para
                  <select
                    className="form-control"
                    name="generate-scope"
                    value={scope}
                    onChange={(event) => setScope(event.target.value)}
                  >
                    <option value={WHOLE_TRIP}>Toda a viagem</option>
                    {tripDays.map(({ id, date }, index) => (
                      <option key={id} value={id}>
                        Só o dia {index + 1} · {formatShortDay(date)}
                      </option>
                    ))}
                  </select>
                </label>
                {scopedDay && dayItems === 0 && (
                  <p className="trip-generate__hint">
                    Nenhum item do carrinho está reservado para este dia. Defina
                    o dia dos itens no carrinho ou gere toda a viagem.
                  </p>
                )}
                <button
                  className="form-button button-primary"
                  type="button"
                  onClick={() => setDialog('cart')}
                >
                  {scopedDay
                    ? 'Gerar roteiro do dia'
                    : 'Gerar roteiro da viagem'}
                </button>
              </>
            ) : (
              <a className="form-button button-secondary" href="#trip-explore">
                Explorar atrações
              </a>
            )}
          </article>

          <article className="trip-generate__option trip-generate__option--surprise">
            <span className="trip-generate__icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />
                <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />
              </svg>
            </span>
            <h3>Roteiro surpresa</h3>
            <p>
              Você escolhe o destino, os dias e o ritmo; o TripShare escolhe
              atrações variadas e monta tudo.
            </p>
            <button
              className="form-button button-secondary"
              type="button"
              onClick={() => setDialog('surprise')}
            >
              Gerar roteiro surpresa
            </button>
          </article>
        </div>
      )}

      {dialog === 'cart' && days.data && (
        <GenerateItineraryDialog
          tripId={tripId}
          revision={days.data.revision}
          day={scopedDay}
          onClose={() => setDialog(null)}
          onViewResult={finish}
        />
      )}
      {dialog === 'surprise' && days.data && (
        <SurpriseItineraryDialog
          tripId={tripId}
          tripDestination={destination}
          days={tripDays}
          onClose={() => setDialog(null)}
          onViewResult={finish}
        />
      )}
    </section>
  );
}
