# Arquitetura do TripShare — Frontend

Este documento descreve a arquitetura do TripShare. A seção 1 (visão geral) é igual nos repositórios `TripShare-Frontend` e `TripShare-Backend`. A seção 2 detalha a arquitetura do frontend.

<!-- INÍCIO: visão geral compartilhada. Este bloco é idêntico em TripShare-Frontend/docs/arquitetura/README.md e TripShare-Backend/docs/arquitetura/README.md. Ao alterar um, copie o bloco para o outro. -->

## 1. Visão geral

O TripShare é uma plataforma para planejar viagens por período: o viajante cria uma viagem, escolhe destinos, descobre atrações, guarda o que quer visitar num carrinho e monta o roteiro de cada dia, de forma manual ou automática. O escopo vigente é o do Plano B, com os requisitos `RF-01`–`RF-05` e `RF-08`–`RF-17`.

O sistema tem três camadas, mantidas em dois repositórios:

| Camada | Repositório | Tecnologias principais | Responsabilidade |
| --- | --- | --- | --- |
| Frontend | `TripShare-Frontend` | React 19, TypeScript, Vite, React Router, TanStack Query, SDK do Firebase | Interface web, cadastro e login no Firebase, chamadas à API e visualização do roteiro (lista, timeline e mapa). |
| Backend | `TripShare-Backend` | Java 17, Spring Boot 4.1 (Web MVC, Security, Data JPA, Validation), Firebase Admin SDK | API REST em JSON, validação do token, regras de negócio, geração de roteiros e integração com as fontes externas de lugares e destinos. |
| Banco de dados | `TripShare-Backend` | PostgreSQL 16, Flyway | Usuários, viagens, paradas, dias, atividades, carrinho, destinos e locais. O esquema é versionado pelas migrations do Flyway. |

```mermaid
flowchart LR
    user(["Viajante<br/>navegador"])

    subgraph FE["TripShare-Frontend"]
        spa["SPA React + TypeScript"]
        proxy["Nginx ou Vite<br/>proxy /api"]
    end

    subgraph BE["TripShare-Backend · Spring Boot"]
        filter["FirebaseAuthenticationFilter"]
        ctrl["Controllers"]
        svc["Services"]
        repo["Repositories · JPA"]
    end

    db[("PostgreSQL 16")]

    subgraph EXT["Serviços externos"]
        fb["Firebase Authentication"]
        fsq["Foursquare Places"]
        om["Open-Meteo Geocoding"]
        osm["OpenStreetMap tiles"]
    end

    user --> spa
    spa -- "cadastro e login · ID token" --> fb
    spa -- "HTTPS · REST JSON<br/>Authorization: Bearer" --> proxy
    proxy -- "remove /api" --> filter
    filter -- "verifica o token" --> fb
    filter --> ctrl --> svc --> repo -- "SQL" --> db
    svc -- "busca e detalhes de locais" --> fsq
    svc -- "busca de cidades" --> om
    spa -- "imagens do mapa" --> osm
```

*Figura 1 – Visão geral da arquitetura do TripShare.*

### 1.1 Comunicação entre frontend e backend

- O frontend chama a API em `/api`, na mesma origem da página. Em desenvolvimento, o Vite encaminha `/api` para `http://localhost:8080`. No container, o Nginx faz o mesmo. Os dois proxies removem o prefixo `/api`, porque o backend publica as rotas sem prefixo (`/trips`, `/auth/login` etc.). Por isso o backend não precisa de CORS.
- A API é REST, com corpo em JSON. Datas usam `YYYY-MM-DD` e instantes usam ISO 8601. Os erros têm o formato `{ status, message }`. O contrato está em `TripShare-Backend/docs/openapi.yaml`, e o frontend guarda um espelho somente-leitura em `TripShare-Frontend/docs/openapi.yaml`.
- Em ambiente publicado, o tráfego deve usar HTTPS, porque o ID token viaja no cabeçalho `Authorization`.

### 1.2 Autenticação

