import { useRef, useState, type ComponentProps } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ErrorState,
  LoadingState,
} from '../../../components/request-state/RequestState';
import { useTripDays } from '../../../resources/api/days/queries';
import { useTripItineraries } from '../../../resources/api/itineraries/queries';
import type { Destination } from '../../../resources/api/destinations/contract';
import { formatDuration } from '../../../resources/api/places/placeDetailsFormat';
import type { TripCartItem } from '../../../resources/api/trip-discovery/contract';
import { useTripCart } from '../../../resources/api/trip-discovery/queries';
import GenerateItineraryDialog from '../../trip-detail/components/GenerateItineraryDialog';
import { formatShortDay } from '../../trip-detail/components/showItinerary';
import SurpriseItineraryDialog from '../../trip-detail/components/SurpriseItineraryDialog';
import {
  daysForDestination,
  explorableStops,
  formatStopPeriod,
  stopsOn,
} from '../../trip-detail/components/tripStops';
import EditCartItemDialog, { type CartItemAction } from './EditCartItemDialog';
import { cartErrorMessage, constraintLabel } from './planningCartFormat';

const WHOLE_TRIP = 'viagem';

type GenerationScope = Pick<
  ComponentProps<typeof GenerateItineraryDialog>,
  'day' | 'stop'
>;

/**
 * Carrinho sempre à mão: coluna fixa no desktop e barra recolhível no rodapé
 * do celular. É daqui que o roteiro é gerado.
 */
