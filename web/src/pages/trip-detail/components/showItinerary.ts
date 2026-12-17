export const ITINERARY_TITLE_ID = 'trip-days-title';

export function prefersReducedMotion() {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Leva o usuário ao roteiro depois de uma geração. Aguarda o diálogo devolver
 * o foco ao botão de origem para então mover o foco para o título do roteiro.
 */
export function showItinerary() {
  window.setTimeout(() => {
    const title = document.getElementById(ITINERARY_TITLE_ID);
    title?.focus({ preventScroll: true });
    title?.scrollIntoView?.({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'start',
    });
  }, 0);
}

const weekdayDate = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'short',
  day: '2-digit',
  month: '2-digit',
  timeZone: 'UTC',
});
const longDate = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

function toDate(date: string) {
  return new Date(`${date}T00:00:00Z`);
}

/** "seg., 14/01" */
export function formatShortDay(date: string) {
  return weekdayDate.format(toDate(date));
}

/** "Segunda-feira, 14 de janeiro" */
export function formatLongDay(date: string) {
  const text = longDate.format(toDate(date));
  return text.charAt(0).toLocaleUpperCase('pt-BR') + text.slice(1);
}
