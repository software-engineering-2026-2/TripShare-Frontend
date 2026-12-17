import type {
  SaveTripDaysInput,
  ScheduledActivity,
  TripActivityEdit,
  TripDay,
  TripDayResponse,
} from '../../../resources/api/days/contract';
import type { TripCartItem } from '../../../resources/api/trip-discovery/contract';
import { formatTime } from '../../../resources/api/trips/itinerary';
import { estimateLeg } from './routeEstimate';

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

/** "09:00:00" vira "09:00"; segundos diferentes de zero são mantidos. */
export function shortTime(value: string) {
  return value.replace(/^(\d{2}:\d{2}):00(?:\.0+)?$/, '$1');
}

const DAY_MINUTES = 24 * 60;
const DEFAULT_VISIT_MINUTES = 60;

/**
 * Próximo horário livre do dia: depois da última visita, mais o deslocamento
 * até o novo lugar quando os dois têm localização. Arredonda para 5 minutos.
 */
export function nextFreeStart(
  drafts: ActivityDraft[],
  dayId: string,
  departureTime: string,
  place?: Pick<TripCartItem, 'latitude' | 'longitude'>,
) {
  let last: { draft: ActivityDraft; end: number } | undefined;
  for (const draft of drafts) {
    const end = timeValue(draft.startsAt) + Number(draft.durationMinutes);
    if (draft.dayId === dayId && end > (last?.end ?? -1)) last = { draft, end };
  }
  if (!last) return shortTime(departureTime);
  const travel =
    last.draft.latitude &&
    last.draft.longitude &&
    place?.latitude != null &&
    place.longitude != null
      ? estimateLeg(
          {
            latitude: Number(last.draft.latitude),
            longitude: Number(last.draft.longitude),
          },
          { latitude: place.latitude, longitude: place.longitude },
        ).minutes
      : 0;
  const next = Math.ceil((last.end + travel) / 5) * 5;
  return next < DAY_MINUTES ? formatTime(next) : shortTime(departureTime);
}

export function newVisit(dayId: string, startsAt: string): ActivityDraft {
  return {
    key: crypto.randomUUID(),
    dayId,
    name: '',
    description: '',
    startsAt,
    durationMinutes: String(DEFAULT_VISIT_MINUTES),
    latitude: '',
    longitude: '',
    timeConstraint: 'FREE',
  };
}

/** Leva um item do carrinho para o dia, respeitando a restrição de horário. */
export function fromCartItem(
  item: TripCartItem,
  dayId: string,
  freeStart: string,
): ActivityDraft {
  const { constraintStart, constraintEnd } = item;
  const start = timeValue(freeStart);
  const fitsWindow =
    item.timeConstraint === 'WINDOW' &&
    start >= timeValue(constraintStart ?? '') &&
    start + item.durationMinutes <= timeValue(constraintEnd ?? '');
  return {
    key: item.id,
    dayId,
    cartItemId: item.id,
    placeId: item.placeId,
    assignedDayId: item.dayId,
    name: item.name,
    description: item.description ?? '',
    startsAt:
      item.timeConstraint === 'FREE' || fitsWindow
        ? freeStart
        : shortTime(constraintStart ?? freeStart),
    durationMinutes: String(item.durationMinutes),
    latitude: String(item.latitude ?? ''),
    longitude: String(item.longitude ?? ''),
    timeConstraint: item.timeConstraint,
    constraintStart,
    constraintEnd,
  };
}

/** Resumo do que será salvo, para saber se há alterações não salvas. */
export function draftSnapshot(
  window: Pick<TripDay, 'departureTime' | 'returnTime'>,
  drafts: ActivityDraft[],
  returnIds: string[],
) {
  const filled = drafts.filter(
    ({ activity, cartItemId, name, description }) =>
      activity || cartItemId || name.trim() || description.trim(),
  );
  return JSON.stringify([
    window.departureTime,
    window.returnTime,
    returnIds,
    filled.map((draft) => ({ ...draft, activity: undefined })),
  ]);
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
    startsAt: shortTime(activity.startsAt),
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
    return 'Informe um nome de até 160 caracteres para cada visita.';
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

/** Mantém o dia como está e troca só a observação de uma visita. */
export function buildNoteSave(
  { revision, day }: TripDayResponse,
  activityId: string,
  note: string,
): SaveTripDaysInput {
  return {
    revision,
    days: [
      {
        dayId: day.id,
        departureTime: day.departureTime,
        returnTime: day.returnTime,
        activities: day.activities.map((activity, position) => ({
          ...preservedActivity(activity, position),
          ...(activity.id === activityId && { description: note }),
        })),
      },
    ],
  };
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
