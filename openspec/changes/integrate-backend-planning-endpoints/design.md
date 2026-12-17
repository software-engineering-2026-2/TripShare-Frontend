# Design

## Context

A UI usa React Router, TanStack Query, autenticação Firebase e o sistema visual TripShare Coral. A lista de viagens depende do cache da sessão e o detalhe usa atividades simuladas no modo de demonstração.

## Goals / Non-Goals

**Goals:** ligar as 19 operações aos fluxos de viagens, destinos e planejamento; manter a interface acessível, com estados de carregamento, vazio, erro e envio.

**Non-Goals:** atualizar o espelho OpenAPI do frontend, introduzir dependências ou implementar geração inteligente.

## Decisions

1. Usar modelos tipados conforme o OpenAPI canônico do backend e centralizar o transporte em `requestAuthenticated`, incluindo `PUT`.
2. Usar consultas com chaves por usuário, viagem e parâmetros, sinal de cancelamento e invalidação após mutações. Alterações que afetem carrinho e dias devem atualizar ambos.
3. Manter o modo de demonstração existente. No modo real, montar Explorar, carrinho, paradas e dias no detalhe da viagem, reutilizando componentes e estilos existentes.
4. Enviar a revisão do roteiro ao salvar ou limpar e preservar o contexto de edição quando a API rejeitar por conflito.

## Risks / Trade-offs

Destinos externos podem estar indisponíveis; a interface oferece cadastro manual. Dados concorrentes podem mudar a revisão do roteiro; a UI deve orientar a recarga em vez de sobrescrever.
