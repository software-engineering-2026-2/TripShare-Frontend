import { useEffect } from 'react';

const APP_NAME = 'TripShare';

/** Identifica a tela na aba do navegador e no histórico. */
export function useDocumentTitle(title?: string) {
  useEffect(() => {
    if (!title) return;
    document.title = `${title} · ${APP_NAME}`;
    return () => {
      document.title = APP_NAME;
    };
  }, [title]);
}
