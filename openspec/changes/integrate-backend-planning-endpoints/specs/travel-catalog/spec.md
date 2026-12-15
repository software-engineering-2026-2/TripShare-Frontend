# Catálogo de viagens

## Purpose

Permitir consultar viagens persistidas e selecionar destinos pela interface.

## ADDED Requirements

### Requirement: Consulta das viagens da conta
O frontend MUST usar GET /trips com paginação e GET /trips/{id} para uma viagem específica.

#### Scenario: Acesso após recarregar
- **WHEN** a pessoa entra na lista ou abre o endereço de uma viagem própria
- **THEN** a interface consulta os dados persistidos e apresenta carregamento, resultado ou erro.

### Requirement: Busca e gravação de destinos
O formulário MUST buscar cidades com GET /destinations e salvar uma seleção externa ou um destino manual com POST /destinations, usando o identificador devolvido na viagem.

#### Scenario: Cidade ausente do catálogo
- **WHEN** a pessoa informa um destino manual válido
- **THEN** o destino é salvo e fica disponível para criar ou editar a viagem.
