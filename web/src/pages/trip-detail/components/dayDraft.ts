import type {
  SaveTripDaysInput,
  ScheduledActivity,
  TripActivityEdit,
  TripDay,
  TripDayResponse,
} from '../../../resources/api/days/contract';

const LOCAL_TIME =
  '([01][0-9]|2[0-3]):([0-5][0-9])(?::([0-5][0-9])(?:[.]([0-9]{1,6}))?)?';
const localTimePattern = new RegExp(`^${LOCAL_TIME}$`);
export const localTimeInputProps = {
  pattern: LOCAL_TIME,
  required: true,
  placeholder: 'HH:MM',
  title: 'Horário local no formato HH:MM, com segundos opcionais',
};

export class DayRevisionError extends Error {
  constructor() {
    super(
      'O roteiro foi atualizado. Recarregue o dia antes de editar novamente.',
    );
  }
}

export interface ActivityDraft {
  key: string;
  dayId: string;
  activity?: ScheduledActivity;
  cartItemId?: string;
  /** Lugar do catálogo/API: a localização vem da fonte e não é editável. */
  placeId?: string | null;
  assignedDayId?: string | null;
  name: string;
  description: string;
  startsAt: string;
  durationMinutes: string;
  latitude: string;
  longitude: string;
  timeConstraint: ScheduledActivity['timeConstraint'];
  constraintStart?: string | null;
  constraintEnd?: string | null;
}

/** Só atividades criadas pelo usuário têm coordenadas editáveis. */
export function isCatalogPlace(draft: Pick<ActivityDraft, 'placeId'>) {
  return Boolean(draft.placeId);
}

export function timeValue(value: string) {
  const match = localTimePattern.exec(value);
  if (!match) return NaN;
  const [, hours, minutes, seconds = '0', fraction = ''] = match;
  return (
    Number(hours) * 60 +
    Number(minutes) +
    (Number(seconds) + Number(`0.${fraction}`)) / 60
  );
}

export function fromActivity(
  activity: ScheduledActivity,
  dayId: string,
): ActivityDraft {
  return {
    key: activity.id,
    dayId,
    activity,
    placeId: activity.placeId,
    name: activity.name,
    description: activity.description ?? '',
    startsAt: activity.startsAt,
    durationMinutes: String(activity.durationMinutes),
    latitude: String(activity.latitude ?? ''),
    longitude: String(activity.longitude ?? ''),
    timeConstraint: activity.timeConstraint,
    constraintStart: activity.constraintStart,
    constraintEnd: activity.constraintEnd,
  };
}

function toEdit(draft: ActivityDraft, position: number): TripActivityEdit {
  const original = draft.activity;
  const name = draft.name.trim();
  const durationMinutes = Number(draft.durationMinutes);
  const coordinateChanged =
    !isCatalogPlace(draft) &&
    (draft.latitude !== String(original?.latitude ?? '') ||
      draft.longitude !== String(original?.longitude ?? ''));
  return {
    ...(original && { activityId: original.id }),
    ...(draft.cartItemId && { cartItemId: draft.cartItemId }),
    ...(name !== original?.name && { name }),
    ...(draft.description !== (original?.description ?? '') && {
      description: draft.description,
    }),
    ...(coordinateChanged &&
      draft.latitude !== '' && {
        latitude: Number(draft.latitude),
        longitude: Number(draft.longitude),
      }),
    ...(durationMinutes !== original?.durationMinutes && { durationMinutes }),
    startsAt: draft.startsAt,
    position,
  };
}

export function validateActivity(draft: ActivityDraft) {
  const name = draft.name.trim();
  if (!name || name.length > 160)
    return 'Informe um nome de até 160 caracteres para cada atividade.';
  const start = timeValue(draft.startsAt);
  if (!Number.isFinite(start)) return `Informe um horário válido para ${name}.`;
  const duration = Number(draft.durationMinutes);
  if (!Number.isInteger(duration) || duration < 1 || duration > 1440) {
    return `Informe uma duração de 1 a 1440 minutos para ${name}.`;
  }
  if (!isCatalogPlace(draft)) {
    if ((draft.latitude === '') !== (draft.longitude === ''))
      return `Informe latitude e longitude para localizar ${name}.`;
    if (draft.activity?.latitude != null && draft.latitude === '')
      return `Informe as novas coordenadas para ${name}.`;
  }
  if (
    draft.timeConstraint === 'FIXED_START' &&
    start !== timeValue(draft.constraintStart ?? '')
  ) {
    return `O início de ${name} precisa ser às ${draft.constraintStart}.`;
  }
  if (
    draft.timeConstraint === 'WINDOW' &&
    (start < timeValue(draft.constraintStart ?? '') ||
      start + duration > timeValue(draft.constraintEnd ?? ''))
  ) {
    return `Agende ${name} dentro do intervalo ${draft.constraintStart} – ${draft.constraintEnd}.`;
  }
  return '';
}

function preservedActivity(
  activity: ScheduledActivity,
  position: number,
): TripActivityEdit {
  return { activityId: activity.id, startsAt: activity.startsAt, position };
}

export function buildDaySave(
  source: TripDayResponse,
  window: Pick<TripDay, 'departureTime' | 'returnTime'>,
  drafts: ActivityDraft[],
  returnToCartActivityIds: string[],
  destinations: TripDayResponse[],
): SaveTripDaysInput {
  if (destinations.some(({ revision }) => revision !== source.revision))
    throw new DayRevisionError();
  const changes = [
    {
      day: { ...source.day, ...window },
      activities: drafts
        .filter(({ dayId }) => dayId === source.day.id)
        .map(toEdit),
    },
    ...destinations.map(({ day }) => {
      const existing = [...day.activities].sort(
        (a, b) => a.position - b.position,
      );
      const moved = drafts.filter(({ dayId }) => dayId === day.id);
      return {
        day,
        activities: [
          ...existing.map(preservedActivity),
          ...moved.map((draft, index) =>
            toEdit(draft, existing.length + index),
          ),
        ],
      };
    }),
  ];
  return {
    revision: source.revision,
    days: changes.map(({ day, activities }) => ({
      dayId: day.id,
      departureTime: day.departureTime,
      returnTime: day.returnTime,
      activities,
    })),
    ...(returnToCartActivityIds.length > 0 && { returnToCartActivityIds }),
  };
}
