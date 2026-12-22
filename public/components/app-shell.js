/* ---------------------------------------------------------------------------
   AppShell — topbar e sidebar compartilhados por todas as páginas.

   Uso (o script fica no <head>, sem defer, para a moldura aparecer junto com
   a página):

     <script src="/components/app-shell.js"></script>
     ...
     <div class="flex h-full min-h-screen flex-col">
       <pp-app-header breadcrumb='[{"label":"Contas","href":"/"},{"label":"Preferências"}]'></pp-app-header>
       <div class="relative flex min-h-0 flex-1">
         <pp-app-sidebar></pp-app-sidebar>
         <main>…</main>
       </div>
     </div>

   - <pp-app-header>: logo, menu de Escalas (mobile), toast, tamanho do texto
     (A− / A padrão / A+), busca rápida (Ctrl K, components/command-search.js),
     notificações e menu da conta (com Temas, que abre #temas-modal), seguido
     do divisor. O atributo breadcrumb
     (JSON) é opcional; itens com href viram links e o último é a página atual.
   - <pp-app-sidebar>: divisor lateral e o menu de módulos (rail de 85px).
   - O link da página atual (rail, menu da conta e menu de Escalas) recebe
     aria-current="page" pelo endereço, e o botão do módulo que o contém fica
     selecionado. Para forçar outro módulo use <pp-app-sidebar current="escalas">.
   - Os dois elementos usam display: contents, então o header e o nav
     continuam como filhos diretos do layout. O comportamento (menus, toast)
     segue em app.js.
   --------------------------------------------------------------------------- */
