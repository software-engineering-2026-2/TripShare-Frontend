import {
  ApiError,
  ApiTransportError,
  getApiMessage,
} from '../../../resources/client/http';
import type {
  CartWarningCode,
  TripCartItem,
  TripCartItemConflict,
} from '../../../resources/api/trip-discovery/contract';

export const CART_WARNING_LABELS: Record<CartWarningCode, string> = {
  DUPLICATE_PLACE: 'Este lugar já está no carrinho ou no roteiro.',
  OUTSIDE_DAY_WINDOW: 'A atividade fica fora do horário definido para o dia.',
  OVERLAP: 'A atividade se sobrepõe a outra atividade do dia.',
};

export function getCartConflict(error: unknown) {
  if (!(error instanceof ApiError) || error.status !== 409) return undefined;
  const body = error.body as Partial<TripCartItemConflict> | null;
  if (
    typeof body?.confirmation !== 'string' ||
    !body.confirmation ||
    !Array.isArray(body.warnings) ||
    body.warnings.length === 0
  )
    return undefined;
  return body as TripCartItemConflict;
}

export function cartErrorMessage(error: unknown, fallback: string) {
  switch (getApiMessage(error)) {
    case 'Select an itinerary to explore':
      return 'Selecione uma parada para consultar as atrações do destino.';
    case 'No searchable destination for this trip':
      return 'Adicione um destino à viagem ou a uma parada para explorar atrações.';
    case 'Day not found in this trip':
      return 'O dia selecionado não está mais disponível nesta viagem.';
    case 'Cart item not found':
      return 'Este item não está mais disponível no carrinho.';
    case 'Place not found':
      return 'Este lugar não está mais disponível.';
  }

  return error instanceof ApiTransportError ? error.message : fallback;
}

export function constraintLabel(item: TripCartItem) {
  switch (item.timeConstraint) {
    case 'FIXED_START':
      return `Início fixo às ${item.constraintStart ?? ''}`;
    case 'WINDOW':
      return `Janela de ${item.constraintStart ?? ''} a ${item.constraintEnd ?? ''}`;
    case 'FREE':
      return 'Horário livre';
  }
}
