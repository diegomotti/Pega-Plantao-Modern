# Pega Plantão — Modern

Página inicial e reconstrução da tela **Contas → Preferências → Plantões**
do Pega Plantão com **HTML + Tailwind CSS**, seguindo a estrutura do projeto Lumen DS
(`public/` estático + `src/input.css` + servidor Node mínimo — sem Vite/TypeScript).

## AppShell (topbar e rail)

O topbar e o rail de módulos ficam em `public/components/app-shell.js`, como dois
elementos usados em todas as páginas:

```html
<head>
  …
  <link rel="stylesheet" href="/styles.css" />
  <script src="/components/app-shell.js"></script>
</head>
<body>
  <div class="flex h-full min-h-screen flex-col">
    <pp-app-header breadcrumb='[{"label":"Contas","href":"/"},{"label":"Preferências"}]'></pp-app-header>
    <div class="relative flex min-h-0 flex-1">
      <pp-app-sidebar></pp-app-sidebar>
      <main>…</main>
    </div>
  </div>
  <script src="/app.js"></script>
</body>
```

- `<pp-app-header>` renderiza o logo, o menu de Escalas (mobile), o toast, a
  busca, as notificações, o menu da conta e o divisor abaixo. `breadcrumb` é
  opcional (JSON); itens com `href` viram links e o último é a página atual.
- `<pp-app-sidebar>` renderiza o divisor lateral e o rail de módulos.
- O link da página atual recebe `aria-current="page"` automaticamente pelo
  endereço, e o módulo que o contém fica selecionado no rail. Para forçar um
  módulo, use `<pp-app-sidebar current="escalas">`.
- O script fica no `<head>` (sem `defer`) para a moldura aparecer junto com a
  página. Os elementos usam `display: contents`; menus e toast continuam em
  `app.js`.
- Para mudar um item do topbar ou do rail, edite só `app-shell.js`.

## Rodar

```bash
npm install
npm run dev      # http://localhost:3100
```

Outros scripts:

| script              | o que faz                                                    |
| ------------------- | ------------------------------------------------------------ |
| `npm run dev`       | servidor + Tailwind em watch (porta 3100)                     |
| `npm start`         | só o servidor estático em `public/`                           |
| `npm run watch:css` | só o Tailwind em watch                                        |
| `npm run build:css` | gera `public/styles.css` minificado                           |

A porta pode ser trocada com `PORT=…` (ex.: `PORT=3200 npm run dev`).

### Publicação (Netlify)

O `netlify.toml` gera o CSS (`npm run build:css`) e publica `public/`. O
`server.js` não roda na Netlify: as rotas dele (página inicial e endereços dos
modais) estão repetidas como redirects no `netlify.toml`. Ao criar uma página
com endereços abaixo dela, acrescente a regra lá também.

### Endereços (URLs)

- `/` redireciona para a **Escala Semanal** (`/escala/semanal`), a página
  inicial. O `public/index.html` redireciona para `/escala/semanal.html`
  (existe em qualquer servidor) se for servido por outro servidor ou por um
  `server.js` antigo ainda rodando.
- `npm start` / `npm run dev` reiniciam o servidor sozinhos quando o
  `server.js` muda (`node --watch-path`).
- As páginas têm endereço sem `.html`: `/escala/semanal`, `/escala/mensal`,
  `/escala/busca`, `/account-preferences` (o `.html` continua funcionando).
  O `server.js` serve a página mais próxima para qualquer caminho abaixo dela
  sem arquivo próprio — é o que permite as rotas dos modais.
