/* =========================================================================
   Pega Plantão — Modern
   Comportamento da tela: ícones do Design System, toast, menus e preferências.
   ========================================================================= */

/* ------------------------------------------------------------------------
   <pp-icon> — injeta os SVGs de /assets/icons.

   Todo ícone da tela vem de um arquivo da pasta: o manifesto icons.json
   resolve type + name para o SVG correspondente. O grupo "ui" reúne os
   glifos que não existem no catálogo do Lumen DS (check, chevrons e gem).

   <pp-icon type="sidebar" name="calendar" class="size-6"></pp-icon>
   <pp-icon type="ui" name="chevronDown" stroke-width="2.2"></pp-icon>
   ------------------------------------------------------------------------ */
const ICON_DIRECTORY = "/assets/icons/";

const svgCache = new Map();
let manifestPromise;

/** Catálogo de ícones (public/assets/icons/icons.json). */
function loadManifest() {
  manifestPromise ??= fetch(`${ICON_DIRECTORY}icons.json`)
    .then((response) => (response.ok ? response.json() : []))
    .catch(() => []);

  return manifestPromise;
}

/** Markup de um arquivo SVG, com cache por arquivo. */
function loadSvg(file) {
  if (!svgCache.has(file)) {
    svgCache.set(
      file,
      fetch(ICON_DIRECTORY + encodeURIComponent(file))
        .then((response) => (response.ok ? response.text() : ""))
        .catch(() => "")
    );
  }
  return svgCache.get(file);
}

/** Encontra a variante do ícone (tipo + filled + monochrome) no catálogo. */
function pickIcon(manifest, icon, type, filled, monochrome) {
  const iconName = (icon ?? "").toLowerCase();
  const typeName = type ? type.toLowerCase() : null;
  const matchesType = (item) => !typeName || item.type.toLowerCase() === typeName;

  return (
    manifest.find(
      (item) => item.icon.toLowerCase() === iconName && matchesType(item) && item.filled === filled && item.monochrome === monochrome
    ) ??
    manifest.find((item) => item.icon.toLowerCase() === iconName && matchesType(item)) ??
    null
  );
}

function parseSvg(markup) {
  const template = document.createElement("template");
  template.innerHTML = markup.trim();
  return template.content.querySelector("svg");
}

class PpIcon extends HTMLElement {
  static observedAttributes = ["name", "type", "filled", "monochrome", "stroke-width"];

  #request = 0;

  connectedCallback() {
    this.render();
  }

  attributeChangedCallback() {
    if (this.isConnected) this.render();
  }

  async render() {
    const request = ++this.#request;
    const name = this.getAttribute("name") ?? "";
    const type = this.getAttribute("type") ?? undefined;
    const filledAttr = this.getAttribute("filled");
    const filled = filledAttr !== null ? filledAttr === "true" || filledAttr === "" : undefined;
    const monochromeAttr = this.getAttribute("monochrome");
    const monochrome = monochromeAttr !== null ? monochromeAttr === "true" || monochromeAttr === "" : undefined;

    const wantsAsset =
      Boolean(type) || name.startsWith("type-") || name.endsWith(".svg") || filled !== undefined || monochrome !== undefined;

    const manifest = await loadManifest();
    if (request !== this.#request) return;

    let entry = null;
    if (wantsAsset) {
      const icon = name
        .replace(/^type-[^--]+--icon-/, "")
        .replace(/--.*$/, "")
        .replace(/\.svg$/, "");

      entry =
        pickIcon(manifest, icon, type, filled ?? false, monochrome ?? false) ??
        pickIcon(manifest, name, undefined, false, false);
    }

    if (entry) {
      await this.renderAsset(entry, request);
      return;
    }

    // Fallback: procura pelo nome do ícone no catálogo.
    entry = pickIcon(manifest, name, type, filled ?? false, monochrome ?? false);
    if (entry) {
      await this.renderAsset(entry, request);
      return;
    }

    this.replaceChildren();
  }

  async renderAsset(entry, request) {
    const markup = await loadSvg(entry.file);
    if (request !== this.#request) return;

    const svg = markup ? parseSvg(markup) : null;
    if (!svg) {
      this.replaceChildren();
      return;
    }

    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");

    const strokeWidth = this.getAttribute("stroke-width");
    if (strokeWidth) svg.setAttribute("stroke-width", strokeWidth);

    this.replaceChildren(svg);
  }
}

if (!customElements.get("pp-icon")) {
  customElements.define("pp-icon", PpIcon);
}

/* ------------------------------------------------------------------------
   Preferências (localStorage)
   ------------------------------------------------------------------------ */
const PREFS_KEY = "pp-preferencias";
const DEFAULTS = { notificarAnuncio: false, limiteCandidatura: "fim-do-planton" };

const form = document.querySelector("#prefs-form");
const toast = document.querySelector("#toast");
const toastText = document.querySelector("[data-toast-text]");

/* ---------------------------------------------------------------- toast
   Fica 6s na tela (tempo para ler mensagens mais longas) e fecha sozinho;
   o X fecha na hora. Com o mouse ou o foco no aviso, o tempo para e volta
   a contar quando saem. */
const TOAST_DURATION = 6000;
let toastTimer;
let toastHideTimer;

function hideToast() {
  if (!toast || toast.hidden) return;
  window.clearTimeout(toastTimer);
  toast.classList.add("translate-y-2", "opacity-0");
  window.clearTimeout(toastHideTimer);
  toastHideTimer = window.setTimeout(() => {
    toast.hidden = true;
  }, 220);
}

function scheduleToastHide() {
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(hideToast, TOAST_DURATION);
}

/* Ação opcional: showToast(texto, { action: { label: "Desfazer", onClick } })
   mostra um botão no aviso; clicar roda a ação e fecha o aviso. */
let toastActionButton = null;
function setToastAction(action) {
  if (!toast) return;
  if (!toastActionButton) {
    toastActionButton = document.createElement("button");
    toastActionButton.type = "button";
    toastActionButton.className =
      "ml-1 shrink-0 cursor-pointer rounded-md px-2 py-1 text-sm font-semibold text-green-800 underline underline-offset-2 transition-colors hover:bg-green-100 focus-visible:outline-2 focus-visible:outline-green-700";
    toastActionButton.dataset.toastAction = "";
    toastText?.after(toastActionButton);
  }
  toastActionButton.hidden = !action;
  toastActionButton.onclick = null;
  if (!action) return;
  toastActionButton.textContent = action.label;
  toastActionButton.onclick = () => {
    if (toast.contains(document.activeElement)) document.activeElement.blur();
    hideToast();
    /* Depois de fechar: a ação pode mostrar outro aviso. */
    action.onClick();
  };
}

/* Tom do aviso: showToast(texto, { tone }) com "success" (padrão, verde),
   "error" (vermelho: algo deu errado ou falta corrigir), "warning" (âmbar:
   deu certo em parte ou precisa de atenção) ou "info" (azul: neutro, ex.:
   "em construção"). Cores em src/input.css (#toast[data-tone]). */
const TOAST_ICONS = {
  success: ["ui", "circleCheck"],
  error: ["appbar", "recuse"],
  warning: ["sidebarandtopbar", "pendenciesOrAlerts"],
  info: ["tools", "info"],
};
function setToastTone(tone) {
  const key = TOAST_ICONS[tone] ? tone : "success";
  toast.dataset.tone = key;
  /* Erro interrompe o leitor de tela; os demais esperam a vez. */
  toast.setAttribute("role", key === "error" ? "alert" : "status");
  toast.setAttribute("aria-live", key === "error" ? "assertive" : "polite");
  const icon = toast.querySelector(":scope > pp-icon");
  if (icon) {
    const [type, name] = TOAST_ICONS[key];
    icon.setAttribute("type", type);
    icon.setAttribute("name", name);
    /* Ícones dos outros tons: uma cor só, a do tom (--pp-icon-color no CSS). */
    if (key === "success") {
      icon.removeAttribute("tone");
      icon.removeAttribute("color");
    } else {
      icon.setAttribute("tone", "solid");
      icon.setAttribute("color", "custom");
    }
  }
}

/* ------------------------------------------------- aviso dentro do modal
   Com um modal aberto, o aviso vai para o topo do conteúdo dele (no lugar
   do .pp-shift-notice), e não para a barra do topo, que fica atrás do
   modal. Mesmos tons, ícones, ação ("Desfazer") e tempo do toast. Se o
   modal fechar logo em seguida (ex.: salvou e fechou), o aviso volta para
   a barra do topo. showToast(texto, { global: true }) força a barra. */
const modalAlerts = new WeakMap();

/* Onde a mensagem aparece dentro do modal: o elemento com
   data-modal-alert-host (quando o corpo é dividido em colunas, como no
   modal do documento), senão o painel do pp-shift-modal ou o corpo. */
function modalAlertHost(dialog) {
  return (
    dialog.querySelector("[data-modal-alert-host]") ||
    dialog.querySelector(".pp-shift-panel") ||
    dialog.querySelector(".pp-modal__layout > :not(.pp-modal__header, .pp-modal__footer)") ||
    dialog.querySelector(".pp-modal__layout")
  );
}

function showModalAlert(dialog, message, options) {
  const host = modalAlertHost(dialog);
  if (!host) return false;
  const key = TOAST_ICONS[options.tone] ? options.tone : "success";
  let state = modalAlerts.get(dialog);
  if (!state || !state.element.isConnected) {
    const element = document.createElement("div");
    element.className = "pp-shift-notice pp-modal-alert";
    element.innerHTML = `<pp-icon class="size-5 shrink-0" aria-hidden="true"></pp-icon><p data-modal-alert-text></p><button type="button" class="pp-modal-alert__action" data-modal-alert-action hidden></button><button type="button" class="pp-shift-notice__close" aria-label="Fechar aviso" data-modal-alert-close><pp-icon type="appbar" name="modalClose" class="size-4"></pp-icon></button>`;
    state = { element, timer: 0 };
    const hide = () => {
      window.clearTimeout(state.timer);
      element.remove();
    };
    state.hide = hide;
    element.querySelector("[data-modal-alert-close]").addEventListener("click", hide);
    element.addEventListener("mouseenter", () => window.clearTimeout(state.timer));
    element.addEventListener("mouseleave", () => {
      window.clearTimeout(state.timer);
      state.timer = window.setTimeout(hide, TOAST_DURATION);
    });
    modalAlerts.set(dialog, state);
  }
  const { element } = state;
  element.dataset.tone = key;
  element.setAttribute("role", key === "error" ? "alert" : "status");
  const icon = element.querySelector(":scope > pp-icon");
  const [type, name] = TOAST_ICONS[key];
  icon.setAttribute("type", type);
  icon.setAttribute("name", name);
  icon.setAttribute("tone", "solid");
  icon.setAttribute("color", "custom");
  element.querySelector("[data-modal-alert-text]").textContent = message;
  const actionButton = element.querySelector("[data-modal-alert-action]");
  actionButton.hidden = !options.action;
  actionButton.onclick = null;
  if (options.action) {
    actionButton.textContent = options.action.label;
    actionButton.onclick = () => {
      state.hide();
      options.action.onClick();
    };
  }
  host.prepend(element);
  host.scrollTop = 0;
  element.scrollIntoView({ block: "nearest" });
  window.clearTimeout(state.timer);
  state.timer = window.setTimeout(state.hide, TOAST_DURATION);

  /* Fechou logo depois (salvar e fechar): o aviso vai para a barra. */
  const shownAt = Date.now();
  dialog.addEventListener(
    "close",
    () => {
      if (!element.isConnected) return;
      state.hide();
      if (Date.now() - shownAt < 400) showToast(message, { ...options, global: true });
    },
    { once: true }
  );
  return true;
}

function showToast(message, options = {}) {
  if (!toast) return;
  const dialog = options.global ? null : [...document.querySelectorAll("dialog[open]")].pop();
  if (dialog && showModalAlert(dialog, message, options)) return;
  if (toastText) toastText.textContent = message;
  setToastTone(options.tone);
  setToastAction(options.action);

  window.clearTimeout(toastHideTimer);
  toast.hidden = false;
  requestAnimationFrame(() => toast.classList.remove("translate-y-2", "opacity-0"));
  scheduleToastHide();
}

toast?.querySelector("[data-toast-close]")?.addEventListener("click", () => {
  /* O foco estava no X: devolve para a página antes de esconder. */
  if (toast.contains(document.activeElement)) document.activeElement.blur();
  hideToast();
});
toast?.addEventListener("mouseenter", () => window.clearTimeout(toastTimer));
toast?.addEventListener("mouseleave", () => !toast.hidden && !toast.contains(document.activeElement) && scheduleToastHide());
toast?.addEventListener("focusin", () => window.clearTimeout(toastTimer));
toast?.addEventListener("focusout", (event) => !toast.contains(event.relatedTarget) && !toast.matches(":hover") && scheduleToastHide());

/* ---------------------------------------------------------- account menu */
const accountContainer = document.querySelector("#account-menu-container");
const accountToggle = document.querySelector("#account-menu-toggle");
const accountMenu = document.querySelector("#account-menu");

function closeAccountMenu() {
  if (!accountToggle || !accountMenu) return;
  accountToggle.setAttribute("aria-expanded", "false");
  accountMenu.hidden = true;
}

accountToggle?.addEventListener("click", () => {
  if (!accountMenu) return;
  const expanded = accountToggle.getAttribute("aria-expanded") === "true";
  accountToggle.setAttribute("aria-expanded", String(!expanded));
  accountMenu.hidden = expanded;
});

accountMenu?.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  if (event.target.closest("[data-tour-open]")) closeAccountMenu();
  const action = event.target.closest("[data-account-action]");
  if (!action) return;
  closeAccountMenu();
  accountToggle?.focus();
  showToast(`${action.dataset.accountAction} — em construção.`, { tone: "info" });
});

document.addEventListener("click", (event) => {
  if (event.target instanceof Node && accountContainer && !accountContainer.contains(event.target)) closeAccountMenu();
});

/* ------------------------------------------------------ tamanho do texto */
/* Botões A− / A (padrão do sistema) / A+ do topbar (app-shell.js). O tamanho é o atributo
   data-pp-font-scale do <html> (sem atributo = 100%); src/input.css aplica a
   escala ao conteúdo da página (<main>) e aos modais, sem mexer no topbar e
   no menu lateral. A escolha fica salva no localStorage. */
const FONT_SCALE_KEY = "pp-tamanho-texto";
const FONT_SCALES = [90, 100, 110, 120];
const fontSizeGroup = document.querySelector("[data-font-size]");

function readFontScale() {
  const value = Number(document.documentElement.dataset.ppFontScale || 100);
  return FONT_SCALES.includes(value) ? value : 100;
}

function syncFontSizeButtons(scale) {
  if (!fontSizeGroup) return;
  fontSizeGroup.querySelector('[data-font-size-step="-1"]').disabled = scale === FONT_SCALES[0];
  fontSizeGroup.querySelector('[data-font-size-step="1"]').disabled = scale === FONT_SCALES.at(-1);
  fontSizeGroup.querySelector("[data-font-size-reset]").disabled = scale === 100;
  fontSizeGroup.title = `Tamanho do texto: ${scale}%`;
}

function applyFontScale(scale, announce = false) {
  if (scale === 100) delete document.documentElement.dataset.ppFontScale;
  else document.documentElement.dataset.ppFontScale = String(scale);
  try {
    localStorage.setItem(FONT_SCALE_KEY, String(scale));
  } catch {
    /* sem localStorage o tamanho vale só até recarregar a página */
  }
  syncFontSizeButtons(scale);
  const status = fontSizeGroup?.querySelector("[data-font-size-status]");
  if (announce && status) status.textContent = `Tamanho do texto: ${scale}%`;
}

syncFontSizeButtons(readFontScale());

fontSizeGroup?.addEventListener("click", (event) => {
  const button = event.target instanceof Element ? event.target.closest("[data-font-size-step], [data-font-size-reset]") : null;
  if (!button || button.disabled) return;
  let next = 100; /* "Padrão do sistema" */
  if (button.dataset.fontSizeStep) {
    const index = FONT_SCALES.indexOf(readFontScale()) + Number(button.dataset.fontSizeStep);
    next = FONT_SCALES[Math.min(Math.max(index, 0), FONT_SCALES.length - 1)];
  }
  applyFontScale(next, true);
  /* Botão desabilitado perde o foco: passa para outro botão do grupo. */
  if (button.disabled) fontSizeGroup.querySelector("button:not([disabled])")?.focus();
});

