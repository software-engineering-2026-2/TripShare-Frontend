# Aceite dos Termos de Uso e da Política de Privacidade no cadastro

Esta especificação detalha o [RF-01 — Cadastrar usuário](especificacao-do-projeto.md#rf-01--cadastrar-usuário). O backend exige as versões aceitas dos dois documentos para criar um perfil. O formulário deve apresentar os documentos, coletar o aceite e enviar as versões na mesma requisição que cria o perfil.

## Fluxos de cadastro

- Exibir links para os dois documentos junto a uma caixa de seleção com o rótulo “Li e aceito os Termos de Uso e a Política de Privacidade”. O aceite deve começar desmarcado a cada novo cadastro e ser operável por teclado.
- No cadastro por e-mail e senha, validar o aceite antes de criar a identidade no Firebase. Na conclusão do perfil após autenticação pelo Google ou após login sem perfil local, validar o aceite antes de solicitar a criação do perfil.
- Se a pessoa tentar enviar sem marcar a caixa, indicar junto ao campo que o aceite dos dois documentos é obrigatório e manter os dados já preenchidos.
- Permitir consultar cada documento sem perder o preenchimento do formulário. Nesta etapa, os links abrem documentos simulados, identificados como provisórios. Antes de disponibilizar o fluxo ao público, substituir os mocks pelos documentos oficiais das versões enviadas.

## Contrato da API

Em `POST /auth/register`, enviar `termsOfUseVersion` e `privacyPolicyVersion` como strings junto aos dados existentes. Usar a versão apresentada para cada documento. O backend usa `"1.0"` como padrão para ambos e exige correspondência exata com a configuração do ambiente. A API de cadastro não oferece consulta para negociar as versões.

Em caso de `201 Created`, seguir o fluxo atual de confirmação do perfil e publicação da sessão. A data e as versões do aceite são registradas pelo backend.

Se a API retornar `400` com `Current terms must be accepted`, informar que o cadastro requer o aceite das versões vigentes e preservar os dados do perfil enquanto o formulário estiver aberto. Se as versões exibidas estiverem desatualizadas, a aplicação precisa disponibilizar os documentos vigentes antes de solicitar novo aceite. Aplicar as regras atuais de [compensação e recuperação](authentication.md#compensação-e-recuperação), inclusive para identidades Firebase anteriores à tentativa.

## Critérios de aceitação

| Cenário | Resultado esperado |
| --- | --- |
| Cadastro por e-mail sem aceite | O formulário indica o campo obrigatório. A tentativa não cria identidade no Firebase nem chama o backend. |
| Cadastro por e-mail com aceite | A requisição inclui as duas versões aceitas e o sucesso confirma o perfil. |
| Conclusão de perfil Google ou de conta Firebase sem perfil | A criação de perfil exige o aceite e envia as mesmas versões. A autenticação no provedor pode acontecer antes do aceite. |
| Consulta dos documentos | Ambos os links são acessíveis por teclado, exibem o documento correspondente à versão enviada e preservam o formulário. |
| Backend recusa as versões | O formulário mostra uma mensagem específica, não confirma o perfil e segue o fluxo de compensação aplicável. |
| Login com perfil existente | A sessão é confirmada pelo fluxo de login existente, sem exigir um novo aceite. |