- **Modal de plantão** (`shift-modal.js`): abrir o modal muda o endereço, trocar
  de aba muda o fim dele e fechar volta ao da página. Voltar/Avançar do
  navegador fecham/reabrem o modal, e abrir (ou recarregar) um desses
  endereços abre o modal direto, na aba certa, mostrando a semana/mês do
  plantão:

  | endereço | abre |
  | --- | --- |
  | `/escala/semanal/plantao/2026-12-08/setor-uti-neonatal/1-0` | Alterar Plantão (data / setor / plantão do dia) |
  | `/escala/semanal/plantao/…/1-0/detalhes` | o mesmo, na aba Detalhes |
  | `/escala/semanal/criar-plantao/2026-12-10/setor-uti-neonatal` | Criar Plantão com data e setor (os dois opcionais) |
  | `/escala/mensal/plantao/2026-12-08/uti-neonatal/0` | Alterar Plantão na escala mensal |
  | `/escala/busca/plantao/2026-12-08-1` | Alterar Plantão a partir da busca (id do plantão) |

  Abas: `informacoes` (padrão, sem sufixo), `detalhes`, `produtividade`,
  `habilidades`, `anunciar`, `pagamentos`, `trocas`, `historico`. Endereço de
  plantão que não existe volta para a página com o aviso "Plantão não
  encontrado". Cada página informa como achar o plantão em
  `shiftModalHooks.findShift` (e, se o formato for outro, `routeFor` /
  `parseRoute`, como na Busca). A edição em massa não tem endereço, porque
  depende da seleção na tela.

## Estrutura

```
public/index.html        página inicial vazia com header e rail
public/account-preferences.html  preferências, com navegação e conteúdo de Plantões
public/escala/semanal.html  escala semanal ilustrativa
public/escala/modelo.html   modelos de escala (semana × dia) e aplicar na escala
public/schedule-model.js   dados e interações dos modelos
public/weekly-schedule.js  calendário semanal e dados de exemplo
public/app.js            <pp-icon> + interações (nav, toast, menus, preferências, modal)
public/styles.css        CSS gerado pelo Tailwind (npm run build:css)
public/assets/logo.svg   logo do Pega Plantão
public/assets/icons/     432 SVGs do DS + 5 glifos "ui" + icons.json (manifesto)
public/favicon.svg
src/input.css            entrada do Tailwind (@theme + camadas base/components)
src/tokens.lumen.css     snapshot gerado a partir do tokens.json publicado
scripts/sync-tokens.mjs  baixa o tokens.json e gera src/tokens.lumen.css
server.js                servidor estático de public/ + live reload (SSE)
.design/                 referência do Figma + ferramentas de comparação de pixels
```

As abas de **Plantões** (Anúncios, Bloqueio, Cancelamento de Agenda, Divisões,
Passagens e Trocas) seguem o sistema atual
(`/Escala/Preferencias`) e são acessíveis por fragmentos como
`account-preferences.html#trocas`. As opções são salvas no `localStorage` deste
navegador.

Regras de habilitação: em Bloqueio, Cancelamento de Agenda, Divisões, Passagens
e Trocas, o primeiro cartão (`data-master-toggle`) habilita as opções dentro de
`<fieldset data-dependent-fields>`; desmarcado, elas ficam esmaecidas e
desabilitadas. Em Anúncios a notificação não controla os demais cartões.
Cartões que contêm apenas um checkbox podem ser acionados em toda a sua área;
cartões com outros controles mantêm as ações independentes. Cartões marcados
ficam destacados, inclusive ao recarregar preferências salvas.

O diálogo de Locais e Setores (`#locais-preferencia-modal`) é montado conforme a
aba, com hospitais e setores de exemplo (`locationModes` em `app.js`). Uma aba
pode ter mais de um diálogo: Trocas reúne também o Período para troca e o Limite
mensal do sistema atual, e cada diálogo é salvo na sua própria chave
(`locationStorage`).

| aba | linhas | colunas |
| --- | --- | --- |
| Bloqueio | "Todos os locais" (Bloqueio geral) ou um por Local (Bloqueio por local) | Data limite |
| Cancelamento de Agenda, Divisões | setores, com checkbox ao lado do nome | — |
| Passagens, Trocas | setores | Necessita aprovação, Necessita justificativa |
| Trocas › Restringir trocas do mesmo período | Locais | Período (Sem restrição, Semana, Mês) |
| Trocas › Quantidade de trocas permitidas no mês | Locais | Quantidade (em branco = sem limite) |