O cadastro e o login acontecem no frontend, pelo SDK do Firebase Authentication (e-mail e senha ou Google). O Firebase devolve um **ID token** (JWT assinado) e o UID do usuário. O backend não guarda senhas e não cria sessão: ele é **stateless**. Cada requisição envia `Authorization: Bearer <ID token>`, e o `FirebaseAuthenticationFilter` valida esse token com o Firebase Admin SDK antes de a requisição chegar ao controller. O frontend mantém o login com a persistência local do SDK e renova o token com `getIdToken()`. O perfil do TripShare (nome, username, situação da conta e aceite dos termos) fica no PostgreSQL, ligado ao UID do Firebase.

```mermaid
sequenceDiagram
    autonumber
    actor U as Viajante
    participant FE as Frontend
    participant FB as Firebase Auth
    participant BE as Backend
    participant DB as PostgreSQL

    U->>FE: e-mail e senha ou Google
    FE->>FB: signIn / createUser
    FB-->>FE: UID + ID token
    alt primeiro acesso
        FE->>BE: POST /auth/register · Bearer + perfil + versões dos termos
        BE->>FB: verifyIdToken
        BE->>DB: grava auth, users e terms_acceptances
        BE-->>FE: 201 · perfil
    else conta existente
        FE->>BE: POST /auth/login · Bearer + { uuid }
        BE->>FB: verifyIdToken
        BE->>DB: busca o perfil pelo UID
        BE-->>FE: 200 perfil · 404 sem perfil · 403 suspenso
    end
    Note over FE: só agora a sessão fica "authenticated"
    FE->>BE: GET /trips · Bearer (em toda requisição)
    BE->>FB: verifyIdToken
    BE-->>FE: 200 · viagens do usuário
```

*Figura 2 – Sequência de cadastro, login e primeira requisição autenticada.*

### 1.3 Serviços externos

| Serviço | Quem chama | Uso | Observações |
| --- | --- | --- | --- |
| Firebase Authentication | Frontend (SDK web) e backend (Admin SDK) | Contas, login com e-mail/senha e Google, emissão e verificação do ID token. | O TripShare não guarda senhas. O frontend e o backend precisam usar o mesmo projeto Firebase. |
| Foursquare Places | Backend (`ExternalPlaceClient`) | Feed Explorar (RF-09), detalhes de locais externos (RF-08) e inclusão de atrações no carrinho (RF-10). | A chave (Service API Key) fica só no backend, em `.secrets/foursquare.txt`. |
| Open-Meteo Geocoding | Backend (`DestinationClient`) | Busca de cidades e destinos da viagem (RF-04). | Não exige chave. O uso gratuito é restrito a fins não comerciais e exige atribuição (CC BY 4.0), exibida no frontend. O frontend nunca chama o provedor diretamente. |
| OpenStreetMap | Frontend (navegador) | Imagens do mapa do roteiro (RF-17) e mapa embutido nos detalhes do local. | Não exige chave. A atribuição é exibida no mapa. |

Sem a chave do Foursquare, o backend sobe normalmente, mas o Feed Explorar e a inclusão de atrações externas respondem `503`. Sem a credencial do Firebase, o backend não inicia.

### 1.4 Decisões arquiteturais

| Decisão | Motivo |
| --- | --- |
| SPA separada da API, em repositórios distintos | Frontend e backend evoluem e são publicados de forma independente. O contrato OpenAPI é o ponto de acordo entre os dois. |
| Backend em camadas (controller → service → repository) | Separa HTTP, regra de negócio e persistência. Os serviços podem ser testados sem HTTP e sem banco real. |
| API stateless com Bearer token | Sem sessão no servidor, qualquer instância atende qualquer requisição. Como não há cookie, não há risco de CSRF, e o token não fica guardado manualmente em `localStorage`. |
| PostgreSQL relacional | Usuários, viagens, dias, atividades e carrinho têm relacionamentos e restrições bem definidos (chaves estrangeiras, triggers de período), que o banco garante por conta própria. |
| Flyway para o esquema e Hibernate só em `validate` | O esquema muda apenas por migrations versionadas e revisáveis. O Hibernate não altera tabelas. |
| Integrações externas atrás de clientes no backend | Protege as chaves, permite cache e timeout em um só lugar e troca falhas externas por `503` controlado. |
| Concorrência otimista no roteiro (`revision`) e confirmação de avisos (`confirmation`) | Evita que duas abas sobrescrevam o mesmo roteiro e obriga o viajante a aceitar avisos (sobreposição, local repetido, fora da janela do dia). |

