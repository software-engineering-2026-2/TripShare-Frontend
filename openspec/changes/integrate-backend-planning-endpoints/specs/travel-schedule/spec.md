# Paradas e roteiro diário

## Purpose

Permitir gerenciar paradas da viagem e consultar e editar os roteiros por dia.

## ADDED Requirements

### Requirement: Gerenciamento de paradas
A interface MUST listar e criar paradas em /trips/{id}/itineraries e consultar, editar ou excluir uma parada em /trips/{id}/itineraries/{itineraryId}.

#### Scenario: Excluir uma parada
- **WHEN** a pessoa visualiza uma parada e confirma sua exclusão
- **THEN** o frontend envia a exclusão confirmada e atualiza a lista.

### Requirement: Planejamento por data
A interface MUST listar dias em GET /trips/{id}/days, consultar um dia por ID, salvar alterações em PUT /trips/{id}/days e limpar atividades pelo DELETE do dia, com confirmação e revisão exigidas pelo backend.

#### Scenario: Alteração concorrente no roteiro
- **WHEN** a API rejeita o salvamento ou a limpeza devido a uma revisão desatualizada
- **THEN** a interface explica o conflito e permite recarregar os dados antes de tentar outra vez.
