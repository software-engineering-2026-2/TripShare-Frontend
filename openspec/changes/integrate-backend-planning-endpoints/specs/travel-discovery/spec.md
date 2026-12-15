# Exploração e carrinho

## Purpose

Permitir pesquisar atrações e organizar os itens ainda não alocados da viagem.

## ADDED Requirements

### Requirement: Explorar atrações
A interface MUST consultar GET /trips/{id}/explore e indicar atrações já adicionadas.

#### Scenario: Busca por atrações
- **WHEN** a pessoa pesquisa atrações no destino da viagem
- **THEN** a interface mostra resultados, estado vazio ou erro e permite incluir uma atração disponível.

### Requirement: Operações do carrinho
A interface MUST listar e adicionar via GET e POST /trips/{id}/cart-items, editar dia ou duração via PATCH, remover via DELETE e definir restrição de horário via PUT /trips/{id}/cart-items/{itemId}/time-constraint.

#### Scenario: Alteração de um item
- **WHEN** a pessoa salva duração, dia ou horário de um item ou confirma sua remoção
- **THEN** o frontend envia a operação correspondente e atualiza os dados afetados após sucesso.