### 1.5 Execução e entrega

| Ambiente | Frontend | Backend e banco |
| --- | --- | --- |
| Desenvolvimento | `npm run dev` (Vite em `:5173`, proxy `/api` → `:8080`) | `./mvnw spring-boot:run`, com o Spring iniciando o PostgreSQL pelo Docker Compose |
| Containers | Imagem Node 22 (build) + Nginx (`:3000` → `:80`) | `docker compose --profile app up`: `postgres` → `migrate` (Flyway) → `spring` (`:8080`) |
| CI (GitHub Actions) | `npm ci`, lint, testes, build e build da imagem Docker; CodeQL | Build do JAR, build da imagem e validação das migrations em PostgreSQL real (Testcontainers) |

<!-- FIM: visão geral compartilhada -->

## 2. Arquitetura do frontend

O frontend é uma SPA (Single Page Application) em React 19 com TypeScript, construída pelo Vite. Todo o código fica em `web/src`. A aplicação não tem regra de negócio própria sobre os dados: o que é persistido e validado de verdade vem da API. O frontend cuida da interface, da sessão, do cache das respostas e das visualizações (lista, timeline e mapa).

| Preocupação | Tecnologia |
| --- | --- |
| Interface e componentes | React 19, CSS puro com tokens (identidade TripShare Coral) |
| Linguagem e tipos | TypeScript 6 |
| Build e servidor de desenvolvimento | Vite 8 |
| Navegação | React Router 7 (`createBrowserRouter`) |
| Dados remotos e cache | TanStack Query 5 |
| Identidade | SDK web do Firebase 13 (Authentication) |
| Avisos na tela | `react-hot-toast` |
| Testes | Vitest, Testing Library, jsdom |
| Qualidade | ESLint, Prettier, `tsc --noEmit` |
| Entrega | Docker (Node 22 para o build) e Nginx |

### 2.1 Camadas

O código segue uma divisão em camadas: as telas usam hooks de dados, os hooks usam serviços, e só os serviços falam com o cliente HTTP.

```mermaid
flowchart TB
    subgraph UI["Apresentação"]
        routes["routes/<br/>rotas e proteção por sessão"]
        pages["pages/tela/<br/>telas e componentes locais"]
        shared["components/ · templates/ · hooks/<br/>peças compartilhadas"]
    end

    subgraph STATE["Estado"]
        session["providers/<br/>SessionProvider + QueryClientProvider"]
        queries["resources/api/domínio/queries.ts<br/>hooks TanStack Query"]
    end

    subgraph DATA["Acesso a dados"]
        services["resources/api/domínio/services.ts<br/>contrato, método e conversões"]
        auth["resources/auth/<br/>fluxo de login, cadastro e sessão"]
        client["resources/client/<br/>http.ts · tripshare.ts · firebase.ts"]
    end

    api[["API TripShare<br/>/api → Spring Boot"]]
    fb[["Firebase Authentication"]]

    routes --> pages
    pages --> shared
    pages --> queries
    pages --> session
    queries --> services
    services --> client
    auth --> client
    session --> auth
    client -- "fetch + Bearer" --> api
    client -- "SDK" --> fb
```

*Figura 3 – Camadas do frontend.*