**Ok** mantém as alterações em edição e **Salvar Preferências** as grava no
navegador; fechar o diálogo descarta as alterações ainda não confirmadas. O
diálogo de Anúncios (`#locais-modal`) ainda é ilustrativo e não é salvo.

### Demais abas

E-mails e Notificações, Credenciamento, Financeiro Avançado, Registro de Entrada
e Saída Avançado (Geral e Avançado, Configurações adicionais e Tolerância),
Valores padrões e Visualização da Escala seguem o sistema atual. Regras de
habilitação:

- Uma aba pode ter vários cartões principais: `data-master-toggle="chave"`
  habilita `<fieldset data-dependent-fields="chave">`. Com várias chaves
  separadas por espaço, o grupo fica habilitado se qualquer uma estiver marcada
  (ex.: os botões de iniciar e encerrar plantão ficam ativos com qualquer forma
  de registro de entrada e saída). Grupos podem ser aninhados (Gestão de
  pagamento → Bloquear alteração de plantões já pagos → Grupo de coordenadores).
- Credenciamento, Financeiro Avançado e Geral e Avançado mostram a faixa do
  módulo contratado (`.pp-module-banner`); o botão **Saiba mais** ainda não tem
  destino.
- Novos diálogos de Locais e Setores: distância máxima por setor, biometria
  facial (dispositivo fixo e aplicativo), taxa de prova de vida e data limite
  para visualização da escala.
- Tolerância: lista de parâmetros por período com a regra geral e regras por
  local; **Novo parâmetro**, editar e excluir abrem o diálogo
  `#tolerancia-modal`. As alterações são gravadas com **Salvar Preferências**
  (`toleranciaParametros`).
- Campos de texto, hora e data com `name` também são salvos no `localStorage`.

As nove abas de **Alertas** (Afastamentos, Conflitos de horários, Horas
consecutivas, Horas consecutivas por setor, Horas semanais, Horas mensais,
Plantões mensais, Intervalo interjornada e Plantões consecutivos) seguem o
conteúdo do sistema atual. Em cada uma, as opções ficam dentro de
`<fieldset data-dependent-fields>` e só são editáveis com **Habilitar alerta**
(`data-master-toggle`) marcado. Os limites usam `pp-number` (campo numérico com o
mesmo formato e rótulo flutuante do `pp-select`) e são salvos como texto. As
listas de grupos (`data-group-list`, com grupos de exemplo) usam checkboxes
`data-multi`, salvos como array; **Todos os profissionais** marca ou desmarca a
lista inteira. Conflitos de horários e Horas consecutivas por setor usam o
diálogo de Locais e Setores (coluna de checkbox e coluna numérica,
respectivamente). As demais seções continuam como áreas ilustrativas.

### Temas

**Menu da conta › Temas** abre o diálogo `#temas-modal` (montado em
`app-shell.js`, comportamento em `app.js`). Há três temas: **Padrão** (azul
atual), **Cinza** (paleta `gray`) e **Marinho** (`primary-900`). Escolher uma
opção já aplica o tema na página; **Salvar tema** grava em `localStorage`
(`pp-tema`) e fechar sem salvar volta ao tema salvo.

O tema é o atributo `data-pp-theme` do `<html>` (sem atributo = Padrão),
aplicado por `app-shell.js` antes de a página pintar. As cores ficam em
`src/input.css`, seção "Temas", como variáveis `--pp-theme-*` (accent, hover,
soft, divider, logo, icon, surface e `--pp-page-background`). O tema troca só a
moldura: logo (`.pp-logo`, o SVG como máscara), rail, ícones do topbar, menus,
diálogos e botões (a cor `#1678DC` dos SVGs, a menos que o `pp-icon` tenha
`color`), o `.pp-btn` padrão, o fundo da página, cabeçalho/rodapé dos diálogos
e os divisores (`.pp-shell-divider`). Para um novo tema, crie um bloco
`[data-pp-theme="…"]` com as mesmas variáveis e adicione-o a `THEMES` em
`app-shell.js`.