/* ---------------------------------------------------------------- temas */
/* Menu da conta › Temas abre #temas-modal (montado em app-shell.js). Escolher
   uma opção já aplica o tema na página como prévia; "Salvar tema" grava no
   localStorage e fechar sem salvar volta ao tema salvo. O tema é o atributo
   data-pp-theme do <html> (sem atributo = Padrão); as cores estão em
   src/input.css, seção "Temas". */
const THEME_KEY = "pp-tema";
const DEFAULT_THEME = "padrao";
const themeModal = document.querySelector("#temas-modal");
const themeForm = themeModal?.querySelector("[data-theme-form]");
let themeSaved = false;

function readSavedTheme() {
  try {
    return localStorage.getItem(THEME_KEY) || DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

function applyTheme(theme) {
  if (!theme || theme === DEFAULT_THEME) delete document.documentElement.dataset.ppTheme;
  else document.documentElement.dataset.ppTheme = theme;
}

function openThemeModal() {
  if (!themeModal || !themeForm) return;
  const current = readSavedTheme();
  const radio = themeForm.querySelector(`input[name="tema"][value="${current}"]`) ?? themeForm.querySelector('input[name="tema"]');
  if (radio) radio.checked = true;
  themeSaved = false;
  themeModal.showModal();
  radio?.focus();
}

accountMenu?.querySelector("[data-theme-open]")?.addEventListener("click", () => {
  closeAccountMenu();
  openThemeModal();
});

themeForm?.addEventListener("change", (event) => {
  if (event.target instanceof HTMLInputElement && event.target.name === "tema") applyTheme(event.target.value);
});

themeForm?.addEventListener("submit", () => {
  const theme = themeForm.querySelector('input[name="tema"]:checked')?.value ?? DEFAULT_THEME;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* sem localStorage o tema vale só até recarregar a página */
  }
  themeSaved = true;
  applyTheme(theme);
  showToast("Tema salvo com sucesso.");
});

themeModal?.querySelector("[data-theme-close]")?.addEventListener("click", () => themeModal.close());

themeModal?.addEventListener("close", () => {
  if (!themeSaved) applyTheme(readSavedTheme());
  accountToggle?.focus();
});

/* Outra aba trocou o tema: acompanha. */
window.addEventListener("storage", (event) => {
  if (event.key === THEME_KEY && !themeModal?.open) applyTheme(event.newValue || DEFAULT_THEME);
});

document.addEventListener("focusin", (event) => {
  if (event.target instanceof Node && accountContainer && !accountContainer.contains(event.target)) closeAccountMenu();
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || accountMenu?.hidden !== false) return;
  closeAccountMenu();
  accountToggle?.focus();
});

/* ----------------------------------------------------------- dialog menu */
/* pp-dialog-menu: painel flutuante ligado a um gatilho.
   <div class="pp-dialog-menu-anchor" data-dialog-menu>
     <button data-dialog-menu-trigger aria-expanded="false" aria-controls="…">
     <div id="…" class="pp-dialog-menu" role="dialog" hidden>…</div>
   </div>
   Mouse: abre ao passar (com pequeno atraso) e fecha ao sair. Clique fixa o
   painel aberto; clicar de novo, clicar fora ou Esc fecha. Teclado: Enter/Espaço
   abre e leva o foco ao primeiro campo. */
const DIALOG_MENU_OPEN_DELAY = 150;
const DIALOG_MENU_CLOSE_DELAY = 250;

function setupDialogMenu(root) {
  const trigger = root.querySelector("[data-dialog-menu-trigger]");
  const menu = root.querySelector(".pp-dialog-menu");
  if (!trigger || !menu) return;
  /* data-dialog-menu="click": abre só no clique/teclado (ex.: calendário).
     data-dialog-menu-fixed: painel fixo na tela, para gatilhos dentro de
     contêineres com overflow. */
  const opensOnHover = root.dataset.dialogMenu !== "click";
  const isFixed = root.hasAttribute("data-dialog-menu-fixed");
  let timer;
  let pinned = false;

  const isOpen = () => !menu.hidden;
  const place = () => {
    if (!isFixed || menu.hidden) return;
    const gap = 8;
    const rect = trigger.getBoundingClientRect();
    const width = menu.offsetWidth;
    const height = menu.offsetHeight;
    const preferred = menu.classList.contains("pp-dialog-menu--end") ? rect.right - width : rect.left;
    const left = Math.min(Math.max(preferred, gap), window.innerWidth - width - gap);
    const below = rect.bottom + gap;
    const top = below + height <= window.innerHeight - gap ? below : Math.max(rect.top - height - gap, gap);
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
    /* Dentro de um modal com animação (transform), o "fixed" passa a contar a
       partir do modal, não da tela: corrige pela posição medida. */
    const placed = menu.getBoundingClientRect();
    if (Math.abs(placed.left - left) > 0.5) menu.style.left = `${2 * left - placed.left}px`;
    if (Math.abs(placed.top - top) > 0.5) menu.style.top = `${2 * top - placed.top}px`;
  };
  const setOpen = (open) => {
    clearTimeout(timer);
    if (!open && menu.contains(document.activeElement)) trigger.focus({ preventScroll: true });
    const opening = open && menu.hidden;
    menu.hidden = !open;
    trigger.setAttribute("aria-expanded", String(open));
    if (!open) pinned = false;
    /* Avisa o conteúdo (ex.: calendário) para se atualizar antes de aparecer. */
    if (opening) menu.dispatchEvent(new CustomEvent("dialog-menu-open"));
    place();
  };
  menu.addEventListener("dialog-menu-close", () => setOpen(false));
  if (isFixed) {
    window.addEventListener("resize", place);
    document.addEventListener("scroll", place, true);
  }
  const setOpenLater = (open, delay) => {
    clearTimeout(timer);
    timer = setTimeout(() => setOpen(open), delay);
  };
  /* Não fecha enquanto uma lista de select do painel estiver aberta. */
  const isBusy = () => Boolean(menu.querySelector(".pp-select-menu:not([hidden])"));

  root.addEventListener("pointerenter", (event) => {
    if (opensOnHover && event.pointerType === "mouse") setOpenLater(true, DIALOG_MENU_OPEN_DELAY);
  });
  root.addEventListener("pointerleave", (event) => {
    if (!opensOnHover || event.pointerType !== "mouse" || pinned || isBusy()) return;
    setOpenLater(false, DIALOG_MENU_CLOSE_DELAY);
  });

  trigger.addEventListener("click", (event) => {
    clearTimeout(timer);
    if (isOpen() && !pinned && event.detail > 0) {
      pinned = true;
      return;
    }
    const open = !isOpen();
    setOpen(open);
    pinned = open;
    if (open && event.detail === 0) {
      (menu.querySelector("[data-dialog-menu-autofocus]") ||
        menu.querySelector("button, input:not(.sr-only), [tabindex]:not([tabindex='-1']), input"))?.focus();
    }
  });

  /* Captura: se uma lista de select estiver aberta, o Esc fecha só ela. */
  root.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !isOpen()) return;
    if (menu.querySelector(".pp-select-menu:not([hidden])")) return;
    /* Modal aberto de dentro do painel: o Esc fecha só o modal. */
    if (menu.querySelector("dialog[open]")) return;
    event.stopPropagation();
    /* Dentro de um <dialog>, o Esc também fecharia o diálogo inteiro. */
    event.preventDefault();
    setOpen(false);
    trigger.focus();
  }, true);

  document.addEventListener("pointerdown", (event) => {
    if (isOpen() && event.target instanceof Node && !root.contains(event.target)) setOpen(false);
  });
  document.addEventListener("focusin", (event) => {
    if (isOpen() && event.target instanceof Node && !root.contains(event.target)) setOpen(false);
  });
}

document.querySelectorAll("[data-dialog-menu]").forEach(setupDialogMenu);

/* ---------------------------------------------------------- notificações */
/* Barra lateral "Notificações" (à direita; o sino do cabeçalho a abre;
   conteúdo como alpha.pegaplantao.com.br/Notificacoes): lista todas, por dia,
   com filtro (todas / não lidas / lidas e tipo), "Marcar tudo como lida",
   "Marcar como lida / não lida" em cada uma e "Carregar mais" (20 por vez).
   Clicar numa notificação a marca como lida e mostra o texto inteiro. O
   contador e a bolinha do sino seguem o total de não lidas. Dados de exemplo
   (mesmos profissionais e setores das escalas), gerados de forma
   determinística. */
const notificationsTrigger = document.querySelector("[data-notifications-open]");
const notificationsDrawer = document.querySelector("#notifications-drawer");

/* Categorias = filtro "Tipo" (as mesmas do app atual). Ícones do Lumen DS
   (type "notifications", variantes Read/Unread); Registro de presença e
   Documentos usam ícones de outros grupos e ficam esmaecidos quando lidos. */
const notificationCategories = {
  candidatou: "Se candidatou",
  "cancelou-candidatura": "Cancelou candidatura",
  sistema: "Mensagens do sistema",
  avisos: "Avisos",
  trocas: "Trocas e passagens de plantão",
  aprovacao: "Aprovação de trocas e passagens",
  presenca: "Registro de presença",
  documentos: "Documentos",
  agenda: "Cancelamentos de agenda",
};
const notificationTypes = {
  candidate: { category: "candidatou", icon: "candidateAccept", title: (n) => `${n.who} se candidatou a um plantão`, text: (n) => `${n.who} se candidatou ao plantão ${n.shift}. Aprove ou recuse a candidatura na escala.` },
  candidateCancel: { category: "cancelou-candidatura", icon: "candidateRecuse", title: (n) => `${n.who} cancelou a candidatura`, text: (n) => `${n.who} cancelou a candidatura ao plantão ${n.shift}. O plantão continua anunciado.` },
  system: { category: "sistema", icon: "userError", read: "userErrorRead", unread: "userError", title: () => "Mensagem do sistema", text: (n) => `A escala de ${n.month} do ${n.sector} (${n.place}) foi liberada para os profissionais.` },
  announce: { category: "avisos", icon: "announce", title: (n) => `${n.who} anunciou um plantão`, text: (n) => `O plantão ${n.shift} foi anunciado pelo profissional responsável, ${n.who}.` },
  limit: { category: "avisos", icon: "limitHourWeekly", title: (n) => `${n.who} atingiu o limite de horas semanais`, text: (n) => `${n.who} atingiu o limite de 60 horas semanais com o plantão ${n.shift}.` },
  duplicated: { category: "avisos", icon: "duplicatedHour", title: (n) => `${n.who} tem plantões no mesmo horário`, text: (n) => `${n.who} está em dois plantões no mesmo horário: ${n.shift} e em outro setor. Revise a escala.` },
  switch: { category: "trocas", icon: "switch", title: () => "Troca de plantão entre profissionais", text: (n) => `${n.who} trocou o plantão ${n.shift} com ${n.other}.` },
  approval: { category: "aprovacao", icon: "waitingApproval", title: (n) => `${n.kind} de plantão aguardando aprovação`, text: (n) => `${n.kind} de plantão aguardando aprovação em ${n.sector} (${n.place}): ${n.shiftDate}. Pedido de ${n.who} para ${n.other}.` },
  presence: { category: "presenca", iconType: "services", icon: "checkinAlert", title: (n) => `${n.who} registrou entrada com atraso`, text: (n) => `${n.who} registrou a entrada às ${n.late} no plantão ${n.shift}.` },
  document: { category: "documentos", iconType: "modalProfessionals", icon: "info", title: (n) => `Documento enviado por ${n.who}`, text: (n) => `O documento ${n.doc} foi enviado pelo(a) profissional ${n.who}. Acesse em Profissionais › Documentos.` },
  agenda: { category: "agenda", icon: "dutyOnVacation", title: () => "Novo cancelamento de agenda", text: (n) => `Novo cancelamento de agenda para o dia ${n.shiftDate} - ${n.place} - ${n.sector}: ${n.who} não estará disponível.` },
};

/* Dados das escalas (shift-data.js) para apontar notificações e alertas
   para plantões de verdade ("Ver plantão"). As páginas de escala já carregam
   o arquivo; nas outras ele é carregado aqui. Sem ele, os exemplos saem sem
   o link. */
function withShiftData(callback) {
  if (typeof ShiftData !== "undefined") {
    callback(ShiftData);
    return;
  }
  const script = document.createElement("script");
  script.src = "/shift-data.js";
  script.addEventListener("load", () => callback(typeof ShiftData !== "undefined" ? ShiftData : null));
  script.addEventListener("error", () => callback(null));
  document.head.append(script);
}

const shiftLinkDate = (key) => key.split("-").reverse().join("/");
const shiftText = (shift) => `${shiftLinkDate(shift.key)} às ${shift.start}h - ${shift.sector} (${shift.place})`;

/* Endereço do modal do plantão: na mensal abre na mensal; nas outras
   páginas, na semanal (formato do shift-modal.js). */
function shiftHref({ sector, key, ref }) {
  const base = location.pathname.startsWith("/escala/mensal") ? "/escala/mensal" : "/escala/semanal";
  const slug = String(sector).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `${base}/plantao/${key}/${slug}/${encodeURIComponent(String(ref).replace(/:/g, "-"))}`;
}

/* Link "Ver plantão": na mesma página abre o modal sem recarregar. */
function openShiftLink(event, link, drawer) {
  const target = new URL(link.href, location.href);
  const samePage =
    typeof applyShiftRoute === "function" &&
    typeof shiftPageBase !== "undefined" &&
    target.pathname.startsWith(`${shiftPageBase}/`);
  if (!samePage) return;
  event.preventDefault();
  drawer.close();
  history.pushState(null, "", target.pathname);
  applyShiftRoute();
}

const SAMPLE_PROFESSIONALS = ["Alfonso Calzoni", "Alena Septimus", "Aspen Korsgaard", "Chance Workman", "Gretchen Dias", "Gretchen George", "Gretchen Vaccaro", "Hanna Donin", "Jaxson Rosser", "Kaylynn Vetrovs", "Nolan Lubin", "Skylar Saris", "Tiana Herwitz"];
const sampleDayKey = (offset) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

function buildNotifications(data) {
  const typeCycle = ["approval", "approval", "candidate", "switch", "agenda", "announce", "presence", "approval", "document", "candidateCancel", "limit", "candidate", "system", "duplicated", "agenda", "approval"];
  let seed = 2026;
  const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const pick = (list) => list[Math.floor(random() * list.length)];
  /* Plantões reais: próximos 14 dias (e os últimos 4, para presença). */
  const future = data ? data.range(sampleDayKey(1), sampleDayKey(14)) : [];
  const past = data ? data.range(sampleDayKey(-4), sampleDayKey(-1)) : [];
  const pools = {
    named: future.filter((shift) => shift.name),
    announced: future.filter((shift) => shift.form?.announce?.length),
    late: past.filter((shift) => shift.status === "alert"),
  };
  const poolFor = { candidate: "announced", candidateCancel: "announced", announce: "announced", presence: "late" };
  const fakeShift = () => {
    const [place, sectors] = pick([
      ["HMPP - Hospital e Maternidade Pega Plantão", ["Setor Omar Philips", "Setor Pediatria Delicada II", "Setor UTI Neonatal", "Setor Cardiologia"]],
      ["Maternidade Sanga Puitã", ["Centro Obstétrico", "Berçário"]],
    ]);
    return { key: sampleDayKey(1 + Math.floor(random() * 10)), start: pick(["07:00", "13:00", "19:00"]), sector: pick(sectors), place, name: pick(SAMPLE_PROFESSIONALS) };
  };
  const list = [];
  let when = new Date();
  when.setMinutes(when.getMinutes() - 7);
  for (let index = 0; index < 64; index += 1) {
    const type = typeCycle[index % typeCycle.length];
    const pool = pools[poolFor[type] || "named"];
    const real = pool?.length ? pick(pool) : null;
    const shift = real || fakeShift();
    /* Quem: o profissional do plantão; candidatura e anúncio, outro/fixo. */
    let who = shift.name || shift.fixedName || pick(SAMPLE_PROFESSIONALS);
    if (type === "candidate" || type === "candidateCancel") {
      who = pick(SAMPLE_PROFESSIONALS.filter((name) => name !== shift.name));
    } else if (type === "announce") who = shift.fixedName || shift.name || pick(SAMPLE_PROFESSIONALS);
    let other = pick(SAMPLE_PROFESSIONALS);
    while (other === who) other = pick(SAMPLE_PROFESSIONALS);
    const next = new Date(when.getFullYear(), when.getMonth() + 1, 1);
    const [hour] = shift.start.split(":").map(Number);
    list.push({
      type,
      at: new Date(when),
      who,
      other,
      place: shift.place,
      sector: shift.sector,
      kind: random() < 0.5 ? "Troca" : "Passagem",
      shift: shiftText(shift),
      shiftDate: `${shiftLinkDate(shift.key)} às ${shift.start.replace(":", "h")}`,
      late: shift.checkin || `${String(hour).padStart(2, "0")}:${25 + Math.floor(random() * 30)}`,
      month: next.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }),
      doc: pick(["Documento de Identidade", "Diploma", "Comprovante de residência", "Registro no conselho"]),
      /* Mensagens do sistema e documentos não apontam para um plantão. */
      link: real && type !== "system" && type !== "document" ? { sector: real.sector, key: real.key, ref: real.ref } : null,
      /* As mais recentes estão quase todas não lidas; as antigas, lidas. */
      read: index < 12 ? random() < 0.15 : random() < 0.8,
    });
    when = new Date(when.getTime() - (20 + Math.floor(random() * 240)) * 60000);
  }
  return list;
}