| Pasta (`web/src`) | Responsabilidade |
| --- | --- |
| `main.tsx` | Ponto de entrada: monta `MainProvider` e `RouterProvider`. |
| `routes/` | `paths.ts` (padrões de URL e construtores de links), grupos `auth`, `private` e `main`, `RequireSession` (guarda das rotas privadas) e `AuthEntry` (entrada das telas de login e cadastro). |
| `pages/<tela>/` | Uma pasta por tela, com `index.tsx`, `components/`, `styles.css` e `__tests__/`. Código exclusivo da tela fica aqui. |
| `components/` | Componentes usados por mais de uma tela: `Modal`, `ActionButton`, `RequestState` (`LoadingState`/`ErrorState`), `DestinationPicker`, `UserMenu`, `PlacePhoto`, `Brand`, `JourneyArt`. |
| `templates/` | Estruturas de página: `AppHeader`, `AuthLayout`, `ContentPage`. |
| `providers/` | `MainProvider` (composição), `SessionProvider` (sessão e `QueryClient` por usuário) e `session.ts` (hook `useSession`). |
| `hooks/` | Hooks de interface compartilhados: `useDocumentTitle`, `useLogout`, `useMountedRef`. |
| `commons/` | `config/` (`API_URL`, `USE_MOCKS`), `react-query/queryClient.ts` (política de retentativa) e `styles/global.css` (tokens visuais). |
| `resources/client/` | Transporte HTTP (`http.ts`), chamada autenticada (`tripshare.ts`) e inicialização do Firebase (`firebase.ts`). |
| `resources/api/<domínio>/` | Um módulo por domínio da API: `auth`, `users`, `trips`, `itineraries`, `days`, `destinations`, `places`, `trip-discovery`. Cada um tem `contract.ts` (tipos), `services.ts` (chamadas) e, quando há, `queries.ts` (hooks) e `mock.ts`. |
| `resources/api/paths.ts` | Todos os caminhos da API, num só lugar. |
| `resources/auth/` | `flow.ts` (login, cadastro, compensação, logout e token), `session.ts` (máquina de estados da sessão), `legal.ts` (versões dos termos) e `validation.ts`. |
| `test/` | `setup.ts` e `render.tsx` (renderização com `QueryClient` de teste). |

### 2.2 Rotas e telas

| URL | Tela (`pages/`) | Acesso | RFs |
| --- | --- | --- | --- |
| `/` | redireciona para `/cadastro` | público | — |
| `/cadastro` | `register` | público | RF-01 |
| `/login` | `login` | público | RF-02 |
| `/recuperar-senha` | `unavailable` (ainda não integrado) | público | RF-02 |
| `/minhas-viagens` | `my-trips` | sessão (ou demo) | RF-04, RF-05 |
| `/minhas-viagens/:tripId` | `trip-detail` (`?dia=N&modo=lista\|mapa`) | sessão (ou demo) | RF-05, RF-11 a RF-17 |
| `/minhas-viagens/:tripId/explorar` | `trip-explore` (`tourist-spots` no modo demo) | sessão (ou demo) | RF-09, RF-10, RF-11, RF-12 |
| `/locais/:placeId` | `place-details` | sessão (ou demo) | RF-08 |
| `/perfil/:id` | `public-profile` | sessão | RF-03 |
| `/perfil/:id/editar` | `edit-profile` | sessão | RF-03 |
| `*` | `unavailable` (página não encontrada) | público | — |

`RequireSession` decide o acesso a partir do estado da sessão:

| Estado da sessão | Resultado |
| --- | --- |
| `restoring` ou `authenticating` | Mostra "Carregando sessão...". |
| `pending` (identidade no Firebase sem perfil confirmado) | Redireciona para `/cadastro`. |
| `authenticated` | Renderiza a rota. A chave `uid` remonta a árvore quando o usuário muda. |
| `disconnected` ou `error` | Redireciona para `/login`. |

Com `VITE_USE_MOCKS=true`, as rotas marcadas com `allowDemo` abrem sem login e usam dados fictícios em memória.

As telas de viagem compartilham o `TripLayout`, que carrega a viagem, o cabeçalho (`TripHeader`) e a edição dos dados e das paradas. O detalhe da viagem mostra o roteiro do dia em três modos, guardados na URL: lista e mapa (padrão), só lista (`modo=lista`) e só mapa (`modo=mapa`).

### 2.3 Acesso à API

Uma chamada passa por quatro partes:

