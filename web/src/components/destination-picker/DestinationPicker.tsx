import { useId, useState, type KeyboardEvent } from 'react';
import type {
  CreateDestinationInput,
  Destination,
  DestinationOption,
  DestinationSearch,
} from '../../resources/api/destinations/contract';
import {
  useDestinationSave,
  useDestinationSearch,
} from '../../resources/api/destinations/queries';
import ActionButton from '../action-button/ActionButton';
import { ErrorState, LoadingState } from '../request-state/RequestState';
import './styles.css';

interface DestinationPickerProps {
  value: Destination | null;
  onChange: (value: Destination | null) => void;
  disabled?: boolean;
  allowClear?: boolean;
  /** Já abre na busca, sem passar por “Escolher destino”. */
  defaultOpen?: boolean;
  hint?: string;
}

const manualFields = [
  {
    name: 'name',
    label: 'Nome da localidade',
    maxLength: 120,
    placeholder: 'Ex.: Copacabana…',
  },
  {
    name: 'municipality',
    label: 'Município',
    maxLength: 120,
    placeholder: 'Ex.: Rio de Janeiro…',
  },
  {
    name: 'region',
    label: 'Região',
    maxLength: 120,
    placeholder: 'Ex.: RJ…',
  },
  {
    name: 'countryCode',
    label: 'Código do país',
    maxLength: 2,
    placeholder: 'Ex.: BR…',
  },
  {
    name: 'latitude',
    label: 'Latitude',
    min: -90,
    max: 90,
    placeholder: 'Ex.: -22.9711…',
  },
  {
    name: 'longitude',
    label: 'Longitude',
    min: -180,
    max: 180,
    placeholder: 'Ex.: -43.1822…',
  },
] as const;

function formatDestination(destination: Omit<Destination, 'id'>) {
  return [
    ...new Set(
      [
        destination.name,
        destination.municipality,
        destination.region,
        destination.countryCode,
      ].filter(Boolean),
    ),
  ].join(' · ');
}

function handleEnter(
  event: KeyboardEvent<HTMLInputElement>,
  action: () => void,
) {
  if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
  event.preventDefault();
  action();
}

function ManualDestination({
  onSave,
  pending,
}: {
  onSave: (input: CreateDestinationInput) => void;
  pending: boolean;
}) {
  const id = useId();
  const [values, setValues] = useState({
    name: '',
    municipality: '',
    region: '',
    countryCode: '',
    latitude: '',
    longitude: '',
  });
  const [error, setError] = useState('');

  function save() {
    if (pending) return;
    const name = values.name.trim();
    const countryCode = values.countryCode.trim().toUpperCase();
    const latitude = Number(values.latitude);
    const longitude = Number(values.longitude);
    if (
      !name ||
      !/^[A-Z]{2}$/.test(countryCode) ||
      !values.latitude ||
      !values.longitude ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 ||
      Math.abs(longitude) > 180
    ) {
      setError(
        'Informe o nome, o código do país com duas letras e coordenadas válidas.',
      );
      return;
    }
    setError('');
    onSave({
      name,
      municipality: values.municipality.trim(),
      region: values.region.trim(),
      countryCode,
      latitude,
      longitude,
    });
  }

  return (
    <>
      <div className="destination-picker__fields">
        {manualFields.map((field) => {
          const inputId = `${id}-${field.name}`;
          const numeric = 'min' in field;
          return (
            <div className="destination-picker__field" key={field.name}>
              <label htmlFor={inputId}>{field.label}</label>
              <input
                className="form-control"
                id={inputId}
                type={numeric ? 'number' : 'text'}
                placeholder={field.placeholder}
                {...(numeric
                  ? { min: field.min, max: field.max, step: 'any' }
                  : { maxLength: field.maxLength })}
                value={values[field.name]}
                onChange={(event) =>
                  setValues({ ...values, [field.name]: event.target.value })
                }
                onKeyDown={(event) => handleEnter(event, save)}
              />
            </div>
          );
        })}
      </div>
      {error && <ErrorState>{error}</ErrorState>}
      <ActionButton
        className="form-button button-secondary"
        type="button"
        pending={pending}
        pendingLabel="Salvando destino…"
        onClick={save}
      >
        Salvar destino
      </ActionButton>
    </>
  );
}