### Dados das escalas (compartilhados)

Semanal, Mensal e Busca usam os mesmos dados de exemplo, de
`public/shift-data.js` (carregado depois de `shift-modal.js` e
`mass-shift-modal.js`, antes do script da página):

- **Mesmos locais, setores e profissionais** nas três páginas (3 locais, 12
  setores, 13 profissionais com CRM). Na semanal, o filtro **Local** troca os
  setores mostrados.
- **Mesmos plantões:** gerados de forma determinística por setor + data
  (horário, tipo, valor, fixo/plantão, furo, cobertura, anúncio, pagamento e
  check-in dos dias passados). O mesmo dia mostra os mesmos plantões em
  qualquer página.
- **Alterações salvas no navegador** (`localStorage`, chave
  `pp-escala-dados`): editar, mover de setor/data, edição em massa, marcar
  como pago e apagar aparecem nas outras páginas (e em outras abas abertas)
  e continuam depois de recarregar. Para voltar aos dados originais, rode
  `ShiftData.reset()` no console do navegador.

### Configurações › Grupos (compartilhados)

Os grupos de profissionais (`/configuracoes/grupos`, `groups.js`) ficam em
`window.ppGroups` (`app.js`, localStorage `pp-grupos`) e valem em Profissionais,
Coordenadores, Documentos, Mensagens, na aba Anunciar dos plantões e nas
Preferências. Os vínculos guardam a chave do grupo (`g:<key>`), que não muda ao
renomear; use `ppGroups.nameOf(key)` (ou `ProData.membershipLabel(id)`) para
mostrar o nome. `/usuarios/profissionais?grupo=<key>` abre os profissionais já
filtrados pelo grupo. Para voltar aos de exemplo, apague `pp-grupos` do localStorage.

### Painel › Carga horária

`public/painel/carga-horaria.html` + `public/payload.js` recriam a tela de
carga horária atual (`/CargaHoraria`): horas escaladas por setor e dia,
comparadas com a carga máxima de cada setor em cada dia da semana.

- **Barra**: nome do local, seletor **Local** (lembrado em `localStorage`,
  `pp-carga-horaria-local`), **Dividir à meia-noite (0:00h)**, **Configurar**
  e **Imprimir**.
- **Semana** de segunda a domingo (como a Escala Semanal deste projeto; o
  sistema atual vai de domingo a sábado), com setas, **Hoje** e as setas ←/→
  do teclado. A coluna de hoje tem o contorno `cyan-300` da semanal.
- **Mapa de calor**: linha **Total do local** e uma linha por setor, cada
  dia com "horas / máximo" e uma barra de preenchimento; a coluna **Semana**
  soma os dias. Só contam plantões com profissional, lidos de
  `shift-data.js` (os mesmos da Semanal, Mensal e Busca; alterações feitas
  lá aparecem aqui). Com **Dividir à meia-noite**, um 19:00 → 07:00 soma 5 h
  num dia e 7 h no seguinte (inclusive o domingo da semana anterior).
- **Cores** (no lugar da transparência do sistema atual): quatro tons de
  âmbar (`tertiary-50` → `tertiary-300`) para horas a preencher, mais escuro
  quanto mais falta; `green-50` para carga completa; `red-50` com contorno
  `red-300` acima do máximo; sem máximo, a célula fica neutra. Legenda no
  topo do painel; cada célula explica o valor no `title` e para leitores de
  tela.
- **Configurar** (`#payload-config-modal`): tabela setor × dia com a carga
  máxima em horas (em branco = sem limite), **Repetir segunda** por setor e a
  opção de dividir à meia-noite. Salvo por local em `localStorage`
  (`pp-carga-horaria`); na primeira visita os máximos são de exemplo.