1. **`resources/api/paths.ts`** monta o caminho (`apiRoutes.trips.cartItems(id)`), sempre com `encodeURIComponent`.
2. **`services.ts` do domínio** define método, corpo e conversão da resposta para o tipo de `contract.ts`.
3. **`requestAuthenticated`** (`resources/client/tripshare.ts`) pede um ID token válido a `getIdToken()` e o passa ao transporte. Só as chamadas iniciais de cadastro e login enviam explicitamente o token provisório.
4. **`request`** (`resources/client/http.ts`) faz o `fetch` em `API_URL` (padrão `/api`): serializa JSON e query string, envia `Authorization: Bearer`, repassa o `AbortSignal` e trata respostas sem corpo.

Os erros saem com tipos distintos, para a interface tratar cada caso:

| Erro | Quando | Tratamento |
| --- | --- | --- |
| `ApiError` | O backend respondeu com status de erro. Guarda `status` e o corpo (`{ status, message }`). | `getApiMessage` extrai a mensagem. Telas tratam `404`, `409` (conflitos e avisos) e `403`. |
| `ApiTransportError` | Falha de rede (`network`), tempo esgotado (`timeout`) ou resposta inválida (`response`). | Mensagem amigável. Consultas tentam de novo. |

Nenhuma rota, método ou campo é criado fora do contrato. Quando o backend ainda não tem uma rota, o frontend usa um mock isolado em `resources/api/<domínio>/`, marcado com `// TODO(backend)`.

### 2.4 Estado e cache

- **Dados do servidor:** TanStack Query. As chaves incluem o UID do usuário e os parâmetros (`['trips', uid, 'detail', id]`), então dados de uma conta nunca aparecem em outra. As consultas repassam o `signal` para cancelar requisições abandonadas.
- **Política de retentativa** (`commons/react-query/queryClient.ts`): consultas repetem até 3 vezes, só em `5xx`, rede ou timeout. Mutações nunca repetem sozinhas: o usuário precisa agir de novo. Depois de uma mutação, as consultas afetadas são invalidadas.
- **Sessão:** `SessionProvider` assina a sessão de `resources/auth/session.ts` e cria um `QueryClient` novo a cada troca de usuário. Logout e troca de conta limpam o cache privado e descartam respostas atrasadas.
- **Estado de interface:** `useState` local nas telas. Dia selecionado e modo de visualização ficam na URL, para sobreviver a recarga e serem compartilháveis.
- **Carregamento e erro:** `LoadingState` na primeira carga, `ErrorState` onde há como tentar de novo, e `ActionButton` para bloquear cliques repetidos durante uma mutação.

### 2.5 Sessão e autenticação no cliente

`resources/auth/flow.ts` coordena login, cadastro, restauração e logout. `resources/auth/session.ts` é uma máquina de estados:

```mermaid
stateDiagram-v2
    [*] --> restoring: app abre
    restoring --> authenticated: Firebase tem usuário e backend confirma o perfil
    restoring --> disconnected: sem usuário no Firebase
    restoring --> pending: usuário sem perfil (404)
    disconnected --> authenticating: login ou cadastro
    authenticating --> authenticated: POST /auth/login 200 ou /auth/register 201
    authenticating --> pending: login 404 ou resultado incerto
    authenticating --> error: falha confirmada
    pending --> authenticated: cadastro concluído
    authenticated --> disconnected: logout
    error --> authenticating: nova tentativa
```

*Figura 4 – Estados da sessão no frontend.*

- Só o estado `authenticated` publica UID, token e perfil para os serviços privados.
- O SDK usa `browserLocalPersistence`: o login sobrevive ao fechamento da aba, e a identidade restaurada é confirmada de novo no backend.
- `onIdTokenChanged` e `getIdToken()` mantêm o token renovado em memória. O aplicativo não guarda o token por conta própria.
- **Cadastro com compensação:** Firebase e PostgreSQL não compartilham transação. Se o backend rejeitar o perfil, o frontend exclui a identidade recém-criada no Firebase. Em caso de rede ou `5xx`, consulta o perfil antes de reenviar. O marcador `tripshare.registration.<uid>` guarda só o UID e a etapa. Detalhes em [authentication.md](../authentication.md).

### 2.6 Visualização do roteiro e lógica no cliente

