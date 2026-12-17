import { useRef, useState } from 'react';
import {
  ErrorState,
  LoadingState,
} from '../../../components/request-state/RequestState';
import { useTripDays } from '../../../resources/api/days/queries';
import { formatDuration } from '../../../resources/api/places/placeDetailsFormat';
import type {
  ExploreCard,
  TripCartItem,
} from '../../../resources/api/trip-discovery/contract';
import { useTripCart } from '../../../resources/api/trip-discovery/queries';
import { formatTripPeriod } from '../../../resources/api/trips/tripValidation';
import AddCartItemDialog from './AddCartItemDialog';
import EditCartItemDialog, { type CartItemAction } from './EditCartItemDialog';
import ExplorePanel from './ExplorePanel';
import { cartErrorMessage, constraintLabel } from './planningCartFormat';
import '../planning-cart.css';

type CartEditor =
  | { action: 'add'; place: ExploreCard }
  | { action: CartItemAction; item: TripCartItem };

export default function PlanningCart({ tripId }: { tripId: string }) {
  const query = useTripCart(tripId);
  const dayQuery = useTripDays(tripId);
  const days = dayQuery.data?.days ?? [];
  const [editor, setEditor] = useState<CartEditor>();
  const [notice, setNotice] = useState('');
  const cartHeading = useRef<HTMLHeadingElement>(null);

  const cart = query.data;
  const count = cart?.unallocatedCount;

  function openEditor(value: CartEditor) {
    setNotice('');
    setEditor(value);
  }

  function closeEditor() {
    setEditor(undefined);
  }

  function saved(message: string) {
    closeEditor();
    setNotice(message);
    if (editor?.action === 'remove' || editor?.action === 'details') {
      requestAnimationFrame(() => cartHeading.current?.focus());
    }
  }

  function openItem(item: TripCartItem, action: CartItemAction) {
    openEditor({ action, item });
  }

  return (
    <div className="planning-cart">
      <ExplorePanel
        tripId={tripId}
        onAdd={(place) => openEditor({ action: 'add', place })}
      />

      <section
        className="trip-detail__panel planning-cart__panel"
        id="trip-cart"
        tabIndex={-1}
        aria-labelledby="trip-cart-title"
      >
        <div className="planning-cart__header">
          <div>
            <p className="planning-step-label">Etapa 2 de 3 · Opcional</p>
            <h2
              className="trip-detail__panel-title"
              id="trip-cart-title"
              ref={cartHeading}
              tabIndex={-1}
            >
              Carrinho de atrações
            </h2>
            <p className="trip-detail__panel-subtitle">
              Itens que ainda não estão no roteiro. Defina dia, duração ou
              horário só se quiser; a geração cuida do resto.
            </p>
          </div>
          {count !== undefined && (
            <span className="planning-cart__count">
              {count} {count === 1 ? 'item não alocado' : 'itens não alocados'}
            </span>
          )}
        </div>

        <p className="planning-cart__feedback" role="status">
          {notice}
        </p>
        {query.isLoading && <LoadingState>Carregando carrinho…</LoadingState>}
        {query.isError && (
          <ErrorState onRetry={() => void query.refetch()}>
            {cartErrorMessage(
              query.error,
              'Não foi possível carregar o carrinho.',
            )}
          </ErrorState>
        )}

        {dayQuery.isError && (
          <ErrorState onRetry={() => void dayQuery.refetch()}>
            Não foi possível carregar as opções de dia.
          </ErrorState>
        )}
        {count === 0 && (
          <div className="planning-cart__empty">
            <p>O carrinho está vazio.</p>
            <a className="form-button button-secondary" href="#trip-explore">
              Explorar atrações
            </a>
          </div>
        )}
        {cart && cart.global.length > 0 && (
          <CartItems
            title="Sem dia definido"
            items={cart.global}
            onSelect={openItem}
          />
        )}
        {cart?.days.map((day) => (
          <CartItems
            key={day.dayId}
            title={formatTripPeriod(day.date, day.date)}
            items={day.items}
            onSelect={openItem}
          />
        ))}
        {Boolean(count) && (
          <div className="planning-cart__next">
            <p>Tudo escolhido? Gere o roteiro para organizar os dias.</p>
            <a className="form-button button-secondary" href="#trip-days-title">
              Ir para o roteiro
            </a>
          </div>
        )}
      </section>

      {editor?.action === 'add' && (
        <AddCartItemDialog
          tripId={tripId}
          place={editor.place}
          days={days}
          onClose={closeEditor}
          onSaved={saved}
        />
      )}
      {editor && editor.action !== 'add' && (
        <EditCartItemDialog
          tripId={tripId}
          action={editor.action}
          item={editor.item}
          days={days}
          onClose={closeEditor}
          onSaved={saved}
        />
      )}
    </div>
  );
}

function CartItems({
  title,
  items,
  onSelect,
}: {
  title: string;
  items: TripCartItem[];
  onSelect: (item: TripCartItem, action: CartItemAction) => void;
}) {
  return (
    <div className="planning-cart__group">
      <h3>{title}</h3>
      <ul className="planning-cart__items">
        {items.map((item) => (
          <li key={item.id}>
            <div>
              <strong>{item.name}</strong>
              <p className="planning-cart__muted">
                {formatDuration(item.durationMinutes)} · {constraintLabel(item)}
              </p>
            </div>
            <div className="planning-cart__actions">
              <button
                className="form-button button-secondary"
                type="button"
                aria-label={`Editar ${item.name}`}
                onClick={() => onSelect(item, 'details')}
              >
                Editar
              </button>
              <button
                className="form-button button-secondary"
                type="button"
                aria-label={`Editar horário de ${item.name}`}
                onClick={() => onSelect(item, 'constraint')}
              >
                Horário
              </button>
              <button
                className="form-button button-secondary"
                type="button"
                aria-label={`Remover ${item.name}`}
                onClick={() => onSelect(item, 'remove')}
              >
                Remover
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
