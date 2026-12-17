import { Link } from 'react-router-dom';
import JourneyArt from '../../../components/journey-art/JourneyArt';
import { routes } from '../../../routes/paths';

interface EmptyDayProps {
  tripId: string;
  /** Parada do dia, para explorar direto o destino dela. */
  stopId?: string;
  /** Nenhum dia da viagem tem visitas. */
  tripIsEmpty: boolean;
  /** Atrações do carrinho reservadas para este dia. */
  dayItems: number;
  /** Atrações do carrinho sem dia definido. */
  globalItems: number;
  onGenerateDay: () => void;
  onGenerateTrip: () => void;
  onSurprise: () => void;
  onManual: () => void;
}

function attractions(count: number) {
  return count === 1 ? '1 atração' : `${count} atrações`;
}

/** Dia sem visitas: um caminho recomendado e as alternativas logo ao lado. */
export default function EmptyDay({
  tripId,
  stopId,
  tripIsEmpty,
  dayItems,
  globalItems,
  onGenerateDay,
  onGenerateTrip,
  onSurprise,
  onManual,
}: EmptyDayProps) {
  const fromCart = dayItems > 0 || globalItems > 0;

  return (
    <div className="empty-day">
      <div className="empty-day__lead">
        <JourneyArt className="empty-day__art" />
        <h3>
          {tripIsEmpty
            ? 'Como você quer montar o roteiro?'
            : 'Este dia ainda está livre.'}
        </h3>
        {dayItems > 0 ? (
          <>
            <p>
              Você reservou {attractions(dayItems)} para este dia. Geramos os
              horários e a melhor ordem de visita.
            </p>
            <button
              className="form-button button-primary"
              type="button"
              onClick={onGenerateDay}
            >
              Gerar roteiro deste dia
            </button>
          </>
        ) : globalItems > 0 ? (
          <>
            <p>
              Seu carrinho tem {attractions(globalItems)}. Distribuímos entre os
              dias, por proximidade e horário.
            </p>
            <button
              className="form-button button-primary"
              type="button"
              onClick={onGenerateTrip}
            >
              Gerar roteiro da viagem
            </button>
          </>
        ) : (
          <>
            <p>
              Diga os dias e o ritmo. Escolhemos atrações para manhã, tarde e
              noite e montamos tudo.
            </p>
            <button
              className="form-button button-primary"
              type="button"
              onClick={onSurprise}
            >
              Gerar roteiro surpresa
            </button>
          </>
        )}
      </div>
      <ul className="empty-day__options" aria-label="Outras formas de montar">
        <li>
          <Link
            to={
              stopId
                ? routes.tripStopPlaces(tripId, stopId)
                : routes.tripPlaces(tripId)
            }
          >
            <strong>
              {fromCart ? 'Escolher mais atrações' : 'Escolher atrações'}
            </strong>
            <span>Veja lugares do destino e monte seu carrinho.</span>
          </Link>
        </li>
        {fromCart && (
          <li>
            <button type="button" onClick={onSurprise}>
              <strong>Roteiro surpresa</strong>
              <span>Escolhemos as atrações por você.</span>
            </button>
          </li>
        )}
        <li>
          <button type="button" onClick={onManual}>
            <strong>Montar manualmente</strong>
            <span>Inclua visitas suas, com nome e horário.</span>
          </button>
        </li>
      </ul>
    </div>
  );
}