let exampleNotifications = [];

const notificationDate = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
const notificationTime = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" });
const notificationDay = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "2-digit", month: "long" });

function notificationItem(item, index, { drawer = false } = {}) {
  const type = notificationTypes[item.type];
  const li = document.createElement("li");
  if (drawer) {
    li.className = "pp-notification-row";
    li.classList.toggle("pp-notification-row--read", Boolean(item.read));
  }
  const button = document.createElement("button");
  button.type = "button";
  button.className = "pp-notification";
  button.classList.toggle("pp-notification--read", Boolean(item.read));
  button.dataset.notification = String(index);
  button.setAttribute("aria-expanded", String(Boolean(item.open)));
  const textId = `notification-text-${drawer ? "all-" : ""}${index}`;
  button.setAttribute("aria-controls", textId);

  const icon = document.createElement("pp-icon");
  icon.setAttribute("type", type.iconType || "notifications");
  icon.setAttribute("name", type.iconType ? type.icon : (item.read ? type.read : type.unread) || `${type.icon}${item.read ? "Read" : "Unread"}`);
  icon.setAttribute("aria-hidden", "true");
  icon.className = "pp-notification__icon";
  if (type.iconType) icon.classList.add("pp-notification__icon--plain");

  const body = document.createElement("span");
  body.className = "pp-notification__body";
  body.innerHTML = `<span class="pp-notification__when"><strong></strong> às <span></span></span>
    <strong class="pp-notification__title"></strong>
    <span class="pp-notification__text"></span>
    <span class="pp-notification__more" aria-hidden="true"></span>`;
  const when = body.querySelector(".pp-notification__when");
  if (drawer) {
    /* Na barra lateral o dia está no título do grupo: só a hora. */
    when.innerHTML = "<strong></strong>";
    when.querySelector("strong").textContent = `${notificationTime.format(item.at)}h`;
  } else {
    when.querySelector("strong").textContent = notificationDate.format(item.at);
    when.querySelector("span").textContent = `${notificationTime.format(item.at)}h`;
  }
  body.querySelector(".pp-notification__title").textContent = `${type.title(item)}:`;
  const text = body.querySelector(".pp-notification__text");
  text.id = textId;
  text.textContent = type.text(item);
  body.querySelector(".pp-notification__more").textContent = item.open ? "mostrar menos" : "continue lendo";
  if (!item.read) {
    const status = document.createElement("span");
    status.className = "sr-only";
    status.textContent = "Não lida. ";
    body.prepend(status);
  }
  button.append(icon, body);
  li.append(button);
  if (drawer) {
    /* Embaixo: "Ver plantão" (se a notificação é de um plantão) e
       "Marcar como lida / não lida". */
    const actions = document.createElement("div");
    actions.className = "pp-notification__actions";
    if (item.link) {
      const link = document.createElement("a");
      link.className = "pp-shift-link";
      link.href = shiftHref(item.link);
      link.dataset.shiftLink = "";
      link.innerHTML = '<span>Ver plantão</span><pp-icon type="ui" name="chevronRight" class="size-3.5" aria-hidden="true"></pp-icon>';
      actions.append(link);
    }
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "pp-notification__mark";
    toggle.dataset.notificationRead = String(index);
    toggle.textContent = item.read ? "Marcar como não lida" : "Marcar como lida";
    actions.append(toggle);
    li.append(actions);
  }
  return li;
}

/* Barra lateral: filtro, quantas mostrar e o texto dos grupos por dia. */
const drawerState = { read: "todas", category: "", shown: 20 };

function drawerMatches(item) {
  if (drawerState.read === "nao-lidas" && item.read) return false;
  if (drawerState.read === "lidas" && !item.read) return false;
  return !drawerState.category || notificationTypes[item.type].category === drawerState.category;
}

function dayLabel(date) {
  const today = new Date();
  const start = (value) => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const days = Math.round((start(today) - start(date)) / 86400000);
  if (days === 0) return "Hoje";
  if (days === 1) return "Ontem";
  const label = notificationDay.format(date);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function renderNotificationsDrawer() {
  if (!notificationsDrawer) return;
  const unread = exampleNotifications.filter((item) => !item.read).length;
  notificationsDrawer.querySelector("[data-notifications-read-all]").disabled = unread === 0;

  const matches = exampleNotifications.map((item, index) => ({ item, index })).filter(({ item }) => drawerMatches(item));
  const visible = matches.slice(0, drawerState.shown);
  /* Cabeçalho: não lidas · quantas o filtro mostra. */
  const unreadText = unread === 0 ? "Nenhuma não lida" : unread === 1 ? "1 não lida" : `${unread} não lidas`;
  notificationsDrawer.querySelector("[data-drawer-summary]").textContent = matches.length
    ? `${unreadText} · Exibindo ${visible.length} de ${matches.length}`
    : unreadText;
  const groups = new Map();
  visible.forEach((entry) => {
    const label = dayLabel(entry.item.at);
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(entry);
  });
  const list = notificationsDrawer.querySelector("[data-notifications-drawer-list]");
  list.replaceChildren(
    ...[...groups].map(([label, entries], groupIndex) => {
      const section = document.createElement("section");
      section.className = "pp-drawer-group";
      const heading = document.createElement("h3");
      heading.className = "pp-drawer-group__title";
      heading.id = `notifications-day-${groupIndex}`;
      heading.textContent = label;
      const items = document.createElement("ul");
      items.setAttribute("aria-labelledby", heading.id);
      items.append(...entries.map(({ item, index }) => notificationItem(item, index, { drawer: true })));
      section.append(heading, items);
      return section;
    })
  );
  notificationsDrawer.querySelector("[data-notifications-empty]").hidden = matches.length > 0;
  notificationsDrawer.querySelector("[data-notifications-more]").hidden = visible.length >= matches.length;
}

/* Barra lateral + bolinha e rótulo do sino (total de não lidas). */
function renderNotifications() {
  renderNotificationsDrawer();
  if (!notificationsTrigger) return;
  const unread = exampleNotifications.filter((item) => !item.read).length;
  notificationsTrigger.querySelector("[data-notifications-dot]").hidden = unread === 0;
  notificationsTrigger.setAttribute("aria-label", unread ? `Notificações, ${unread} não lidas` : "Notificações");
  notificationsTrigger.title = unread ? `${unread} ${unread === 1 ? "notificação não lida" : "notificações não lidas"}` : "Notificações";
}

/* Clicar numa notificação: abre/fecha o texto e marca como lida; o foco
   volta para ela depois de redesenhar. */
function toggleNotification(container, button) {
  const index = button.dataset.notification;
  const item = exampleNotifications[Number(index)];
  item.open = !item.open;
  item.read = true;
  renderNotifications();
  container.querySelector(`[data-notification="${index}"]`)?.focus();
}

notificationsTrigger?.addEventListener("click", () => openNotificationsDrawer());

function openNotificationsDrawer() {
  if (!notificationsDrawer) return;
  drawerState.shown = 20;
  renderNotificationsDrawer();
  notificationsDrawer.querySelector("[data-notifications-drawer-list]").scrollTop = 0;
  notificationsDrawer.showModal();
}

if (notificationsDrawer) {
  notificationsDrawer.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    /* Clique no fundo escurecido (fora do painel) fecha. */
    if (event.target === notificationsDrawer) {
      notificationsDrawer.close();
      return;
    }
    const shiftLink = event.target.closest("[data-shift-link]");
    if (shiftLink) {
      openShiftLink(event, shiftLink, notificationsDrawer);
      return;
    }
    if (event.target.closest("[data-drawer-close]")) {
      notificationsDrawer.close();
      return;
    }
    const mark = event.target.closest("[data-notification-read]");
    if (mark) {
      const index = mark.dataset.notificationRead;
      const item = exampleNotifications[Number(index)];
      item.read = !item.read;
      renderNotifications();
      (notificationsDrawer.querySelector(`[data-notification-read="${index}"]`) ||
        notificationsDrawer.querySelector("[data-notifications-drawer-list] button"))?.focus();
      return;
    }
    const button = event.target.closest("[data-notification]");
    if (button) {
      toggleNotification(notificationsDrawer, button);
      return;
    }
    if (event.target.closest("[data-notifications-read-all]")) {
      exampleNotifications.forEach((item) => (item.read = true));
      renderNotifications();
      showToast("Todas as notificações foram marcadas como lidas.");
      return;
    }
    if (event.target.closest("[data-notifications-more]")) {
      const first = drawerState.shown;
      drawerState.shown += 20;
      renderNotificationsDrawer();
      /* Foco na primeira das novas (quem usa teclado continua dali). */
      const matches = exampleNotifications.map((item, index) => ({ item, index })).filter(({ item }) => drawerMatches(item));
      const next = matches[first];
      if (next) notificationsDrawer.querySelector(`[data-notification="${next.index}"]`)?.focus();
    }
  });

  notificationsDrawer.addEventListener("change", (event) => {
    const target = event.target;
    if (target.name === "notifications-read") drawerState.read = target.value;
    else if (target.name === "notifications-category") drawerState.category = target.value;
    else return;
    drawerState.shown = 20;
    renderNotificationsDrawer();
    notificationsDrawer.querySelector("[data-notifications-drawer-list]").scrollTop = 0;
  });

  const categorySelect = notificationsDrawer.querySelector('[name="notifications-category"]');
  categorySelect.append(...Object.entries(notificationCategories).map(([value, label]) => new Option(label, value)));
}

/* --------------------------------------------------------------- alertas */
/* Barra lateral "Alertas" (à direita; o ícone de alerta do cabeçalho a abre;
   conteúdo como alpha.pegaplantao.com.br/Alertas). Mesmo formato da de
   notificações: grupos por dia, "Carregar mais" (20 por vez). Cada alerta
   diz o profissional e a regra (plantões no mesmo horário, limites de horas
   ou plantões, afastamento, interjornada…); "Listar plantões" mostra os
   plantões envolvidos. Filtros: situação (Conflitos, Resolvidos, Ignorados,
   Todos), tipo e profissional. "Ignorar" / "Restaurar" em cada alerta;
   "Ignorar todos" e "Apagar todos" (pede confirmação) valem para os alertas
   do filtro. O ponto vermelho do ícone indica conflitos em aberto. Dados de
   exemplo (mesmos profissionais e setores das escalas). */
const alertsTrigger = document.querySelector("[data-alerts-open]");
const alertsDrawer = document.querySelector("#alerts-drawer");

const alertTypes = {
  "mesmo-horario": { label: "Plantões no mesmo horário", icon: "duplicatedHour", title: (a) => `${a.who} possui plantões no mesmo horário` },
  "carga-semanal": { label: "Limite de carga horária semanal", icon: "limitHourWeekly", title: (a) => `${a.who} ultrapassou o limite de 60h semanais` },
  "plantoes-mes": { label: "Limite de plantões por mês", icon: "limitDutyMonthly", title: (a) => `${a.who} ultrapassou o limite de 12 plantões no mês` },
  afastamentos: { label: "Afastamentos", icon: "dutyOnVacation", title: (a) => `${a.who} tem plantão durante um afastamento` },
  "horas-consecutivas": { label: "Limite de horas consecutivas", icon: "limitHour", title: (a) => `${a.who} ultrapassou o limite de 24h consecutivas` },
  interjornada: { label: "Intervalo interjornada", icon: "limitHour", title: (a) => `${a.who} não cumpre o intervalo de 11h entre plantões` },
  "plantoes-consecutivos": { label: "Plantões consecutivos", icon: "sectorOnConsecutiveHours", title: (a) => `${a.who} tem 3 plantões em dias seguidos` },
  "horas-setor": { label: "Limite de horas consecutivas por setor", icon: "sectorOnConsecutiveHours", title: (a) => `${a.who} ultrapassou o limite de horas seguidas no setor` },
  "carga-mensal": { label: "Limite de carga horária mensal", icon: "limitDutyMonthly", title: (a) => `${a.who} ultrapassou o limite de 192h no mês` },
};
const alertStatuses = { conflito: "Conflito", resolvido: "Resolvido", ignorado: "Ignorado" };

let exampleAlerts = [];

/* Alertas de exemplo sobre os plantões reais (próximos 21 dias): "mesmo
   horário" são os conflitos de verdade da escala (mesmo profissional, mesmo
   dia e horário em dois setores); os outros listam plantões do profissional
   no período da regra. */
function buildAlerts(data) {
  const cycle = ["mesmo-horario", "carga-semanal", "mesmo-horario", "interjornada", "afastamentos", "horas-consecutivas", "plantoes-mes", "mesmo-horario", "plantoes-consecutivos", "horas-setor", "carga-mensal", "carga-semanal"];
  let seed = 812;
  const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const shifts = data ? data.range(sampleDayKey(1), sampleDayKey(21)).filter((shift) => shift.name) : [];
  const byWho = new Map();
  shifts.forEach((shift) => {
    if (!byWho.has(shift.name)) byWho.set(shift.name, []);
    byWho.get(shift.name).push(shift);
  });
  const clashes = [];
  byWho.forEach((own, who) => {
    const slots = new Map();
    own.forEach((shift) => {
      const slot = `${shift.key}|${shift.start}`;
      if (!slots.has(slot)) slots.set(slot, []);
      slots.get(slot).push(shift);
    });
    slots.forEach((group) => group.length > 1 && clashes.push({ who, shifts: group.slice(0, 2) }));
  });
  const counts = {
    "carga-semanal": 6, "plantoes-mes": 5, "carga-mensal": 5, "plantoes-consecutivos": 3,
    interjornada: 2, "horas-consecutivas": 2, "horas-setor": 2, afastamentos: 1,
  };
  const toAlertShift = (shift) => ({
    date: new Date(`${shift.key}T00:00:00`), start: shift.start, end: shift.end, place: shift.place, sector: shift.sector,
    link: { sector: shift.sector, key: shift.key, ref: shift.ref },
  });
  const list = [];
  let when = new Date();
  when.setMinutes(when.getMinutes() - 18);
  let clashIndex = 0;
  for (let index = 0; index < 42; index += 1) {
    let type = cycle[index % cycle.length];
    let who;
    let picked = [];
    if (type === "mesmo-horario" && clashes[clashIndex]) {
      ({ who, shifts: picked } = clashes[clashIndex]);
      clashIndex += 1;
    } else {
      if (type === "mesmo-horario") type = "carga-semanal";
      const candidates = [...byWho].filter(([, own]) => own.length >= Math.min(counts[type] || 2, 3));
      if (candidates.length) {
        const [name, own] = pick(candidates);
        who = name;
        const start = Math.floor(random() * Math.max(1, own.length - (counts[type] || 2)));
        picked = own.slice(start, start + (counts[type] || 2));
      } else who = pick(SAMPLE_PROFESSIONALS);
    }
    const first = picked[0] ? new Date(`${picked[0].key}T00:00:00`) : new Date();
    const around = (offset) => new Date(first.getFullYear(), first.getMonth(), first.getDate() + offset);
    const roll = random();
    list.push({
      id: index,
      type,
      who,
      at: new Date(when),
      status: index < 14 ? (roll < 0.85 ? "conflito" : "resolvido") : roll < 0.55 ? "conflito" : roll < 0.8 ? "resolvido" : "ignorado",
      note: type === "afastamentos" ? `Afastamento de ${notificationDate.format(around(-2))} a ${notificationDate.format(around(3))}.` : "",
      shifts: picked.map(toAlertShift),
    });
    when = new Date(when.getTime() - (25 + Math.floor(random() * 300)) * 60000);
  }
  return list;
}

