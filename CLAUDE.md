# FN Edificações — Front-end do sistema

O sistema em si, em **sistema.fnedificacoes.com.br**: laudos de vistoria, documentação
(ART/TRT), agendamento, área do cliente, painel do parceiro e gerência. Fala com a API por
`fetch`; não tem banco nem sessão de servidor.

## Onde este repositório fica no todo

São três repositórios, todos em `github.com/fn-edificacoes`:

| Repositório | O que é | Endereço |
|---|---|---|
| `fn-edificacoes-site` | site institucional | fnedificacoes.com.br |
| `fn-edificacoes-frontend` | **este aqui** — o sistema | sistema.fnedificacoes.com.br |
| `fn-edificacoes-backend` | a API deste front **e o banco** | servidor próprio da FN (VPS) |

Mexer no fluxo de login, de cadastro ou de permissão quase sempre encosta no backend
também — vale anexar os dois na mesma sessão. Cada repositório tem o seu `CLAUDE.md`.

## Como rodar

```bash
npm install
npm run dev      # http://localhost:5173, apontando para a API do computador (http://localhost:3001)
npm run build    # verificação mínima antes de qualquer commit
npm run preview  # serve o dist/, útil para conferir no navegador
```

`API_URL` mora em `src/api-url.js`: em `npm run dev` é a API do computador; no site montado, a de
`https://sistema.fnedificacoes.com.br`. Já foi a de produção também no `dev`, e um teste gravava nos dados de
verdade. Para apontar para outro lugar de propósito, `VITE_API_URL` num `.env.local` (ignorado pelo git).

## Publicação

**Desde 28/08/2026 o site é gerado e servido no servidor próprio da FN**, junto com a API.
Quem publica é o `deploy/atualizar.sh` do repositório do backend, rodado por SSH — ele faz
`git pull` aqui, `npm run build` e copia o `dist/` para o nginx.

Push na `main` **não publica nada sozinho**. O workflow do GitHub Pages continua no
repositório, mas só dispara pelo botão, como rota de emergência (ver o cabeçalho dele).

O app fala com a API pelo **mesmo domínio**, em `/api` — o `VITE_API_URL` é passado no
build como `https://sistema.fnedificacoes.com.br`. Não há CORS no caminho, e o endereço da
API deixou de estar escrito dentro do código.

⚠️ O `README.md` ainda descreve um deploy pelo Netlify. Está **desatualizado** duas vezes:
não é Netlify e não é mais GitHub Pages.

## ⚠️ Onde estão os dados de verdade

Site, API e banco **rodam na mesma máquina da FN** desde 28/08/2026 — VPS Hostinger,
`179.199.134.65`, PostgreSQL 16 local no banco `fn`. Para ver dado real:

```bash
ssh -i ~/.ssh/fn-vps root@179.199.134.65
sudo -u postgres psql -d fn
```

Duas fontes antigas continuam de pé e **enganam quem for consultá-las**:

- o projeto no **Supabase** é uma cópia congelada na véspera da migração (o cadastro mais
  novo lá é de 27/08/2026). Devolve número plausível e errado — em 02/09/2026 um relatório
  inteiro do Financeiro foi montado em cima dele antes de alguém perceber;
- `fn-edificacoes-api.onrender.com` responde **503**: a API não mora mais lá. O site
  institucional apontava para esse endereço e ficou sem depoimento nenhum por uma semana,
  sem erro na tela, porque a seção some sozinha quando o fetch falha.

## Se o sistema travar

Front e API estão na mesma máquina, mas são serviços diferentes. Antes de procurar defeito
no código, descubra o que parou:

```bash
curl -s -o /dev/null -w "front %{http_code}\n" https://sistema.fnedificacoes.com.br/
curl -s -o /dev/null -w "api %{http_code}\n" https://sistema.fnedificacoes.com.br/api/avaliacoes/vitrine
```

Front 200 e API 5xx: **não há nada a corrigir neste repositório**. No servidor,
`systemctl status fn-api` e `journalctl -u fn-api -n 50` dizem o que houve — normalmente a
API não subiu depois de uma publicação.

Já aconteceu (agosto/2026, ainda no Render): o serviço ficou suspenso e o sistema inteiro
parou. A página de erro da hospedagem não mandava cabeçalho de CORS, então o navegador
engolia o 503 e o app só via um `Failed to fetch` — a tela dizia "verifique sua internet" e
a busca foi para o lado errado. Hoje `apiFetch` traduz isso para uma mensagem que diz que o
servidor está fora.

## Estrutura

Praticamente tudo vive em `src/App.jsx` (mais de 10 mil linhas). É proposital: o app
nasceu como um artefato de chat, num arquivo só, e continua assim. Não vale quebrar em
módulos "de passagem", junto com outra tarefa.

```
src/App.jsx                 o app inteiro: telas, componentes e chamadas de API
src/patologias-ambiente.js  catálogo de patologias por ambiente
src/patologias-consulta.js  busca no catálogo
src/rascunho-local.js       vistoria em edição guardada no aparelho, uma por cliente, com as fotos
src/vistoria-regras.js      vistoria em edição: item em branco, qual cópia continua, de quem é o rascunho — sem tela
src/fotos-vistoria.js       fotos da vistoria: reduz, manda uma por vez e continua de onde parou
src/financeiro-regras.js    regras do Financeiro (despesas, MEI, exportação) — sem tela
src/dinheiro.js             lê e escreve valor em reais, e o saldo de um cliente — sem tela; tem gêmeo no servidor
src/campo-dinheiro.jsx      o campo de dinheiro do sistema inteiro (CampoDinheiro)
src/controle-financeiro.jsx ARTs de vistoria, folha de pagamento, valores dos custos
src/empreendimentos-lista.jsx Gerência → Empreendimentos: a lista do "Cadastre-se"
src/patologia-voz.jsx       patologia por voz: gravar, acompanhar e revisar o item (aba da vistoria)
src/voz-fila-offline.js     patologia por voz: gravações guardadas no celular até o servidor receber
src/ia-creditos.jsx         Financeiro › Créditos de IA: gasto estimado da IA e limite de gravação por técnico
src/fn-home-mercadolivre.jsx FN Home: produtos do Mercado Livre (cadastro da Gerência e vitrine)
src/fn-home-importar-planilha.jsx FN Home: importar planilha (.xlsx/.csv) de produtos do Mercado Livre
src/importar-trt.jsx           Gerência › Importar base › PDFs de TRT: solta os PDFs, confere a prévia, importa e desfaz
src/fn-home-financeiro.jsx  FN Home: vendas, comissão da FN, repasses, mais vendidos e cliques
src/clube-fn.jsx            FN Clube: ramos, vitrine com desconto, Casa Pronta e o aviso da Gerência
src/laudo-whatsapp.jsx      laudo aprovado pelo WhatsApp do cliente (link wa.me) e a aba "Envio de laudo" do Atendimento
src/links-publicos.js       endereços que vão para o cliente: Área do Cliente e FN_HOME_URL
src/cobranca-mp.jsx         cobrança pelo Mercado Pago: Pix (QR Code, copia e cola) e link, na equipe e no portal
src/prestacao-contas.jsx    Financeiro › Prestação de contas: gráficos, PDF, planilha e comprovantes do mês | prestacao-contas-regras.js (puro)
src/contratos.jsx           Contratos: aba da equipe, seção da ficha do cliente e "Meus contratos" no portal
src/indicador-documentacao.jsx Documentação › TRTs de reforma: o que falta fazer, entregas por mês, tempo e a receber
src/receita-por-servico.jsx Gerência › Financeiro › Receitas: um painel para a vistoria e outro para a ART/TRT de reforma (receita, custos, mês a mês, empreendimentos); só soma as linhas do CardReceitaEstimada
src/indicador-vistorias.jsx Gerência › Indicadores: vistorias por mês/semana/dia, por vistoriador e por empreendimento
src/indicadores-resumo.jsx  Gerência › Indicadores: "Como a FN está agora" e "Ritmo das vistorias"
src/documentacao-construtora.jsx Meus documentos (técnico), anexo da ART, Minha ART (portal) e Gerência › Construtoras
src/laudos-prazos.jsx       Gerência › Vistoria › Prazos dos laudos: todo laudo pendente pós-vistoria, por técnico
src/lixeira.jsx             a janela única de excluir, os cadastros de um prédio fora da lista e Gerência › Sistema › Lixeira
src/colaboradores.jsx       Gerência › Equipe › Colaboradores: ficha por pessoa (painel, folha, documentos, perfil) e cadastro de colaborador novo — só lê/grava em rotas que já existem (/api/users, /api/folha, credenciais)
```

Para achar algo no `App.jsx`, procure pela definição da componente
(`grep -n "^function [A-Z]" src/App.jsx`). As grandes: `TelaLogin`, `PortalCliente`,
`TelaCadastroParceiro`, `PainelCliente`, `PainelParceiro`, `AppInterno` (equipe),
`AbaItens` (a vistoria), `AbaDocumentacao`, `AbaQualidade*` (agendamento).

## Quem entra e o que enxerga

O papel vem do backend no login, nunca é escolhido na tela. `App()` despacha por
`session.usuario.role`:

- `afiliado` → `PainelParceiro`
- `cliente` → `PainelCliente`
- os demais → `AppInterno`, filtrado por `MODULOS_POR_PERFIL`:
  `vistoriador` (laudos, loja FN Home, despesas), `documentacao`, `atendimento` (clientes, agendamento, documentação,
  envio de laudo pelo WhatsApp, parceiros), `qualidade` (agendamento, só leitura), `vendas` (parceiros), `gerencia` (tudo).

**Aba Documentação (Atendimento e Documentação):** duas sub-abas — **TRTs de reforma**
(`AbaDocumentacao`, os cadastros de "Documentação ART/TRT" com os dois anexos, pagamento e o
controle de produção) e **ARTs de vistoria** (`AbaArtsVistoria`, módulo `arts`). "arts" não tem
aba própria na barra de cima: `abaTop === "arts"` acende a aba Documentação. A Gerência chega às
duas pelo menu lateral, como antes. O Atendimento recebe de `/api/docs` **só os registros de
documentação** (o servidor filtra; os de vistoria continuam fora e as telas dele seguem no
`temLaudo`), e o servidor recusa que ele altere registro de vistoria.

**Indicadores da documentação** (`src/indicador-documentacao.jsx`, no topo de TRTs de reforma; pedido da
Gerência em 20/12/2026). **Para fazer**: em aberto, esperando há 3 dias ou mais (o limite da Fila de espera)
e qual dos dois documentos falta. **Resultado**: entregas por mês, tempo médio até entregar (90 dias) e a
receber. Tocar num número filtra a lista de pedidos; quem já estava nela fica até o filtro mudar, para dar
tempo de lançar o pagamento depois de anexar o último documento.

- `documentacaoEmAberto` (App.jsx) é a regra única de pedido em aberto: o sino e o indicador usam a mesma.
- **RTs enviadas por e-mail** (28/12/2026): conta `docEmail.primeiroEm`, uma vez por cliente (reenvio não muda). "Prontas e não
  enviadas" são as que falharam e as de antes do envio automático; o botão de enviar/reenviar é o `EnvioDaRt`, no cartão.
- O dia da entrega é `documentacaoProntaEm`, gravado pelo servidor na primeira vez em que os dois documentos
  ficam anexados. Não use a data dos anexos: trocar um arquivo levaria a entrega para outro mês.
- A base antiga (`ehHistorico`) só conta nas entregas, no mês do serviço: não tem data de pedido, e a placa
  ou o valor que falta nela não é trabalho de ninguém aqui.
- "A receber" é o `aReceber` da `fichaFinanceira`, o mesmo da Conferência de pagamentos. Entregue sem valor
  lançado nem preço de tabela entra na contagem como "sem valor lançado", nunca como dinheiro.

A tela de login é uma só para os três públicos — equipe, cliente e parceiro/filiado.
Cliente novo se cadastra pela página principal; cliente sem senha usa "Esqueci minha senha"; parceiro se cadastra pelo botão do rodapé, que
abre a `TelaCadastroParceiro`. O login do parceiro nasce desativado e só abre quando a
Gerência homologa: quem mexer nesse fluxo precisa manter a mensagem de "cadastro em
análise" que o backend devolve, senão o parceiro acha que errou a senha.

