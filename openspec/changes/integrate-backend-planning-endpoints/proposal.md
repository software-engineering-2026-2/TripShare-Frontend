# Proposta

## Why

O backend já implementa 19 operações de consulta e planejamento sem chamadas no frontend. Integrá-las permite consultar viagens persistidas e planejar a viagem pela interface atual.

## What Changes

- Consultar viagens, buscar cidades e salvar destinos.
- Explorar atrações e gerenciar o carrinho, inclusive horários.
- Gerenciar paradas e o roteiro de cada dia.

## Capabilities

### New Capabilities

- `travel-catalog` — consulta de viagens e cadastro de destinos.
- `travel-discovery` — exploração de atrações e carrinho de planejamento.
- `travel-schedule` — paradas e organização diária da viagem.

### Modified Capabilities

Nenhuma especificação OpenSpec existente.

## Impact

Frontend TripShare. O OpenAPI do backend fornece o contrato; o espelho do frontend permanece como está. A mudança não inclui geração inteligente.