const alertsState = { status: "conflito", type: "", who: "", shown: 20, confirmDelete: false };
const alertWeekday = new Intl.DateTimeFormat("pt-BR", { weekday: "long" });

function alertMatches(alert) {
  if (alertsState.status !== "todos" && alert.status !== alertsState.status) return false;
  if (alertsState.type && alert.type !== alertsState.type) return false;
  return !alertsState.who || alert.who === alertsState.who;
}

function alertShiftRow(item) {
  const li = document.createElement("li");
  li.className = "pp-alert-shift";
  const [startHour, startMinute] = item.start.split(":").map(Number);
  const [endHour, endMinute] = item.end.split(":").map(Number);
  const hours = ((endHour * 60 + endMinute - startHour * 60 - startMinute + 1440) % 1440 || 1440) / 60;
  const weekday = alertWeekday.format(item.date).replace(/^./, (letter) => letter.toUpperCase());
  li.innerHTML = `<span class="pp-weekly-time"></span>
    <span class="pp-alert-shift__date"><strong></strong><span></span></span>
    <span class="pp-alert-shift__place"><strong></strong><span></span></span>`;
  li.querySelector(".pp-weekly-time").innerHTML = `${item.start}<br>${item.end}`;
  li.querySelector(".pp-alert-shift__date strong").textContent = notificationDate.format(item.date);
  li.querySelector(".pp-alert-shift__date span").textContent = `${weekday} (${hours}h)`;
  li.querySelector(".pp-alert-shift__place strong").textContent = item.sector;
  li.querySelector(".pp-alert-shift__place span").textContent = item.place;
  if (item.link) {
    const link = document.createElement("a");
    link.className = "pp-shift-link";
    link.href = shiftHref(item.link);
    link.dataset.shiftLink = "";
    link.innerHTML = '<span>Ver plantão</span><pp-icon type="ui" name="chevronRight" class="size-3.5" aria-hidden="true"></pp-icon>';
    link.setAttribute("aria-label", `Ver plantão de ${notificationDate.format(item.date)}, ${item.start}, ${item.sector}`);
    li.append(link);
  }
  return li;
}

function alertItem(alert) {
  const type = alertTypes[alert.type];
  const open = alert.status === "conflito";
  const li = document.createElement("li");
  li.className = `pp-alert-row pp-alert-row--${alert.status}`;

  const head = document.createElement("div");
  head.className = "pp-alert";
  const icon = document.createElement("pp-icon");
  icon.setAttribute("type", "notifications");
  icon.setAttribute("name", `${type.icon}${open ? "Unread" : "Read"}`);
  icon.setAttribute("aria-hidden", "true");
  icon.className = "pp-notification__icon";
  const body = document.createElement("div");
  body.className = "pp-alert__body";
  body.innerHTML = `<span class="pp-notification__when"><strong></strong></span>
    <strong class="pp-alert__title"></strong>
    <span class="pp-alert__meta"><span class="pp-alert__status"></span><span class="pp-alert__type"></span></span>`;
  body.querySelector(".pp-notification__when strong").textContent = `${notificationTime.format(alert.at)}h`;
  body.querySelector(".pp-alert__title").textContent = type.title(alert);
  const status = body.querySelector(".pp-alert__status");
  status.textContent = alertStatuses[alert.status];
  status.classList.add(`pp-alert__status--${alert.status}`);
  body.querySelector(".pp-alert__type").textContent = type.label;
  const action = document.createElement("button");
  action.type = "button";
  action.className = "pp-notification__mark pp-alert__action";
  action.dataset.alertIgnore = String(alert.id);
  action.textContent = alert.status === "ignorado" ? "Restaurar" : "Ignorar este alerta";
  if (alert.status === "resolvido") action.hidden = true;
  head.append(icon, body, action);

  const listId = `alert-shifts-${alert.id}`;
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "pp-alert__toggle";
  toggle.dataset.alertToggle = String(alert.id);
  toggle.setAttribute("aria-expanded", String(Boolean(alert.open)));
  toggle.setAttribute("aria-controls", listId);
  toggle.innerHTML = '<span></span><pp-icon type="ui" name="chevronDown" class="size-3.5" aria-hidden="true"></pp-icon>';
  toggle.querySelector("span").textContent = alert.open ? "Recolher" : `Listar plantões (${alert.shifts.length})`;

  const shifts = document.createElement("div");
  shifts.id = listId;
  shifts.className = "pp-alert__shifts";
  shifts.hidden = !alert.open;
  if (alert.note) {
    const note = document.createElement("p");
    note.className = "pp-alert__note";
    note.textContent = alert.note;
    shifts.append(note);
  }
  const rows = document.createElement("ul");
  rows.setAttribute("aria-label", "Plantões do alerta");
  rows.append(...alert.shifts.map(alertShiftRow));
  shifts.append(rows);

  li.append(head);
  if (alert.shifts.length) li.append(toggle, shifts);
  return li;
}

function renderAlerts() {
  const conflicts = exampleAlerts.filter((alert) => alert.status === "conflito").length;
  if (alertsTrigger) {
    alertsTrigger.querySelector("[data-alerts-dot]").hidden = conflicts === 0;
    alertsTrigger.setAttribute("aria-label", conflicts ? `Alertas, ${conflicts} conflitos` : "Alertas");
    alertsTrigger.title = conflicts ? `${conflicts} ${conflicts === 1 ? "conflito" : "conflitos"} em aberto` : "Alertas";
  }
  if (!alertsDrawer) return;
  const matches = exampleAlerts.filter(alertMatches);
  const visible = matches.slice(0, alertsState.shown);
  /* Cabeçalho: conflitos em aberto · quantos o filtro mostra. */
  const conflictsText = conflicts === 0 ? "Nenhum conflito" : conflicts === 1 ? "1 conflito" : `${conflicts} conflitos`;
  alertsDrawer.querySelector("[data-alerts-summary]").textContent = matches.length
    ? `${conflictsText} · Exibindo ${visible.length} de ${matches.length}`
    : conflictsText;
  alertsDrawer.querySelector("[data-alerts-ignore-all]").disabled = !matches.some((alert) => alert.status === "conflito");
  const remove = alertsDrawer.querySelector("[data-alerts-delete-all]");
  remove.disabled = matches.length === 0;
  remove.classList.toggle("pp-drawer__danger", alertsState.confirmDelete);
  remove.querySelector("span").textContent = alertsState.confirmDelete ? `Apagar ${matches.length}? Clique de novo` : "Apagar todos";

  const groups = new Map();
  visible.forEach((alert) => {
    const label = dayLabel(alert.at);
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(alert);
  });
  alertsDrawer.querySelector("[data-alerts-list]").replaceChildren(
    ...[...groups].map(([label, alerts], groupIndex) => {
      const section = document.createElement("section");
      section.className = "pp-drawer-group";
      const heading = document.createElement("h3");
      heading.className = "pp-drawer-group__title";
      heading.id = `alerts-day-${groupIndex}`;
      heading.textContent = label;
      const items = document.createElement("ul");
      items.setAttribute("aria-labelledby", heading.id);
      items.append(...alerts.map(alertItem));
      section.append(heading, items);
      return section;
    })
  );
  alertsDrawer.querySelector("[data-alerts-empty]").hidden = matches.length > 0;
  alertsDrawer.querySelector("[data-alerts-more]").hidden = visible.length >= matches.length;
}

alertsTrigger?.addEventListener("click", () => {
  if (!alertsDrawer) return;
  alertsState.shown = 20;
  alertsState.confirmDelete = false;
  renderAlerts();
  alertsDrawer.querySelector("[data-alerts-list]").scrollTop = 0;
  alertsDrawer.showModal();
});

if (alertsDrawer) {
  const typeSelect = alertsDrawer.querySelector('[name="alerts-type"]');
  typeSelect.append(...Object.entries(alertTypes).map(([value, { label }]) => new Option(label, value)));

  /* Foco de volta no controle depois de redesenhar (true se achou). */
  const refocus = (selector) => {
    const element = alertsDrawer.querySelector(selector);
    element?.focus();
    return Boolean(element);
  };

  alertsDrawer.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    if (event.target === alertsDrawer || event.target.closest("[data-drawer-close]")) {
      alertsDrawer.close();
      return;
    }
    const shiftLink = event.target.closest("[data-shift-link]");
    if (shiftLink) {
      openShiftLink(event, shiftLink, alertsDrawer);
      return;
    }
    const deleteAll = event.target.closest("[data-alerts-delete-all]");
    if (!deleteAll && alertsState.confirmDelete) {
      alertsState.confirmDelete = false;
      renderAlerts();
    }
    const toggle = event.target.closest("[data-alert-toggle]");
    if (toggle) {
      const alert = exampleAlerts.find((item) => item.id === Number(toggle.dataset.alertToggle));
      alert.open = !alert.open;
      renderAlerts();
      refocus(`[data-alert-toggle="${alert.id}"]`);
      return;
    }
    const ignore = event.target.closest("[data-alert-ignore]");
    if (ignore) {
      const alert = exampleAlerts.find((item) => item.id === Number(ignore.dataset.alertIgnore));
      alert.status = alert.status === "ignorado" ? "conflito" : "ignorado";
      renderAlerts();
      showToast(alert.status === "ignorado" ? "Alerta ignorado." : "Alerta restaurado.");
      refocus(`[data-alert-ignore="${alert.id}"]`) || refocus("[data-alerts-list] button");
      return;
    }
    if (event.target.closest("[data-alerts-ignore-all]")) {
      const targets = exampleAlerts.filter((alert) => alertMatches(alert) && alert.status === "conflito");
      targets.forEach((alert) => (alert.status = "ignorado"));
      renderAlerts();
      showToast(`${targets.length} ${targets.length === 1 ? "alerta ignorado" : "alertas ignorados"}.`);
      return;
    }
    if (deleteAll) {
      /* Apagar pede um segundo clique (o botão vira a confirmação). */
      if (!alertsState.confirmDelete) {
        alertsState.confirmDelete = true;
        renderAlerts();
        refocus("[data-alerts-delete-all]");
        return;
      }
      const removed = exampleAlerts.filter(alertMatches);
      exampleAlerts = exampleAlerts.filter((alert) => !alertMatches(alert));
      alertsState.confirmDelete = false;
      renderAlerts();
      showToast(`${removed.length} ${removed.length === 1 ? "alerta apagado" : "alertas apagados"}.`);
      return;
    }
    if (event.target.closest("[data-alerts-more]")) {
      const first = alertsState.shown;
      alertsState.shown += 20;
      renderAlerts();
      const next = exampleAlerts.filter(alertMatches)[first];
      if (next) refocus(`[data-alert-toggle="${next.id}"]`);
    }
  });

  alertsDrawer.addEventListener("change", (event) => {
    const target = event.target;
    if (target.name === "alerts-status") alertsState.status = target.value;
    else if (target.name === "alerts-type") alertsState.type = target.value;
    else if (target.name === "alerts-who") alertsState.who = target.value;
    else return;
    alertsState.shown = 20;
    alertsState.confirmDelete = false;
    renderAlerts();
    alertsDrawer.querySelector("[data-alerts-list]").scrollTop = 0;
  });
  alertsDrawer.addEventListener("close", () => {
    alertsState.confirmDelete = false;
  });
}

/* Notificações e alertas de exemplo saem dos plantões das escalas: espera
   os scripts da página (shift-data.js vem depois deste) e monta os dois. */
function initNotificationsAndAlerts() {
  withShiftData((data) => {
    exampleNotifications = buildNotifications(data);
    exampleAlerts = buildAlerts(data);
    const whoSelect = alertsDrawer?.querySelector('[name="alerts-who"]');
    if (whoSelect) {
      whoSelect.append(
        ...[...new Set(exampleAlerts.map((alert) => alert.who))]
          .sort((a, b) => a.localeCompare(b, "pt-BR"))
          .map((name) => new Option(name, name))
      );
      syncSelects(whoSelect.closest(".pp-field"));
    }
    renderNotifications();
    renderAlerts();
  });
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initNotificationsAndAlerts);
else initNotificationsAndAlerts();

/* ------------------------------------------------------------ rail menus */
const rail = document.querySelector('nav[aria-label="Módulos"]');
const railToggles = rail?.querySelectorAll("[data-rail-toggle]");

function closeRailMenus() {
  railToggles?.forEach((button) => {
    button.setAttribute("aria-expanded", "false");
    const id = button.getAttribute("aria-controls");
    const menu = id ? document.getElementById(id) : null;
    if (menu) menu.hidden = true;
  });
}

function openRailMenu(button) {
  const id = button.getAttribute("aria-controls");
  const menu = id ? document.getElementById(id) : null;
  if (!menu || !rail) return;

  closeRailMenus();
  button.setAttribute("aria-expanded", "true");
  menu.hidden = false;
  const anchor = button.getBoundingClientRect();
  menu.style.left = `${anchor.right + 8}px`;
  if (id === "rail-configuracoes") {
    const top = Math.max(8, rail.getBoundingClientRect().top);
    menu.style.top = `${top}px`;
    menu.style.maxHeight = `${Math.max(0, window.innerHeight - top - 8)}px`;
  } else {
    menu.style.top = `${Math.max(8, Math.min(anchor.top, window.innerHeight - menu.offsetHeight - 8))}px`;
  }
}

rail?.addEventListener("pointerover", (event) => {
  if (event.pointerType !== "mouse" || !(event.target instanceof Element)) return;
  const item = event.target.closest(".pp-sidebar-link");
  if (!item || !rail.contains(item)) return;
  if (item instanceof HTMLButtonElement && item.hasAttribute("data-rail-toggle")) {
    if (item.getAttribute("aria-expanded") !== "true") openRailMenu(item);
  } else {
    closeRailMenus();
  }
});

rail?.addEventListener("pointerleave", (event) => {
  if (event.pointerType !== "mouse") return;
  const focused = document.activeElement;
  if (focused instanceof Element && focused.closest(".pp-sidebar-menu")) return;
  closeRailMenus();
});

rail?.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest("[data-rail-toggle]");
  if (button && rail.contains(button)) {
    const expanded = button.getAttribute("aria-expanded") === "true";
    if (expanded && event instanceof PointerEvent && event.pointerType === "mouse") return;
    if (expanded) closeRailMenus();
    else openRailMenu(button);
    return;
  }

  const menuItem = event.target.closest(".pp-sidebar-menu__item");
  if (menuItem && menuItem.getAttribute("href") === "#") {
    event.preventDefault();
    const expanded = rail.querySelector('[data-rail-toggle][aria-expanded="true"]');
    closeRailMenus();
    expanded?.focus();
    showToast("Página em construção.", { tone: "info" });
  }
});

document.addEventListener("click", (event) => {
  if (event.target instanceof Node && rail && !rail.contains(event.target)) closeRailMenus();
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  const expanded = rail?.querySelector('[data-rail-toggle][aria-expanded="true"]');
  if (!expanded) return;
  closeRailMenus();
  expanded.focus();
});

document.addEventListener("focusin", (event) => {
  if (event.target instanceof Node && rail && !rail.contains(event.target)) closeRailMenus();
});

rail?.addEventListener("scroll", closeRailMenus);
window.addEventListener("scroll", closeRailMenus, { passive: true });
window.addEventListener("resize", closeRailMenus);

/* Copia a navegação de ajustes para o disclosure de telas pequenas. */
const settingsNav = document.querySelector("#prefs-nav");
const mobileNav = document.querySelector("#prefs-nav-mobile");

if (settingsNav && mobileNav) {
  const clone = settingsNav.cloneNode(true);
  clone.id = "prefs-nav-mobile-menu";
  clone.querySelectorAll("[id]").forEach((node) => {
    node.id += "-mobile";
  });
  clone.querySelectorAll("[data-nav-toggle]").forEach((button) => {
    const controls = button.getAttribute("aria-controls");
    if (controls) button.setAttribute("aria-controls", `${controls}-mobile`);
  });
  mobileNav.replaceChildren(clone);
}

/* Só uma seção de preferências fica expandida por vez, nos dois layouts. */
const preferenceNavs = document.querySelectorAll("#prefs-nav, #prefs-nav-mobile-menu");