### Listas que se atualizam sozinhas (dez/2026)

`useAtualizacaoSozinha` busca de novo com a página à vista e na volta a ela: cadastros e agenda do técnico a cada 20 s;
registros, documentos, avaliações, comprovantes, laudos para aprovar, despesas e receitas a cada minuto. Usa `buscarSozinha`,
que não avisa falha e joga fora a resposta se algo foi gravado no meio (senão o valor velho voltava à tela). Ficam de fora a
configuração fiscal (é um formulário) e a fila de laudos enquanto um laudo está aberto (`laudoEmLeitura`).

## Patologia por voz

`src/patologia-voz.jsx`, encaixado na aba da vistoria (`AbaItens`) — backend em `src/patologia-voz.js`.
O técnico anexa a foto, segura o microfone e fala; o servidor transcreve e o Claude monta o item; o
técnico revisa e confirma. **Nada do fluxo antigo muda**: o item confirmado é um item comum
(`novoItem` + os campos de sempre, foto em base64, mais `vozItemId`), que entra na lista de itens. O
pendente mora só no servidor e não entra no laudo.

- **Quem vê:** só vistoriador e gerência, e só com a flag `PATOLOGIA_VOZ_LIBERADA` do servidor
  (`GET /api/patologia-voz/config`). Sem a flag, a aba fica exatamente como antes.
- `usePatologiaVoz` é chamado no `AppInterno` (não na aba) porque o **"Enviar para gerência"** precisa
  dos pendentes: com gravação ou item por revisar, `AvisoPendentesVoz` lista o que falta e deixa
  voltar ou enviar sem eles. O aviso vem depois da checagem da foto com o cliente, como antes.
- **Botão de gravar (`BotaoGravarVoz`)**, igual áudio de WhatsApp: segura e solta envia, arrastar
  para o lado cancela, para cima trava. Pointer events com `touch-action: none` (sem isso o celular
  rola a página no meio). Formato por `MediaRecorder.isTypeSupported`: webm/opus, senão mp4 (iPhone).
  Menos de 1 s descarta; 2 min envia sozinho; app em segundo plano envia o que gravou. Na 1ª vez o
  pedido de permissão do microfone interrompe o gesto — a tela só avisa que agora pode gravar.
- Ao soltar, o card aparece na hora ("Enviando" → "Processando") e o técnico segue. Enquanto houver
  algo processando, a lista é consultada a cada 3 s. Erro tem "Reprocessar" (sem regravar);
  "processando" há mais de 5 min conta como erro.
- **Fila sem sinal** (`src/voz-fila-offline.js`, banco IndexedDB `fn-voz-fila`, separado do rascunho):
  toda gravação vai primeiro para o celular e só sai de lá quando o servidor confirma. Áudio como
  ArrayBuffer (Blob no IndexedDB falhou no Safari do iPhone por várias versões). Reenvia sozinha ao
  abrir o sistema, ao trocar/reabrir a vistoria, no evento `online`, ao voltar para o app e a cada
  20 s enquanto houver algo "Aguardando sinal" — um envio por vez. Só reenvia falha sem resposta
  (rede, 5xx, 401, 408, 429; o `apiFetch` agora põe `status` no erro); recusa com motivo fica
  "Não enviada" até o técnico tentar de novo ou descartar. Cada envio leva `idEnvio` (gerado no
  aparelho): se a resposta se perdeu, o reenvio devolve a mesma gravação em vez de duplicar.
  Também vai `gravadoEm`, a hora real da gravação. A fila é por usuário (celular compartilhado) e
  guarda todas as vistorias; o painel mostra as da vistoria aberta e conta as outras. Se o último
  `config` disse "liberado" e agora não há resposta, o botão continua (`fn_voz_habilitado:<id>`).
- Card de revisão: foto, áudio (URL assinada, `preload="none"`), transcrição recolhível, campos do
  item com a patologia do catálogo pré-selecionada, selo de confiança e observações da IA.
  Trocar a patologia traz título, sistema, norma e severidade do catálogo e mantém descrição e
  recomendação. Regravar descarta o item e reaproveita a foto da gravação. **Foto do item**: X tira a
  foto, "Trocar foto" (câmera ou galeria) põe outra, "Voltar à foto da gravação" desfaz — tudo antes
  de confirmar e só para aquele item; o servidor guarda a escolha (`foto_escolhida`).
- **Norma técnica** em destaque no card ("do catálogo da patologia"): vem só do catálogo. Sem patologia
  identificada, o card mostra "É uma destas?" com as opções mais próximas (`extra.alternativas` do
  servidor) — um toque escolhe a patologia e traz a norma; o campo vazio/"a confirmar" fica destacado.
- **Limite de gravação:** `GET /config` traz `limite` (`{ minutos, periodo, usadosMinutos }` ou null);
  `UsoDoLimite` mostra o uso embaixo do botão e, quando acaba, trava o `BotaoGravarVoz` com "fale com a
  Gerência". O config é relido depois de cada envio. Quem define é a Gerência em Créditos de IA.

**Créditos de IA** (`src/ia-creditos.jsx`, `AbaCreditosIA`, item `fin-ia` do Financeiro, só Gerência):
crédito colocado em cada empresa (OpenAI e Anthropic) com gasto e restante **estimados** — o saldo exato
fica no painel delas, e a tela diz isso —, o gasto do mês por recurso e por pessoa, o limite padrão de
gravação dos técnicos, o limite próprio de cada um (padrão, próprio em min/dia ou min/mês, sem limite) e
os preços de tabela usados na conta. Tudo num `GET /api/financeiro/ia-creditos` e salvo num `PUT`.

## A vistoria em edição: três cópias, um cliente por vez

Refeito na auditoria de 26/12/2026: recarregar a página apagava a vistoria (a tela voltava vazia e o vazio era
gravado por cima do rascunho), abrir outro cliente levava os dados do anterior, e laudo com mais de ~25 fotos
era recusado. Tudo em `AppInterno` (bloco "A vistoria aberta na tela"), com as decisões em `vistoria-regras.js`.

- **Três cópias**: no aparelho (1,5 s depois de cada mudança, uma chave por cliente), no servidor (45 s sem mudança,
  `PUT /api/vistoria/:id/rascunho`) e o laudo enviado. Ao abrir um cliente continua a mais nova
  (`rascunhoParaContinuar`); rascunho mais velho que o laudo enviado não volta (`rascunhoSuperado`).
- **`porNaTela` é o único lugar que troca a vistoria da tela**: dados, itens, cliente e controle das cópias mudam
  juntos. Nada sai da tela sem estar guardado (`guardarAntesDeSair`). Os dados do imóvel vêm sempre do cadastro que
  está sendo aberto (`comDadosDoCadastro`), nunca do que estava na tela.
- **Faixa do cliente** (`FaixaVistoria`): de quem é a vistoria e onde ela está guardada, com "Recomeçar" e "Fechar".
  No celular, em Laudos, o cabeçalho rola com a página e só a faixa fica (`.topo-equipe` em `estilos`).
- Preenchido sem cliente: ao escolher um, a tela pergunta se é dele. Rascunho sem o código do cadastro só se religa
  quando não há dúvida (`cadastroDoRascunho`); nunca pelo CPF sozinho — o mesmo dono pode ter dois imóveis.
- **Fotos** (`fotos-vistoria.js`): reduzidas ao entrar (1600 px), vão uma por vez para
  `POST /api/vistoria/:id/fotos` enquanto o técnico preenche, e o laudo leva só `"foto:<código>"`. O que já subiu
  fica anotado no rascunho: sem sinal na foto 18, o próximo envio continua da 19. O envio tem "Parar".
- **Item em branco não vai no laudo** (`itemVazio`, com gêmea no servidor). Gravidade não nasce marcada: quem não
  escolhe vê "Escolha…", e o laudo não é aprovado sem ela.
- A foto com o cliente pergunta se ele autorizou a divulgação (`dados.autorizaDivulgacao`); sem o "sim", o servidor
  não a manda para o Marketing.

## Prazos dos laudos (Gerência)

Pedido da Gerência (10/12/2026): ver todos os laudos pendentes de todos os técnicos, com prazo
contado da vistoria, para enxergar de quem é cada atraso. Menu lateral → Vistoria → **Prazos dos
laudos** (`AbaLaudosPrazos`, `src/laudos-prazos.jsx`, sub `laudos-prazos`). Só lê
`GET /api/laudos/prazos`; a conta toda é do servidor (`src/laudos-prazo.js` no backend).

- Três etapas: técnico sem enviar, devolvido (técnico corrigindo) e aguardando a Gerência.
- Cada linha mostra situação (atrasado / vence hoje / amanhã / no prazo), prazo final e a barra
  **técnico × Gerência** com os dias de cada um — é a "defesa do atraso".
- Resumo por técnico (clique filtra), filtros, e **Planilha** (CSV com `;` e BOM, para o Excel).
- Os dois prazos (técnico e total, dias corridos) se ajustam no botão **Prazos**
  (`PUT /api/laudos/prazos/config`). Padrão 2 e 5.
- A aprovação continua em Visão geral › Laudos aguardando aprovação; esta aba não age no laudo.

## Laudo pelo WhatsApp

**Quem envia é o Atendimento** (nov/2026). A Gerência só aprova (`CardLaudosPendentes`): o aviso
diz "✅ Laudo aprovado e enviado por e-mail" (ou que o e-mail não saiu — o servidor aprova mesmo
assim) e que o laudo já está na fila do Atendimento. O Atendimento tem a aba **Envio de laudo**
(módulo `envio-laudo`, `AbaEnvioLaudo` em `src/laudo-whatsapp.jsx`): os laudos aprovados, primeiro
os que ainda não tiveram o WhatsApp aberto, com "📲 Enviar pelo WhatsApp" / "Reenviar". A lista vem
de `GET /api/laudos/envio-whatsapp`, já com o telefone do cadastro dono do laudo — o Atendimento não
recebe os registros de vistoria em `/api/docs`, então o casamento laudo ↔ cadastro é feito no
servidor. Em Laudos realizados a Gerência continua com **"Reenviar WhatsApp"** nos entregues.

**Aprovar pede confirmação** (dez/2026), com o e-mail para onde o laudo vai. A tela manda a `versao` que a pessoa
leu: se o técnico reenviou enquanto isso, o servidor devolve 409 e a lista se atualiza. **"Já foi enviado"** aprova
sem mandar e-mail, para laudo entregue por fora. Devolvido não aprova: espera o técnico reenviar.

**A etapa do laudo na tela sai de `etapaDoLaudo`** (devolvido, com a Gerência, aprovado sem e-mail, entregue).
"Entregue" só quando o e-mail saiu de verdade; o que falhou aparece em "Aprovados, e-mail não saiu" e em Entrega de
e-mails, com o erro e o número de tentativas.

O botão é um `<a>` para `wa.me` (`BotaoWhatsappLaudo`): nada de API da Meta, e nada de
`window.open` depois de `await`, que o navegador barra. O link do laudo é a Área do Cliente
(`src/links-publicos.js`): o e-mail só leva o PDF anexo e o Drive é privado. O cliente entra lá com
o **e-mail**, não com o CPF. O clique avisa `POST /api/laudos/:docId/whatsapp-aberto` (Gerência e
Atendimento, só laudo aprovado), que grava em `laudo_auditoria` — "aberto", porque quem envia é a
pessoa; é desse registro que a aba tira o "já aberto".

## Fila de espera e o status que o cliente vê

Pedido da Gerência (18/11/2026): o cadastro novo ia para lugares diferentes conforme tivesse data, e
o cliente lia status errado. **Todo cadastro novo de vistoria (com ou sem data) vai para Agendamento ›
Fila de espera** (`AbaQualidadeFila`, a primeira sub-aba e a que abre), junto com o "Agendamento
aprovado" antigo sem técnico (`naFilaDeEspera`). Antes, quem vinha com data ia para a sub-aba Análise e
quem vinha sem ficava na fila com o "Aprovar e agendar" travado — a única saída era "Aprovar sem definir
o técnico", e o cliente passava a ler "Agendado" sem dia nem técnico. **Quem já tem laudo não está na fila**, mesmo com o
cadastro (dos antigos) parado em "Em análise": menu, sino, fila, Calendário e Indicadores contam todos por `naFilaDeEspera`.