(() => {
  /* Tema de cores salvo (menu da conta › Temas). Aplicado aqui, antes de a
     página pintar, para não piscar o tema padrão. A troca e o diálogo ficam
     em app.js. */
  try {
    const savedTheme = localStorage.getItem("pp-tema");
    if (savedTheme && savedTheme !== "padrao") document.documentElement.dataset.ppTheme = savedTheme;
  } catch {
    /* localStorage indisponível: fica o tema padrão. */
  }

  /* Tamanho do texto salvo (botões A− / A+ do topbar), aplicado aqui pelo
     mesmo motivo. Os valores e o comportamento dos botões ficam em app.js. */
  try {
    const savedFontScale = localStorage.getItem("pp-tamanho-texto");
    if (savedFontScale && savedFontScale !== "100") document.documentElement.dataset.ppFontScale = savedFontScale;
  } catch {
    /* localStorage indisponível: fica 100%. */
  }

  const escape = (value) =>
    String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);

  /* Endereços sem ".html" (/escala/semanal) e rotas de modal abaixo da página
     (/escala/semanal/plantao/…) contam como a mesma página. */
  const cleanPath = (path) => path.replace(/\/index\.html$/, "/").replace(/\.html$/, "");
  const samePage = (href) => {
    if (!href || href === "#" || href.startsWith("#")) return false;
    const target = cleanPath(new URL(href, location.href).pathname);
    const current = cleanPath(location.pathname);
    return target === current || (target !== "/" && current.startsWith(`${target}/`));
  };

  function markCurrentLinks(root) {
    root.querySelectorAll("a[href]").forEach((link) => {
      if (samePage(link.getAttribute("href"))) link.setAttribute("aria-current", "page");
    });
  }

  const HEADER = `<header class="flex h-17 shrink-0 items-center pr-5 pl-5">
  <a
    href="/escala/semanal"
    class="flex shrink-0 items-center gap-1.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary-500"
    aria-label="Pega Plantão — início"
  >
    <span class="pp-logo max-sm:w-36" aria-hidden="true"></span>
  </a>

  <details class="relative ml-2 lg:hidden">
    <summary aria-label="Escalas" class="grid size-9 cursor-pointer list-none place-items-center rounded-full border border-primary-100 bg-white text-primary-500">
      <pp-icon type="sidebar" name="workscale" class="size-6"></pp-icon>
    </summary>
    <nav aria-label="Escalas" class="pp-sidebar-menu pp-account-menu left-0 right-auto">
      <a href="/escala/semanal" class="pp-sidebar-menu__item"><pp-icon type="sidebarWorkscale" name="weekly"></pp-icon>Semanal</a>
      <a href="/escala/mensal" class="pp-sidebar-menu__item"><pp-icon type="sidebarWorkscale" name="monthly"></pp-icon>Mensal</a>
      <a href="/escala/busca" class="pp-sidebar-menu__item"><pp-icon type="sidebarWorkscale" name="search"></pp-icon>Busca</a>
      <a href="/escala/modelo" class="pp-sidebar-menu__item"><pp-icon type="sidebarWorkscale" name="models"></pp-icon>Modelo</a>
    </nav>
  </details>
  <!--BREADCRUMB-->

  <div class="relative ml-auto flex items-center gap-5">
    <!-- success toast (verde claro): logo à esquerda do ícone de busca; fecha
         sozinho em 6s ou pelo X (comportamento em app.js, seção "toast") -->
    <div class="pointer-events-none absolute top-1/2 right-[calc(100%+20px)] z-50 w-max -translate-y-1/2">
      <div
        id="toast"
        hidden
        role="status"
        aria-live="polite"
        class="pointer-events-auto flex max-w-[calc(100vw-168px)] translate-y-2 items-center gap-2.5 rounded-md border border-green-200 bg-green-50 py-2 pr-2 pl-4 text-sm font-semibold text-green-800 opacity-0 shadow-lg shadow-black/10 transition-all duration-500"
      >
        <pp-icon type="ui" name="circleCheck" class="size-5 shrink-0 text-green-600" aria-hidden="true"></pp-icon>
        <span data-toast-text>Preferências salvas com sucesso.</span>
        <!-- Fechar: some na hora (o aviso também some sozinho depois de 6s;
             o tempo para enquanto o mouse ou o foco estão no aviso). -->
        <button
          type="button"
          class="ml-1 grid size-7 shrink-0 cursor-pointer place-items-center rounded-md text-green-700 transition-colors hover:bg-green-100 focus-visible:outline-2 focus-visible:outline-green-700"
          aria-label="Fechar aviso"
          title="Fechar"
          data-toast-close
        >
          <pp-icon type="appbar" name="close" tone="solid" color="currentColor" class="size-4" aria-hidden="true"></pp-icon>
        </button>
      </div>
    </div>
    
    <!-- Tamanho do texto: (padrão do sistema) / A− / A+
         (comportamento em app.js, seção "tamanho do texto") -->
    <div class="pp-font-size" role="group" aria-label="Tamanho do texto" data-font-size>
      <span>Texto:</span>
      <button type="button" class="pp-font-size__btn" data-font-size-reset aria-label="Tamanho do texto padrão do sistema" title="Padrão do sistema (100%)">
        <span class="text-sm" aria-hidden="true">Padrão</span>
      </button>
      <button type="button" class="pp-font-size__btn" data-font-size-step="-1" aria-label="Diminuir tamanho do texto" title="Diminuir texto">
        <span class="text-sm" aria-hidden="true">A</span><span aria-hidden="true">−</span>
      </button>
      <button type="button" class="pp-font-size__btn" data-font-size-step="1" aria-label="Aumentar tamanho do texto" title="Aumentar texto">
        <span class="text-sm" aria-hidden="true">A</span><span aria-hidden="true">+</span>
      </button>
      <span class="sr-only" aria-live="polite" data-font-size-status></span>
    </div>

    <!-- Busca rápida: abre o modal #command-search (também Ctrl K / ⌘ K ou
         "/"). Comportamento em components/command-search.js. -->
    <button
      type="button"
      aria-label="Buscar"
      title="Buscar"
      aria-haspopup="dialog"
      aria-controls="command-search"
      aria-expanded="false"
      data-command-search-open
      class="pp-topbar-icon"
    >
      <pp-icon type="topbar" name="search" class="size-5"></pp-icon>
    </button>

    <!-- Alertas: abre a barra lateral #alerts-drawer (ponto vermelho =
         conflitos em aberto). Lista e filtros no app.js (seção "alertas"). -->
    <button
      type="button"
      aria-label="Alertas"
      aria-haspopup="dialog"
      aria-controls="alerts-drawer"
      data-alerts-open
      class="pp-topbar-icon"
    >
      <pp-icon type="sidebarandtopbar" name="pendenciesOrAlerts" class="size-5"></pp-icon>
      <span class="pp-topbar-icon__dot bg-red-500 ring-2 ring-primary-25" data-alerts-dot></span>
    </button>

    <!-- Notificações: o sino abre a barra lateral (#notifications-drawer).
         Contador e lista no app.js (seção "notificações"). -->
    <button
      type="button"
      aria-label="Notificações"
      aria-haspopup="dialog"
      aria-controls="notifications-drawer"
      data-notifications-open
      class="pp-topbar-icon"
    >
      <pp-icon type="sidebarandtopbar" name="notification" class="size-5"></pp-icon>
      <span class="pp-topbar-icon__dot bg-tertiary-500 ring-2 ring-primary-25" data-notifications-dot></span>
    </button>

    <div id="account-menu-container" class="relative shrink-0">
      <button
        type="button"
        id="account-menu-toggle"
        aria-label="Conta de Diego"
        aria-expanded="false"
        aria-controls="account-menu"
        class="grid size-6 place-items-center rounded-full bg-[linear-gradient(145deg,#0b2b52_0%,#155fae_100%)] text-pp-2xs font-semibold text-white ring-2 ring-white/70 transition-transform hover:scale-[1.04] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500"
      >
        DG
      </button>
      <nav id="account-menu" aria-label="Menu da conta" class="pp-sidebar-menu pp-account-menu" hidden>
        <button type="button" class="pp-sidebar-menu__item w-full text-left" data-account-action="Meus dados">
          <pp-icon type="sidebarWorkscale" name="professional"></pp-icon>Meus dados
        </button>
        <a href="/account-preferences" class="pp-sidebar-menu__item">
          <pp-icon type="sidebar" name="settings"></pp-icon>Preferências
        </a>
        <button type="button" class="pp-sidebar-menu__item w-full text-left" aria-haspopup="dialog" aria-controls="temas-modal" data-theme-open>
          <pp-icon type="sidebar" name="checkinWeb"></pp-icon>Temas
        </button>
        <!-- Só nas telas com tour de novidades (components/tour.js o mostra) -->
        <button type="button" class="pp-sidebar-menu__item w-full text-left" aria-haspopup="dialog" data-tour-open hidden>
          <pp-icon type="ui" name="gem"></pp-icon>Novidades da tela
        </button>
        <button type="button" class="pp-sidebar-menu__item w-full text-left" data-account-action="Central de Ajuda">
          <pp-icon type="topbar" name="helpDesk"></pp-icon>Central de Ajuda
        </button>
        <button type="button" class="pp-sidebar-menu__item w-full text-left" data-account-action="Sair">
          <pp-icon type="sidebar" name="logout"></pp-icon>Sair
        </button>
      </nav>
    </div>
  </div>
</header>
<div aria-hidden="true" class="pp-shell-divider"></div>
<!--THEME_MODAL-->
<!--NOTIFICATIONS_DRAWER-->
<!--ALERTS_DRAWER-->`;

  /* Temas do menu da conta. O id vira o atributo data-pp-theme do <html>; as
     cores de cada tema ficam em src/input.css (seção "Temas"). */
  const THEMES = [
    { id: "padrao", label: "Padrão" },
    { id: "cinza", label: "Cinza" },
    { id: "marinho", label: "Marinho" },
  ];

  /* Cada opção declara o próprio data-pp-theme, então a miniatura já é pintada
     com as cores do tema que representa. */
  const themeOption = ({ id, label }) => `<label class="pp-theme-option" data-pp-theme="${id}">
        <span class="pp-theme-preview" aria-hidden="true">
          <span class="pp-theme-preview__top"><span class="pp-logo pp-theme-preview__logo"></span></span>
          <span class="pp-theme-preview__divider"></span>
          <span class="pp-theme-preview__body">
            <span class="pp-theme-preview__rail"><i class="pp-theme-preview__dot--active"></i><i></i><i></i><i></i></span>
            <span class="pp-theme-preview__panel"><i></i><i></i><i></i><b></b></span>
          </span>
        </span>
        <span class="pp-theme-option__name">
          <span class="pp-check pp-check--radio"><input type="radio" name="tema" value="${id}" class="sr-only" /></span>
          ${escape(label)}
        </span>
      </label>`;

  /* Barra lateral "Notificações" (à direita): o sino do cabeçalho a abre,
     deslizando da direita. Lista, filtro e ações em app.js (seção
     "notificações"); estilo em input.css (.pp-drawer). */
  const NOTIFICATIONS_DRAWER = `<dialog id="notifications-drawer" class="pp-drawer" aria-labelledby="notifications-drawer-title" aria-describedby="notifications-drawer-summary">
  <div class="pp-drawer__header">
    <div class="min-w-0">
      <h2 id="notifications-drawer-title" class="pp-drawer__title">Notificações</h2>
      <p id="notifications-drawer-summary" class="pp-drawer__summary" aria-live="polite" data-drawer-summary></p>
    </div>
    <button type="button" class="pp-modal__close focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-500" aria-label="Fechar notificações" data-drawer-close>
      <pp-icon type="appbar" name="modalClose" class="size-5"></pp-icon>
    </button>
  </div>
  <div class="pp-drawer__filters">
    <div class="pp-drawer-tabs" role="radiogroup" aria-label="Mostrar">
      <label><input type="radio" name="notifications-read" value="todas" class="sr-only" checked /><span>Todas</span></label>
      <label><input type="radio" name="notifications-read" value="nao-lidas" class="sr-only" /><span>Não lidas</span></label>
      <label><input type="radio" name="notifications-read" value="lidas" class="sr-only" /><span>Lidas</span></label>
    </div>
    <div class="pp-field relative min-w-0 flex-1">
      <label for="notifications-category" class="pp-select-label">Tipo</label>
      <select id="notifications-category" name="notifications-category" class="pp-select w-full">
        <option value="">Todos os tipos</option>
      </select>
    </div>
  </div>
  <div class="pp-drawer__body scrollbar-slim" data-notifications-drawer-list></div>
  <p class="pp-drawer__empty" data-notifications-empty hidden>Nenhuma notificação com esse filtro.</p>
  <!-- Rodapé: "Marcar tudo como lida" e "Carregar mais". -->
  <div class="pp-drawer__footer">
    <div class="pp-drawer__actions">
      <button type="button" class="pp-btn pp-btn--text pp-drawer__read-all" data-notifications-read-all>
        <pp-icon type="ui" name="circleCheck" class="size-4" aria-hidden="true"></pp-icon>Marcar tudo como lida
      </button>
    </div>
    <button type="button" class="pp-btn pp-btn--md pp-btn--outline" data-notifications-more>Carregar mais</button>
  </div>
</dialog>`;

  /* Barra lateral "Alertas" (mesmo formato da de notificações). */
  const ALERTS_DRAWER = `<dialog id="alerts-drawer" class="pp-drawer" aria-labelledby="alerts-drawer-title" aria-describedby="alerts-drawer-summary">
  <div class="pp-drawer__header">
    <div class="min-w-0">
      <h2 id="alerts-drawer-title" class="pp-drawer__title">Alertas</h2>
      <p id="alerts-drawer-summary" class="pp-drawer__summary" aria-live="polite" data-alerts-summary></p>
    </div>
    <button type="button" class="pp-modal__close focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-500" aria-label="Fechar alertas" data-drawer-close>
      <pp-icon type="appbar" name="modalClose" class="size-5"></pp-icon>
    </button>
  </div>
  <div class="pp-drawer__filters pp-drawer__filters--wrap">
    <div class="pp-drawer-tabs" role="radiogroup" aria-label="Situação">
      <label><input type="radio" name="alerts-status" value="conflito" class="sr-only" checked /><span>Conflitos</span></label>
      <label><input type="radio" name="alerts-status" value="resolvido" class="sr-only" /><span>Resolvidos</span></label>
      <label><input type="radio" name="alerts-status" value="ignorado" class="sr-only" /><span>Ignorados</span></label>
      <label><input type="radio" name="alerts-status" value="todos" class="sr-only" /><span>Todos</span></label>
    </div>
    <div class="pp-drawer__selects">
      <div class="pp-field relative min-w-0 flex-1">
        <label for="alerts-type" class="pp-select-label">Tipo</label>
        <select id="alerts-type" name="alerts-type" class="pp-select w-full">
          <option value="">Todos os tipos</option>
        </select>
      </div>
      <div class="pp-field relative min-w-0 flex-1">
        <label for="alerts-who" class="pp-select-label">Profissional</label>
        <select id="alerts-who" name="alerts-who" class="pp-select w-full">
          <option value="">Todos os profissionais</option>
        </select>
      </div>
    </div>
  </div>
  <div class="pp-drawer__body scrollbar-slim" data-alerts-list></div>
  <p class="pp-drawer__empty" data-alerts-empty hidden>Nenhum alerta com esse filtro.</p>
  <!-- Rodapé: ações sobre os alertas do filtro e "Carregar mais". -->
  <div class="pp-drawer__footer">
    <div class="pp-drawer__actions">
      <button type="button" class="pp-btn pp-btn--text pp-drawer__read-all" title="Ignorar todos os alertas do filtro" data-alerts-ignore-all>
        <pp-icon type="ui" name="circleCheck" class="size-4" aria-hidden="true"></pp-icon>Ignorar todos
      </button>
      <button type="button" class="pp-btn pp-btn--text pp-drawer__read-all" title="Apagar todos os alertas do filtro" aria-live="polite" data-alerts-delete-all>
        <pp-icon type="tools" name="delete" class="size-4" aria-hidden="true"></pp-icon><span>Apagar todos</span>
      </button>
    </div>
    <button type="button" class="pp-btn pp-btn--md pp-btn--outline" data-alerts-more>Carregar mais</button>
  </div>
</dialog>`;

  const THEME_MODAL = `<dialog id="temas-modal" class="pp-modal pp-modal--compact" aria-labelledby="temas-modal-title" aria-describedby="temas-modal-desc">
  <form method="dialog" class="pp-modal__layout" data-theme-form>
    <div class="pp-modal__header">
      <h2 id="temas-modal-title" class="text-base font-semibold text-ink">Temas</h2>
      <button type="button" class="pp-modal__close focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500" aria-label="Fechar" data-theme-close>
        <pp-icon type="appbar" name="modalClose" class="size-5"></pp-icon>
      </button>
    </div>
    <div class="pp-modal__body scrollbar-slim">
      <p id="temas-modal-desc" class="mb-5 text-sm leading-5 text-muted">Escolha as cores do logo, menus, botões e fundo das páginas.</p>
      <fieldset class="pp-theme-grid">
        <legend class="sr-only">Tema</legend>
        ${THEMES.map(themeOption).join("")}
      </fieldset>
    </div>
    <div class="pp-modal__footer">
      <button type="submit" class="pp-btn">
        <pp-icon type="ui" name="circleCheck" stroke-width="1.8" class="size-5"></pp-icon>Aplicar tema
      </button>
    </div>
  </form>
</dialog>`;

  const RAIL = `<div
  aria-hidden="true"
  class="pp-shell-divider--vertical pointer-events-none absolute -top-px bottom-0 left-22 hidden w-px lg:block"
></div>
<nav aria-label="Módulos" class="hidden min-h-0 w-22 shrink-0 flex-col items-center gap-5 overflow-y-auto pt-6 scrollbar-slim lg:flex">
  <button type="button" title="Painel" aria-label="Painel" aria-expanded="false" aria-controls="rail-painel" data-rail-toggle class="pp-sidebar-link">
    <pp-icon type="sidebar" name="dashboard" class="size-6"></pp-icon>
  </button>
  <div id="rail-painel" class="pp-sidebar-menu" aria-label="Painel" hidden>
    <a href="/painel/resumo" class="pp-sidebar-menu__item"><pp-icon type="sidebar" name="dashboard"></pp-icon>Resumo</a>
    <a href="/painel/relatorios" class="pp-sidebar-menu__item"><pp-icon type="sidebarDashboard" name="report"></pp-icon>Relatórios</a>
    <a href="#" class="pp-sidebar-menu__item"><pp-icon type="sidebarDashboard" name="finance"></pp-icon>Balanço</a>
    <a href="#" class="pp-sidebar-menu__item"><pp-icon type="sidebarDashboard" name="tickets"></pp-icon>Chamados</a>
    <a href="/painel/carga-horaria" class="pp-sidebar-menu__item"><pp-icon type="sidebarDashboard" name="hours"></pp-icon>Carga horária</a>
    <a href="/painel/carga-horaria-anual" class="pp-sidebar-menu__item"><pp-icon type="sidebarDashboard" name="anualHours"></pp-icon>Carga horária anual</a>
  </div>
  <button type="button" title="Escalas" aria-label="Escalas" aria-expanded="false" aria-controls="rail-escalas" data-rail-toggle class="pp-sidebar-link">
    <pp-icon type="sidebar" name="workscale" class="size-6"></pp-icon>
  </button>
  <div id="rail-escalas" class="pp-sidebar-menu" aria-label="Escalas" hidden>
    <a href="/escala/semanal" class="pp-sidebar-menu__item"><pp-icon type="sidebarWorkscale" name="weekly"></pp-icon>Semanal</a>
    <a href="/escala/mensal" class="pp-sidebar-menu__item"><pp-icon type="sidebarWorkscale" name="monthly"></pp-icon>Mensal</a>
    <a href="#" class="pp-sidebar-menu__item"><pp-icon type="sidebarWorkscale" name="professional"></pp-icon>Profissional</a>
    <a href="/escala/busca" class="pp-sidebar-menu__item"><pp-icon type="sidebarWorkscale" name="search"></pp-icon>Busca</a>
    <a href="/escala/modelo" class="pp-sidebar-menu__item"><pp-icon type="sidebarWorkscale" name="models"></pp-icon>Modelo</a>
    <a href="/escala/justificativas-de-horario" class="pp-sidebar-menu__item"><pp-icon type="sidebarWorkscale" name="checkinJustify"></pp-icon>Justificativas de horário</a>
    <a href="/escala/cancelamentos-de-agenda" class="pp-sidebar-menu__item"><pp-icon type="sidebar" name="calendarCancel"></pp-icon>Cancelamentos de agenda</a>
    <a href="/escala/sincronizacao-de-plantoes" class="pp-sidebar-menu__item"><pp-icon type="tools" name="syncServices"></pp-icon>Sincronização de plantões</a>
  </div>
  <button type="button" title="Profissionais" aria-label="Profissionais" aria-expanded="false" aria-controls="rail-profissionais" data-rail-toggle class="pp-sidebar-link">
    <pp-icon type="sidebar" name="professionals" class="size-6"></pp-icon>
  </button>
  <div id="rail-profissionais" class="pp-sidebar-menu" aria-label="Profissionais" hidden>
    <a href="/usuarios/profissionais" class="pp-sidebar-menu__item"><pp-icon type="sidebarProfessionals" name="professionals"></pp-icon>Profissionais</a>
    <a href="/usuarios/coordenadores" class="pp-sidebar-menu__item"><pp-icon type="sidebarProfessionals" name="professionalShield"></pp-icon>Coordenadores</a>
    <a href="/usuarios/visualizadores" class="pp-sidebar-menu__item"><pp-icon type="sidebarProfessionals" name="viewers"></pp-icon>Visualizadores</a>
  </div>
  <button type="button" title="Configurações" aria-label="Configurações" aria-expanded="false" aria-controls="rail-configuracoes" data-rail-toggle class="pp-sidebar-link">
    <pp-icon type="sidebar" name="settings" class="size-6"></pp-icon>
  </button>
  <div id="rail-configuracoes" class="pp-sidebar-menu" aria-label="Configurações" hidden>
    <a href="/configuracoes/locais-e-setores" class="pp-sidebar-menu__item"><pp-icon type="sidebarSettings" name="places"></pp-icon>Locais e Setores</a>
    <a href="/configuracoes/grupos" class="pp-sidebar-menu__item"><pp-icon type="sidebarSettings" name="professionalsGroup"></pp-icon>Grupos</a>
    <a href="#" class="pp-sidebar-menu__item"><pp-icon type="sidebarSettings" name="dutyTypes"></pp-icon>Tipos de Plantão</a>
    <a href="#" class="pp-sidebar-menu__item"><pp-icon type="sidebarSettings" name="dutysituations"></pp-icon>Situações do Plantão</a>
    <a href="#" class="pp-sidebar-menu__item"><pp-icon type="sidebarSettings" name="values"></pp-icon>Valores</a>
    <a href="#" class="pp-sidebar-menu__item"><pp-icon type="sidebarSettings" name="bonus"></pp-icon>Bonificações</a>
    <a href="#" class="pp-sidebar-menu__item"><pp-icon type="sidebarSettings" name="bankAccounts"></pp-icon>Contas Bancárias</a>
    <a href="#" class="pp-sidebar-menu__item"><pp-icon type="sidebarSettings" name="businessSubmit"></pp-icon>Cadastros de CNPJ</a>
    <a href="#" class="pp-sidebar-menu__item"><pp-icon type="sidebarSettings" name="vacation"></pp-icon>Feriados</a>
    <a href="#" class="pp-sidebar-menu__item"><pp-icon type="sidebarSettings" name="autoSettings"></pp-icon>Auto-Ajustes</a>
    <a href="#" class="pp-sidebar-menu__item"><pp-icon type="sidebarSettings" name="contractTypes"></pp-icon>Tipos de Contratação</a>
    <a href="#" class="pp-sidebar-menu__item"><pp-icon type="sidebarSettings" name="productivity"></pp-icon>Produtividades</a>
    <a href="#" class="pp-sidebar-menu__item"><pp-icon type="sidebarSettings" name="ability"></pp-icon>Habilidades</a>
  </div>
  <button type="button" title="Financeiro" aria-label="Financeiro" aria-expanded="false" aria-controls="rail-financeiro" data-rail-toggle class="pp-sidebar-link">
    <pp-icon type="sidebar" name="finance" class="size-6"></pp-icon>
  </button>
  <div id="rail-financeiro" class="pp-sidebar-menu" aria-label="Financeiro" hidden>
    <a href="/financeiro/fechamento" class="pp-sidebar-menu__item"><pp-icon type="sidebarFinance" name="closure"></pp-icon>Fechamento</a>
    <a href="/financeiro/pagamentos-a-vista" class="pp-sidebar-menu__item"><pp-icon type="sidebarFinance" name="advance"></pp-icon>Pagamentos à vista</a>
  </div>
  <button type="button" title="Credenciamento" aria-label="Credenciamento" aria-expanded="false" aria-controls="rail-credenciamento" data-rail-toggle class="pp-sidebar-link">
    <pp-icon type="sidebar" name="documents" class="size-6"></pp-icon>
  </button>
  <div id="rail-credenciamento" class="pp-sidebar-menu" aria-label="Credenciamento" hidden>
    <a href="/credenciamento/documentos" class="pp-sidebar-menu__item"><pp-icon type="sidebarSettings" name="places"></pp-icon>Documentos</a>
    <a href="/credenciamento/tipos-de-documentos" class="pp-sidebar-menu__item"><pp-icon type="sidebarSettings" name="professionalsGroup"></pp-icon>Tipos de Documentos</a>
  </div>
  <a href="/comunicados" title="Comunicados" aria-label="Comunicados" class="pp-sidebar-link">
    <pp-icon type="topbar" name="post" class="size-6"></pp-icon>
  </a>
  <a href="/mensagens" title="Mensagens" aria-label="Mensagens" class="pp-sidebar-link">
    <pp-icon type="topbar" name="messagesOrEmails" class="size-6"></pp-icon>
  </a>
</nav>`;

  function breadcrumbHtml(raw) {
    if (!raw) return "";
    let items;
    try {
      items = JSON.parse(raw);
    } catch {
      console.warn("pp-app-header: breadcrumb precisa ser JSON, ex.: [{\"label\":\"Contas\",\"href\":\"/\"}]");
      return "";
    }
    const separator = `<pp-icon type="ui" name="chevronRight" stroke-width="1.9" class="size-4 text-gray-300"></pp-icon>`;
    const parts = items.map((item, index) => {
      const last = index === items.length - 1;
      if (last) return `<span class="font-medium text-ink" aria-current="page">${escape(item.label)}</span>`;
      return item.href
        ? `<a href="${escape(item.href)}" class="transition-colors hover:text-primary-500">${escape(item.label)}</a>`
        : `<span>${escape(item.label)}</span>`;
    });
    return `<nav aria-label="Você está aqui" class="ml-8 hidden items-center gap-2.5 text-sm sm:flex">${parts.join(separator)}</nav>`;
  }

  class AppHeader extends HTMLElement {
    connectedCallback() {
      if (this.dataset.rendered) return;
      this.dataset.rendered = "true";
      this.innerHTML = HEADER.replace("<!--BREADCRUMB-->", breadcrumbHtml(this.getAttribute("breadcrumb"))).replace(
        "<!--THEME_MODAL-->",
        THEME_MODAL
      ).replace("<!--NOTIFICATIONS_DRAWER-->", NOTIFICATIONS_DRAWER)
        .replace("<!--ALERTS_DRAWER-->", ALERTS_DRAWER);
      markCurrentLinks(this);
    }
  }

  class AppSidebar extends HTMLElement {
    connectedCallback() {
      if (this.dataset.rendered) return;
      this.dataset.rendered = "true";
      this.innerHTML = RAIL;
      markCurrentLinks(this);
      const forced = this.getAttribute("current");
      const toggle = forced
        ? this.querySelector(`[aria-controls="rail-${forced}"], [aria-label="${forced}" i]`)
        : this.querySelector('.pp-sidebar-menu a[aria-current="page"]')?.closest(".pp-sidebar-menu")?.previousElementSibling;
      if (toggle?.classList.contains("pp-sidebar-link")) {
        toggle.setAttribute("aria-current", "page");
        toggle.classList.add("pp-sidebar-link--selected");
      }
    }
  }

  customElements.define("pp-app-header", AppHeader);
  customElements.define("pp-app-sidebar", AppSidebar);

  /* Busca rápida (Ctrl K): carregada aqui para valer em todas as páginas. */
  if (!document.querySelector('script[src="/components/command-search.js"]')) {
    const commandSearch = document.createElement("script");
    commandSearch.src = "/components/command-search.js";
    commandSearch.defer = true;
    document.head.append(commandSearch);
  }
})();