preferenceNavs.forEach((nav) => {
  nav.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    if (event.target.closest("a")) {
      mobileNav?.closest("details")?.removeAttribute("open");
    }
    const clicked = event.target.closest("[data-nav-toggle]");
    if (!clicked || !nav.contains(clicked)) return;

    const section = clicked.getAttribute("aria-controls")?.replace(/-mobile$/, "");
    if (!section) return;
    const shouldExpand = clicked.getAttribute("aria-expanded") !== "true";

    preferenceNavs.forEach((menu) => {
      menu.querySelectorAll("[data-nav-toggle]").forEach((button) => {
        const controls = button.getAttribute("aria-controls");
        const group = controls ? document.getElementById(controls) : null;
        if (!group || !menu.contains(group)) return;

        const expanded = shouldExpand && controls?.replace(/-mobile$/, "") === section;
        button.setAttribute("aria-expanded", String(expanded));
        group.hidden = !expanded;
        button.querySelector("[data-chevron]")?.classList.toggle("-rotate-90", !expanded);
      });
    });
  });
});

const otherSection = document.querySelector("#prefs-other-tab");
const otherTitle = document.querySelector("[data-other-tab-title]");
const otherDesc = document.querySelector("[data-other-tab-desc]");
const preferenceForms = document.querySelectorAll("[data-preference-tab]");

const TAB_DESCRIPTIONS = {
  "#bloqueio": "Configure os critérios e regras de bloqueio de plantões.",
  "#cancelamento-de-agenda": "Defina as permissões e prazos para cancelamento de agenda.",
  "#divisoes": "Ajuste os parâmetros para divisões de plantão entre profissionais.",
  "#passagens": "Configure as regras para passagem de plantão entre profissionais.",
  "#trocas": "Defina as regras de solicitação, aprovação e prazos de trocas de plantão.",
  "#afastamentos": "Configure os alertas e notificações para afastamentos de profissionais.",
  "#conflitos-de-horarios": "Defina regras de alerta para conflitos de horários na escala.",
  "#horas-consecutivas": "Defina o limite de horas consecutivas permitidas para plantonistas.",
  "#horas-consecutivas-por-setor": "Configure os limites de horas consecutivas por setor específico.",
  "#horas-semanais": "Monitore e configure a carga horária máxima semanal dos profissionais.",
  "#horas-mensais": "Monitore e configure a carga horária máxima mensal dos profissionais.",
  "#intervalo-interjornada": "Defina o tempo mínimo de descanso entre plantões consecutivos.",
  "#plantoes-consecutivos": "Configure o número máximo de plantões consecutivos permitidos.",
  "#emails-e-notificacoes": "Gerencie as preferências de envio de e-mails e notificações do sistema.",
  "#credenciamento": "Configure as exigências e validações de documentos de credenciamento.",
  "#financeiro-avancado": "Configurações financeiras avançadas e regras de repasse.",
  "#geral-e-avancado": "Parâmetros gerais de registro e controle de ponto de plantonistas.",
  "#configuracoes-adicionais": "Opções adicionais para registro de entrada e saída.",
  "#tolerancia": "Defina a tolerância de horário em minutos para check-in e check-out.",
  "#valores-padroes": "Configure os valores de referência padrões praticados na escala.",
  "#visualizacao-da-escala": "Personalize o formato de visualização e filtros da grade de escala.",
};

function updatePreferenceSection() {
  if (!settingsNav || !form) return;

  const hash = location.hash || "#anuncios";
  const selected = Array.from(settingsNav.querySelectorAll("a")).find((link) => link.getAttribute("href") === hash);
  const group = selected?.closest(".pp-nav-sub-list");
  const groupId = group?.id;

  const isAnuncios = hash === "#anuncios";
  const activeForm = Array.from(preferenceForms).find((panel) => panel.dataset.preferenceTab === hash);
  form.hidden = !isAnuncios;
  preferenceForms.forEach((panel) => {
    panel.hidden = panel !== activeForm;
  });

  if (otherSection) {
    otherSection.hidden = isAnuncios || Boolean(activeForm);
    if (!isAnuncios && !activeForm && selected) {
      const label = selected.querySelector("span")?.textContent.trim() || "Preferências";
      if (otherTitle) otherTitle.textContent = label;
      if (otherDesc) {
        otherDesc.textContent = TAB_DESCRIPTIONS[hash] ?? `Ajuste as preferências e configurações de ${label.toLowerCase()}.`;
      }
    }
  }

  preferenceNavs.forEach((nav) => {
    nav.querySelectorAll("a").forEach((link) => {
      const active = link.getAttribute("href") === hash;
      link.classList.toggle("pp-nav-sub--active", active && link.classList.contains("pp-nav-sub"));
      if (active) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });

    nav.querySelectorAll("[data-nav-toggle]").forEach((button) => {
      const controls = button.getAttribute("aria-controls");
      const panel = controls ? document.getElementById(controls) : null;
      if (!panel) return;
      const expanded = Boolean(groupId && controls.replace(/-mobile$/, "") === groupId);
      button.setAttribute("aria-expanded", String(expanded));
      panel.hidden = !expanded;
      button.querySelector("[data-chevron]")?.classList.toggle("-rotate-90", !expanded);
    });
  });

  const currentLabel = document.querySelector("[data-prefs-current]");
  if (currentLabel) {
    const groupToggle = groupId && settingsNav.querySelector(`[aria-controls="${groupId}"]`);
    const groupLabel = groupToggle?.querySelector("span")?.textContent.trim();
    const label = selected?.querySelector("span")?.textContent.trim();
    currentLabel.textContent = label ? [groupLabel, label].filter(Boolean).join(" · ") : "Preferências";
  }
}

/* Um único "Salvar Preferências" para todas as abas: envia o formulário da
   aba aberta (a validação e o salvamento continuam no submit de cada um). */
document.querySelector("[data-save-preferences]")?.addEventListener("click", () => {
  const panel = [form, ...preferenceForms].find((item) => item instanceof HTMLFormElement && !item.hidden);
  if (panel) panel.requestSubmit();
  else showToast("Preferências salvas com sucesso.");
});

window.addEventListener("hashchange", updatePreferenceSection);
updatePreferenceSection();

/* ----------------------------------------------------- preferences form */
function readStoredPreferences() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULTS };
    return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULTS };
  }
}

const checkbox = document.querySelector('input[name="notificarAnuncio"]');
const limitSelect = document.querySelector('select[name="limiteCandidatura"]');

/* Grupos de profissionais (Configurações › Grupos, groups.js), usados em
   todas as páginas. Ficam no localStorage "pp-grupos"; sem cadastro salvo,
   valem os da tela atual. Os vínculos guardam a chave ("g:<key>"), que não
   muda: renomear um grupo aparece em todo lugar. O apagado sai das listas,
   mas continua guardado (deleted) para dar nome às mensagens já enviadas. */
window.ppGroups = (() => {
  const STORAGE_KEY = "pp-grupos";
  const BASE_KEYS = ["Bloqueio - Pagamentos", "Bloqueio - Plantões", "Coringas", "Inativos", "Intervalo Interjornada", "Web Check-In"];
  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (Array.isArray(saved)) return saved.filter((group) => group && group.key && group.name);
    } catch {
      /* sem localStorage: usa os de exemplo */
    }
    return BASE_KEYS.map((key) => ({ key, name: key }));
  }
  let all = load();
  return {
    STORAGE_KEY,
    BASE_KEYS,
    /* Grupos em uso, em ordem alfabética. */
    get list() {
      return all.filter((group) => !group.deleted).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    },
    nameOf: (key) => all.find((group) => group.key === key)?.name || key,
    has: (key) => all.some((group) => group.key === key && !group.deleted),
    add(name) {
      const key = `gr-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      this.save([...all, { key, name }]);
      return key;
    },
    update(key, changes) {
      this.save(all.map((group) => (group.key === key ? { ...group, ...changes } : group)));
    },
    save(groups) {
      all = groups;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
      } catch {
        /* vale até recarregar */
      }
    },
    reload() {
      all = load();
    },
  };
})();

/* Listas de grupos dos alertas. Cada opção é um checkbox com data-multi: o
   formulário salva um array com os valores marcados. */
const slugify = (value) =>
  value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

document.querySelectorAll("[data-group-list]").forEach((list) => {
  const name = list.dataset.groupList;
  const option = (value, label, all = false) => `<label class="pp-group-option${all ? " pp-group-option--all" : ""}">
    <span class="pp-check"><input type="checkbox" class="sr-only" name="${name}" value="${value}" data-multi ${all ? "data-group-all" : ""} /><pp-icon type="ui" name="check" stroke-width="3"></pp-icon></span>
    <span>${label}</span>
  </label>`;
  list.insertAdjacentHTML("beforeend", option("todos", "Todos os profissionais", true) + window.ppGroups.list.map(({ key, name: label }) => option(slugify(key), label.replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`))).join(""));
});
/* Grupo que pode alterar plantões bloqueados ou já pagos. */
document.querySelectorAll("select[data-group-select]").forEach((select) => {
  select.replaceChildren(
    ...window.ppGroups.list.map(({ key, name }) => new Option(name, slugify(key), key === select.dataset.groupSelect, key === select.dataset.groupSelect))
  );
});

function syncGroupList(list) {
  const all = list.querySelector("[data-group-all]");
  const items = Array.from(list.querySelectorAll("input[data-multi]:not([data-group-all])"));
  if (all) all.checked = items.length > 0 && items.every((item) => item.checked);
}

const stored = readStoredPreferences();
/* Cada diálogo de Locais e Setores (modo) → aba onde fica e chave no
   localStorage. Uma aba pode ter mais de um diálogo, como Trocas. */
/* Campos salvos pelo valor digitado (limites, horários, durações, datas). */
const VALUE_INPUT_TYPES = new Set(["number", "text", "time", "date"]);

const locationStorage = {
  bloqueio: ["#bloqueio", "locaisBloqueio"],
  cancelamento: ["#cancelamento-de-agenda", "locaisCancelamento"],
  divisoes: ["#divisoes", "locaisDivisoes"],
  passagens: ["#passagens", "locaisPassagens"],
  trocas: ["#trocas", "locaisTrocas"],
  periodo: ["#trocas", "periodoTroca"],
  limite: ["#trocas", "limiteTrocas"],
  conflitos: ["#conflitos-de-horarios", "locaisConflitos"],
  horasSetor: ["#horas-consecutivas-por-setor", "locaisHorasConsecutivas"],
  distancia: ["#geral-e-avancado", "distanciaMaxima"],
  biometriaFixa: ["#geral-e-avancado", "locaisBiometriaFixa"],
  biometriaApp: ["#geral-e-avancado", "locaisBiometriaApp"],
  provaDeVida: ["#geral-e-avancado", "taxaProvaDeVida"],
  visualizacao: ["#visualizacao-da-escala", "dataLimiteVisualizacao"],
};
const locationPreferences = Object.fromEntries(
  Object.entries(locationStorage).map(([mode, [, key]]) => [mode, stored[key] ?? {}])
);
if (checkbox) checkbox.checked = stored.notificarAnuncio;
if (limitSelect) limitSelect.value = stored.limiteCandidatura;
preferenceForms.forEach((panel) => {
  panel.querySelectorAll("input[name], select[name]").forEach((input) => {
    if (!(input.name in stored)) return;
    if (input instanceof HTMLInputElement && input.type === "checkbox" && input.hasAttribute("data-multi")) {
      input.checked = Array.isArray(stored[input.name]) && stored[input.name].includes(input.value);
    } else if (input instanceof HTMLInputElement && input.type === "checkbox") input.checked = stored[input.name] === true;
    else if (input instanceof HTMLInputElement && input.type === "radio") input.checked = stored[input.name] === input.value;
    else if (input instanceof HTMLInputElement && VALUE_INPUT_TYPES.has(input.type)) input.value = stored[input.name];
    else if (input instanceof HTMLSelectElement) input.value = stored[input.name];
  });
});

document.querySelectorAll("[data-group-list]").forEach((list) => {
  syncGroupList(list);
  list.addEventListener("change", (event) => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    if (input.hasAttribute("data-group-all")) {
      list.querySelectorAll("input[data-multi]").forEach((item) => {
        item.checked = input.checked;
      });
    }
    syncGroupList(list);
  });
});

document.querySelectorAll("#prefs-form .pp-card, [data-preference-tab] .pp-card").forEach((card) => {
  /* Só conta os controles do próprio cartão: os de um grupo dependente
     aninhado pertencem ao cartão interno, não a ele. */
  const controls = Array.from(card.querySelectorAll("input, select, textarea, button, a")).filter((control) => {
    if (control.matches("[data-card-expand]")) return false;
    const group = control.closest("[data-dependent-fields]");
    return !group || !card.contains(group);
  });
  const input = controls[0];
  if (controls.length !== 1 || !(input instanceof HTMLInputElement) || input.type !== "checkbox" || !input.closest("label.pp-check")) return;

  card.classList.add("pp-card--check");
  card.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    /* Cliques nas opções aninhadas pertencem a elas, não ao cartão pai. */
    const dependent = event.target.closest("[data-dependent-fields]");
    if (dependent && card.contains(dependent)) return;
    /* No cartão empilhado (.pp-card--stack) só a linha do checkbox alterna. */
    if (card.classList.contains("pp-card--stack") && !event.target.closest(".pp-card__row")) return;
    if (event.target.closest("label, input, button, a, select, textarea") || input.matches(":disabled")) return;
    if (window.getSelection()?.toString()) return;
    input.focus();
    input.click();
  });
});

/* Cartão principal (data-master-toggle): as opções dentro de
   [data-dependent-fields] só ficam editáveis com ele marcado, como no sistema
   atual (Bloqueio, Cancelamento, Divisões, Passagens, Trocas e Alertas). */
/* data-dependent-fields="chave" segue o checkbox data-master-toggle="chave";
   sem valor, segue o checkbox principal sem valor. Várias chaves separadas por
   espaço habilitam o grupo quando qualquer uma estiver marcada (e habilitada).
   Grupos aninhados ficam desabilitados junto com o grupo de fora. */
function syncDependentFields(panel) {
  panel.querySelectorAll("fieldset[data-dependent-fields]").forEach((fields) => {
    const keys = fields.dataset.dependentFields.split(/\s+/).filter(Boolean);
    const toggles = (keys.length ? keys : [""])
      .map((key) => panel.querySelector(`[data-master-toggle="${key}"]`))
      .filter((toggle) => toggle instanceof HTMLInputElement);
    if (toggles.length) fields.disabled = !toggles.some((toggle) => toggle.checked && !toggle.matches(":disabled"));
  });
}

preferenceForms.forEach((panel) => {
  syncDependentFields(panel);
  panel.addEventListener("change", (event) => {
    if (event.target instanceof Element && event.target.matches("[data-master-toggle]")) syncDependentFields(panel);
  });
});

/* Cartão empilhado (.pp-card--stack): a seta [data-card-expand] ao lado do
   checkbox recolhe/expande as opções. Marcar o cartão sempre as expande. */
function setCardExpanded(card, expanded) {
  card.toggleAttribute("data-collapsed", !expanded);
  const button = card.querySelector(":scope > .pp-card__row [data-card-expand]");
  if (!button) return;
  const label = expanded ? "Recolher opções" : "Expandir opções";
  button.setAttribute("aria-expanded", String(expanded));
  button.setAttribute("aria-label", label);
  button.title = label;
}

document.querySelectorAll(".pp-card--stack").forEach((card) => {
  const button = card.querySelector(":scope > .pp-card__row [data-card-expand]");
  const master = card.querySelector(":scope > .pp-card__row [data-master-toggle]");
  if (!button) return;
  button.addEventListener("click", () => setCardExpanded(card, card.hasAttribute("data-collapsed")));
  master?.addEventListener("change", () => {
    if (master.checked) setCardExpanded(card, true);
  });
});

/* --------------------------------------------------------------- tooltip */
/* Esc fecha o tooltip aberto (sem fechar o modal por trás); ele volta a
   aparecer quando o mouse sai e entra de novo, ou o foco muda. */
document.addEventListener(
  "keydown",
  (event) => {
    if (event.key !== "Escape") return;
    const open = document.querySelectorAll(".pp-tooltip__bubble:popover-open");
    if (!open.length) return;
    event.preventDefault();
    event.stopPropagation();
    open.forEach((bubble) => bubble.hidePopover());
  },
  true
);

/* O balão abre como popover, na camada do topo do navegador: cabeçalhos com
   blur, campos, tabelas com rolagem e modais não o cobrem nem o cortam (um
   z-index só vale dentro do elemento pai que cria a própria camada).
   A posição é calculada aqui, junto do ícone, ao passar o mouse ou focar:
   abaixo, ou acima se não couber (--left: ao lado), sempre dentro da janela.
   Funciona com o zoom do tamanho do texto (divide pela escala do balão). */
