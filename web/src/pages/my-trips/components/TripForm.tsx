import { tripQueryKeys } from '../../../resources/api/trips/tripQueryKeys';
import { useIsMutating, useMutation } from '@tanstack/react-query';
import ActionButton from '../../../components/action-button/ActionButton';
import DestinationPicker from '../../../components/destination-picker/DestinationPicker';
import { ErrorState } from '../../../components/request-state/RequestState';
import { useId, useState, type ReactNode } from 'react';
import { USE_MOCKS } from '../../../commons/config/env';
import type { Destination } from '../../../resources/api/destinations/contract';
import { destinationSaveKey } from '../../../resources/api/destinations/queries';
import { getApiMessage } from '../../../resources/client/http';
import type {
  CreateTripInput,
  Trip,
  UpdateTripInput,
} from '../../../resources/api/trips/contract';
import {
  getPeriodConflicts,
  isInvalidPeriodError,
  type ItineraryConflict,
} from '../../../resources/api/trips/periodConflicts';
import { getTripAccessErrorMessage } from '../../../resources/api/trips/tripAccessError';
import {
  END_BEFORE_START_MESSAGE,
  formatDayCount,
  getTripDays,
  validateEndDate,
  validateName,
  validateOrigin,
  validateStartDate,
} from '../../../resources/api/trips/tripValidation';
import PeriodConflictList from './PeriodConflictList';

type TripField = 'name' | 'origin' | 'startDate' | 'endDate';

type TripValues = Record<TripField, string>;
type TripErrors = Partial<Record<TripField, string>>;

type TripFormProps = {
  /** Conteúdo entre os campos e o botão de salvar. */
  children?: ReactNode;
} & (
  | { trip?: undefined; onSubmit: (input: CreateTripInput) => Promise<void> }
  | { trip: Trip; onSubmit: (input: UpdateTripInput) => Promise<void> }
);

function getInitialValues(trip?: Trip): TripValues {
  return {
    name: trip?.name ?? '',
    origin: trip?.origin ?? '',
    startDate: trip?.startDate ?? '',
    endDate: trip?.endDate ?? '',
  };
}

function validate(values: TripValues): TripErrors {
  return {
    name: validateName(values.name),
    origin: validateOrigin(values.origin),
    startDate: validateStartDate(values.startDate),
    endDate: validateEndDate(values.endDate, values.startDate),
  };
}

function hasErrors(errors: TripErrors): boolean {
  return Object.values(errors).some(Boolean);
}

// PATCH envia só o que mudou; origem apagada vai como "" para remover a atual.
function getChanges(values: TripValues, previous: Trip): UpdateTripInput {
  const name = values.name.trim();
  const origin = values.origin.trim();
  return {
    ...(name !== previous.name && { name }),
    ...(origin !== (previous.origin ?? '') && { origin }),
    ...(values.startDate !== previous.startDate && {
      startDate: values.startDate,
    }),
    ...(values.endDate !== previous.endDate && { endDate: values.endDate }),
  };
}