- **Cartão** (`CardFilaEspera`): técnico, data e horário no próprio cartão (data e horário já vêm com o
  que o cliente pediu) e **Agendar**, que grava os três + "Vistoria agendada" de uma vez
  (`useAgendamentoFila`). Trava com o que falta, data passada ou o técnico já ocupado no horário
  (`vistoriaNoMesmoHorario`); avisa vistoria agendada a menos de 1h com qualquer técnico. Faixa laranja
  **NOVO · chegou hoje/ontem** com o sino e borda laranja, e "esperando há N dias" em vermelho a partir de 3
  (`tempoNaFila`, que precisa de `criadoEm` em `mapClienteDaApi`). Não existe mais "aprovar sem técnico":
  quem não tem técnico fica na fila. **Recusar** pergunta antes; a Gerência cancela, e do Atendimento a recusa vira
  pedido de cancelamento (`CardCancelamentosPendentes`, que devolve à fila quem estava nela). O servidor confere o
  horário de novo, e a troca de técnicos entre duas vistorias é um pedido só (`trocarTecnicos`). Na revistoria, o técnico vem preenchido com quem fez a vistoria
  anterior, e o cartão diz isso ("Sugerido… só entra na agenda do técnico quando você clicar em Agendar").
- **Duas seções** (pedido da Gerência, 27/11/2026: "na mesma lista de espera tá confuso"): em cima, com
  borda azul, **Com data e horário pedidos** — lista única por dia e hora (`ordemPorDataEHora`), o dia em
  destaque no cartão (`comDestaqueData`: "SEX 27/11 · 08:00" e Já passou/Hoje/Amanhã/Em N dias,
  `urgenciaDaDataPedida`), seis por vez com "Mostrar mais"; embaixo, **Sem data ou horário**, nas colunas
  por empreendimento de antes, com os novos no topo de cada coluna. O botão **Ver só os novos** filtra as
  duas; sem novo nenhum, ele some e o filtro se desliga sozinho.
- **Revistoria só vai ao Calendário depois de agendada** (`revistoriaAguardandoAceite`, 27/11/2026). Ela
  nasce com técnico, dia e hora preenchidos e aparecia no Calendário com a sigla do técnico, como se
  estivesse marcada — mas a agenda do técnico só traz "Vistoria agendada"/"Em vistoria", e uma revistoria
  das 08:00 ficou sem ninguém confirmar. Enquanto está na fila, fica fora da grade, dos contadores, do
  painel do dia e do formulário "Agendar vistoria" do Calendário; o aviso do Calendário diz quantas esperam.
- **O Calendário conta só compromisso** (`apareceNoCalendario`, 27/12/2026): vistoria marcada, em campo ou já
  feita. Quem pediu o dia e ainda espera aparece à parte ("N na fila" no dia, lista própria no painel do dia), e
  cancelamento pedido é só um aviso. Com uma etapa filtrada, a grade mostra aquela etapa.
- **Calendário com sete colunas iguais** (`COLUNAS_CALENDARIO = repeat(7, minmax(0, 1fr))`, 27/11/2026). Com
  `repeat(7, 1fr)` cada coluna se alargava até caber o balão mais comprido dela (o texto do balão não
  quebra): a de quinta ficava larga, a de segunda espremida, e no celular a semana passava da tela. As
  células têm `minWidth: 0` e cortam com "…". No celular (`.cal-longo`/`.cal-curto` em `estilos`) o
  balão mostra só a hora (a cor é o técnico), o contador do dia só o número e a coluna da semana "Sem. N".
- **Destaque:** contador laranja (`BolhaContagem`) em "Agendamento" (barra de cima e menu lateral da
  Gerência) e na sub-aba; o sino leva à fila. A antiga "Análise" virou **Calendário** (chave `"analise"`,
  só o calendário e um aviso com o atalho para a fila).
- **O servidor recusa** sair da fila para "Vistoria agendada" sem técnico, data e horário
  (`faltaParaAgendar`, `src/status-cliente.js` no backend) — vale para o formulário do calendário também.
- **Portal** (`PainelCliente` → "Meu atendimento"): o servidor manda `"Aguardando agendamento"` (era
  "Em análise"; o front aceita os dois) com `dataSolicitada`/`horarioSolicitado`, e só `"Agendado"` com a
  vistoria na agenda (com `dataVistoria`, `horaVistoria`, `vistoriador`). `DestaqueSituacaoCliente` mostra
  "Cadastro realizado ✓ — aguardando agendamento" com a data pedida (ou "vamos combinar a data") e, depois,
  "Vistoria agendada: dia, hora, técnico". A linha do tempo começa em **Cadastro realizado**. Cancelado
  aparece como "Cancelado" (antes saía "Agendado"). **"Laudo disponível"** (dez/2026): aprovado, com o PDF para
  baixar, mesmo que o e-mail não tenha saído.
- Contrato: o cliente novo já aparece em Contratos desde a chegada (ver "Clientes aguardando contrato").

## Revistoria

Retorno ao mesmo imóvel, pedido pelo cliente no próprio portal depois que o laudo é
entregue. Não altera o atendimento antigo: vira **um cadastro novo** (`servico`
`"Revistoria"`, com `revistoriaDe` e `revistoriaSeq`), que segue o mesmo caminho da
vistoria — análise do Atendimento, agendamento, técnico, laudo. As duas ficam no perfil do
cliente e em pastas separadas no Drive.

- `PainelCliente` → `ModalPedirRevistoria`: o botão só aparece quando o servidor manda
  `podePedirRevistoria` (laudo entregue e nenhuma revistoria em andamento).
- **Destaque no topo do portal** (dez/2026): "Pedir revistoria" (só com imóvel liberado) e "Cadastrar
  outro imóvel" (para todo cliente; abre `ModalVistoriaOutroImovel`, que cria uma vistoria — revistoria
  só existe para imóvel já vistoriado). Com um imóvel só, o cliente informa apenas data e horário; com mais
  de um (`imoveisParaRevistoria`), escolhe o imóvel ou "Cadastrar outro". O motivo não é mais pedido: vai
  `REVISTORIA_SEM_MOTIVO` em `observacoes`, que o servidor exige.
- **Lançada pela Gerência** (dez/2026): Perfil do cliente → "Lançar revistoria" (`ModalLancarRevistoria`), em cada
  atendimento de vistoria. Técnico, data (passada também) e horário; nasce agendada, sem fila de espera e sem
  depender do laudo da original. A rota é só da gerência e recusa repetida na mesma data e horário.
- Técnico: a sub-aba **Laudo anterior** (`AbaLaudoAnterior`) só existe quando o cadastro
  aberto é revistoria e é somente leitura. Quem traz os itens para o laudo novo é "Usar o laudo anterior", na aba
  Vistoria. O documento sai com o título "Laudo Técnico de Revistoria" e a data do laudo anterior.
- **`docDoCliente(cliente, docs)` é como se acha o laudo de um cadastro.** Nunca casar por
  CPF: vistoria e revistoria compartilham o CPF, e o `find` devolvia sempre a primeira,
  fazendo a revistoria nascer com cara de "já vistoriada". Registro antigo, sem `clienteId`, vem do servidor com
  `cadastroPresumido`: é de um cadastro só (dez/2026).
- **`updCliente` não lança**: devolve `false` e já avisa o motivo, ou a resposta do servidor. Só se comemora
  ("cancelada ✓", "mantido") olhando o que ele devolveu. `nosOutrosAtendimentos(resposta)` diz em quantos
  outros atendimentos da pessoa o telefone ou o e-mail também foi corrigido.
- **O status do cadastro para em "Vistoria agendada"/"Em vistoria" quando o laudo nasce: nunca contar por ele,
  nem pela marca "atendido"** (era a causa da maioria dos indicadores errados, auditoria de 26/12/2026). As
  regras ficam juntas no App.jsx: `etapaVistoriaCliente`, `vistoriaEmAberto` (marcada e sem laudo),
  `estaNaAgenda` (marcada ou feita), `horaDaVistoriaPassou`, `servicoEntregue` (laudo no e-mail do cliente, ou
  documentação pronta) e `vistoriasDaEquipe` (uma linha por atendimento, com quem foi a campo — Painel
  estratégico e ficha do colaborador).
- **`docs.data` vem vazio quando o laudo nasce no sistema**: o dia da vistoria é `dataDeReferencia(cliente, docs)`.

## Perfil do cliente (Gerência)

Sub-aba **Gerência → Perfil do cliente** (`AbaPerfilCliente`): busca por nome, CPF, e-mail ou
empreendimento e abre o cadastro completo — atendimentos com laudo e documentação para
baixar, situação do acesso ao portal, cupons, orçamentos e pedidos —, tudo em `GET
/api/clientes/:id/perfil`, sem pedir senha nem e-mail do cliente.

É visão administrativa, não "entrar como o cliente": a edição sai pelo mesmo `updCliente` de
sempre. Os campos do cadastro moram em `CamposCadastroCliente`, compartilhado com o modal de
"Editar cliente" da aba Clientes — mexer em um muda os dois, de propósito.

## Financeiro — Despesas e Controle Fiscal

Menu lateral da Gerência → Financeiro: Receitas (a tela de preços/receita que já existia,
mais "outras receitas"), Despesas, Notas e Comprovantes, Deslocamentos, Relatórios,
Indicadores financeiros e Configurações Fiscais (itens `fin-*`, despachados por
`AbaFinanceiroDespesas`). Os outros perfis da equipe têm o módulo **Despesas**
(`AbaMinhasDespesas`): lançam e veem só o que lançaram. O botão "+ Despesa" do cabeçalho abre o
cadastro rápido (`ModalDespesa`) de qualquer tela.

- Estado e chamadas em `useFinanceiro`; API em `/api/financeiro/*` (`src/financeiro.js` no
  backend). Comprovante vai para o Drive, nunca para o banco.
- Regra única em `src/financeiro-regras.js`: o que entra nos indicadores (pessoal e rejeitada
  não entram; parcial entra pela parte empresarial), saúde documental, limite do MEI, CSV/Excel/ZIP.
  Dashboard, relatório e planilha do contador saem dessas mesmas funções.
- **Pendência de documento** (`contaNaDocumentacao`): despesa que o próprio sistema lança (folha, ART, tarifa do Mercado
  Pago) não pede nota nem comprovante e tem o selo "Lançada pelo sistema" — com ela na conta, a pendência nunca zerava.
- **ART, TRT e taxa de conselho** (`dispensaNota`, em Tributos e Taxas) não pedem nota fiscal, só comprovante: com ele
  anexado o status é "Documento completo", também na ART que o sistema lançou.
- **A mesma nota em duas despesas**: o servidor pergunta antes de gravar (`mandarComConfirmacao`), e as que já estavam
  repetidas aparecem em Notas e Comprovantes (`CardNotasRepetidas`), com "São despesas diferentes".
- **Notas emitidas pela FN** (Notas e Comprovantes › "Emitidas para clientes", `NotasEmitidas`): cada receita que já
  conta como faturamento está em Falta emitir, Com nota ou Não precisa, com planilha. O número e a data também ficam em
  "Editar cliente" (`CamposNotaEmitida`) e na planilha do mês para o contador. Só anota; não decide quem precisa de nota.
- **Deslocamento** (`despesasDoKm`, `custoMedioPorKm`): o custo do período é o que foi pago, e nada além. A média por km é
  o combustível — das viagens e o lançado em Despesas por quem registrou km — dividido por todos os km; cada viagem
  leva a parte dela. Combustível de quem não registrou km aparece à parte, senão encareceria o km dos outros.