function placeTooltip(tooltip) {
  const bubble = tooltip.querySelector(".pp-tooltip__bubble");
  if (!bubble) return;
  if (!bubble.matches(":popover-open")) {
    bubble.popover = "manual";
    bubble.showPopover();
  }
  const trigger = tooltip.querySelector("button, a, [tabindex]") || tooltip;
  /* Mede onde o balão está, sem movê-lo: se ele saísse de baixo do mouse,
     mesmo por um instante, fecharia. */
  const rect = bubble.getBoundingClientRect();
  const { width, height } = rect;
  const scale = width / bubble.offsetWidth || 1;
  const current = (name) => (parseFloat(bubble.style.getPropertyValue(name)) || 0) * scale;
  const origin = { left: rect.left - current("--pp-tip-left"), top: rect.top - current("--pp-tip-top") };
  const anchor = trigger.getBoundingClientRect();
  const margin = 8;
  const clamp = (value, size, max) => Math.max(Math.min(value, max - margin - size), margin);
  const has = (modifier) => tooltip.classList.contains(`pp-tooltip--${modifier}`);
  let side = "below";
  let left;
  let top;
  if (has("left")) {
    side = "left";
    left = anchor.left - 10 - width;
    top = anchor.top + anchor.height / 2 - height / 2;
  } else {
    left = has("start") ? anchor.left - 4 : has("end") ? anchor.right + 4 - width : anchor.left + anchor.width / 2 - width / 2;
    left = clamp(left, width, window.innerWidth);
    if (anchor.bottom + 8 + height > window.innerHeight - margin && anchor.top - 8 - height >= margin) side = "above";
    top = side === "above" ? anchor.top - 8 - height : anchor.bottom + 8;
  }
  bubble.dataset.side = side;
  bubble.style.setProperty("--pp-tip-left", `${(left - origin.left) / scale}px`);
  bubble.style.setProperty("--pp-tip-top", `${(top - origin.top) / scale}px`);
  const arrow = Math.min(Math.max(anchor.left + anchor.width / 2 - left, 12), width - 12);
  bubble.style.setProperty("--pp-tip-arrow", `${arrow / scale}px`);
}
const tooltipOf = (event) => (event.target instanceof Element ? event.target.closest(".pp-tooltip") : null);
/* Mouse, ou foco pelo teclado (um clique não prende o balão aberto). */
["pointerover", "focusin"].forEach((type) => {
  document.addEventListener(type, (event) => {
    const tooltip = tooltipOf(event);
    if (!tooltip || tooltip.contains(event.relatedTarget)) return;
    if (type === "focusin" && !event.target.matches(":focus-visible")) return;
    placeTooltip(tooltip);
  });
});
/* Fecha sem mouse nem foco. O :hover do balão é conferido à parte: na camada
   do topo ele não conta como :hover do elemento pai. */
["pointerout", "focusout"].forEach((type) => {
  document.addEventListener(type, (event) => {
    const tooltip = tooltipOf(event);
    if (!tooltip || tooltip.contains(event.relatedTarget)) return;
    requestAnimationFrame(() => {
      const bubble = tooltip.querySelector(".pp-tooltip__bubble:popover-open");
      if (!bubble || bubble.matches(":hover") || tooltip.matches(":hover, :has(:focus-visible)")) return;
      bubble.hidePopover();
    });
  });
});
/* Com a página ou o modal rolando, o balão aberto acompanha o ícone. */
document.addEventListener(
  "scroll",
  () => document.querySelectorAll(".pp-tooltip:has(> .pp-tooltip__bubble:popover-open)").forEach(placeTooltip),
  true
);

/* ---------------------------------------------------------------- select */
/* O <select> nativo continua guardando o valor (form + localStorage); a lista
   aberta é um listbox próprio, para seguir o desenho do Design System. */
let openedSelect = null;
const selectSyncs = new WeakMap();

function setupSelect(root) {
  if (!(root instanceof HTMLElement)) return null;

  const select = root.querySelector("select");
  const trigger = root.querySelector("[data-select-trigger]");
  let menu = root.querySelector("[data-select-menu]");
  const valueLabel = root.querySelector("[data-select-value]");
  const chevron = root.querySelector("[data-select-chevron]");

  if (!(select instanceof HTMLSelectElement) || !(trigger instanceof HTMLButtonElement) || !(menu instanceof HTMLElement)) return null;

  /* A lista aberta ganha um campo de busca no topo: o listbox (<ul>) vai para
     dentro de um painel (.pp-select-menu) junto com o campo e o "sem resultado". */
  const list = menu.matches('[role="listbox"]') ? menu : menu.querySelector('[role="listbox"]');
  if (!(list instanceof HTMLElement)) return null;
  if (list === menu) {
    const panel = document.createElement("div");
    panel.className = "pp-select-menu";
    panel.dataset.selectMenu = "";
    panel.hidden = true;
    list.before(panel);
    list.className = "pp-select-list";
    delete list.dataset.selectMenu;
    list.hidden = false;
    menu = panel;
  }
  const search = document.createElement("input");
  search.type = "search";
  search.className = "pp-select-search";
  search.placeholder = "Buscar";
  search.autocomplete = "off";
  search.setAttribute("aria-label", "Filtrar opções");
  search.setAttribute("aria-controls", list.id);
  const empty = document.createElement("p");
  empty.className = "pp-select-empty";
  empty.textContent = "Nenhum resultado encontrado.";
  empty.hidden = true;
  menu.replaceChildren(search, list, empty);

  const options = () => Array.from(list.querySelectorAll('[role="option"]'));
  const visibleOptions = () => options().filter((item) => !item.hidden && item.getAttribute("aria-disabled") !== "true");
  const normalize = (text) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  let active = -1;

  const filter = () => {
    const term = normalize(search.value.trim());
    let count = 0;
    options().forEach((item) => {
      const match = !term || normalize(item.dataset.label ?? item.textContent).includes(term);
      item.hidden = !match;
      if (match) count += 1;
    });
    list.querySelectorAll(".pp-select-group").forEach((header) => (header.hidden = Boolean(term)));
    empty.hidden = count > 0;
    active = -1;
  };
  search.addEventListener("input", filter);

  const sync = () => {
    const option = select.selectedOptions[0];
    if (valueLabel) valueLabel.textContent = option ? option.textContent.trim() : "";
    const dot = root.querySelector("[data-select-dot]");
    if (dot instanceof HTMLElement) dot.style.backgroundColor = option?.dataset.color || "transparent";
    trigger.disabled = select.matches(":disabled");
    options().forEach((item) => item.setAttribute("aria-selected", String(Number(item.dataset.index) === select.selectedIndex)));
  };

  const build = () => {
    list.replaceChildren(
      ...Array.from(select.options).map((option, index) => {
        /* <option disabled data-select-group>Título</option> vira um cabeçalho
           de grupo na lista (não é escolhível nem entra na navegação). */
        if (option.hasAttribute("data-select-group")) {
          const header = document.createElement("li");
          header.className = "pp-select-group";
          header.setAttribute("role", "presentation");
          header.textContent = option.textContent.trim();
          return header;
        }
        const item = document.createElement("li");
        item.className = "pp-select-option";
        item.id = `${select.id}-option-${index}`;
        item.dataset.index = String(index);
        item.tabIndex = -1;
        item.setAttribute("role", "option");
        item.setAttribute("aria-selected", "false");
        if (option.disabled || option.parentElement?.disabled) item.setAttribute("aria-disabled", "true");
        item.textContent = option.textContent.trim();
        /* <option data-tag="Setor" data-tag-tone="setor" data-indent>: etiqueta
           à direita e recuo, como nas listas de locais/setores/grupos (aba
           Anunciar do plantão, aba Grupos do profissional). A busca ignora a
           etiqueta. */
        if (option.dataset.tag) {
          item.dataset.label = item.textContent;
          const text = document.createElement("span");
          text.className = "min-w-0 truncate";
          text.textContent = item.textContent;
          const tag = document.createElement("span");
          tag.className = `pp-shift-tag${option.dataset.tagTone ? ` pp-shift-tag--${option.dataset.tagTone}` : ""}`;
          tag.textContent = option.dataset.tag;
          tag.setAttribute("aria-hidden", "true");
          item.replaceChildren(text, tag);
          item.classList.add("pp-select-option--tagged");
        }
        if (option.hasAttribute("data-indent")) item.classList.add("pp-select-option--indent");
        if (option.dataset.color) {
          const dot = document.createElement("span");
          dot.className = "pp-select-dot";
          dot.style.backgroundColor = option.dataset.color;
          dot.setAttribute("aria-hidden", "true");
          item.prepend(dot);
        }
        return item;
      }),
    );
  };

  const setActive = (index) => {
    const items = visibleOptions();
    if (items.length === 0) return;
    active = (index + items.length) % items.length;
    items[active].focus();
  };

  const open = () => {
    if (!menu.hidden || select.matches(":disabled")) return;
    openedSelect?.close();
    build();
    sync();
    search.value = "";
    empty.hidden = true;
    menu.hidden = false;
    menu.classList.remove("pp-select-menu--above", "pp-select-menu--right");
    if (floatMenu()) {
      openSelectAfter();
      return;
    }
    const menuBounds = menu.getBoundingClientRect();
    const rootBounds = root.getBoundingClientRect();
    const scrollContainer = root.closest(".pp-shift-content, main");
    const visibleBounds = scrollContainer?.getBoundingClientRect();
    const bottom = Math.min(window.innerHeight, visibleBounds?.bottom ?? window.innerHeight);
    const top = Math.max(0, visibleBounds?.top ?? 0);
    if (menuBounds.bottom > bottom && rootBounds.top - top > bottom - rootBounds.bottom) {
      menu.classList.add("pp-select-menu--above");
    }
    menu.classList.toggle("pp-select-menu--right", menuBounds.right > window.innerWidth);
    openSelectAfter();
  };

  /* Dentro de um <dialog> a lista vira popover: fica na camada de cima e não
     é cortada pelo overflow do modal (como o calendário dos campos de data).
     Abaixo do campo; acima se não couber. Com o zoom do tamanho do texto as
     coordenadas da tela são divididas pela escala real da lista. */
  const floating = () => menu.matches(":popover-open");
  const floatMenu = () => {
    if (!root.closest("dialog") || typeof menu.showPopover !== "function") return false;
    menu.setAttribute("popover", "manual");
    menu.classList.add("pp-select-menu--floating");
    menu.showPopover();
    placeMenu();
    return true;
  };
  const placeMenu = () => {
    if (!floating()) return;
    if (!trigger.getClientRects().length) {
      close();
      return;
    }
    const gap = 1;
    const margin = 8;
    const rect = trigger.getBoundingClientRect();
    const scale = menu.getBoundingClientRect().width / menu.offsetWidth || 1;
    menu.style.width = `${rect.width / scale}px`;
    const width = menu.offsetWidth * scale;
    const height = menu.offsetHeight * scale;
    const fitsBelow = rect.bottom + gap + height <= window.innerHeight - margin;
    const above = !fitsBelow && rect.top - margin > window.innerHeight - rect.bottom;
    const left = Math.min(Math.max(rect.left, margin), window.innerWidth - width - margin);
    const top = above ? Math.max(rect.top - gap - height, margin) : rect.bottom + gap;
    menu.style.left = `${left / scale}px`;
    menu.style.top = `${top / scale}px`;
  };

  const openSelectAfter = () => {
    trigger.setAttribute("aria-expanded", "true");
    chevron?.classList.add("rotate-180");
    openedSelect = { root, close, place: placeMenu };
    const enabled = visibleOptions();
    const selected = enabled.find((item) => Number(item.dataset.index) === select.selectedIndex);
    selected?.scrollIntoView({ block: "nearest" });
    active = enabled.indexOf(selected);
    search.focus();
  };

  const close = ({ focus = false } = {}) => {
    if (menu.hidden) return;
    if (floating()) menu.hidePopover();
    menu.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    chevron?.classList.remove("rotate-180");
    if (openedSelect?.root === root) openedSelect = null;
    active = -1;
    if (focus) trigger.focus();
  };

  const choose = (item) => {
    if (!item || item.getAttribute("aria-disabled") === "true") return;
    const index = Number(item.dataset.index);
    if (select.selectedIndex !== index) {
      select.selectedIndex = index;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    }
    sync();
    close({ focus: true });
  };

  trigger.addEventListener("click", () => {
    if (menu.hidden) open();
    else close({ focus: true });
  });

  trigger.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    open();
  });

  menu.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const item = event.target.closest('[role="option"]');
    if (item) choose(item);
  });

  menu.addEventListener("keydown", (event) => {
    const items = visibleOptions();

    /* No campo de busca: setas vão para a lista, Enter escolhe a 1ª opção. */
    if (event.target === search) {
      switch (event.key) {
        case "ArrowDown":
          event.preventDefault();
          setActive(0);
          break;
        case "ArrowUp":
          event.preventDefault();
          setActive(items.length - 1);
          break;
        case "Enter":
          event.preventDefault();
          choose(items[0]);
          break;
        case "Escape":
          event.preventDefault();
          close({ focus: true });
          break;
        case "Tab":
          close();
          break;
        default:
          break;
      }
      return;
    }

    /* Na lista: digitar volta para a busca; seta acima na 1ª opção também. */
    if (event.key.length === 1 && event.key !== " " && !event.ctrlKey && !event.metaKey && !event.altKey) {
      search.focus();
      return;
    }
    if (event.key === "ArrowUp" && active <= 0) {
      event.preventDefault();
      active = -1;
      search.focus();
      return;
    }
    if (items.length === 0) return;

    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setActive(active + 1);
        break;
      case "ArrowUp":
        event.preventDefault();
        setActive(active - 1);
        break;
      case "Home":
        event.preventDefault();
        setActive(0);
        break;
      case "End":
        event.preventDefault();
        setActive(items.length - 1);
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        choose(items[active]);
        break;
      case "Escape":
        event.preventDefault();
        close({ focus: true });
        break;
      case "Tab":
        close();
        break;
      default:
        break;
    }
  });

  select.addEventListener("change", sync);
  selectSyncs.set(select, sync);
  sync();
  return { sync, open, close };
}

/* Período padrão dos filtros com início e fim: os últimos 30 dias (de 30
   dias atrás até hoje). Preenche os dois campos e devolve { from, to }. */
function setLastDays(fromInput, toInput, days = 30) {
  const pad = (value) => String(value).padStart(2, "0");
  const key = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const today = new Date();
  const range = { from: key(new Date(today.getFullYear(), today.getMonth(), today.getDate() - days)), to: key(today) };
  if (fromInput) fromInput.value = range.from;
  if (toInput) toInput.value = range.to;
  return range;
}

function syncSelects(container) {
  container.querySelectorAll("select").forEach((select) => selectSyncs.get(select)?.());
}

/* Lista em popover (dentro de modal): acompanha o campo ao rolar ou
   redimensionar. Rolar a própria lista não a move. */
document.addEventListener(
  "scroll",
  (event) => {
    if (openedSelect?.place && !(event.target instanceof Node && openedSelect.root.querySelector("[data-select-menu]")?.contains(event.target))) openedSelect.place();
  },
  true
);
window.addEventListener("resize", () => openedSelect?.place?.());

["pointerdown", "focusin"].forEach((type) => {
  document.addEventListener(type, (event) => {
    if (openedSelect && event.target instanceof Node && !openedSelect.root.contains(event.target)) openedSelect.close();
  });
  document.addEventListener("reset", (event) => {
    if (event.target instanceof HTMLFormElement) setTimeout(() => syncSelects(event.target), 0);
  });
});

document.querySelectorAll("[data-select]").forEach((root) => setupSelect(root));