Padrão novo (sem componente no Lumen): mapa de calor (`.pp-payload-*`).

### Escala › Busca

`public/escala/busca.html` + `public/shift-search.js` recriam a busca de
plantões atual (`/BuscaPlantoes`) com os componentes do projeto:

- **Título + paginação**: a paginação (Anterior, páginas, Próximo, "Ir
  para") fica à direita do título. Título, filtros e a barra do resultado
  ficam fixos: só a lista rola, com o cabeçalho da tabela preso no topo.
- **Filtros** (painel branco, uma linha): Início/Fim (calendário dos campos
  de data), Hora, Duração (HH:MM), dias da semana (as bolinhas do "Criar
  plantão") e, ao lado deles, **+ Filtros**; **Filtrar** à direita. O
  "+ Filtros" abre um painel com os filtros de seleção um abaixo do outro:
  Setor(es) agrupados por local, Profissional(is), Profissional de Plantão /
  Fixo, Condição (Preenchidos, Furos, Coberturas), Anunciado, Tipo (cores do
  select Tipo do modal) e Pagamento. "Limpar estes filtros" volta o painel ao
  padrão e "Aplicar" só guarda as escolhas e fecha: a busca roda no
  **Filtrar**. O botão mostra quantos desses filtros estão em uso.
- **Resultado**: tabela paginada (25 por página), com a
  borda da linha na cor da condição, o horário sublinhado na cor do tipo e
  etiquetas de condição/anúncio. Seleção por linha ou pela página inteira
  (vale entre páginas). Ações para os selecionados: **Alterar** e **Alterar
  anúncio** (modal em massa, aba Anunciar), **Marcar como pago** e **Apagar**
  (confirmação) e **Imprimir** (só a lista). Clicar num plantão abre o
  "Alterar Plantão".
- Dados de exemplo gerados no script (60 dias a partir de duas semanas atrás).

Padrões novos (sem componente no Lumen): seleção múltipla
(`components/multi-select.js`, `<select multiple data-multi-select>`), tabela
de resultado (`.pp-content-table`) e paginação (`.pp-pagination`).

### Escala › Modelo

`public/escala/modelo.html` + `public/schedule-model.js` recriam a tela de
modelos de escala (Figma "Gestor e Coordenador" › Escala Modelo, nó
151:46384) com os componentes do projeto:

- **Barra**: título, Setor, Modelos criados no setor, Semanas (− / campo / +,
  de 1 a 12), **Criar modelo** e Imprimir. Não dá para diminuir as semanas
  enquanto a última ainda tem plantões.
- **Painel do modelo**: Nome do modelo e as opções **Exportar** (CSV com `;`,
  abre no Excel), **Duplicar**, **Limpar e refazer** e **Apagar** (os dois
  últimos pedem confirmação). Abaixo, a grade Semana × Seg → Dom: o "+" e os
  cartões são os da semanal (`.pp-weekly-add`, `.pp-weekly-shift`), com o
  horário sublinhado na cor do tipo. Semanas sem plantões ficam baixas.
- **Plantão do modelo** (`#model-shift-modal`): mesmo quadro do "Criar
  Plantão" (`.pp-shift-modal`, abas à esquerda) com as abas do sistema atual
  (`/EscalaModelo`): **Detalhes** (local e setor, Início, Fim, Duração, Tipo e
  Profissional; "Listar todos" mostra também quem não é do setor; ao
  adicionar, a grade "Em quais semanas e dias?" cria um plantão por dia
  marcado, começando pelo dia clicado),
  **Produtividade** (Deslocamento e Exames laudados) e **Outros detalhes**
  (Outras informações, visível para os profissionais). Sem data, só semana e
  dia. Alterar abre o mesmo diálogo com **Apagar plantão**. A exportação CSV
  inclui produtividade e outras informações.
- **Rascunho**: nome, semanas e plantões só são gravados com **Salvar
  alterações** (no `localStorage`, `pp-escala-modelos`). Trocar de setor ou
  modelo, criar ou sair da página com alterações pendentes pede confirmação.
- **Aplicar na escala** (`#model-apply-modal`): Começar em / Aplicar até e
  "Substituir os plantões que já existem no período". A 1ª semana começa na
  segunda-feira da data escolhida e as semanas se repetem até o fim; o resumo
  mostra quantos ciclos cabem. Ilustrativo: mostra quantos plantões seriam
  criados, sem alterar a semanal/mensal.

Padrões novos (sem componente no Lumen): campo de semanas com − / +
(`.pp-model-weeks`, o DS não tem ícone de "menos") e a grade do modelo
(`.pp-model-*`).

### Campos de data (calendário)

`public/components/date-picker.js` (carregado depois de `app.js` nas páginas
com datas) faz todo `<input type="date">` abrir o mesmo calendário do
cabeçalho da escala semanal (`pp-calendar`), em vez do seletor do navegador.
Vale só em telas com mouse/trackpad; em telas de toque fica o seletor nativo
do aparelho. O campo continua um input de data: o valor segue em
`AAAA-MM-DD`, aceita digitação e os scripts que leem/gravam `input.value` não
mudam (escolher um dia dispara `input` e `change`).

- Abre no clique do campo ou com Alt+↓ / F4; Esc fecha só o calendário (não o
  modal ou o menu onde o campo está). Setas, PageUp/PageDown, Home/End e a
  roda do mouse navegam como no calendário da semanal.
- Limites: `min` / `max` fixos, ou `data-date-min="#outro-campo"` /
  `data-date-max="…"` para depender de outro campo (ex.: "Repetir até" ≥
  "Data de início", "Saída" ≥ "Entrada", "Fim" ≥ "Início"). Dias fora do
  limite ficam desabilitados.
- `data-date-picker="native"` mantém o seletor do navegador num campo.
- O painel é um popover (camada de cima): aparece acima de modais sem ser
  cortado e acompanha o zoom do tamanho do texto.

### Tamanho do texto

Os botões **A−** / **A** / **A+** do topbar (à esquerda da busca, em
`app-shell.js`) mudam o tamanho do texto em passos de 90%, 100%, 110%, 120% e
130%; o **A** do meio ("Padrão do sistema") volta para 100%. Cada botão fica
desabilitado quando não tem efeito e a escolha é anunciada para leitores de
tela. A
escolha fica em `localStorage` (`pp-tamanho-texto`) e vira o atributo
`data-pp-font-scale` do `<html>` (sem atributo = 100%), aplicado por
`app-shell.js` antes de a página pintar.

Em `src/input.css` a escala é a variável `--pp-font-scale`, aplicada como
`zoom` ao `<main>`, aos `<dialog>` e ao menu lateral de Preferências; topbar e
rail ficam no tamanho original. É zoom, e não `font-size` no `<html>`, porque
larguras, alturas e espaçamentos fixos em px também precisam crescer junto.
Com zoom, `100dvh` e `top` em px também crescem: alturas de modal e offsets
de sticky dentro dessas áreas devem dividir por `var(--pp-font-scale)` (ex.: `calc(100dvh / var(--pp-font-scale) - 30px)`).

Tamanhos de fonte usam as classes nativas do Tailwind (`text-xs` 12px,
`text-sm` 14px, `text-base` 16px, `text-lg` 18px, `text-xl` 20px…) ou, abaixo
de 12px, o token do Lumen `text-pp-2xs` (10px). Evite valores arbitrários como
`text-[13px]`.

### Botões

Use `pp-btn` para o botão preenchido primário do catálogo Lumen. Combine-o com
uma classe de cor (`pp-btn--primary-25`, `pp-btn--app-primary`,
`pp-btn--secondary`, `pp-btn--tertiary`, `pp-btn--red`, `pp-btn--green` ou
`pp-btn--white`), de estilo (`pp-btn--outline` ou `pp-btn--text`) e de formato
(`pp-btn--square`, `pp-btn--medium-rounded` ou `pp-btn--pill`), conforme necessário.
Sem classe de formato, o botão usa o arredondamento padrão do catálogo.
`pp-btn--icon` cria um botão quadrado de 40 px; forneça um `aria-label`.
O atributo nativo `disabled` aplica o estado desabilitado.

```html
<button type="button" class="pp-btn pp-btn--red pp-btn--outline">Excluir</button>
```

As cores seguem as variáveis de paleta usadas no catálogo, que podem diferir dos
tokens semânticos de botão. A exceção é `secondary`, que usa os tokens
`pp-color-button-secondary-*` como o componente do Figma: preenchido `#777777`
com texto branco; `outline` com borda `#777777` e texto `#4E4E4E`, para fundos
claros. Diferentemente da prévia do catálogo, o estilo `text` usa fundo
transparente e a cor do estilo `outline`. O `white` em `outline` exige fundo
escuro ou colorido.

### Seletores

Seletores nativos de escolha única são aprimorados automaticamente por `app.js`
com o estilo de **Horário limite para candidatura**, inclusive quando adicionados
à página depois do carregamento. Use um `label` associado e `pp-select` para
manter o estilo básico antes do carregamento do script:

```html
<div class="relative">
  <label for="tipo" class="pp-select-label">Tipo</label>
  <select id="tipo" name="tipo" class="pp-select">
    <option value="clinico">Clínico</option>
    <option value="plantao">Plantão</option>
  </select>
</div>
```

O `select` mantém o valor do formulário; após alterações programáticas sem
evento `change`, chame `syncSelects(container)`. Seletores múltiplos e listas
nativas com `size` maior que 1 mantêm o comportamento nativo.

A escala semanal é acessível em **Escalas → Semanal**. Ela abre na semana
atual e destaca o dia conforme a data local; as setas navegam entre semanas e
o campo Setor filtra os exemplos. Plantões só aparecem na semana ilustrativa
de 15/06/2026, e as ações
de edição, replicação e opções ainda não estão implementadas.

**Edição em massa**: o botão de lápis ao lado de **Filtrar** liga o modo. A
barra do local passa a mostrar "Plantões selecionados x / y" no centro (y =
plantões visíveis na semana) e **Cancelar** e **Limpar seleção** à direita. Cada
setor ganha um checkbox abaixo do nome (marca ou desmarca todos os plantões do
setor; fica parcial quando só alguns estão marcados) e cada plantão um checkbox
ao lado do nome — no modo, clicar no card seleciona em vez de abrir "Alterar
Plantão". A seleção vale para a semana e o filtro visíveis.

**Alterar selecionados** (ativo com ao menos um plantão marcado) abre o diálogo
`#mass-shift-modal`. Cada campo começa com o valor comum dos selecionados ou,
quando eles diferem, com "Diferentes … selecionados" (mantém o valor de cada
plantão). As listas mostram primeiro os valores presentes na seleção
("Nos plantões selecionados") e depois as demais opções — cabeçalhos de grupo
são `<option disabled data-select-group>` no `<select>`. Só os campos alterados
são aplicados a todos os plantões; a vassoura ao lado do campo volta ao valor
inicial. Setor e Data são só informativos. Campos aplicáveis: Tipo, Início,
Fim, Valor, Profissional fixo, Situação e Profissional de plantão.

**Tour de novidades**: na primeira visita (por navegador, a partir de 768px), seis passos mostram o
que mudou em relação à versão anterior. Para rever: menu da conta → **Novidades
da tela**, ou `/escala/semanal?tour=1`. Os passos ficam em
`public/weekly-tour.js` e o componente, reutilizável em outras telas, em
`public/components/tour.js`. Para mostrar de novo a todos depois de mudar os
passos, troque o `id` (`semanal-1` → `semanal-2`).

### Tokens (referência ao Lumen DS publicado)

A fonte da verdade é o catálogo publicado em
`https://pegaplantao-lumen-ds.netlify.app/tokens.json` (339 tokens, 130 overrides de
tema escuro). Como o site publicado não expõe um `tokens.css`, o projeto guarda um
**snapshot gerado** e o consome no build:

```
tokens.json (publicado)
      │  npm run sync:tokens
      ▼
src/tokens.lumen.css  →  @import em src/input.css
```

```bash
npm run sync:tokens     # atualiza o snapshot
npm run build           # sync:tokens + build:css
npm run dev             # usa o snapshot (sem rede)
```

O URL é configurável, então dá para sincronizar do Lumen DS local:

```bash
TOKENS_URL=http://localhost:3000/tokens.json npm run sync:tokens
# PowerShell: $env:TOKENS_URL="http://localhost:3000/tokens.json"; npm run sync:tokens
```

`src/tokens.lumen.css` traz `:root` (Palette, Web Elements, Web Components),
`[data-theme="dark"]` e os aliases de Tailwind (`--color-pp-*`, `--text-pp-*`,
`--tracking-pp-*`, `--radius-pp-*`), então classes como `bg-pp-palette-primary-800`
e `text-pp-sm` funcionam. Não edite esse arquivo: ele é sobrescrito pelo script.

O build é offline e determinístico: rode `sync:tokens` quando o DS publicar mudanças.
Se o `tokens.json` estiver indisponível, o script falha com a URL e o HTTP status.

### Ícones

Todos os ícones da tela vêm de um SVG em `public/assets/icons/`, carregado pelo
custom element `<pp-icon>` (definido em `public/app.js`). O manifesto
`assets/icons/icons.json` resolve as variantes por `type`, `filled` e
`monochrome`; cada SVG é buscado uma única vez e fica em cache.

```html
<pp-icon type="sidebar" name="dashboard" class="size-6"></pp-icon>
<pp-icon type="ui" name="chevronDown" stroke-width="2.2"></pp-icon>
<pp-icon type="sidebarSettings" name="places" data-monochrome="true"></pp-icon>
```

`data-monochrome="true"` (ou apenas `data-monochrome`) solicita a variante
monocromática, normalmente branca para botões coloridos. Use `"false"` ou
omita o atributo para a variante colorida, adequada a botões brancos. Se a
variante solicitada não existir, o componente usa outra variante do ícone.
O atributo existente `monochrome` continua aceito e tem precedência quando
ambos são informados. Alterações dos atributos atualizam o ícone.

O grupo `type="ui"` reúne os glifos que não existem no catálogo do Lumen DS e
que antes ficavam inline no `app.js`:

| `name`         | arquivo                                            |
| -------------- | -------------------------------------------------- |
| `check`        | `type-ui--icon-check--filled-false--monochrome-false.svg` |
| `chevronDown`  | `type-ui--icon-chevronDown--...svg`                |
| `chevronRight` | `type-ui--icon-chevronRight--...svg`               |
| `circleCheck`  | `type-ui--icon-circleCheck--...svg`                |
| `gem`          | `type-ui--icon-gem--...svg`                        |

Esses cinco arquivos e suas entradas no `icons.json` são adições locais do
projeto — se a pasta for substituída por um export novo do DS, recrie-os.

### Live reload

`server.js` observa `public/` e envia um evento SSE em `/live-reload`; o
`app.js` recarrega a página (o `watch:css` regrava `public/styles.css`).
Para capturas headless use `?no-reload` para desligar o SSE.

## Tipografia (Lumen Design System)

Famílias importadas do Google Fonts:

- **`Instrument Sans`** (`font-sans`): default sans do sistema
- **`Roboto`** (`font-roboto`, `font-secondary`): sans secundária para blocos de texto
- **`Red Hat Display`** (`font-red-hat-display`, `font-alternative`): sans alternativa para títulos
- **`Libre Bodoni`** (`font-serif`): serif