export default function TripForm(props: TripFormProps) {
  const { children, trip } = props;
  const formId = useId();
  const isEditing = Boolean(trip);
  const [values, setValues] = useState(() => getInitialValues(trip));
  const [destination, setDestination] = useState<Destination | null>(
    trip?.destination ?? null,
  );
  const [errors, setErrors] = useState<TripErrors>({});
  const [submitError, setSubmitError] = useState('');
  const [periodConflicts, setPeriodConflicts] = useState<ItineraryConflict[]>(
    [],
  );
  const submit = useMutation({
    mutationKey: tripQueryKeys.save,
    mutationFn: saveTrip,
  });
  const loading = submit.isPending;
  const savingDestination =
    useIsMutating({ mutationKey: destinationSaveKey }) > 0;
  // 403/404 no PATCH: a viagem não é do usuário ou foi excluída, então salvar de novo não adianta.
  const [isAccessDenied, setIsAccessDenied] = useState(false);

  const days = getTripDays(values.startDate, values.endDate);
  const submitLabel = isEditing ? 'Salvar alterações' : 'Criar viagem';
  const loadingLabel = isEditing ? 'Salvando...' : 'Criando...';

  function handleChange(field: TripField, value: string) {
    const nextValues = { ...values, [field]: value };
    setValues(nextValues);

    // Os conflitos se referem ao período enviado; mudar as datas os invalida.
    if (field === 'startDate' || field === 'endDate') {
      setPeriodConflicts([]);
    }

    // Só revalida campos que já estão mostrando erro.
    const nextErrors = validate(nextValues);
    setErrors((currentErrors) => {
      const updatedErrors = { ...currentErrors };

      (Object.keys(currentErrors) as TripField[]).forEach((key) => {
        if (currentErrors[key]) {
          updatedErrors[key] = nextErrors[key];
        }
      });

      return updatedErrors;
    });
  }

  function handleBlur(field: TripField) {
    setErrors((currentErrors) => ({
      ...currentErrors,
      [field]: validate(values)[field],
    }));
  }

  function handleSubmit() {
    if (loading || savingDestination) return;
    const nextErrors = validate(values);
    setErrors(nextErrors);
    setSubmitError('');

    if (hasErrors(nextErrors)) {
      return;
    }

    submit.mutate();
  }

  async function saveTrip() {
    try {
      if (props.trip) {
        await props.onSubmit({
          ...getChanges(values, props.trip),
          ...(destination &&
            destination.id !== props.trip.destination?.id && {
              destinationId: destination.id,
            }),
        });
      } else {
        const origin = values.origin.trim();
        await props.onSubmit({
          name: values.name.trim(),
          ...(origin && { origin }),
          ...(destination && { destinationId: destination.id }),
          startDate: values.startDate,
          endDate: values.endDate,
        });
      }
    } catch (error) {
      if (getApiMessage(error) === 'Destination not found') {
        setSubmitError(
          'O destino selecionado não está mais disponível. Escolha outro destino.',
        );
        return;
      }

      const conflicts = getPeriodConflicts(error);

      if (conflicts) {
        setPeriodConflicts(conflicts);
        return;
      }

      const accessErrorMessage =
        isEditing && getTripAccessErrorMessage(error, 'alterar');

      if (accessErrorMessage) {
        setIsAccessDenied(true);
        setSubmitError(accessErrorMessage);
        return;
      }

      if (isInvalidPeriodError(error)) {
        setErrors((currentErrors) => ({
          ...currentErrors,
          endDate: END_BEFORE_START_MESSAGE,
        }));
        return;
      }

      setSubmitError(
        isEditing
          ? 'Não foi possível salvar as alterações. Tente novamente.'
          : 'Não foi possível criar a viagem. Tente novamente.',
      );
    }
  }

  return (
    <>
      <form
        id={formId}
        className="new-trip-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          handleSubmit();
        }}
      >
        {!USE_MOCKS && (
          <DestinationPicker
            value={destination}
            onChange={setDestination}
            disabled={loading}
            allowClear={!trip?.destination}
            defaultOpen={!isEditing}
            hint="Com o destino definido, você já explora atrações e gera o roteiro."
          />
        )}

        <div className="new-trip-field">
          <label className="new-trip-field__label" htmlFor="trip-name">
            Nome
          </label>
          <input
            className="form-control new-trip-field__input"
            id="trip-name"
            name="name"
            type="text"
            autoComplete="off"
            placeholder="Dê um nome à viagem, ex.: Férias no Rio 2027…"
            required
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? 'trip-name-error' : undefined}
            value={values.name}
            onChange={(event) => handleChange('name', event.target.value)}
            onBlur={() => handleBlur('name')}
          />
          {errors.name && (
            <p
              className="new-trip-field__error"
              id="trip-name-error"
              role="alert"
            >
              {errors.name}
            </p>
          )}
        </div>

        <div className="new-trip-form__dates">
          <div className="new-trip-field">
            <label className="new-trip-field__label" htmlFor="trip-start-date">
              Data de início
            </label>
            <input
              className="form-control new-trip-field__input"
              id="trip-start-date"
              name="startDate"
              type="date"
              required
              aria-invalid={Boolean(errors.startDate)}
              aria-describedby={
                errors.startDate ? 'trip-start-date-error' : undefined
              }
              value={values.startDate}
              onChange={(event) =>
                handleChange('startDate', event.target.value)
              }
              onBlur={() => handleBlur('startDate')}
            />
            {errors.startDate && (
              <p
                className="new-trip-field__error"
                id="trip-start-date-error"
                role="alert"
              >
                {errors.startDate}
              </p>
            )}
          </div>

          <div className="new-trip-field">
            <label className="new-trip-field__label" htmlFor="trip-end-date">
              Data de término
            </label>
            <input
              className="form-control new-trip-field__input"
              id="trip-end-date"
              name="endDate"
              type="date"
              required
              min={values.startDate || undefined}
              aria-invalid={Boolean(errors.endDate)}
              aria-describedby={
                errors.endDate ? 'trip-end-date-error' : undefined
              }
              value={values.endDate}
              onChange={(event) => handleChange('endDate', event.target.value)}
              onBlur={() => handleBlur('endDate')}
            />
            {errors.endDate && (
              <p
                className="new-trip-field__error"
                id="trip-end-date-error"
                role="alert"
              >
                {errors.endDate}
              </p>
            )}
          </div>
        </div>

        <p className="new-trip-form__duration" aria-live="polite">
          {days > 0
            ? `Duração: ${formatDayCount(days)}`
            : 'Escolha as datas para ver a duração.'}
        </p>

        <div className="new-trip-field">
          <label className="new-trip-field__label" htmlFor="trip-origin">
            Origem
          </label>
          <input
            className="form-control new-trip-field__input"
            id="trip-origin"
            name="origin"
            type="text"
            autoComplete="address-level2"
            placeholder="Cidade de onde você sai, ex.: Campina Grande…"
            aria-invalid={Boolean(errors.origin)}
            aria-describedby={errors.origin ? 'trip-origin-error' : undefined}
            value={values.origin}
            onChange={(event) => handleChange('origin', event.target.value)}
            onBlur={() => handleBlur('origin')}
          />
          {errors.origin && (
            <p
              className="new-trip-field__error"
              id="trip-origin-error"
              role="alert"
            >
              {errors.origin}
            </p>
          )}
        </div>
      </form>

      {children}

      <div className="modal__actions">
        {periodConflicts.length > 0 && (
          <PeriodConflictList conflicts={periodConflicts} />
        )}
        {submitError && <ErrorState>{submitError}</ErrorState>}
        <ActionButton
          className="form-button button-primary"
          type="submit"
          form={formId}
          pending={loading}
          pendingLabel={loadingLabel}
          disabled={isAccessDenied || savingDestination}
        >
          {submitLabel}
        </ActionButton>
      </div>
    </>
  );
}