let nextSelectId = 0;
function enhanceSelect(select) {
  if (!(select instanceof HTMLSelectElement) || select.closest("[data-select]") || select.hasAttribute("data-native-select") || select.multiple || select.size > 1) return;

  if (!select.id) {
    do {
      nextSelectId += 1;
    } while (document.getElementById(`pp-select-${nextSelectId}`));
    select.id = `pp-select-${nextSelectId}`;
  }
  const label = select.labels[0];
  const root = document.createElement("div");
  root.className = "relative";
  root.dataset.select = "";
  if (label?.contains(select)) {
    label.after(root);
    label.htmlFor = select.id;
  } else {
    select.before(root);
  }
  root.append(select);

  const labelId = `${select.id}-label`;
  const valueId = `${select.id}-value`;
  const menuId = `${select.id}-menu`;
  let accessibleLabel = label;
  if (!accessibleLabel) {
    accessibleLabel = document.createElement("span");
    accessibleLabel.className = "sr-only";
    accessibleLabel.textContent = select.getAttribute("aria-label") || select.name || "Selecione uma opção";
    root.prepend(accessibleLabel);
  }
  if (!accessibleLabel.id) accessibleLabel.id = labelId;

  select.classList.remove("pp-select");
  select.classList.add("sr-only");
  select.tabIndex = -1;
  select.setAttribute("aria-hidden", "true");

  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "pp-select";
  trigger.dataset.selectTrigger = "";
  trigger.setAttribute("aria-haspopup", "listbox");
  trigger.setAttribute("aria-expanded", "false");
  trigger.setAttribute("aria-controls", menuId);
  trigger.setAttribute("aria-labelledby", `${accessibleLabel.id} ${valueId}`);
  /* Variante "colorfield" (Lumen): bolinha com a cor da opção antes do valor.
     Use <select data-color-select> e data-color="…" em cada <option>. */
  if (select.hasAttribute("data-color-select")) {
    trigger.classList.add("pp-select--color");
    const dot = document.createElement("span");
    dot.className = "pp-select-dot";
    dot.dataset.selectDot = "";
    dot.setAttribute("aria-hidden", "true");
    trigger.append(dot);
  }
  const value = document.createElement("span");
  value.id = valueId;
  value.dataset.selectValue = "";
  trigger.append(value);

  const chevron = document.createElement("pp-icon");
  chevron.setAttribute("type", "ui");
  chevron.setAttribute("name", "chevronDown");
  chevron.setAttribute("stroke-width", "2.4");
  chevron.dataset.selectChevron = "";
  chevron.className = "pointer-events-none absolute top-1/2 right-2 size-4 -translate-y-1/2 text-gray-500 transition-transform duration-200";

  const menu = document.createElement("ul");
  menu.id = menuId;
  menu.className = "pp-select-menu";
  menu.dataset.selectMenu = "";
  menu.setAttribute("role", "listbox");
  menu.setAttribute("aria-labelledby", accessibleLabel.id);
  menu.hidden = true;
  root.append(trigger, chevron, menu);
  setupSelect(root);
}

document.querySelectorAll("select").forEach(enhanceSelect);
new MutationObserver((mutations) => {
  if (openedSelect && !openedSelect.root.isConnected) openedSelect.close();
  mutations.forEach((mutation) => {
    if (mutation.type === "attributes") {
      if (mutation.target instanceof HTMLSelectElement) selectSyncs.get(mutation.target)?.();
      else if (mutation.target instanceof HTMLFieldSetElement) syncSelects(mutation.target);
      if (openedSelect?.root.querySelector("select")?.matches(":disabled")) openedSelect.close();
      return;
    }
    mutation.addedNodes.forEach((node) => {
      if (!(node instanceof Element)) return;
      if (node instanceof HTMLSelectElement) enhanceSelect(node);
      node.querySelectorAll("select").forEach(enhanceSelect);
    });
  });
}).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled"] });


document.querySelectorAll("#prefs-form, [data-preference-tab]").forEach((panel) => {
  panel.addEventListener("submit", (event) => {
    event.preventDefault();
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      const values = raw ? JSON.parse(raw) : {};
      const multi = {};
      panel.querySelectorAll("input[name], select[name]").forEach((input) => {
        if (input instanceof HTMLInputElement && input.type === "checkbox" && input.hasAttribute("data-multi")) {
          multi[input.name] ??= [];
          if (input.checked) multi[input.name].push(input.value);
        } else if (input instanceof HTMLInputElement && input.type === "checkbox") values[input.name] = input.checked;
        else if (input instanceof HTMLInputElement && input.type === "radio") { if (input.checked) values[input.name] = input.value; }
        else if (input instanceof HTMLInputElement && VALUE_INPUT_TYPES.has(input.type)) values[input.name] = input.value;
        else if (input instanceof HTMLSelectElement) values[input.name] = input.value;
      });
      if (panel.dataset.preferenceTab === "#tolerancia") values.toleranciaParametros = toleranciaParametros;
      Object.assign(values, multi);
      Object.entries(locationStorage).forEach(([mode, [hash, key]]) => {
        if (hash === panel.dataset.preferenceTab) values[key] = locationPreferences[mode];
      });
      localStorage.setItem(PREFS_KEY, JSON.stringify(values));
      showToast("Preferências salvas com sucesso.");
    } catch (error) {
      console.error("Não foi possível salvar as preferências.", error);
      showToast("Não foi possível salvar as preferências.", { tone: "error" });
    }
  });
});

/* --------------------------------------- example locations configuration */
const locaisModal = document.querySelector("#locais-modal");
const locaisForm = document.querySelector("#locais-form");
const locaisSearch = document.querySelector("#locais-search");
const locaisTable = document.querySelector(".pp-locais-table");
const locaisEmpty = document.querySelector("#locais-empty");
const exampleLocations = [6, 4].map((count, index) => ({
  name: `Hospital de exemplo ${index + 1}`,
  sectors: Array.from({ length: count }, (_, sectorIndex) => ({
    id: `${index + 1}-${sectorIndex + 1}`,
    name: `Setor de exemplo ${sectorIndex + 1}`,
  })),
}));
const locationColumns = [
  { key: "anunciar", label: "Anunciar" },
  { key: "manual", label: "Escolha manual" },
  { key: "automatica", label: "Escolha automática" },
];

function locationCheckbox(column, label, group) {
  return `<td><label class="pp-check">
    <input type="checkbox" class="sr-only" data-column="${column.key}" ${group ? "data-group-check" : "data-sector-check"} aria-label="${column.label}: ${label}" />
    <pp-icon type="ui" name="check" stroke-width="3"></pp-icon>
  </label></td>`;
}

function locationGroupGap(index, count, columns) {
  return index < count - 1
    ? `<tr class="pp-locais-table__gap" aria-hidden="true"><td colspan="${columns}"></td></tr>`
    : "";
}

if (locaisTable) {
  exampleLocations.forEach(({ name: hospital, sectors }, index) => {
    const rows = sectors.map(({ name: sector }) => {
      return `<tr class="pp-locais-table__sector" data-sector-row>
        <th scope="row" class="font-normal">${sector}</th>
        ${locationColumns.map((column) => locationCheckbox(column, `${sector}, ${hospital}`, false)).join("")}
      </tr>`;
    }).join("");
    const gap = locationGroupGap(index, exampleLocations.length, locationColumns.length + 1);
    locaisTable.insertAdjacentHTML(
      "beforeend",
      `<tbody data-location-group data-location-name="${hospital}">
      <tr class="pp-locais-table__group">
        <th scope="row">${hospital}</th>
        ${locationColumns.map((column) => locationCheckbox(column, `todos os setores de ${hospital}`, true)).join("")}
      </tr>
      ${rows}${gap}
    </tbody>`
    );
  });
}

function filterLocations() {
  const normalize = (value) =>
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  const query = normalize(locaisSearch?.value.trim() ?? "");
  let visibleGroups = 0;

  locaisTable?.querySelectorAll("[data-location-group]").forEach((group) => {
    const matchesLocation = normalize(group.dataset.locationName ?? "").includes(query);
    let visibleSectors = 0;
    group.querySelectorAll("[data-sector-row]").forEach((row) => {
      const matches = matchesLocation || normalize(row.querySelector("th")?.textContent ?? "").includes(query);
      row.hidden = !matches;
      if (matches) visibleSectors++;
    });
    group.hidden = visibleSectors === 0;
    if (!group.hidden) visibleGroups++;
  });

  if (locaisEmpty) locaisEmpty.hidden = visibleGroups > 0;
}

locaisTable?.addEventListener("change", (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || !input.dataset.column) return;
  const group = input.closest("[data-location-group]");
  if (!group) return;

  const column = input.dataset.column;
  const groupCheck = group.querySelector(`[data-group-check][data-column="${column}"]`);
  const sectorChecks = group.querySelectorAll(`[data-sector-check][data-column="${column}"]`);
  if (!groupCheck) return;
  if (input === groupCheck) {
    sectorChecks.forEach((sectorCheck) => {
      sectorCheck.checked = input.checked;
    });
  }
  const checked = Array.from(sectorChecks).filter((sectorCheck) => sectorCheck.checked).length;
  groupCheck.checked = checked === sectorChecks.length;
  groupCheck.indeterminate = checked > 0 && checked < sectorChecks.length;
});

locaisSearch?.addEventListener("input", filterLocations);
locaisForm?.addEventListener("submit", (event) => event.preventDefault());
locaisModal?.querySelectorAll("[data-modal-close]").forEach((button) => {
  button.addEventListener("click", () => locaisModal.close());
});
document.querySelectorAll("[data-locais]").forEach((button) => {
  button.addEventListener("click", () => {
    if (!locaisModal || !locaisForm) return;
    locaisForm.reset();
    locaisTable?.querySelectorAll("[data-group-check]").forEach((groupCheck) => {
      groupCheck.indeterminate = false;
    });
    filterLocations();
    locaisModal.showModal();
  });
});

/* --------------------------------------- locations for other preferences */
const preferenceLocationsModal = document.querySelector("#locais-preferencia-modal");
const preferenceLocationsForm = document.querySelector("#locais-preferencia-form");
const preferenceLocationsTable = document.querySelector(".pp-locais-preferencia");
const preferenceLocationsSearch = document.querySelector("#locais-preferencia-search");
const preferenceLocationsEmpty = document.querySelector("#locais-preferencia-empty");
const preferenceLocationsTitle = document.querySelector("#locais-preferencia-title");
/* level "local": uma linha por Local (sem setores), como Bloqueio por local,
   Período para troca e Limite mensal no sistema atual.
   choice: checkbox ao lado do nome do setor (Cancelamento, Divisões). */
const approvalColumns = [{ key: "aprovacao", label: "Necessita aprovação" }, { key: "justificativa", label: "Necessita justificativa" }];
const locationModes = {
  bloqueio: { level: "local", columns: [{ key: "data", label: "Data limite", type: "date" }] },
  cancelamento: { columns: [], choice: "Permitir cancelamento" },
  divisoes: { columns: [], choice: "Permitir divisão" },
  passagens: { columns: approvalColumns },
  trocas: { columns: approvalColumns },
  periodo: {
    level: "local",
    columns: [{ key: "periodo", label: "Período", type: "select", options: [["", "Sem restrição"], ["semana", "Semana"], ["mes", "Mês"]] }],
  },
  limite: { level: "local", columns: [{ key: "quantidade", label: "Quantidade", type: "number", placeholder: "Sem limite" }] },
  conflitos: { columns: [{ key: "ignorar", label: "Ignorar conflitos" }] },
  horasSetor: { columns: [{ key: "horas", label: "Horas consecutivas", type: "number" }] },
  distancia: { columns: [{ key: "metros", label: "Distância máxima (metros)", type: "number", max: 99999, placeholder: "Sem limite" }] },
  biometriaFixa: { columns: [{ key: "exigir", label: "Exigir sempre" }] },
  biometriaApp: { columns: [{ key: "exigir", label: "Exigir sempre" }] },
  provaDeVida: { columns: [{ key: "taxa", label: "Taxa de verificação (%)", type: "number", max: 100, placeholder: "0" }] },
  visualizacao: { columns: [{ key: "data", label: "Data limite", type: "date" }] },
};
let currentLocationMode;

function preferenceCheck(field, label, sectorId = "", group = false) {
  return `<label class="pp-check">
    <input type="checkbox" class="sr-only" data-field="${field}" ${group ? "data-preference-group" : `data-preference-sector="${sectorId}"`} aria-label="${label}" />
    <pp-icon type="ui" name="check" stroke-width="3"></pp-icon>
  </label>`;
}

function preferenceDate(label, sectorId = "") {
  return `<input type="date" class="pp-input pp-locais-date" data-field="data" ${sectorId ? `data-preference-sector="${sectorId}"` : "data-preference-all-dates"} aria-label="${label}" />`;
}

function preferenceNumber(field, label, sectorId = "", group = false, placeholder = "—", max = 999) {
  return `<input type="number" min="0" max="${max}" step="1" inputmode="numeric" class="pp-number pp-number--table" data-field="${field}" ${group ? "data-preference-all-number" : `data-preference-sector="${sectorId}"`} aria-label="${label}" placeholder="${placeholder}" />`;
}

/* <select> nativo (data-native-select): o menu próprio do pp-select seria
   cortado pela rolagem da tabela do diálogo. */
function preferenceSelect(column, label, sectorId) {
  const options = column.options.map(([value, text]) => `<option value="${value}">${text}</option>`).join("");
  return `<select class="pp-input pp-locais-select" data-native-select data-field="${column.key}" data-preference-sector="${sectorId}" aria-label="${label}">${options}</select>`;
}

function preferenceCell(column, label, sectorId = "", group = false) {
  if (column.type === "number") return preferenceNumber(column.key, label, sectorId, group, column.placeholder, column.max);
  if (column.type === "date") return `<input type="date" class="pp-input pp-locais-date" data-field="${column.key}" ${group ? "data-preference-all-number" : `data-preference-sector="${sectorId}"`} aria-label="${label}" />`;
  if (column.type === "select") return preferenceSelect(column, label, sectorId);
  return preferenceCheck(column.key, label, sectorId, group);
}

function syncPreferenceGroups() {
  preferenceLocationsTable?.querySelectorAll("[data-preference-group]").forEach((groupCheck) => {
    const group = groupCheck.closest("tbody");
    const checks = group.querySelectorAll(`[data-preference-sector][data-field="${groupCheck.dataset.field}"]`);
    const checked = Array.from(checks).filter((input) => input.checked).length;
    groupCheck.checked = checks.length > 0 && checked === checks.length;
    groupCheck.indeterminate = checked > 0 && checked < checks.length;
  });
  preferenceLocationsTable?.querySelectorAll("[data-preference-all-number]").forEach((allNumber) => {
    const group = allNumber.closest("tbody");
    const numbers = Array.from(group.querySelectorAll(`[data-preference-sector][data-field="${allNumber.dataset.field}"]`), (input) => input.value);
    allNumber.value = numbers.length && numbers.every((value) => value === numbers[0]) ? numbers[0] : "";
  });
  const allDates = preferenceLocationsTable?.querySelector("[data-preference-all-dates]");
  if (allDates) {
    const dates = Array.from(preferenceLocationsTable.querySelectorAll('[data-preference-sector][data-field="data"]'), (input) => input.value);
    allDates.value = dates.length && dates.every((date) => date === dates[0]) ? dates[0] : "";
  }
}

function filterPreferenceLocations() {
  const normalize = (value) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const query = normalize(preferenceLocationsSearch.value.trim());
  let visible = 0;
  preferenceLocationsTable.querySelectorAll("tbody").forEach((group) => {
    let visibleInGroup = 0;
    group.querySelectorAll("[data-preference-row]").forEach((row) => {
      row.hidden = !normalize(row.dataset.search).includes(query);
      if (!row.hidden) visibleInGroup++;
    });
    group.hidden = visibleInGroup === 0;
    visible += visibleInGroup;
  });
  preferenceLocationsEmpty.hidden = visible > 0;
}