export default function DestinationPicker({
  value,
  onChange,
  disabled = false,
  allowClear = true,
  defaultOpen = false,
  hint,
}: DestinationPickerProps) {
  const id = useId();
  const [changing, setChanging] = useState(defaultOpen);
  const [manual, setManual] = useState(false);
  const [query, setQuery] = useState('');
  const [country, setCountry] = useState('');
  const [input, setInput] = useState<DestinationSearch | null>(null);
  const [error, setError] = useState('');
  const showingPicker = changing;
  const search = useDestinationSearch(showingPicker && !manual ? input : null);
  const save = useDestinationSave();

  function cancelChange() {
    setChanging(false);
    setManual(false);
    setInput(null);
    setError('');
    save.reset();
  }

  function choose(destination: Destination) {
    onChange(destination);
    cancelChange();
  }

  function saveDestination(payload: CreateDestinationInput) {
    save.mutate(payload, { onSuccess: choose });
  }

  function chooseOption(option: DestinationOption) {
    if (option.id) {
      const { id, name, municipality, region, countryCode } = option;
      choose({ id, name, municipality, region, countryCode });
    } else if (option.source === 'GEONAMES' && option.externalId) {
      saveDestination({ source: option.source, externalId: option.externalId });
    }
  }

  function submitSearch() {
    const name = query.trim();
    const code = country.trim().toUpperCase();
    if (name.length < 3 || (code && !/^[A-Z]{2}$/.test(code))) {
      setError(
        'Digite ao menos três caracteres no nome. Se informar o país, use duas letras.',
      );
      return;
    }
    setError('');
    save.reset();
    const nextInput = { query: name, ...(code && { country: code }) };
    if (
      input?.query === name &&
      input.country === nextInput.country &&
      !input.more
    ) {
      void search.refetch();
    } else {
      setInput(nextInput);
    }
  }

  return (
    <fieldset
      className="destination-picker"
      disabled={disabled || save.isPending}
    >
      <legend>Destino</legend>
      {hint && !value && <p className="destination-picker__hint">{hint}</p>}
      {value && (
        <div className="destination-picker__actions">
          <strong>{formatDestination(value)}</strong>
          {!showingPicker && (
            <>
              <button
                className="form-button button-secondary"
                type="button"
                onClick={() => setChanging(true)}
              >
                Trocar destino
              </button>
              {allowClear && (
                <button
                  className="form-button button-secondary"
                  type="button"
                  onClick={() => onChange(null)}
                >
                  Limpar destino
                </button>
              )}
            </>
          )}
        </div>
      )}
      {showingPicker && (
        <>
          {manual ? (
            <ManualDestination
              onSave={saveDestination}
              pending={save.isPending}
            />
          ) : (
            <>
              <div className="destination-picker__search">
                <div className="destination-picker__field">
                  <label htmlFor={`${id}-name`}>Buscar localidade</label>
                  <input
                    id={`${id}-name`}
                    className="form-control"
                    type="search"
                    placeholder="Ex.: Recife…"
                    maxLength={100}
                    value={query}
                    onChange={(event) => {
                      setQuery(event.target.value);
                      setInput(null);
                    }}
                    onKeyDown={(event) => handleEnter(event, submitSearch)}
                  />
                </div>
                <div className="destination-picker__field">
                  <label htmlFor={`${id}-country`}>País</label>
                  <input
                    id={`${id}-country`}
                    className="form-control"
                    placeholder="Ex.: BR…"
                    maxLength={2}
                    value={country}
                    onChange={(event) => {
                      setCountry(event.target.value);
                      setInput(null);
                    }}
                    onKeyDown={(event) => handleEnter(event, submitSearch)}
                  />
                </div>
                <button
                  className="form-button button-secondary"
                  type="button"
                  onClick={submitSearch}
                >
                  Buscar destino
                </button>
              </div>
              {error && <ErrorState>{error}</ErrorState>}
              {search.isFetching && (
                <LoadingState>Buscando destinos…</LoadingState>
              )}
              {search.isError && (
                <ErrorState onRetry={() => void search.refetch()}>
                  Não foi possível buscar destinos.
                </ErrorState>
              )}
              {search.isSuccess && (
                <>
                  {search.data.length ? (
                    <ul
                      className="destination-picker__results"
                      aria-label="Destinos encontrados"
                    >
                      {search.data.map((option) => (
                        <li key={option.id ?? option.externalId}>
                          <button
                            className="form-button button-secondary"
                            type="button"
                            onClick={() => chooseOption(option)}
                          >
                            {formatDestination(option)}
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p role="status">Nenhum destino encontrado.</p>
                  )}
                  {input && !input.more && (
                    <button
                      className="form-button button-secondary"
                      type="button"
                      onClick={() => setInput({ ...input, more: true })}
                    >
                      Buscar mais opções
                    </button>
                  )}
                  {search.data.some(
                    (option) => option.source === 'GEONAMES',
                  ) && (
                    <small>
                      Dados geográficos de{' '}
                      <a href="https://open-meteo.com/">Open-Meteo</a> e{' '}
                      <a href="https://www.geonames.org/">GeoNames</a> (
                      <a href="https://creativecommons.org/licenses/by/4.0/">
                        CC BY 4.0
                      </a>
                      ).
                    </small>
                  )}
                </>
              )}
              {save.isPending && <LoadingState>Salvando destino…</LoadingState>}
            </>
          )}
          {save.isError && (
            <ErrorState>
              Não foi possível salvar o destino. Tente novamente.
            </ErrorState>
          )}
          <div className="destination-picker__actions">
            <button
              className="destination-picker__link"
              type="button"
              onClick={() => {
                save.reset();
                setManual(!manual);
              }}
            >
              {manual ? 'Voltar à busca' : 'Cadastrar destino manualmente'}
            </button>
            <button
              className="destination-picker__link"
              type="button"
              onClick={cancelChange}
            >
              {value ? 'Manter destino atual' : 'Decidir depois'}
            </button>
          </div>
        </>
      )}
      {!value && !showingPicker && (
        <button
          className="form-button button-secondary"
          type="button"
          onClick={() => setChanging(true)}
        >
          Escolher destino
        </button>
      )}
    </fieldset>
  );
}