- **A receita sai de `fichaFinanceira(cliente, doc, precoPorChave)`, e de nenhum outro lugar.**
  Setor de cobrança, Indicadores, Receitas, Painel estratégico, Indicadores financeiros, MEI e
  relatórios leem a ficha (direto, ou por `resumirAtendimentos`/`receitaDoPeriodo`). Antes cada
  tela somava do seu jeito e nenhum total batia. A ficha diz:
  - **valor**: lançado no Setor de cobrança → registro da vistoria → preço de tabela (`origemValor`);
  - **realizado**: vistoria finalizada (existe registro em `docs`) ou documentação pronta;
  - **faturado**: realizado **ou já pago** — o "Pago" confirmado pelo Atendimento conta na hora,
    sem esperar vistoria nem laudo. O resto é **previsto** e não entra no MEI nem no resultado;
  - **pago**: só `cliente.pagamento` (o backend espelha o registro da vistoria para o cadastro);
    `divergente` aponta caso antigo em que só o registro dizia Pago;
  - **recebido, falta e pagou a mais**: `saldoDoCliente` (`dinheiro.js`), da lista de pagamentos;
  - **datas**: `dataServico` (competência). O caixa conta **cada pagamento no mês em que entrou**
    (`movimentosDe`), e devolução como saída no mês dela.
- **"A receber" tem uma conta só**: `contasAReceber` (feito e não quitado, vistoria e ART/TRT, sem cancelado, base
  antiga nem visita que não aconteceu). Quatro telas mostravam quatro números para a mesma pergunta.
- **Pagamentos do cliente** (dez/2026): cada pagamento é uma linha (`cliente.pagamentos`; ver o CLAUDE.md do
  backend). Na `LinhaCobranca`, depois da primeira baixa, `ListaDePagamentos` mostra o que entrou, com o que falta
  ou passou, e registra outro pagamento, devolução, correção e "Desfazer" (com motivo), mais o histórico de quem
  mexeu. Toda gravação sai pelo objeto `Pagamentos`, que já atualiza o cadastro na tela — não use `updCliente` para
  dinheiro. 409 `confirmar` vira pergunta e reenvio.
- Setor de cobrança: filtros **Pagou a mais** e **Cancelados com valor pago** (dinheiro que pode ter de voltar), com
  aviso no sino. Pago antigo sem data nasce com o campo vazio — preencher "hoje" inventaria a data. A aba **Antes
  da vistoria** lista o que ainda não chegou à hora da visita, para registrar pagamento antecipado — inclusive quem
  não tem técnico nem data. A busca procura no filtro aberto e, sem ninguém nele, em todos os outros (a tela abre em
  "Falta lançar", e a resposta "Nada nesta situação" fazia parecer que era preciso agendar para cobrar).
- **Cancelados com valor pago** mostra também o recebido **negativo** (devolveu mais do que entrou), com o aviso e o
  "Desfazer" na linha da equipe: ele desce o recebido do mês e não aparecia em lista nenhuma (27/12/2026).
- **A sugestão de valor também é a ficha.** `sugestaoDeCobranca(cliente, doc, precoPorChave)` devolve
  o que a ficha usaria sem lançamento — registro da vistoria → preço de tabela (cada serviço pelo seu preço, no valor do
  dia do pedido: `precoNaEpoca`; revistoria sem preço próprio fica em "Falta lançar") — e a origem, que a linha mostra embaixo do
  campo. O campo já nasce preenchido e **Lançar** confirma sem editar; campo vazio não grava R$ 0
  (cortesia se lança digitando 0). Os totais da tela (cobrado, recebido, a receber) saem da ficha
  completa, com registro e tabela (`indexarPrecos`, nome normalizado).
- O **Atendimento lê a tabela de preços** (`carregarPrecos`, `GET /api/precos-empreendimento`).
  Se o servidor recusar, a tela só fica sem a sugestão (aviso no console, nada na tela). Como ele
  recebe de `/api/docs` só os registros de documentação, a sugestão dele nas vistorias vem da
  tabela; a da Gerência, que tem os registros, pode vir do registro da vistoria.
- **Base antiga** (`ehHistorico`) sem valor fica num filtro próprio do Setor de cobrança, fora do
  "Falta lançar" e do sino — não é fila do Atendimento. Selo cinza "Base antiga · sem valor".
- **ART/TRT** se lança no card da Documentação (`CardDocumentosArt`), com a mesma `LinhaCobranca` em
  modo `compacto`: valor sugerido, situação, data e forma. Antes era só o seletor Pendente/Pago.
- Nada decide regime tributário. O limite do MEI é o configurado; os campos do Simples são só guardados.
- **O número do MEI sai de `situacaoMeiDoAno`** (faturamento do ano, limite, projeção): o painel
  Situação Tributária e o aviso por e-mail usam a mesma conta. `Fin.projecaoMei` estica o ritmo do
  ano até 31/12 (só no ano corrente, com 30+ dias corridos) e diz o mês em que o limite estouraria.
- **Aviso do limite por e-mail** (`useAvisoLimiteMei`, chamado no `AppInterno`): uma vez por sessão da
  Gerência, quando clientes, docs e preços terminam a primeira carga, manda o faturamento do ano para
  `POST /api/financeiro/aviso-mei`. O servidor lembra a faixa já avisada (80/90/100/120%) e só manda
  e-mail na nova; a tela mostra um `notify` quando isso acontece. Falha aqui fica só no console.
- **Folha de pagamento nas despesas** (Relatórios e Indicadores financeiros): grupo próprio no relatório
  (`Fin.ehFolhaDePagamento`: origem `folha`/`tecnico`, ou Vistoriador, Salário e extras, Pró-labore e Encargos
  lançados à mão) — também é a pasta do ZIP do contador. O que a Folha ainda mostra **a pagar** no período soma
  às despesas (`useFolhaEmAberto`, um `GET /api/folha` por mês, só até o mês corrente); o pago já é despesa e
  não entra de novo. A exportação para a contabilidade continua só com despesa paga.
- **O custo do técnico conta no mês da vistoria** (`despesasNoResultado` no App.jsx, `Fin.dataNoResultado`): em Indicadores
  financeiros e Relatórios, o pagamento da Folha (vistoria, salário e extras) pesa no mês do trabalho (`despesa.folha.competencia`),
  não no dia em que o dinheiro saiu. Antes, agosto pago em setembro dava margem de 100% em agosto e custo sem receita em
  setembro. Com a base "recebido" os dois lados são caixa e vale o dia do pagamento. Nota, comprovante, lista e ZIP do contador
  continuam pela data da despesa, e a tela explica a diferença. Pagamento digitado à mão em Despesas fica na data digitada.
- **Rentabilidade** (`calcularRentabilidade`): o técnico entra vistoria a vistoria. Do pagamento da Folha, a parte das vistorias não
  entra de novo e o resto (salário, extras) é custo da empresa, no rodapé (`Fin.partesDaFolha`). Vistoriador pago à mão, com
  as vistorias marcadas na Folha como já pagas, também vai para o rodapé.
- **Taxa da ART em Receitas** (`CardReceitaEstimada`): a de cada documentação é a despesa do cadastro, e não o valor de hoje ×
  quantidade. Documentação pronta sem a despesa entra sem custo, e a tela diz quantas são.
- **Situação Tributária mês a mês** (`PainelSituacaoTributaria`): faturamento por mês desde a data de abertura do
  CNPJ (o que veio antes fica numa linha à parte, fora do MEI), acumulado contra o limite repartido pelos meses
  de atividade, e a preparação para ME: receita e folha paga dos últimos 12 meses (ou desde a abertura), média
  × 12 contra o teto da ME e Fator R. Referências em `LIMITE_ME_PADRAO` e `FATOR_R_REFERENCIA` — só mostradas.
  A tabela vai até o último mês do ano com valor (serviço pago que ainda vai acontecer conta no mês do serviço): parando no
  mês atual, o acumulado não chegava ao total do ano. Ano anterior ao CNPJ não tem limite nem tabela, só o aviso.

**Controle financeiro** (`src/controle-financeiro.jsx`, arquivo próprio como a Rede Nacional):
- `AbaArtsVistoria` (módulo `arts`, Gerência, Documentação e Atendimento): ART múltipla de vistoria por
  empreendimento — quem está sem ART (do pré-cadastro em diante), emitir ART (até 50 pessoas,
  30 dias da emissão, taxa do ano) ou incluir numa ART vigente com vaga. Cada ART vira despesa no servidor.
  Excluir a ART lançada por engano (some junto a despesa): Gerência e Atendimento.
  **ART individual**: com gente marcada, emite uma ART por pessoa (construtora que não aceita a
  coletiva); a linha mostra o selo "Individual" e o nome no lugar da ocupação, e ela não entra na
  "Economia vs. individual".
- Serviços no cadastro público (28/12/2026): `EscolhaDeServico` pergunta a situação da pessoa e cada serviço abre a sua tela
  (`ApresentacaoDoServico`, textos em `TELA_SERVICO`). A tela aberta fica em `history.state.fnServico`: o "voltar" cai na escolha.
  O valor gravado continua o de `SERVICO_OPCOES`; "Documentação ART/TRT" aparece como **ART/TRT de
  reforma**. No card do pedido
  (`CardDocumentosArt`), **Mudar para Vistoria** chama `converterParaVistoria` (rota do backend).
- `AbaFolhaPagamento` (Financeiro › Folha de pagamento, só Gerência): por mês, vistoriador pela
  regra 100/80 calculada **no servidor**, salário fixo do Atendimento (R$ 400) e extras. "Pagar"
  vira uma despesa; o comprovante se anexa ali mesmo (`fin.anexar`). `SalariosFixos` muda o valor
  de alguém, inclui ou tira da folha fixa. Nada disso aparece para o atendente ou o técnico.
  **Fechamento do dia**: o vistoriador recebe no fim de cada dia — escolhe o dia, paga, anexa o
  comprovante na mesma linha. "Marcar o mês todo como pago" (mês já pago fora do sistema) registra
  um pagamento por dia para cada vistoriador. O pagamento sempre vira despesa: a caixa "Lançar como
  despesa" saiu em dez/2026, porque só servia para contar duas vezes ou nenhuma. Em `SalariosFixos`
  a mudança de valor vale a partir do mês escolhido; os anteriores ficam como estavam.
- `AbaDespesasFixas` (Financeiro › Despesas fixas, só Gerência): o que se paga todo mês — telefone, marketing, DAS…
  Por mês do vencimento: paga / a pagar / vencida, "Pagar" com valor, data, forma e o comprovante (`CampoComprovante`,
  na hora ou depois, na mesma linha) e "Desfazer" (a despesa vai para a Lixeira). Cadastro com modelos prontos (`MODELOS_FIXA`).
  O pagamento é despesa comum (`fixaId` na lista de Despesas mostra "Despesa fixa · mês"). O quadro vermelho no topo
  lista as atrasadas de **outros** meses; "Abrir MM/AAAA" muda o mês e já abre o pagamento. De mês que passou, a data
  nasce vazia, com "No vencimento" e "Hoje": sugerir uma delas punha a despesa no mês errado.
- **A folha é despesa fixa automática** (pedido da Gerência, 27/12/2026: "as despesas será só algo extra, a folha já entra").
  `FolhaNasFixas`, em Despesas fixas, mostra cada pessoa pelo `GET /api/folha`, e "Pago"/"A pagar" somam com ela. A aba
  Despesas lista só as avulsas (`Fin.lancadaPelaFolha` fica de fora) e diz onde a folha está. `subcategoriasParaLancar` tira
  Vistoriador e Salário e extras do que se lança à mão. Relatórios, Indicadores e a planilha do contador não mudaram:
  a folha já entrava neles uma vez só.
- Não existe mais custo fixo por empreendimento: a coluna saiu de Preços por empreendimento e a
  Rede Nacional mostra o valor do técnico pela regra do dia (`valor_tecnico_regra`).
- `CardValoresCustos` (Configurações Fiscais): valores do técnico, da ART e o salário fixo do Atendimento. Cada mudança
  tem a data em que começa e pode ser desfeita. Em Receitas, o preço novo vale para pedidos a partir de um dia, ou
  ("digitado errado") corrige o período atual. Regras no servidor: "Valor com data de início", no CLAUDE.md de lá.
- Trocar a função de alguém (Usuários e Colaboradores) pede confirmação.
- `useCustosOperacionais`: o que `CardReceitaEstimada` usa para custo de técnico e de ART — a
  regra não se repete no front.
- Financeiro › **Conferência de pagamentos** (`AbaConferenciaPagamentos`, no App.jsx): "Pago" só no
  registro, pago sem data, pagou a mais ou pagou e cancelou, realizado sem valor lançado e o que está a receber.