function renderPreferenceLocations(mode) {
  const config = locationModes[mode];
  const columns = config.columns;
  const heading = preferenceLocationsTable.querySelector("thead tr");
  heading.querySelectorAll("[data-preference-heading]").forEach((cell) => cell.remove());
  columns.forEach(({ label }) => heading.insertAdjacentHTML("beforeend", `<th scope="col" data-preference-heading>${label}</th>`));
  preferenceLocationsTable.querySelectorAll("tbody").forEach((body) => body.remove());
  preferenceLocationsTable.classList.toggle("pp-locais-preferencia--cancelamento", Boolean(config.choice));
  preferenceLocationsTitle.textContent = config.level === "local" ? "Locais" : "Locais e Setores";
  preferenceLocationsSearch.placeholder = config.level === "local" ? "Pesquise por um local..." : "Pesquise por um local ou setor...";

  if (config.level === "local") {
    /* Bloqueio geral: uma única data para todos os locais. */
    const tipo = document.querySelector('select[name="tipoBloqueio"]')?.value;
    const rows = mode === "bloqueio" && tipo !== "local"
      ? [{ id: "todos", name: "Todos os locais" }]
      : exampleLocations.map((location, index) => ({ id: `local-${index + 1}`, name: location.name }));
    const body = rows.map(({ id, name }) => {
      const cells = columns.map((column) => `<td>${preferenceCell(column, `${column.label}: ${name}`, id)}</td>`).join("");
      return `<tr class="pp-locais-table__sector pp-locais-table__local" data-preference-row data-search="${name}"><th scope="row" class="font-normal">${name}</th>${cells}</tr>`;
    }).join("");
    preferenceLocationsTable.insertAdjacentHTML("beforeend", `<tbody>${body}</tbody>`);
  } else {
    exampleLocations.forEach((location, index) => {
      const groupCells = columns.map((column) => `<td>${preferenceCell(column, `${column.label}: todos os setores de ${location.name}`, "", true)}</td>`).join("");
      const groupName = config.choice
        ? `<label class="pp-locais-preferencia__choice">${preferenceCheck("permitido", `${config.choice}: todos os setores de ${location.name}`, "", true)}${location.name}</label>`
        : location.name;
      const rows = location.sectors.map((sector) => {
        const fullName = `${sector.name}, ${location.name}`;
        const cells = columns.map((column) => `<td>${preferenceCell(column, `${column.label}: ${fullName}`, sector.id)}</td>`).join("");
        const sectorName = config.choice
          ? `<label class="pp-locais-preferencia__choice">${preferenceCheck("permitido", `${config.choice}: ${fullName}`, sector.id)}${sector.name}</label>`
          : sector.name;
        return `<tr class="pp-locais-table__sector" data-preference-row data-search="${fullName}"><th scope="row" class="font-normal">${sectorName}</th>${cells}</tr>`;
      }).join("");
      const gap = locationGroupGap(index, exampleLocations.length, columns.length + 1);
      preferenceLocationsTable.insertAdjacentHTML("beforeend", `<tbody><tr class="pp-locais-table__group"><th scope="row">${groupName}</th>${groupCells}</tr>${rows}${gap}</tbody>`);
    });
  }

  const values = locationPreferences[mode];
  preferenceLocationsTable.querySelectorAll("[data-preference-sector]").forEach((input) => {
    const value = values[input.dataset.preferenceSector]?.[input.dataset.field];
    if (input.type === "checkbox") input.checked = value === true;
    else if (typeof value === "string") input.value = value;
  });
  syncPreferenceGroups();
  filterPreferenceLocations();
}

preferenceLocationsSearch?.addEventListener("input", filterPreferenceLocations);
preferenceLocationsSearch?.addEventListener("keydown", (event) => {
  if (event.key === "Enter") event.preventDefault();
});
preferenceLocationsTable?.addEventListener("change", (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  if (input.hasAttribute("data-preference-group")) {
    input.closest("tbody").querySelectorAll(`[data-preference-sector][data-field="${input.dataset.field}"]`).forEach((sector) => {
      sector.checked = input.checked;
    });
  } else if (input.hasAttribute("data-preference-all-number")) {
    input.closest("tbody").querySelectorAll(`[data-preference-sector][data-field="${input.dataset.field}"]`).forEach((sector) => {
      sector.value = input.value;
    });
  } else if (input.hasAttribute("data-preference-all-dates")) {
    preferenceLocationsTable.querySelectorAll('[data-preference-sector][data-field="data"]').forEach((sector) => {
      sector.value = input.value;
    });
  }
  syncPreferenceGroups();
});
preferenceLocationsForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  const values = {};
  preferenceLocationsTable.querySelectorAll("[data-preference-sector]").forEach((input) => {
    const id = input.dataset.preferenceSector;
    values[id] ??= {};
    values[id][input.dataset.field] = input.type === "checkbox" ? input.checked : input.value;
  });
  locationPreferences[currentLocationMode] = values;
  preferenceLocationsModal.close();
});
preferenceLocationsModal?.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  event.preventDefault();
  preferenceLocationsModal.close();
});
preferenceLocationsModal?.querySelector("[data-preferencia-close]")?.addEventListener("click", () => preferenceLocationsModal.close());
document.querySelectorAll("[data-locais-preferencia]").forEach((button) => {
  button.addEventListener("click", () => {
    currentLocationMode = button.dataset.locaisPreferencia;
    preferenceLocationsSearch.value = "";
    renderPreferenceLocations(currentLocationMode);
    preferenceLocationsModal.showModal();
    preferenceLocationsSearch.focus();
  });
});
document.querySelectorAll("[data-locais-pendente]").forEach((button) => {
  button.addEventListener("click", () => showToast("Configuração de locais e setores — em construção.", { tone: "info" }));
});

/* ------------------------------------------------- prototype affordances */
document.querySelectorAll("[data-help]").forEach((button) => {
  button.addEventListener("click", () => showToast("Suporte — em construção.", { tone: "info" }));
});

/* ------------------------------------------- live reload (npm run dev) */
/* ?no-reload desliga o SSE (usado por capturas headless). */
if ("EventSource" in window && !new URLSearchParams(location.search).has("no-reload")) {
  const liveReload = new EventSource("/live-reload");
  liveReload.addEventListener("reload", () => location.reload());
}


/* ------------------------------------------------------------- tolerância */
/* Parâmetros de tolerância de entrada e saída: cada um vale para um período e
   tem a regra geral e, opcionalmente, regras por local. As alterações ficam em
   memória e são gravadas por "Salvar Preferências" (toleranciaParametros). */
const TOLERANCIA_PADRAO = {
  entrada: "00:30",
  saida: "00:30",
  antecipada: "sim",
  antecipadaTempo: "00:00",
  postergada: "sim",
  postergadaTempo: "00:00",
  acrescimo: "sim",
  acrescimoTempo: "00:01",
  desconto: "sim",
  descontoTempo: "00:01",
  sobreposicao: "nao",
};
let toleranciaParametros = Array.isArray(stored.toleranciaParametros)
  ? stored.toleranciaParametros
  : [{ id: "p1", inicio: "2026-04-01", fim: "2027-10-01", regra: { ...TOLERANCIA_PADRAO }, locais: [] }];

const toleranciaLista = document.querySelector("#tolerancia-lista");
const toleranciaModal = document.querySelector("#tolerancia-modal");
const toleranciaForm = document.querySelector("#tolerancia-form");
let toleranciaEdicao = null; // { parametroId, localId?, tipo: "parametro" | "local" }

const formatarData = (iso) => (iso ? iso.split("-").reverse().join("/") : "—");
const simNao = (regra, chave) => (regra[chave] === "sim" ? `Sim / ${regra[`${chave}Tempo`]}` : "Não");
const nomeDoLocal = (id) => exampleLocations[Number(id.replace("local-", "")) - 1]?.name ?? id;

function toleranciaResumo(regra) {
  return [
    ["Tolerância de entrada", regra.entrada],
    ["Tolerância de saída", regra.saida],
    ["Considerar entrada antecipada", simNao(regra, "antecipada")],
    ["Considerar saída postergada", simNao(regra, "postergada")],
    ["Calcular acréscimos em blocos", simNao(regra, "acrescimo")],
    ["Calcular descontos em blocos", simNao(regra, "desconto")],
    ["Ignorar sobreposição em plantões consecutivos no mesmo setor", regra.sobreposicao === "sim" ? "Sim" : "Não"],
  ]
    .map(([rotulo, valor]) => `<div class="pp-tolerancia__rule"><dt>${rotulo}</dt><dd>${valor}</dd></div>`)
    .join("");
}

function iconButton(action, icon, label, extra = "") {
  return `<button type="button" class="pp-btn pp-btn--outline pp-btn--icon ${extra}" data-tolerancia-action="${action}" aria-label="${label}" title="${label}">
    <pp-icon type="tools" name="${icon}" class="size-4"></pp-icon>
  </button>`;
}

function renderTolerancias() {
  if (!toleranciaLista) return;
  if (!toleranciaParametros.length) {
    toleranciaLista.innerHTML = `<p class="pp-tolerancia__empty">Nenhum parâmetro de tolerância. Use <strong>Novo parâmetro</strong> para criar o primeiro.</p>`;
    return;
  }
  toleranciaLista.innerHTML = toleranciaParametros
    .map((parametro) => {
      const periodo = `${formatarData(parametro.inicio)} – ${formatarData(parametro.fim)}`;
      const locais = parametro.locais.length
        ? `<ul class="pp-tolerancia__locais-list">${parametro.locais
            .map(
              (local) => `<li data-local-id="${local.id}">
                <div class="min-w-0 flex-1"><p class="font-medium text-ink">${nomeDoLocal(local.local)}</p><p class="text-xs">Entrada ${local.regra.entrada} · Saída ${local.regra.saida}</p></div>
                ${iconButton("editar-local", "edit", `Editar regra de ${nomeDoLocal(local.local)}`)}
                ${iconButton("excluir-local", "delete", `Excluir regra de ${nomeDoLocal(local.local)}`, "pp-btn--red")}
              </li>`
            )
            .join("")}</ul>`
        : `<p class="pp-tolerancia__empty">Nenhuma regra por local.</p>`;
      return `<article class="pp-tolerancia" data-parametro-id="${parametro.id}" aria-label="Parâmetro ${periodo}">
        <header class="pp-tolerancia__header">
          <h3>${periodo}</h3>
          <span class="pp-tolerancia__tag">Regra geral</span>
          ${iconButton("excluir", "delete", `Excluir parâmetro ${periodo}`, "pp-btn--red")}
          ${iconButton("editar", "edit", `Editar parâmetro ${periodo}`)}
        </header>
        <div class="pp-tolerancia__body">
          <dl class="pp-tolerancia__rules">${toleranciaResumo(parametro.regra)}</dl>
          <section class="pp-tolerancia__locais" aria-label="Regras por local">
            <h4>Regra por local</h4>
            <button type="button" class="pp-btn pp-btn--outline self-start" data-tolerancia-action="novo-local">
              <pp-icon type="tools" name="plus" class="size-4"></pp-icon>Adicionar tolerância por local
            </button>
            ${locais}
          </section>
        </div>
      </article>`;
    })
    .join("");
}

function syncToleranciaSubcampos() {
  toleranciaForm?.querySelectorAll("[data-yn-sub]").forEach((sub) => {
    const ativo = toleranciaForm.elements[sub.dataset.ynSub].value === "sim";
    sub.hidden = !ativo;
    sub.querySelector("input").disabled = !ativo;
  });
}

function abrirTolerancia(edicao, dados, titulo) {
  toleranciaEdicao = edicao;
  const local = edicao.tipo === "local";
  toleranciaModal.querySelector("#tolerancia-modal-title").textContent = titulo;
  toleranciaForm.querySelector("[data-tolerancia-periodo]").hidden = local;
  toleranciaForm.querySelector("[data-tolerancia-periodo]").disabled = local;
  toleranciaForm.querySelector("[data-tolerancia-local]").hidden = !local;
  const select = toleranciaForm.elements.local;
  select.disabled = !local;
  select.innerHTML = exampleLocations.map((item, index) => `<option value="local-${index + 1}">${item.name}</option>`).join("");
  const valores = { ...TOLERANCIA_PADRAO, ...dados };
  Object.entries(valores).forEach(([nome, valor]) => {
    const campo = toleranciaForm.elements[nome];
    if (!campo) return;
    if (campo instanceof RadioNodeList) campo.value = valor;
    else campo.value = valor;
  });
  syncToleranciaSubcampos();
  toleranciaModal.showModal();
}

toleranciaForm?.addEventListener("change", (event) => {
  if (event.target instanceof HTMLInputElement && event.target.type === "radio") syncToleranciaSubcampos();
});

toleranciaForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!toleranciaForm.reportValidity()) return;
  const dados = Object.fromEntries(new FormData(toleranciaForm));
  const regra = Object.fromEntries(Object.keys(TOLERANCIA_PADRAO).map((chave) => [chave, dados[chave] ?? TOLERANCIA_PADRAO[chave]]));
  const { tipo, parametroId, localId } = toleranciaEdicao;
  if (tipo === "parametro") {
    if (dados.fim < dados.inicio) {
      toleranciaForm.elements.fim.setCustomValidity("O fim do período deve ser depois do início.");
      toleranciaForm.reportValidity();
      toleranciaForm.elements.fim.setCustomValidity("");
      return;
    }
    const existente = toleranciaParametros.find((item) => item.id === parametroId);
    if (existente) Object.assign(existente, { inicio: dados.inicio, fim: dados.fim, regra });
    else toleranciaParametros.push({ id: `p${Date.now()}`, inicio: dados.inicio, fim: dados.fim, regra, locais: [] });
  } else {
    const parametro = toleranciaParametros.find((item) => item.id === parametroId);
    const existente = parametro.locais.find((item) => item.id === localId);
    if (existente) Object.assign(existente, { local: dados.local, regra });
    else parametro.locais.push({ id: `l${Date.now()}`, local: dados.local, regra });
  }
  toleranciaModal.close();
  renderTolerancias();
});

toleranciaModal?.querySelector("[data-tolerancia-close]")?.addEventListener("click", () => toleranciaModal.close());

document.querySelector("[data-tolerancia-novo]")?.addEventListener("click", () => {
  const hoje = new Date().toISOString().slice(0, 10);
  abrirTolerancia({ tipo: "parametro" }, { inicio: hoje, fim: "" }, "Novo parâmetro de tolerância");
});

toleranciaLista?.addEventListener("click", (event) => {
  const botao = event.target instanceof Element ? event.target.closest("[data-tolerancia-action]") : null;
  if (!botao) return;
  const parametro = toleranciaParametros.find((item) => item.id === botao.closest("[data-parametro-id]").dataset.parametroId);
  const localId = botao.closest("[data-local-id]")?.dataset.localId;
  const local = parametro.locais.find((item) => item.id === localId);
  switch (botao.dataset.toleranciaAction) {
    case "editar":
      abrirTolerancia({ tipo: "parametro", parametroId: parametro.id }, { inicio: parametro.inicio, fim: parametro.fim, ...parametro.regra }, "Alterar parâmetros de tolerância");
      break;
    case "excluir":
      toleranciaParametros = toleranciaParametros.filter((item) => item !== parametro);
      renderTolerancias();
      showToast("Parâmetro removido. Salve as preferências para confirmar.");
      break;
    case "novo-local":
      abrirTolerancia({ tipo: "local", parametroId: parametro.id }, { ...parametro.regra }, "Tolerância por local");
      break;
    case "editar-local":
      abrirTolerancia({ tipo: "local", parametroId: parametro.id, localId }, { local: local.local, ...local.regra }, "Tolerância por local");
      break;
    case "excluir-local":
      parametro.locais = parametro.locais.filter((item) => item !== local);
      renderTolerancias();
      break;
  }
});

renderTolerancias();

/* ------------------------------------------------------------------------
   Campos de horário em 24h — <input data-time-24h>.

   O <input type="time"> nativo segue o idioma do sistema e pode mostrar
   AM/PM. Estes campos são texto com máscara HH:MM, sempre em 24h:
   digitar "730" vira 07:30, "19" vira 19:00 e "7:3" vira 07:30.
   ------------------------------------------------------------------------ */
function maskTime24h(value) {
  const [hourPart = "", minutePart] = value.split(":");
  let hours = hourPart.replace(/\D/g, "");
  if (minutePart !== undefined) return `${hours.slice(0, 2)}:${minutePart.replace(/\D/g, "").slice(0, 2)}`;
  /* Hora de um dígito: "7" já é 07, e "25" é 02:5 (não existe hora 25). */
  if (hours[0] > "2" || Number(hours.slice(0, 2)) > 23) hours = `0${hours}`;
  return hours.length > 2 ? `${hours.slice(0, 2)}:${hours.slice(2, 4)}` : hours;
}

function normalizeTime24h(value) {
  if (!value.replace(/\D/g, "")) return "";
  let hours;
  let minutes;
  if (value.includes(":")) {
    [hours, minutes] = value.split(":").map((part) => part.replace(/\D/g, ""));
    minutes = minutes.padEnd(2, "0");
  } else {
    const digits = value.replace(/\D/g, "");
    hours = digits.length <= 2 ? digits : digits.slice(0, -2);
    minutes = digits.length <= 2 ? "00" : digits.slice(-2);
  }
  return `${(hours || "0").padStart(2, "0")}:${minutes}`;
}

/* Captura: a máscara roda antes dos outros ouvintes (ex.: duração do plantão). */
document.addEventListener("input", (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || !input.hasAttribute("data-time-24h")) return;
  const masked = maskTime24h(input.value);
  if (masked !== input.value) input.value = masked;
}, true);

document.addEventListener("focusout", (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || !input.hasAttribute("data-time-24h")) return;
  const normalized = normalizeTime24h(input.value);
  if (normalized === input.value) return;
  input.value = normalized;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
});