A maior parte das regras fica no backend, mas algumas funções de apresentação rodam no navegador, em `pages/trip-detail/components/`:

| Arquivo | O que faz |
| --- | --- |
| `DayTimeline.tsx`, `DayItinerary.tsx`, `DayView.tsx` | Timeline do dia e alternância entre lista e mapa (RF-16). |
| `DayMap.tsx`, `dayMapProjection.ts` | Mapa do dia (RF-17) desenhado com imagens do OpenStreetMap, sem biblioteca de mapas. A projeção das coordenadas é feita no próprio código. |
| `routeEstimate.ts` | Estima distância e tempo entre visitas (a pé ou de carro), para exibição. |
| `routeOptimizer.ts` | Sugere a melhor ordem das visitas: solução exata (Held-Karp) até 9 pontos e, acima disso, vizinho mais próximo seguido de 2-opt. |
| `dayDraft.ts`, `TripDayEditor.tsx` | Rascunho do dia editado, enviado inteiro em `PUT /trips/{id}/days` com a `revision` lida (RF-14, RF-15). |
| `GenerateItineraryDialog.tsx`, `surpriseItinerary.ts` | Chamam a geração automática do backend para a viagem ou para um dia (RF-13). |

O que é gravado sempre passa pelo backend, que valida janelas, sobreposições e a `revision`.

### 2.7 Build, configuração e entrega

| Variável | Uso |
| --- | --- |
| `VITE_API_URL` | Base da API no navegador. Padrão `/api` (mesma origem). |
| `API_PROXY_TARGET` | Destino do proxy do Vite (dev e preview). Padrão `http://localhost:8080`. |
| `DOCKER_API_PROXY_TARGET` | Destino do proxy do Nginx no Compose. |
| `VITE_USE_MOCKS` | `true` liga os dados de demonstração. |
| `VITE_FIREBASE_*` | Configuração pública do app web no Firebase. |

As variáveis `VITE_*` são embutidas no JavaScript na hora do build: mudar um valor exige reconstruir a imagem.

```mermaid
flowchart LR
    subgraph build["Docker · estágio build"]
        node["node:22-alpine<br/>npm ci + npm run build"]
    end
    subgraph run["Docker · estágio runtime"]
        nginx["nginx:alpine :80"]
    end
    dist[/"dist/<br/>HTML, JS e CSS com hash"/]
    browser(["Navegador"])
    api[["Backend :8080"]]

    node --> dist --> nginx
    browser -- "http://localhost:3000" --> nginx
    nginx -- "/assets/* · cache de 1 ano" --> browser
    nginx -- "/api/* sem o prefixo" --> api
    nginx -- "outras rotas → index.html" --> browser
```

*Figura 5 – Build e publicação do frontend.*

O Nginx serve os arquivos estáticos com gzip, guarda em cache os arquivos com hash em `/assets/`, encaminha `/api/` ao backend e devolve `index.html` para qualquer outra rota, para o React Router resolver.

### 2.8 Qualidade e testes

- Testes de unidade e integração com Vitest e Testing Library, em `__tests__/` ao lado do código (cerca de 50 arquivos). Eles cobrem serviços (contratos, compensação, renovação de token, concorrência), fluxos (router + formulários + sessão) e componentes.
- Antes de concluir uma alteração: `npm run lint`, `npm run typecheck`, `npm run test` e `npm run build`, dentro de `web/`.
- CI (GitHub Actions): `npm ci`, lint, testes, build e `docker build`. O CodeQL faz a análise de segurança.

### 2.9 Documentos relacionados

| Documento | Conteúdo |
| --- | --- |
| [frontend-architecture.md](../frontend-architecture.md) | Guia curto de onde adicionar telas e requisições. |
| [authentication.md](../authentication.md) | Cadastro, compensação, login e sessão em detalhe. |
| [design-system.md](../design-system.md) | Tokens, tipografia e acessibilidade da identidade TripShare Coral. |
| [openapi.yaml](../openapi.yaml) | Espelho do contrato da API. |
| [especificacao-do-projeto.md](../especificacao-do-projeto.md) | Requisitos funcionais do Plano B. |
