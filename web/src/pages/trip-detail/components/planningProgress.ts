import type { TripDaySummary } from '../../../resources/api/days/contract';
import type { TripCart } from '../../../resources/api/trip-discovery/contract';

export type PlanningStage = 'explore' | 'generate' | 'review';

export interface PlanningProgress {
  stage: PlanningStage;
  cartCount: number;
  scheduledCount: number;
}

/** Descobre em que etapa do planejamento a viagem está. */
export function getPlanningProgress(
  cart: TripCart,
  days: TripDaySummary[],
): PlanningProgress {
  const cartCount = cart.unallocatedCount;
  const scheduledCount = days.reduce(
    (total, { activityCount }) => total + activityCount,
    0,
  );
  const stage =
    cartCount > 0 ? 'generate' : scheduledCount > 0 ? 'review' : 'explore';

  return { stage, cartCount, scheduledCount };
}