export default function CartDock({
  tripId,
  destination,
  notice,
  onNotice,
  onViewItinerary,
}: {
  tripId: string;
  destination: Destination | null;
  notice: string;
  onNotice: (message: string) => void;
  onViewItinerary: (firstDayId?: string) => void;
}) {
  const cart = useTripCart(tripId);
  const dayQuery = useTripDays(tripId);
  const days = dayQuery.data?.days ?? [];
  const [open, setOpen] = useState(false);
  const [params] = useSearchParams();
  const stops = explorableStops(useTripItineraries(tripId).data?.content ?? []);
  /** Parada que está sendo explorada. */
  const exploredStop = stops.find(({ id }) => id === params.get('parada'));
  const [pickedScope, setPickedScope] = useState<string>();
  const [dialog, setDialog] = useState<
    { type: 'cart'; scope: GenerationScope } | { type: 'surprise' }
  >();
  const [editor, setEditor] = useState<{
    action: CartItemAction;
    item: TripCartItem;
  }>();
  const title = useRef<HTMLHeadingElement>(null);

  const count = cart.data?.unallocatedCount ?? 0;
  const reserved = cart.data?.days.filter(({ items }) => items.length) ?? [];
  const hasReserved = (dayId: string) =>
    reserved.some((day) => day.dayId === dayId);
  /** Paradas com itens reservados, cada uma só com os dias a gerar. */
  const stopScopes = stops
    .map((stop) => ({
      id: stop.id,
      name: stop.name,
      period: formatStopPeriod(stop),
      days: daysForDestination(days, stops, stop.id).filter(({ id }) =>
        hasReserved(id),
      ),
    }))
    .filter((stop) => stop.days.length > 0);
  const scopes = new Map<string, GenerationScope>([
    [WHOLE_TRIP, { day: null }],
    ...stopScopes.map(
      (stop) => [stop.id, { day: null, stop }] as [string, GenerationScope],
    ),
    ...days
      .filter(({ id }) => hasReserved(id))
      .map((day) => [day.id, { day }] as [string, GenerationScope]),
  ]);
  // Explorando uma parada, "Gerar roteiro" começa nos dias dela.
  const scope =
    [pickedScope, exploredStop?.id].find((id) => id && scopes.has(id)) ??
    WHOLE_TRIP;
  const dayLabel = (dayId: string, date: string) =>
    `Dia ${days.findIndex(({ id }) => id === dayId) + 1} · ${formatShortDay(date)}`;

  const groupTitle = (dayId: string, date: string) =>
    [
      dayLabel(dayId, date),
      ...stopsOn(stops, date).map(({ name }) => name),
    ].join(' · ');

  function edit(item: TripCartItem, action: CartItemAction) {
    onNotice('');
    setEditor({ item, action });
  }

  return (
    <aside
      className={`cart-dock${open ? ' is-open' : ''}`}
      aria-labelledby="trip-cart-title"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !editor && !dialog) setOpen(false);
      }}
    >
      <p className="cart-dock__notice" role="status">
        {notice}
      </p>
      <header className="cart-dock__header">
        <h2 id="trip-cart-title" ref={title} tabIndex={-1}>
          Carrinho
          <span className="cart-dock__count">
            {count}
            <span className="sr-only">
              {count === 1 ? ' atração' : ' atrações'}
            </span>
          </span>
        </h2>
        <button
          className="cart-dock__toggle"
          type="button"
          aria-expanded={open}
          aria-controls="cart-dock-body"
          onClick={() => setOpen(!open)}
        >
          {open ? 'Ocultar' : 'Ver itens'}
        </button>
      </header>

      <div className="cart-dock__body" id="cart-dock-body">
        {cart.isLoading && <LoadingState>Carregando carrinho…</LoadingState>}
        {cart.isError && (
          <ErrorState onRetry={() => void cart.refetch()}>
            {cartErrorMessage(
              cart.error,
              'Não foi possível carregar o carrinho.',
            )}
          </ErrorState>
        )}
        {dayQuery.isError && (
          <ErrorState onRetry={() => void dayQuery.refetch()}>
            Não foi possível carregar os dias da viagem.
          </ErrorState>
        )}
        {cart.data && count === 0 && (
          <div className="cart-dock__empty">
            <strong>O carrinho está vazio.</strong>
            <p>
              Adicione o que quiser visitar. Depois geramos os dias, a ordem e
              os horários.
            </p>
          </div>
        )}
        {cart.data && cart.data.global.length > 0 && (
          <CartGroup
            title="Qualquer dia"
            items={cart.data.global}
            onSelect={edit}
          />
        )}
        {reserved.map(({ dayId, date, items }) => (
          <CartGroup
            key={dayId}
            title={groupTitle(dayId, date)}
            items={items}
            onSelect={edit}
          />
        ))}
      </div>

      <footer className="cart-dock__footer">
        {count > 0 && reserved.length > 0 && (
          <label className="cart-dock__scope">
            Gerar para
            <select
              className="form-control"
              name="generate-scope"
              value={scope}
              onChange={(event) => setPickedScope(event.target.value)}
            >
              <option value={WHOLE_TRIP}>Toda a viagem</option>
              {stopScopes.map(({ id, name, period }) => (
                <option key={id} value={id}>
                  {name} · {period}
                </option>
              ))}
              {reserved.map(({ dayId, date }) => (
                <option key={dayId} value={dayId}>
                  Só o {dayLabel(dayId, date).replace('Dia', 'dia')}
                </option>
              ))}
            </select>
          </label>
        )}
        {stops.length > 0 &&
          scope === WHOLE_TRIP &&
          Boolean(cart.data?.global.length) && (
            <p className="cart-dock__hint">
              Atrações em “Qualquer dia” podem cair nos dias das paradas. Use
              “Ajustar” para escolher o dia.
            </p>
          )}
        {count > 0 && (
          <button
            className="form-button button-primary"
            type="button"
            disabled={!dayQuery.data}
            onClick={() =>
              setDialog({ type: 'cart', scope: scopes.get(scope)! })
            }
          >
            Gerar roteiro
          </button>
        )}
        <button
          className={
            count > 0 ? 'cart-dock__surprise' : 'form-button button-secondary'
          }
          type="button"
          disabled={days.length === 0}
          onClick={() => setDialog({ type: 'surprise' })}
        >
          {count > 0 ? 'Prefiro um roteiro surpresa' : 'Roteiro surpresa'}
        </button>
      </footer>

      {editor && (
        <EditCartItemDialog
          tripId={tripId}
          action={editor.action}
          item={editor.item}
          days={days}
          onClose={() => setEditor(undefined)}
          onSaved={(message) => {
            setEditor(undefined);
            onNotice(message);
            requestAnimationFrame(() => title.current?.focus());
          }}
        />
      )}
      {dialog?.type === 'cart' && dayQuery.data && (
        <GenerateItineraryDialog
          tripId={tripId}
          revision={dayQuery.data.revision}
          {...dialog.scope}
          onClose={() => setDialog(undefined)}
          onViewResult={onViewItinerary}
        />
      )}
      {dialog?.type === 'surprise' && days.length > 0 && (
        <SurpriseItineraryDialog
          tripId={tripId}
          tripDestination={destination}
          days={days}
          initialStopId={exploredStop?.id}
          onClose={() => setDialog(undefined)}
          onViewResult={onViewItinerary}
        />
      )}
    </aside>
  );
}

function CartGroup({
  title,
  items,
  onSelect,
}: {
  title: string;
  items: TripCartItem[];
  onSelect: (item: TripCartItem, action: CartItemAction) => void;
}) {
  return (
    <section className="cart-dock__group">
      <h3>{title}</h3>
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <div>
              <strong>{item.name}</strong>
              <p>
                {formatDuration(item.durationMinutes)}
                {item.timeConstraint !== 'FREE' &&
                  ` · ${constraintLabel(item)}`}
              </p>
            </div>
            <div className="cart-dock__item-actions">
              <button
                type="button"
                aria-label={`Ajustar ${item.name}`}
                onClick={() => onSelect(item, 'adjust')}
              >
                Ajustar
              </button>
              <button
                type="button"
                aria-label={`Remover ${item.name}`}
                onClick={() => onSelect(item, 'remove')}
              >
                <span aria-hidden="true">×</span>
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
