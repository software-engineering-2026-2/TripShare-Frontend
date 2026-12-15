import { ApiError, getApiMessage } from '../../client/http';

// 403 (outro proprietário) ou 404 (viagem excluída): repetir a operação não adianta.
export function isTripAccessError(error: unknown): boolean {
  if (getApiMessage(error) === 'Destination not found') return false;
  return (
    error instanceof ApiError && (error.status === 403 || error.status === 404)
  );
}

export function getTripAccessErrorMessage(
  error: unknown,
  action: 'alterar' | 'excluir',
): string | null {
  if (!isTripAccessError(error)) return null;
  return (error as ApiError).status === 403
    ? `Você não tem permissão para ${action} esta viagem.`
    : 'Esta viagem não existe mais.';
}