- Financeiro › **Prestação de contas** (`src/prestacao-contas.jsx`, item `fin-prestacao`, dez/2026): o que entrou por dia, por
  mês (12 meses) e por forma, as tarifas do Mercado Pago, e os arquivos do mês (PDF, planilha e um .zip com os dois e
  todos os comprovantes). **Tudo sai de uma lista só**, `linhasDeRecebimento` (App.jsx), feita do `receitaDoPeriodo` "pelo
  recebido": um total calculado à parte é o que fazia uma tela não bater com a outra. A planilha e o ZIP da Conciliação
  são os mesmos. "Pelo Mercado Pago" na forma separa o Pix que paga tarifa do que caiu em outra conta. O gráfico
  (`Colunas`) é desenhado na largura da tela: com `viewBox` fixo as letras sumiam no celular.
- Financeiro › **Conciliação Mercado Pago** (`AbaConciliacaoMercadoPago`, item `fin-conciliacao`, no
  App.jsx): por mês, o extrato da conta do Mercado Pago (`GET /api/financeiro/conciliacao`) contra os
  cadastros. Primeiro o que pede ação: **entrou sem link** (Pix na chave — o Mercado Pago **não manda
  o nome** de quem paga Pix na chave, só o banco; a sugestão vem, nesta ordem, do CPF do pagador (só
  no link), da baixa à mão no **mesmo dia e valor** (qualquer forma, fora quem já tem pagamento do
  Mercado Pago — `clientesComPagamento`), da baixa à mão como "Mercado Pago" de mesmo valor e do valor
  em aberto da ficha, ou busca por nome/CPF; "Vincular" manda só o id do pagamento e o cadastro),
  **link pago sem baixa** ("Dar baixa"), quem pagou a mais, devoluções e baixa à mão como "Mercado Pago" sem
  pagamento. **"Não é de cliente"** (com motivo) tira da lista o que não é: sem essa saída a pendência nunca
  zerava. Pendência de outro mês aparece no topo, com atalho. Conferidos ficam recolhidos. **Planilha do mês para o
  contador**: `receitaDoPeriodo` em caixa, uma linha por pagamento e por devolução (qualquer forma, mais outras
  receitas recebidas), com tarifa, líquido, número do pagamento do Mercado Pago e linha de total.
- Despesa com `origem` foi lançada pelo sistema (técnico, ART, tarifa do Mercado Pago): o valor
  não se edita (`ModalDespesa` trava o campo; o servidor recusa).

**Cobrança pelo Mercado Pago: Pix e link** (`src/cobranca-mp.jsx`, dez/2026). `useCobrancaMp` é chamado uma vez por tela
(Setor de cobrança e Documentação › TRTs de reforma) e desce por `mp` até o `BlocoCobrancaMp`, dentro de `LinhaCobranca`:
"Gerar Pix" ou "Gerar link" (`POST /api/cobrancas` com `tipo`, sempre no valor que falta), WhatsApp e cancelar. Só
Gerência e Atendimento. Um cadastro tem **uma** cobrança aberta por vez: gerar uma tira a outra do ar.

- `JanelaPix` (QR Code, código, dois botões de WhatsApp) mora no hook, e não na linha: quando o Pix cai a linha muda de
  lista, e a janela sumiria antes de alguém ler "Pago". Aberta, pergunta ao servidor a cada 12 s
  (`GET /api/cobrancas/:id/detalhe`); já pago, a resposta traz o cadastro como ficou e a lista troca junto.
- WhatsApp em duas mensagens de propósito: no celular se copia a mensagem inteira, então o código vai sozinho.
- Portal: `PagamentosDoCliente`, no card "Pagamentos". O botão de copiar vem antes do QR Code (quem está no celular não
  tem como apontar a câmera para a própria tela) e, na volta do banco, a tela confere sozinha (`?conferir=1`).
- Link: a volta do Mercado Pago cai em `?cobranca=<id>` (`PaginaRetornoCobranca`, rota pública).
- Quem dá baixa é sempre o servidor. A tela só lê.
- `BotaoComprovante`: baixa o PDF do servidor (`/api/comprovantes-mp/<número do pagamento>`). Está na lista de pagamentos
  do cliente (o da FN, com a tarifa, e o do cliente), na janela do Pix já pago, nos conferidos da Conciliação e no portal.

**Contas de recebimento e comprovante do Pix** (`src/recebimentos.js` no backend). A FN também recebe
numa conta secundária sem integração; a conferência dela é o comprovante do Pix. Todo dinheiro de
cliente em qualquer conta é faturamento da FN (a ficha não olha a conta) — a conta só diz em que
extrato conferir. O sistema não escolhe a conta nem desvia link: os links saem sempre da PJ.

- Estado num lugar só (`recebimentosEstado` + `useRecebimentos`, perto de `useFinanceiro`): contas e a
  lista de comprovantes, carregadas uma vez pelo `AppInterno` (Gerência e Atendimento). Cada linha do
  Setor de cobrança lê dali — buscar em cada linha seriam dezenas de pedidos iguais.
- `CamposPagamento`: com Pix, transferência, boleto, cartão ou "Outro", aparece **"Caiu em qual conta"** (na
  devolução, "Saiu de qual conta"), uma por pagamento; Pix e transferência não salvam sem conta. Dinheiro limpa;
  "Mercado Pago" (o link) já grava a PJ no servidor. Depois da baixa salva, `BlocoComprovanteRecebimento`
  anexa/abre/remove o comprovante; na conta conferida por comprovante, sem arquivo aparece o aviso.
- Conciliação Mercado Pago: "Recebido no mês por conta" (por pagamento, na data de cada um), o quadro
  **"Contas conferidas pelo comprovante"** (fora do bloco do Mercado Pago, aparece mesmo se a consulta
  falhar) com quem está sem comprovante (entra em "Precisa de conferência"), a planilha com as colunas
  **Conta de recebimento** e **Comprovante**, e **Comprovantes do mês (.zip)**, uma pasta por conta.
- Configurações Fiscais › `CardContasRecebimento`: cadastrar conta e desativar/reativar (a PJ é fixa).

## Gerência › Indicadores

Todos os indicadores numa tela só (pedido da Gerência, 22/12/2026), em `AbaGerenciaIndicadores`:
como a FN está agora (não muda com o período), filtro de período, vistorias em gráficos, ritmo,
serviços e dinheiro, FN Home, empreendimentos e os blocos do Painel estratégico que não repetem o
que já apareceu (`dentroDosIndicadores`). O Painel estratégico continua no menu, completo.

- Vistoria conta quando está **feita** (tem laudo, ou é da base antiga) ou **agendada**; pedido na fila
  de espera fica fora dos gráficos. A regra é `paraGrafico`; "Atendimentos", em Serviços e dinheiro,
  inclui a fila, e por isso é maior.
- Os gráficos se filtram entre si, e cada um ignora o próprio filtro (senão não há com o que comparar).
- Data a mais de `MESES_DATA_DISTANTE` meses conta no total e não entra no gráfico do tempo.
- ART de reforma se conta por `pedidosDeArtPorSituacao` em toda tela; a base antiga aparece à parte ("Fora destes números").
- A espera até a vistoria ignora a base antiga: o "criado em" dela é o dia da importação.
- "Pedidos cancelados" conta pelo dia do **pedido** (quem cancela antes de agendar não tem dia de vistoria), e
  "Vistorias por dia de trabalho" só os dias até hoje.
- Prédio se agrupa por `agruparPorEmpreendimento` (sem os cancelados, com a grafia mais usada): a mesma conta na
  Visão geral, aqui e no Painel estratégico.
- Os blocos do Painel estratégico são de todo o período, menos "Qualidade técnica", que segue o filtro
  (`usePatologiasDosLaudos`, só laudos aprovados, pelo dia da vistoria). Por isso o `children` da tela é uma
  função que recebe o período.
- Cada número aparece num lugar só: a fila de aprovação fica na Visão geral, logo abaixo dos números do dia.

## Empreendimentos do cadastro público

Gerência → Empreendimentos (`src/empreendimentos-lista.jsx`, `AbaEmpreendimentosCadastro`): onde a
Gerência adiciona, corrige e desativa o que o cliente escolhe no "Cadastre-se" (`AbaCliente`, que lê
`GET /api/empreendimentos-ref`). Salvou, aparece no formulário. A lista junta a planilha do Drive e os
adicionados aqui; os da planilha só se desativam e ganham tipologias aqui — nome e construtora se
corrigem na planilha, senão a sincronização desfaria. Toda gravação recarrega `empreendimentosRef` do
App, a mesma lista de Preços por empreendimento e Importar base. O "Remover" de Preços manda o nome
na querystring: o servidor não lê corpo de DELETE, e por isso ele nunca tinha funcionado. Regras no
backend: `src/empreendimentos-cadastro.js`. "Padronizar" um nome troca também em registros, ARTs, contas e
rascunhos de contrato, e avisa se o nome velho continua na lista do formulário. Preços mostra o prédio que está com
dois nomes e dois preços (o servidor já não deixa criar o segundo). Na carga por planilha, repetido é o mesmo serviço
na mesma unidade (`mesmoAtendimento`): vistoria e ART, ou dois apartamentos do mesmo dono, entram os dois.

## FN Home · Produtos do Mercado Livre

`src/fn-home-mercadolivre.jsx`, arquivo próprio como a Rede Nacional (recebe `apiFetch` por prop).
Produtos que a **própria FN** indica com o link de afiliado dela; a compra é no Mercado Livre e a
comissão só aparece no painel de afiliados de lá. Backend: `src/afiliados-mercadolivre.js`.

