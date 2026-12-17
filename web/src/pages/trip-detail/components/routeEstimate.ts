import type { ScheduledActivity } from '../../../resources/api/days/contract';
import { hasMapLocation } from './dayMapProjection';

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export type TravelMode = 'walk' | 'drive';

export interface LegEstimate {
  /** Distância estimada pelas ruas, em km. */
  distanceKm: number;
  minutes: number;
  mode: TravelMode;
}

const EARTH_RADIUS_KM = 6371;
/**
 * Fator de circuidade: em cidades, o caminho pelas ruas costuma ser de 20% a
 * 40% maior que a linha reta entre dois pontos.
 */
export const ROAD_FACTOR = 1.35;
/** Até esta distância pelas ruas (cerca de 15 min), o trecho é feito a pé. */
const WALK_LIMIT_KM = 1.2;
const WALK_SPEED_KMH = 4.8;
/** Tempo fixo de um trecho motorizado: esperar o transporte, estacionar etc. */
const DRIVE_OVERHEAD_MIN = 6;

/** Velocidade média urbana: trechos curtos têm mais semáforos e trânsito. */
function driveSpeed(distanceKm: number) {
  if (distanceKm < 5) return 20;
  if (distanceKm < 20) return 28;
  return 45;
}

/** Distância em linha reta sobre a superfície da Terra (fórmula de haversine). */
export function haversineKm(from: Coordinates, to: Coordinates) {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRadians(to.latitude - from.latitude);
  const dLng = toRadians(to.longitude - from.longitude);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(from.latitude)) *
      Math.cos(toRadians(to.latitude)) *
      Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function estimateLeg(from: Coordinates, to: Coordinates): LegEstimate {
  const distanceKm = haversineKm(from, to) * ROAD_FACTOR;
  if (distanceKm <= WALK_LIMIT_KM) {
    return {
      distanceKm,
      minutes: Math.max(1, Math.ceil((distanceKm / WALK_SPEED_KMH) * 60)),
      mode: 'walk',
    };
  }
  return {
    distanceKm,
    minutes: Math.ceil(
      (distanceKm / driveSpeed(distanceKm)) * 60 + DRIVE_OVERHEAD_MIN,
    ),
    mode: 'drive',
  };
}

/**
 * Trecho que chega a cada atividade, vindo da anterior. Fica `null` na
 * primeira atividade e quando falta a localização de uma das pontas.
 */
export function buildRouteLegs(activities: ScheduledActivity[]) {
  return activities.map((activity, index) => {
    const previous = activities[index - 1];
    return previous && hasMapLocation(previous) && hasMapLocation(activity)
      ? estimateLeg(previous, activity)
      : null;
  });
}

export function sumLegs(legs: (LegEstimate | null)[]) {
  return legs.reduce(
    (total, leg) =>
      leg
        ? {
            distanceKm: total.distanceKm + leg.distanceKm,
            minutes: total.minutes + leg.minutes,
          }
        : total,
    { distanceKm: 0, minutes: 0 },
  );
}

export function formatDistance(distanceKm: number) {
  if (distanceKm < 1) return `${Math.round(distanceKm * 1000)} m`;
  return `${distanceKm.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km`;
}

export const travelModeLabel: Record<TravelMode, string> = {
  walk: 'a pé',
  drive: 'de carro',
};
