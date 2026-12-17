import PlacePhoto from '../../../components/place-photo/PlacePhoto';
import JourneyArt from '../../../components/journey-art/JourneyArt';
import { useId, useState } from 'react';
import type {
  Coordinates,
  PlaceDetail,
} from '../../../resources/api/places/contract';
import { CATEGORY_LABELS } from '../../../resources/api/places/placeFormat';
import {
  formatCoordinates,
  formatDuration,
  formatWeekHours,
} from '../../../resources/api/places/placeDetailsFormat';
import '../styles.css';

interface PlaceDetailsProps {
  place: PlaceDetail;
  compact?: boolean;
}

const NOT_INFORMED = 'Não informado';

// Área pequena em volta do ponto para o mapa incorporado do OpenStreetMap.
const MAP_MARGIN = 0.004;

function getMapEmbedUrl({ latitude, longitude }: Coordinates): string {
  const bbox = [
    longitude - MAP_MARGIN,
    latitude - MAP_MARGIN,
    longitude + MAP_MARGIN,
    latitude + MAP_MARGIN,
  ].join(',');

  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${latitude},${longitude}`;
}

interface InfoRowProps {
  label: string;
  value?: string | null;
}

function InfoRow({ label, value }: InfoRowProps) {
  return (
    <div className="place-details__info-row">
      <dt>{label}</dt>
      <dd className={value ? undefined : 'place-details__not-informed'}>
        {value || NOT_INFORMED}
      </dd>
    </div>
  );
}

interface PlaceMapProps {
  name: string;
  coordinates?: Coordinates | null;
}

// O mapa é opcional: sem coordenadas ou com falha no carregamento,
// os detalhes em texto continuam na tela.
function PlaceMap({ name, coordinates }: PlaceMapProps) {
  // O iframe nem sempre dispara onError em falhas de rede, então também
  // tratamos o navegador sem conexão como falha do mapa.
  const [hasFailed, setHasFailed] = useState(() => !navigator.onLine);

  if (!coordinates || hasFailed) {
    return (
      <p className="place-details__map-unavailable" role="status">
        {coordinates
          ? 'Não foi possível carregar o mapa.'
          : 'Mapa indisponível: o local não tem coordenadas informadas.'}
      </p>
    );
  }

  return (
    <iframe
      className="place-details__map"
      title={`Mapa com a localização de ${name}`}
      src={getMapEmbedUrl(coordinates)}
      loading="lazy"
      onError={() => setHasFailed(true)}
    />
  );
}

export default function PlaceDetails({
  place,
  compact = false,
}: PlaceDetailsProps) {
  const headingId = useId();
  const Heading = compact ? 'h4' : 'h1';
  const SectionHeading = compact ? 'h5' : 'h2';
  const hasOpeningHours = place.openingHours.length > 0;
  const categories = place.categories.length
    ? place.categories.map((category) => CATEGORY_LABELS[category])
    : [place.category || 'Categoria não informada'];

  return (
    <article
      className={`place-details card-surface${compact ? ' place-details--compact' : ''}`}
      aria-labelledby={headingId}
    >
      <header className="place-details__header">
        <ul className="place-details__categories" aria-label="Categorias">
          {categories.map((category) => (
            <li className="place-details__category" key={category}>
              {category}
            </li>
          ))}
        </ul>
        <Heading className="place-details__name" id={headingId}>
          {place.name}
        </Heading>
      </header>

      <PlacePhoto
        photo={place.photo}
        altFallback={place.name}
        className="place-details__photo"
        fallback={
          <div className="place-details__photo place-details__photo--empty">
            <JourneyArt />
            <span>Foto indisponível</span>
          </div>
        }
      />

      <section className="place-details__section">
        <SectionHeading className="place-details__section-title">
          Descrição
        </SectionHeading>
        <p
          className={
            place.description
              ? 'place-details__text'
              : 'place-details__text place-details__not-informed'
          }
        >
          {place.description || NOT_INFORMED}
        </p>
      </section>

      <section className="place-details__section">
        <SectionHeading className="place-details__section-title">
          Localização
        </SectionHeading>
        <dl className="place-details__info-list">
          <InfoRow label="Bairro" value={place.neighborhood} />
        </dl>
        <PlaceMap name={place.name} coordinates={place.coordinates} />
      </section>

      <section className="place-details__section">
        <SectionHeading className="place-details__section-title">
          Informações
        </SectionHeading>
        <dl className="place-details__info-list">
          <InfoRow label="Endereço" value={place.address} />
          <InfoRow
            label="Coordenadas"
            value={place.coordinates && formatCoordinates(place.coordinates)}
          />
          <InfoRow
            label="Duração estimada da visita"
            value={
              place.estimatedDurationMinutes
                ? formatDuration(place.estimatedDurationMinutes)
                : null
            }
          />
          <InfoRow label="Custos" value={place.cost} />
        </dl>
      </section>

      <section className="place-details__section">
        <SectionHeading className="place-details__section-title">
          Horário de funcionamento
        </SectionHeading>
        {place.openingHoursEstimated && (
          <p className="place-details__text">
            Horários estimados por tipo de estabelecimento.
          </p>
        )}
        {hasOpeningHours ? (
          <dl className="place-details__info-list">
            {formatWeekHours(place.openingHours).map(({ weekday, hours }) => (
              <div className="place-details__info-row" key={weekday}>
                <dt>{weekday}</dt>
                <dd>{hours}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="place-details__text place-details__not-informed">
            {NOT_INFORMED}
          </p>
        )}
      </section>

      <footer className="place-details__footer">
        <p>Fonte das informações: {place.source || NOT_INFORMED}</p>
        <p>
          Horários e preços podem mudar. Confirme diretamente com o
          estabelecimento.
        </p>
      </footer>
    </article>
  );
}