- **Gerência → FN Home → Produtos Mercado Livre** (`AbaProdutosMercadoLivre`, sub `fn-home-ml`):
  - **Botão "Enviar ao FN Home"** (favorito do Chrome, arrastado da tela): a API do Mercado Livre só
    libera foto e preço de produto de catálogo (`/p/`); produto de vendedor (`/up/`) e anúncio dão
    403 e a página não abre pelo servidor. O favorito roda na página aberta no Chrome de quem está
    logado (`lerPaginaParaOFnHome`, vira código por `toString()` — tem de ser autossuficiente e em JS
    simples), lê nome, foto, preço, "De" e o `meli.la` se já gerado (classes `ui-pdp-*`/`andes-*`,
    com og:*, `itemprop="price"` e JSON-LD de reserva) e abre o sistema com `#fn-home-ml=<json>`.
    Ao carregar, o módulo guarda isso em `sessionStorage` e limpa o endereço; o App abre a Gerência
    nessa tela e ela preenche, com a API só para a categoria. O que chega é filtrado
    (`limparRascunho`: página/link do Mercado Livre, foto do `mlstatic`, preço número) e só preenche.
    O `href` é posto pelo DOM, porque o React avisa sobre `javascript:` em prop. Testado contra páginas
    que imitam a do Mercado Livre — a de verdade pede login para quem não está logado.
  - **Preencher**: o primeiro campo recebe o endereço da **página do produto** (colar já dispara) e
    chama `POST /api/afiliados/mercadolivre/preencher`, que devolve nome e categoria sempre e foto e
    preço só de produto de catálogo, com o aplicativo da FN no Mercado Livre configurado no servidor. Preenche por cima o que
    veio e mostra os avisos do que faltou; não salva. O link curto (`meli.la`, `/sec/`) colado ali vai
    para o campo do link de afiliado — o servidor não consegue abri-lo. Página colada no link de
    afiliado ou na foto ganha o botão "Usar este endereço para preencher".
  - O link de afiliado continua à mão (o Mercado Livre não tem API para afiliado). Avisa, sem travar,
    quando o link não parece o do portal (`/sec/`, `/social/`, `meli.la`) — link da página do produto
    abre o mesmo anúncio e não paga comissão.
  - **Importar planilha** (`src/fn-home-importar-planilha.jsx`, botão em "Produtos cadastrados"; nov/2026,
    300 itens natalinos): .xlsx (lido no navegador, sem biblioteca — zip + `DecompressionStream`, primeira aba
    com cabeçalho de nome e link) ou .csv. **Só entra quem tem link de afiliado** (pedido da Gerência: "só o
    que vai me dar retorno por venda"): linha só com a página do produto ou com link de busca não é
    cadastrada nem oculta — fica listada com o link para gerar o meli.la, e entra quando a planilha voltar
    com a coluna preenchida. Produto já cadastrado sem afiliado que chega com meli.la recebe o link e vai ao ar
    (casa pelo link ou pelo nome). Foto e preço do catálogo (/p/) vêm do Preencher; no 429 (60 por 10 min)
    espera e continua. Só usa as rotas que já existiam. Na lista, produto sem link de afiliado tem o selo
    "Falta link de afiliado", e pô-lo no FN Home pede confirmação.
  - Foto por endereço https ou arquivo (reduzido a 600 px). Preço conferido há mais de 14 dias fica em
    amarelo; "Conferi hoje" renova a data sem mudar o valor.
- **Vitrine** (`SecaoOfertasMercadoLivre`): dentro de `SecaoParceirosVitrine` na aba FN Home — vale para
  `?pagina=fn-home` e para o portal do cliente. Fora do carrinho. Some se não houver produto ou se a
  API falhar. O botão é o link do Mercado Livre direto; o clique é avisado à API sem esperar resposta.
  Cada card mostra a data do preço, e o rodapé diz que é link de afiliado e que entrega e garantia são
  do Mercado Livre e do vendedor. Busca (sem acento), categorias com contagem numa fileira que rola
  de lado — com **barra de rolagem visível e setas ‹ ›** nas pontas (só aparecem quando há o que ver
  daquele lado, e somem em tela de toque): sem elas, quem usa mouse não chegava às últimas categorias
  (nov/2026) —, e 24 produtos por vez com "Ver mais". **A aba FN Home não mostra cartão de parceiro**
  (`SecaoParceirosVitrine`): o cartão "FN Home · Catálogo de móveis e decoração" saiu a pedido da
  Gerência (out/2026); o carrinho só aparece ali se já tiver item. O título da área é "Loja FN Home"
  e o texto diz que ela é aberta a todos, sem ser cliente.
- **Loja grande, com a cara do site** (out/2026, pedido da Gerência): `?pagina=fn-home` tem 1160 px de
  largura (o FN Clube segue em 780), abre com a faixa azul `FaixaLojaFnHome` (título e a proposta em três
  pontos) e mostra só a grade de produtos, sem as abas. No portal do cliente a loja vem com a faixa em
  versão compacta e ocupa até 1100 px, mais que o resto do portal (720): a margem negativa calculada
  centraliza — `justifySelf: "center"` vazava só para a direita. Os tamanhos dos cartões ficam nas
  classes `fnh-*` do `<style>` de `SecaoOfertasMercadoLivre`: ~210 px no computador, duas colunas abaixo
  de 640 px.
- **No portal do cliente a loja vem sem as abas** (`tipoInicial="produto"` + `semAbas`): o FN Clube tem
  seção própria logo depois dela (ver "Portal do cliente: FN Clube, FN Reforma e a documentação da
  reforma", abaixo), e o cabeçalho tem o botão "Loja FN Home", que rola até ela (`#loja-fn-home`). **Quem acabou de se cadastrar** pelo
  "Cadastre-se" entra com a confirmação do cadastro e a loja no topo da página, antes de "Meu
  atendimento" (`recemCadastrado`: o `AbaCliente` chama `onLogin(sessao, { recemCadastrado: true })`, o
  `App()` guarda só na memória — um F5 devolve a loja ao fim da página). Pedido da Gerência (out/2026).
  O site institucional também mostra uma amostra dos produtos (seção FN Home de lá).
- Os parceiros do FN Home (empresas, portfólio, carrinho) continuam no FN Projetos → Casa Pronta.
- O cadastro tem **"Sua comissão (%)"** (opcional): o percentual do portal de afiliados, só para a
  conta de quanto a FN ganha por venda.
- **"Você ganha R$ X por venda" em cada item da lista** (`BlocoComissao`, pedido da Gerência em
  31/10/2026): preço × a % informada ou, sem ela, a **estimada** pela tabela do Mercado Livre para a
  categoria do produto lá (`comissao_tabela`, que o servidor manda pronta — ver
  `comissao-mercadolivre.js` no backend). Tocar no quadro abre a % para digitar ali mesmo (PATCH só de
  `comissao_percentual`; em branco apaga e volta a estimativa). A conta é `comissaoDoProduto`, a mesma
  do Financeiro do FN Home, que também mostra a estimada como "tabela do ML"/"estimado". A categoria do
  Mercado Livre (`categoria_ml`) vem do Preencher (vai no salvar só quando veio agora) ou o servidor a
  busca pelo nome em segundo plano; enquanto busca, a lista se recarrega sozinha (até 8 vezes).
- **Foto no quadro certo** (31/10/2026): a moldura `.fnh-foto` tem tamanho fixo (quadrada, da largura
  do cartão) e a foto fica por cima dela em `position: absolute`, sem ocupar espaço. Com a foto dentro
  de uma grade com `aspect-ratio`, foto alta (garrafa, cadeira) esticava a moldura e a linha inteira —
  o cartão vizinho ganhava um vão entre o nome e o preço, e no iPhone a foto vazava por cima do
  "Comprar". Foto que não abre vira o ícone (`FotoDoProduto`). A miniatura da lista (`Miniatura`)
  segue a mesma ideia — dentro de grade, a foto alta saía cortada.
- **Loja na página de entrada** (`PortalCliente`, a do "Cadastre-se"; nov/2026, pedido da Gerência:
  "divulgue melhor a FN Home"): logo abaixo de "SOU CLIENTE — ENTRAR" vem `DestaqueLojaFnHome` (em
  `fn-home-mercadolivre.jsx`) — faixa azul com "Tudo para equipar o seu imóvel", o total de produtos, "até
  X% OFF", quatro produtos (maior desconto primeiro, só com foto https) e "Ver a loja FN Home — N ofertas".
  Os cartões levam à loja (`?pagina=fn-home`), não ao Mercado Livre. Some sem produto ou com a API fora.
  Na barra azul, "FN Home · Loja" virou uma pílula amarela.
  O fim da página não tem mais o card **"Benefícios Exclusivos FN"** (logos dos parceiros, só o do FN
  Home): saiu a pedido da Gerência (nov/2026), junto com o modo `somenteLogos` da
  `SecaoParceirosVitrine`, que só existia para ele.
- **Descontos em destaque** (nov/2026, pedido da Gerência: "os descontos que a loja fornece na
  propaganda deles"): `ofertaDe(p)` junta o "De" riscado (`preco_de` maior que o preço) e o texto do
  anúncio (`desconto_texto`, "7% OFF no Pix"); o percentual do texto manda quando os dois existem, e sem
  nenhum dos dois não há oferta — nada é inventado. Na loja: faixa "N produtos em promoção — até X% OFF"
  (abre o filtro), chip **"Em promoção (N)"** antes das categorias, produtos com desconto primeiro (o
  maior na frente; o resto na ordem de sempre), selo vermelho `-X%` na foto (`COR_OFERTA`), "De R$"
  riscado, o texto do anúncio em verde e "Economize R$ X" quando há "De". O texto vai inteiro porque
  "-7%" sem o "no Pix" prometeria o desconto no cartão. No cadastro: campo **"Desconto do anúncio"**.
- **Loja para o técnico mostrar ao cliente** (nov/2026, pedido da Gerência: "uma aba … para que eles
  possam mostrar aos clientes"): o vistoriador tem o módulo `loja` ("Loja FN Home" na barra de cima, entre
  Laudos e Despesas), que abre `AbaLojaParaCliente` (em `fn-home-mercadolivre.jsx`): caixa azul com
  "Enviar pelo WhatsApp" (`wa.me` com a mensagem e o link `fnedificacoes.com.br/fn-home`; com o número do
  cliente — 10/11 dígitos ganham o 55 — abre a conversa dele, sem número o WhatsApp pede o contato) e
  "Copiar link", mais a loja inteira (`SecaoOfertasMercadoLivre separar={false}`). Só leitura: nada de
  cadastro de produto, e o clique no "Comprar" conta como qualquer clique da vitrine.

## Portal do cliente: FN Clube, FN Reforma e a documentação da reforma

Pedido da Gerência (nov/2026): o FN Clube ao lado da FN Home, a FN Reforma no portal mesmo antes de
funcionar, e a Documentação ART/TRT dita com todas as letras como a **da reforma**.

- **Cabeçalho do `PainelCliente`**: Loja FN Home, FN Clube (só com o Clube ativado pela Gerência — ver
  "Ativar ou ocultar" em FN Clube, abaixo), FN Reforma e Sair, cada botão rola até a sua
  seção (`irPara`, que desconta a altura do cabeçalho fixo — no celular ele tem duas linhas, e o
  `scrollMarginTop` fixo escondia o título). O cabeçalho tem 1100 px (a largura da loja), não 720: em 720
  o nome e os quatro botões desciam para uma segunda linha. No celular os botões ficam só no ícone e
  dividem a linha com o nome (`.cabecalho-cliente`, que só existe no portal do cliente: o nome quebra
  em duas linhas antes de o "Sair" ir parar numa terceira).
- **FN Clube** (`#fn-clube`): a mesma `SecaoParceirosVitrine`, com `tipoInicial="servico"` e `semAbas`.
  Sem parceiro de serviço na vitrine, o título ganha o selo "Em breve" (`SeloEmBreve`) e, no lugar de
  "Nenhum parceiro disponível", vem `AvisoFnClubeEmBreve` (em andamento, estreia em breve, "tudo o que o
  seu imóvel precisa em um só lugar"). O primeiro parceiro aprovado toma o lugar do aviso sozinho — vale
  também para `?pagina=fn-clube`. A seção começa "carregando" para o aviso não piscar antes da lista.
  O carrinho: na seção do FN Clube só aparece com parceiro ou com item; com `semAbas`, a loja nunca o
  mostra (cada seção tem o seu `useCarrinho`, e duas cópias na mesma página se desencontrariam).
- **FN Reforma** (`#fn-reforma`, `SecaoFnReforma`): diz que ainda não está funcionando, mas que vai
  atender, e já recebe o pedido — o que fazer (as categorias do FN Casa Pronta, `lib/casa-pronta.ts` do
  fn-reformas, na mesma ordem), detalhes, para quando e, com mais de um imóvel, qual. **Não há rota no
  backend**: o botão é um link `wa.me` para o WhatsApp do atendimento (o do rodapé) com a mensagem pronta,
  nome e imóvel do cadastro. Nada fica gravado no sistema. Quando a FN Reforma abrir, troque por um POST
  na API e dê à Gerência a lista dos pedidos.
- **"Vai reformar?"** (`#documentacao-reforma`, `CardDocumentacaoReforma`): era o "Precisa de mais um
  serviço?" — o cliente não entendia que a ART/TRT dali é a da reforma do imóvel. Mesma regra para
  aparecer (com atendimento e sem documentação pedida) e o mesmo `nova-solicitacao`. A lista do que o
  cliente recebe é a que o portal já promete quando a documentação fica pronta (`STATUS_ATENDIMENTO_INFO`:
  documentação assinada e placa de identificação de obra) — não prometa ali o que a equipe não entrega.
  A frase da NBR 16.280 fica no que a norma pede (reforma comunicada ao síndico antes de começar, com o
  responsável técnico). O imóvel só aparece quando o cliente tem um só: com mais de um, quem escolhe de
  qual cadastro saem os dados é o servidor. A FN Reforma tem um link para este card enquanto ele existir.

## FN Clube (parceiros com desconto para cliente FN)

`src/clube-fn.jsx`, arquivo próprio como o FN Home (recebe `apiFetch` por prop). Pedido da Gerência
(nov/2026): parceiros homologados que dão desconto exclusivo — restaurantes, farmácias, academias,
terapias, lanchonetes… — junto com os colaboradores do Casa Pronta. Backend: `src/clube-fn.js`.

- **Ramo** de cada parceiro de serviço (`RAMOS_CLUBE`: chave, rótulo e ícone; as chaves são as do
  backend). Campo `SeletorRamo` no cadastro manual (`ModalCriarParceiroManual`, obrigatório para
  serviço), na tela do convite (`TelaCadastroParceiro`, obrigatório), no "Completar meu perfil" do
  parceiro e no perfil de venda da Gerência. A lista de parceiros mostra o ramo, ou "sem ramo no
  Clube" em âmbar (esse só aparece em "Todos").
- **Vitrine** (`VitrineClubeFn`, dentro de `SecaoParceirosVitrine` na aba FN Clube; a vitrine só de
  logos não mudou): total e "descontos de até X%", busca sem acento, ramos com contagem (quebram linha
  no computador, rolam de lado no celular) e cartões com o benefício em vermelho e selo `-X%` quando o
  texto tem percentual — o texto vai inteiro, porque "-10%" sem "na mensalidade" prometeria mais. Quem
  dá desconto em número vem primeiro. O cartão abre o `ModalBeneficioParceiro` de sempre: o cupom só
  sai para cliente FN logado.
- **Casa Pronta entra sozinho** em "Casa e reforma" (`GET /api/clube/casa-pronta`, que a API lê do FN
  Projetos): empresa, área atendida e o desconto FN de cada serviço, sem preço. O botão é **"Pedir pela
  FN"** (WhatsApp da FN com a mensagem pronta) — o cliente não fala direto com o parceiro, como no
  Casa Pronta. No celular esses cartões ocupam a largura toda (a lista de serviços não cabia em meia tela).
- `?pagina=fn-clube` abre com a faixa `FaixaClubeFn` e tem 1040 px (era 780).
- **Gerência → FN Clube → Parceiros do Clube** (sub `clube-parceiros`): a mesma `AbaGerenciaParceiros`
  da aba "Fornecedores" de Vendas/Atendimento (homologação, convite, prospecção, cupons, comissões),
  que a Gerência tinha perdido quando o Casa Pronta saiu do sistema (set/2026), mais o aviso
  `AvisoCasaProntaNoClube` (quantos entram sozinhos do Casa Pronta, ou que o FN Projetos não respondeu).
  O sino de "parceiro aguardando homologação" agora também avisa a Gerência e leva para essa tela.
- **Ativar ou ocultar** (Gerência → FN Clube → "Ativar ou ocultar", sub `clube-visibilidade`,
  `AbaVisibilidadeClube`; nov/2026, pedido da Gerência: "mantenha oculto pro cliente ainda"). A chave
  mora no servidor (`GET /api/clube/visibilidade`) e vale para todos; **sem escolha gravada, o Clube
  fica oculto**. As telas perguntam por `useClubeVisivel`/`clubeVisivelParaClientes` (em `clube-fn.jsx`,
  uma pergunta por carga de página; sem resposta, oculto). Oculto quer dizer: sem o botão e a seção
  `#fn-clube` no `PainelCliente`, sem o link "FN Clube" na barra da página de entrada e da página
  pública, `?pagina=fn-clube` só com o `AvisoFnClubeEmBreve` e o atalho para a loja, e a avaliação
  (`PaginaAvaliarPublica`) levando a `?pagina=fn-home`. Mostrar pede confirmação; ocultar, não. A aba
  traz a prévia da seção (a mesma `SecaoParceirosVitrine` do portal). Parceiros continuam sendo
  cadastrados e homologados em "Parceiros do Clube", e as rotas de dados continuam abertas.

## FN Home · Financeiro (vendas e comissões)

`src/fn-home-financeiro.jsx`, arquivo próprio (recebe `apiFetch` por prop). Tudo vem pronto de
`GET /api/financeiro/fn-home?de&ate&area` (`src/fn-home-financeiro.js` no backend): a tela não soma nada.
Pedido da Gerência (out/2026): "acompanhar todas as vendas na FN Home… a comissão que vou ganhar de
todos os itens, itens mais vendidos". Três lugares, um componente:

- **Gerência → FN Home → Vendas e comissões** (sub `fn-home-financeiro`) e o lado **"Financeiro do FN
  Home"** da aba **Conciliação Mercado Pago** (`AbaMercadoPago` no App.jsx: duas abas, conciliação e
  FN Home — o carrinho recebe nessa mesma conta). Os dois abrem `AbaFinanceiroFnHome`.
- **Gerência → Indicadores**: `CardFnHomeNosIndicadores` logo abaixo de "Indicadores por período", no
  mesmo recorte (`datasDoPeriodo` converte o período da tela em de/ate). "Abrir o financeiro do FN
  Home" leva à tela inteira (`aoAbrirFnHome`).

Na tela: período (este mês, ano, tudo ou um mês) e área (FN Home, FN Clube, tudo); comissão da FN em
destaque com a variação sobre o período anterior — a **confirmada**; a do Mercado Livre que o painel ainda não
confirmou vem ao lado, em âmbar, e não entra no "fica para a FN" —; vendido, vendas, tarifa do Mercado Pago, "fica para a
FN" (comissão − tarifa), **a repassar** e **a receber** dos parceiros (todas as datas); gráfico de 12 meses
da comissão (uma série, tooltip com o mês inteiro, "Ver em tabela"); mais vendidos; por parceiro;
**comissão de cada item** do catálogo (do item / da categoria / padrão do parceiro, e "você ganha por
venda"); funil do carrinho; orçamentos; Mercado Livre (vendas registradas, comissão confirmada e a
confirmar, cliques e ganho por venda); e a lista de vendas com o acerto:

- Carrinho: a FN recebeu tudo, então o botão é **"Repassei"** (valor − comissão ao parceiro).
- Orçamento: o cliente pagou o parceiro, então é **"Recebi"** (a comissão).
- Os dois mandam `PATCH /api/vendas/:id` `{ statusComissao: "paga" | "pendente" }`, o mesmo de
  Parceiros → Vendas e comissões, e recarregam.
- Venda sem comissão (item sem percentual e categoria fora da tabela do parceiro): `DefinirComissao`, o campo de %
  na própria linha, aqui e em Parceiros → Vendas e comissões. O botão do acerto só aparece depois.
- Mercado Livre: **"Confirmada"** quando o painel de afiliados confirma a comissão
  (`PATCH /api/financeiro/fn-home/vendas-ml/:id` `{ situacao }`).

**Vendas do Mercado Livre não chegam sozinhas** (o Mercado Livre só as mostra no painel de afiliados de
lá). No bloco Mercado Livre, **"Registrar venda"** abre `FormVendaMl`: produto da vitrine ou "Outro
produto", data, quantidade, valor (nasce do preço × quantidade enquanto não for digitado), comissão (em
branco, o servidor usa o % do produto — a tela mostra quanto dá) e situação do painel. A lista do bloco
corrige (lápis) e apaga (com "Sim, apagar"). Enquanto o período não tem venda do Mercado Livre, um aviso
amarelo no topo explica e abre o formulário. O `div` que envolve o bloco (para o `scrollIntoView`) precisa
de `minWidth: 0` — sem isso a tabela larga esticava a coluna do grid e a tela inteira ganhava rolagem lateral.

A comissão do FN Home **não entra** na receita do Financeiro (ficha, MEI, contador).
- `PaginaBeneficiosFn` passou a injetar `estilos` (antes os botões da página pública saíam sem estilo),
  e `BotaoCarrinho` aceita `style` — na vitrine branca o ícone branco do `btn-ghost` sumia.

## Contratos e assinatura eletrônica

`src/contratos.jsx`, arquivo próprio (recebe `apiFetch` e `apiUrl` por prop). Backend em `src/contratos.js`
(regras e decisões no `CLAUDE.md` de lá). Pedido da Gerência (nov/2026): o Atendimento gera o contrato do
cadastro e o cliente assina sem custo — na própria FN ou pelo GOV.BR.

- **Equipe** (módulo `contratos`, Gerência e Atendimento; menu lateral da Gerência em Atendimento ›
  Contratos): `AbaContratos` — lista com filtro por situação (o aviso "N documentos do GOV.BR esperando
  validação" leva ao filtro), **Novo contrato** (`NovoContrato`: busca o cadastro, que é o serviço
  contratado, e escolhe o modelo) e a **ficha** (`FichaContrato`): conferir os campos no rascunho
  (obrigatórios em vermelho), visualizar a prévia, **Liberar** (confirmação: depois não muda),
  **Substituir**/**Cancelar** com motivo, validar o GOV.BR (`ValidacaoGovbr`: triagem automática, baixar o
  PDF enviado, "Abrir validador do ITI", três conferências e aprovar/recusar), arquivos e histórico. A
  Gerência tem ainda **Modelos** (`EditorDeModelo`: versão nova a cada salvar, botões que inserem os
  `{{campos}}`, prévia em PDF) e **Dados da FN** (inclui a imagem da assinatura do representante).
- **Clientes aguardando contrato** (`AgendadosParaContrato`, no topo da aba Contratos; pedido da
  Gerência: o cliente só faz o serviço depois de assinar): todo cliente cadastrado a partir de 17/11/2026
  (data no `aPartirDe` do servidor; cliente antigo não tem contrato) aparece sozinho **assim que chega**
  (desde 18/11/2026 — antes só depois de aprovado), sem o Atendimento buscar, e sai quando assina. Dois
  grupos: **Agendados**, com a data da vistoria e quanto falta ("vistoria amanhã"), e **Clientes novos —
  aguardando agendamento** (`aguardandoAgendamento` do servidor: ainda na Fila de espera), com a data que
  o cliente *pediu* ("a confirmar no Agendamento") e sem prazo, e o botão **Elaborar contrato**. Nos dois,
  a situação do contrato e **Gerar contrato** / **Conferir e liberar** / **Abrir contrato**. Com o
  contrato liberado, **Enviar pelo WhatsApp** (`BotaoWhatsappContrato`, link `wa.me` com
  `mensagemWhatsappContrato`: data da vistoria, número do contrato, passo a passo na Área do Cliente —
  ou o "Esqueci minha senha", para quem ainda não tem senha — e que a vistoria só acontece depois da
  assinatura). Para quem ainda aguarda agendamento a mensagem não diz "agendada" ("recebemos o seu
  pedido… o contrato já está pronto"); a ficha do contrato sabe disso por `cliente.aguardandoAgendamento`.
  O mesmo botão está na ficha do contrato. O número sai do `numeroWhatsapp` do laudo.
  As duas listas da aba se atualizam juntas (`versao` em `AbaContratos`).
- **Ficha do cliente:** `SecaoContratosCliente` no modal "Editar cliente" da aba Clientes (Atendimento e
  Gerência) e no Perfil do cliente da Gerência — contratos do CPF e "Gerar contrato" para aquele cadastro.
- **Portal** (`MeusContratos`, logo depois de "Meu atendimento" no `PainelCliente`; não aparece sem
  contrato liberado): aviso de contrato pendente, situação, Visualizar (o mesmo texto do PDF, em blocos),
  Baixar e **Assinar contrato** → OPÇÃO 1 "Assinar aqui na FN" ou OPÇÃO 2 "Assinar com GOV.BR".
  - FN (`AssinaturaNaFn`): ler até o fim (IntersectionObserver no fim do texto libera o resto), desenhar
    (`CampoAssinatura`: canvas com Pointer Events, `touch-action: none`, traços normalizados que se
    redesenham ao girar a tela; "Limpar assinatura"), aceite, código por e-mail e "Confirmar e assinar
    contrato". O botão diz o que falta enquanto está travado.
  - GOV.BR (`AssinaturaGovbr`): as instruções na íntegra, "Baixar meu contrato", "Acessar GOV.BR"
    (`assinador.iti.br`) e "Enviar contrato assinado" (PDF até 7 MB, em base64 como os demais uploads).
- PDFs vêm em binário com o token (`buscarBinario`); "Visualizar" abre a aba **antes** do download (senão
  o navegador trata como pop-up). Estilos do módulo em `ESTILOS` (classes `fnc-*`; no celular os modais
  ocupam a tela inteira).

## Rede Nacional (FN Nacional)

Módulo `nacional`, em **arquivo próprio**: `src/rede-nacional.jsx` (`AbaRedeNacional`). O
`App.jsx` só o importa e o encaixa (menu lateral da Gerência, barra do `gestor_regional`) e lhe
entrega o `apiFetch` por prop — continua sendo o único caminho para a API. Fala só com
`/api/nacional/*` (ver `src/nacional.js` no backend).

- Papel novo `gestor_regional`: `MODULOS_POR_PERFIL.gestor_regional = ["nacional"]`. O
  servidor filtra tudo pelas regionais liberadas a ele; a tela só esconde as abas que dariam 403.
- A OS é o cadastro do cliente: escalar técnico continua no Agendamento, pelo `updCliente` de
  sempre. Quando o técnico não pode receber a OS, o backend devolve 409 com o motivo, e o
  aviso já aparece pelo `notify` do `updCliente`.
- Origem comercial, nível/situação do técnico e valor do técnico pedem justificativa
  (`ModalJustificativa`, mínimo de 10 caracteres — a mesma regra do servidor).

## Mapa de atuação

Módulo `mapa` (`src/mapa-atuacao.jsx`), no menu da Gerência logo abaixo de Indicadores —
**só da Gerência**: clientes e parceiros por cidade são informação comercial. O site
institucional tem a versão pública (`/api/nacional/mapa-publico`), ligada regional por
regional em Rede Nacional → Regionais → "No site". Dados de
`GET /api/nacional/mapa`: clientes (por CPF), empreendimentos e parceiros ativos por UF e por
cidade, lidos do banco a cada consulta; a tela relê sozinha a cada minuto.

- **Brasil:** desenho estático em `src/mapa-brasil.js`. **Regional:** um arquivo por UF em
  `public/mapas/municipios-XX.json`, baixado só quando a regional é aberta. Os dois vêm da
  malha do IBGE e são refeitos por `scripts/mapas/gerar-mapa.cjs` e `gerar-municipios.cjs`.
- A cidade do cadastro casa com o município do IBGE sem acento nem caixa; o que não casar
  aparece em "Cidades não localizadas" — corrige-se a grafia, não o mapa.
- Cores: calor amarelo → vermelho em até 5 faixas com legenda, e cinza-azulado para "sem
  atuação" (validados para daltonismo). A legenda do mapa regional fica **embaixo**: por cima
  ela cobria a região metropolitana.

## Rotas públicas (querystring, sem login)

O app não usa router; as páginas públicas são interceptadas no começo de `App()`:

- `?portfolio=<id>` — catálogo de um parceiro
- `?pagina=fn-clube` / `?pagina=fn-home` — as áreas de benefícios
- `?pagina=privacidade` — política de privacidade (`PaginaPrivacidade`)
- `?criar-senha=<token>` — link de e-mail do primeiro acesso ou da senha esquecida
- `?parceiro-cadastro=1` — link privado de cadastro de parceiro, enviado por WhatsApp

## Entrar no sistema

**Não existe senha padrão.** Ela já foi `12345678`, escrita na própria tela de login, e 38
das 78 contas ainda estavam com ela — o e-mail de um cliente bastava para abrir o laudo do
imóvel dele. Hoje a senha provisória nasce aleatória e ninguém a conhece.

Quem esqueceu a senha resolve sozinho: **"Esqueci minha senha"**, logo abaixo do campo da senha
(pedido da Gerência, nov/2026 — antes era uma linha cinza embaixo do "Entrar" que ninguém achava),
abre `PedirLinkDeSenha` no lugar do formulário, já com o e-mail digitado. **Não existe mais o
"Primeiro acesso? Crie sua senha"** (removido em nov/2026): cliente novo se cadastra pela página
principal, onde já cria a senha; quem tem cadastro sem senha usa o "Esqueci minha senha". Ele pede
`POST /api/clientes/solicitar-senha`, que vale para cliente,
parceiro e equipe. A resposta é sempre a mesma frase, exista ou não o e-mail: senão a tela vira uma
forma de descobrir quem é cliente da FN. Recusa (limite de pedidos) aparece em vermelho, com o
formulário para tentar de novo.

O link do e-mail (30 minutos, vale uma vez só) abre `?criar-senha=` → `TelaCriarSenhaCliente`
("Defina sua senha", texto que serve aos dois casos), e a pessoa já entra. **"Link vencido ou já
usado? Peça um novo"** volta ao login já no pedido do link (`recuperacaoNoLogin`, no `App()`).
O **suporte pelo WhatsApp continua** (`WHATSAPP_ATENDIMENTO_FN`, mensagem pronta): "Sem e-mail no
cadastro? Fale com a FN pelo WhatsApp" no login, e a caixa "Não tem e-mail no cadastro ou o link não
chegou?" no pedido do link. Esse link não se chama "esqueci minha senha" de propósito: dois botões com
o mesmo nome levavam a pessoa para lados diferentes. `TelaLogin` e `TelaCriarSenhaCliente` carregam o
`estilos` — sem ele o "Entrar" saía como botão cinza do navegador.

Um 401 vindo do servidor encerra a sessão e volta para o login com o motivo à vista (ver
`ligarSessaoAoApi`, no topo do arquivo). Um 403 não faz isso de propósito — quase sempre é
falta de permissão para uma tela, e deslogar por isso seria pior.

## Fotos do laudo vêm como URL, não como base64

O backend guarda as fotos no Drive e devolve uma **URL assinada de uma hora** no lugar da
imagem. Para as telas nada muda: continua sendo uma string no `src`. Duas consequências
para quem mexe aqui:

- `redimensionar()` (hoje só comprovante e recibo; foto de vistoria é `Fotos.reduzirFoto`) devolve a
  string intacta quando ela não é `data:` — não dá para passar uma imagem de outra origem por um canvas.
- O endereço vence. Rascunho reaberto troca os vencidos pelos do servidor (`Fotos.renovarEnderecos`), e o
  conteúdo guardado em Laudos realizados é buscado de novo depois de 50 minutos.
- **A lista de laudos não traz o conteúdo.** `AbaLaudosRealizados` busca
  `/api/laudos/:docId/conteudo` quando alguém abre uma linha. Com o conteúdo na lista, uma
  abertura de tela baixava 62 MB — foi o que consumiu a banda mensal da hospedagem e
  suspendeu o serviço.

## Importar base: PDFs de TRT

`src/importar-trt.jsx` (dez/2026). A tela só solta, confere e manda; quem lê o PDF e decide o destino é o
servidor (ver "Importar base: PDFs de TRT" no CLAUDE.md do backend).

- Nada é gravado antes do "Sim, gravar". Os bytes ficam na memória e vão de novo na gravação, em grupos de
  até 8 arquivos e 6 MB, **um grupo por vez e na ordem das datas** (a renovação precisa achar o cadastro do mês anterior).
- A tela cria o `lote` e o repete em todos os grupos. Mandar de novo o mesmo TRT no mesmo lote é seguro: o
  servidor responde "importado" sem gravar outra vez. É isso que faz o "Tentar de novo" funcionar.
- Elementos que surgem ao responder uma pergunta empurram os botões e o clique seguinte cai em outra resposta:
  por isso o cartão "TRTs que não entram" fica sempre na tela, mesmo zerado.
- Coletiva que entrou mas não pôde ser separada volta com `semCopias`: a tela avisa que os clientes não vão recebê-la.
- A base antiga (`ehHistorico`) não conta no sino da Documentação e, na aba Documentação, fica atrás de uma caixa de seleção.

## Documentação para a construtora

`src/documentacao-construtora.jsx` (nov/2026). O servidor junta contrato assinado + ART + carteira + acervo num
PDF e envia à construtora dias antes da vistoria (ver o CLAUDE.md do backend). Aqui:

- **Meus documentos** (módulo `meus-documentos` do vistoriador): carteira (CFT/CAU/CREA + nº) e acervo, uma vez;
  aviso de atualizar a cada 6 meses. `AvisoDocumentosTecnico` mostra a faixa no topo quando falta ou venceu.
- **ART de vistoria**: o formulário de emissão aceita o PDF; na linha da ART, "Anexar PDF" / "Ver ART"
  (`AnexoArtVistoria`). Várias individuais de uma vez: cada PDF se anexa na linha.
- **Cópia de cada cliente na coletiva** (dez/2026): quem separa os dados é o servidor. A tela só mostra a situação que vem em
  `art.arquivo`: `AvisoEntregaArt` (ninguém recebe, ou quem não está no PDF) e `BaixarCopiaDaArt` (a seta ao lado do nome).
  `artNaoChegaATodos` conta como pendência na lista: por isso a caixa se chama "Só com pendência". "Ver ART" é o documento
  inteiro, com os dados de todos.
- **Portal do cliente**: `MinhasArts`, logo abaixo de Meus contratos — só aparece com PDF que a pessoa possa receber.
- Texto do aceite e da política (`PaginaPrivacidade`): a versão (`VERSAO_POLITICA_PRIVACIDADE`, `VERSAO_ANEXO_ART_MULTIPLA`)
  é a mesma do backend. Mudou um, muda o outro.
- **Gerência › Construtoras e documentos**: vistorias com o que falta e a situação do envio (prévia do PDF,
  "Enviar agora"/"Reenviar"), e-mails e antecedência de cada construtora, e documentos de cada técnico.

## Excluir e a Lixeira

`src/lixeira.jsx` (auditoria de 26/12/2026). Quem decide é o servidor (`src/lixeira.js` no backend); a tela pergunta
antes e mostra a resposta.

- **`useExclusao`** (uma vez, no `AppInterno`): `pedirExclusao("cadastro" | "registro" | "documento", id)` abre a janela
  com o que impede ou o que vai junto e devolve se saiu. `delCliente`, `delDoc` e `excluirDocumentoArt` são isso.
  **Não abra um `ConfirmModal` próprio para excluir** nem tire a linha da tela antes da resposta: com a exclusão
  recusada, ela sumia e não voltava.
- **"Desfazer" no recado**: `notify(texto, acaoDesfazer({ … lixeiraId, aoMudar }))`, por 12 segundos. O Financeiro, a
  folha e as despesas fixas usam o mesmo.
- **Padronização de empreendimentos**: o "Excluir cadastros" que apagava todos virou "Ver cadastros"
  (`JanelaCadastrosDoGrupo`): um por um, com o motivo de quem não pode sair e nenhum marcado.
- **Sistema › Lixeira** (`TelaLixeira`, só Gerência): restaurar e "Apagar de vez". Este é para o pedido de exclusão de
  dados do cliente, e não tem volta.

## Convenções

- **Tudo em português**: componentes, estados, constantes, comentários.
- Os comentários registram **por que** a coisa é assim, e muitos guardam um problema real
  já resolvido (a sessão que se perdia no F5, o botão duplicado que confundia). Leia o
  comentário antes de mudar o comportamento que ele descreve.
- Estilo é `style={{...}}` inline com as constantes de cor do topo (`AZUL_MARINHO`,
  `AZUL_MEDIO`, `CINZA_CLARO`, `CINZA_BORDA`) e os helpers `cell()`, `lab`, `inp`. Não há
  CSS-in-JS nem framework.
- Toda chamada de API passa por `apiFetch`, que já trata erro e token. **GET é repetido até
  3 vezes** quando a falha é passageira (rede, 502/503/504) — a API hiberna sem uso e reinicia
  a cada publicação, e a segunda tentativa quase sempre pega ela de pé. POST/PATCH nunca são
  repetidos: o mesmo clique viraria dois cadastros, laudos ou pedidos.
- **Todo campo de dinheiro é o `CampoDinheiro`** (`src/campo-dinheiro.jsx`): a pessoa digita como quiser, vê o valor
  que o sistema entendeu e o que não dá para ler fica vermelho (`NaN` — quem salva recusa). Cada tela lia de um
  jeito, e "1.500" virava R$ 1,50 numa delas (auditoria de 26/12/2026). Nada de `parseFloat` em valor digitado.
- **Pergunta e motivo saem por `usePergunta`**, e lista comprida por `useListaLonga` ("Mostrar mais", com o que
  falta): tabela cortada em 200 ou 300 linhas sem avisar parecia completa.
- **Acompanhamento** (Gerência): valor, pagamento e data vêm do cadastro, e a situação da
  vistoria é a do laudo. O "Status" escolhido à mão só existe em pedido de ART/TRT e em registro sem cadastro.
  Os quadros de vistoria e de ART/TRT contam cadastros (`etapaVistoriaCliente`, `pedidosDeArtPorSituacao`).
- Não há testes automatizados. A verificação é `npm run build` e abrir a tela no navegador.
