/* ---------------------------------------------------------------------------
   Busca rápida (Ctrl K / ⌘ K) — modal de busca global do topbar.

   Abre pelo ícone de busca do topbar, por Ctrl K (⌘ K no Mac) ou por "/"
   (fora de campos de texto). Procura, sem diferenciar acentos:
     - Profissionais (nome, CRM): abre a Busca filtrada pelo profissional;
     - Plantões dos próximos 14 dias e dos últimos 7 (profissional, setor,
       local, data, tipo): abre o plantão na Busca;
     - Setores e locais: abre a Busca filtrada pelo setor;
     - Páginas: os itens do menu lateral que já têm página.
   Abas com contagem (Todos, Profissionais, Plantões, Setores, Páginas);
   "Todos" mostra os primeiros de cada grupo. Sem texto, mostra os itens
   abertos por último (Recentes) e as páginas de Escalas.

   Teclado: ↑ ↓ escolhem, Enter abre, Tab (ou →) completa o texto sugerido
   em cinza, Ctrl ← / → trocam de aba, Esc fecha.

   Carregado pelo app-shell.js em todas as páginas. Usa os dados de exemplo
   de shift-data.js (carrega o arquivo na primeira abertura, se a página não
   tiver). Recentes ficam no navegador (localStorage "pp-busca-rapida").
   --------------------------------------------------------------------------- */
(() => {
  if (window.ppCommandSearch) return;

  const RECENTS_KEY = "pp-busca-rapida";
  const RECENTS_MAX = 5;
  const PER_GROUP_ALL = 3;
  const PER_GROUP = 30;
  const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  const SHORTCUT_LABEL = IS_MAC ? "⌘ K" : "Ctrl K";

  const GROUPS = [
    { id: "profissionais", label: "Profissionais", singular: "Profissional" },
    { id: "setores", label: "Setores", singular: "Setor" },
    { id: "plantoes", label: "Plantões", singular: "Plantão" },
    { id: "paginas", label: "Páginas", singular: "Página" },
  ];

  const escape = (value) =>
    String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const normalize = (text) =>
    String(text || "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase();
  const pad2 = (number) => String(number).padStart(2, "0");
  const dateKeyOf = (date) => `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  const addDays = (key, days) => {
    const date = new Date(`${key}T00:00:00`);
    date.setDate(date.getDate() + days);
    return dateKeyOf(date);
  };
  const weekday = new Intl.DateTimeFormat("pt-BR", { weekday: "short" });
  const shortDate = (key) => {
    const date = new Date(`${key}T00:00:00`);
    return `${weekday.format(date).replace(".", "")}, ${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}`;
  };
  const initialsOf = (name) =>
    name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase();
  const minutesOf = (time) => {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
  };

  /* -------------------------------------------------------------- dados */
  let dataReady = null;
  function ensureShiftData() {
    if (typeof ShiftData !== "undefined") return Promise.resolve();
    if (dataReady) return dataReady;
    dataReady = new Promise((resolve) => {
      const script = document.createElement("script");
      script.src = "/shift-data.js";
      script.onload = () => resolve();
      script.onerror = () => resolve();
      document.head.append(script);
    });
    return dataReady;
  }
  const hasData = () => typeof ShiftData !== "undefined";

  /* Páginas: links do menu lateral que já existem (href diferente de "#"). */
  function pageItems() {
    const seen = new Set();
    return [...document.querySelectorAll("pp-app-sidebar .pp-sidebar-menu")].flatMap((menu) =>
      [...menu.querySelectorAll("a.pp-sidebar-menu__item[href]")]
        .filter((link) => link.getAttribute("href") !== "#" && !seen.has(link.getAttribute("href")) && seen.add(link.getAttribute("href")))
        .map((link) => {
          const icon = link.querySelector("pp-icon");
          /* Só o texto do link: o <pp-icon> tem o SVG dentro. */
          const label = [...link.childNodes]
            .filter((node) => node.nodeType === Node.TEXT_NODE)
            .map((node) => node.textContent)
            .join("")
            .trim();
          return {
            kind: "paginas",
            id: `pagina:${link.getAttribute("href")}`,
            title: label,
            subtitle: `${menu.getAttribute("aria-label") || "Página"} · ${link.getAttribute("href")}`,
            href: link.getAttribute("href"),
            icon: icon ? { type: icon.getAttribute("type"), name: icon.getAttribute("name") } : null,
            keys: normalize(`${label} ${menu.getAttribute("aria-label")}`),
          };
        })
    );
  }

  /* Profissionais, plantões e setores (shift-data.js). */
  function dataItems() {
    if (!hasData()) return { profissionais: [], plantoes: [], setores: [] };
    const now = new Date();
    const today = dateKeyOf(now);
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const shifts = ShiftData.range(addDays(today, -7), addDays(today, 14));
    const sectorIndex = (sector) => ShiftData.sectors.indexOf(sector);
    const searchId = (shift) => `${shift.date}-${sectorIndex(shift.sector)}-${shift.ref}`;
    const onDutyNow = (shift) => {
      if (!shift.name) return false;
      const start = minutesOf(shift.start);
      const end = minutesOf(shift.end);
      if (shift.date === today) return end > start ? nowMinutes >= start && nowMinutes < end : nowMinutes >= start;
      return end <= start && shift.date === addDays(today, -1) && nowMinutes < end;
    };
    const upcoming = (shift) => `${shift.date}T${shift.start}` >= `${today}T${pad2(now.getHours())}:${pad2(now.getMinutes())}`;

    const profissionais = ShiftData.professionals.map(([name, crm]) => {
      const own = shifts.filter((shift) => shift.name === name);
      const current = own.find(onDutyNow);
      const next = own.find(upcoming);
      let subtitle = `CRM ${crm}`;
      if (current) subtitle = `De plantão agora em ${current.sector}`;
      else if (next) subtitle = `CRM ${crm} · próximo plantão ${shortDate(next.date)} às ${next.start}`;
      return {
        kind: "profissionais",
        id: `profissional:${name}`,
        title: name,
        subtitle,
        href: `/escala/busca?profissional=${encodeURIComponent(name)}`,
        avatar: initialsOf(name),
        online: Boolean(current),
        keys: normalize(`${name} ${crm}`),
      };
    });

    const plantoes = shifts.map((shift) => {
      const who = shift.name || "Sem profissional";
      return {
        kind: "plantoes",
        id: `plantao:${searchId(shift)}`,
        title: `${shift.sector} · ${shortDate(shift.date)}, ${shift.start} às ${shift.end}`,
        subtitle: `${who} · ${shift.place}`,
        href: `/escala/busca/plantao/${encodeURIComponent(searchId(shift))}`,
        icon: { type: "sidebar", name: "calendar" },
        /* Próximos primeiro (do mais perto ao mais longe), depois os passados. */
        sort: shift.date >= today ? `0${shift.date}T${shift.start}` : `1${9e7 - Number(shift.date.replace(/-/g, ""))}T${shift.start}`,
        keys: normalize(`${who} ${shift.sector} ${shift.place} ${shift.type} ${shift.date.split("-").reverse().join("/")}`),
      };
    });

    const setores = ShiftData.places.flatMap(({ place, sectors }) =>
      sectors.map((sector) => {
        const week = shifts.filter((shift) => shift.sector === sector && shift.date >= today && shift.date <= addDays(today, 6));
        const open = week.filter((shift) => !shift.name).length;
        return {
          kind: "setores",
          id: `setor:${sector}`,
          title: sector,
          subtitle: `${place} · ${week.length} ${week.length === 1 ? "plantão" : "plantões"} nos próximos 7 dias${open ? ` (${open} sem profissional)` : ""}`,
          href: `/escala/busca?setor=${encodeURIComponent(sector)}`,
          icon: { type: "sidebarSettings", name: "places" },
          keys: normalize(`${sector} ${place}`),
        };
      })
    );
    return { profissionais, plantoes, setores };
  }

  /* Pontuação: começo do texto > começo de palavra > qualquer lugar. Com
     várias palavras, todas precisam aparecer. */
  function score(item, terms) {
    let total = 0;
    for (const term of terms) {
      const title = normalize(item.title);
      if (title.startsWith(term)) total += 30;
      else if (new RegExp(`(^|\\s)${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(title)) total += 20;
      else if (title.includes(term)) total += 10;
      else if (item.keys.includes(term)) total += 5;
      else return 0;
    }
    return total;
  }

  function search(query) {
    const terms = normalize(query).trim().split(/\s+/).filter(Boolean);
    const { profissionais, plantoes, setores } = dataItems();
    const all = { profissionais, plantoes, setores, paginas: pageItems() };
    const result = { best: {} };
    GROUPS.forEach(({ id }) => {
      const scored = all[id]
        .map((item) => ({ item, score: score(item, terms) }))
        .filter(({ score: value }) => value > 0)
        .sort((a, b) => b.score - a.score || (a.item.sort || "").localeCompare(b.item.sort || "") || a.item.title.localeCompare(b.item.title));
      result[id] = scored.map(({ item }) => item);
      result.best[id] = scored[0]?.score || 0;
    });
    return result;
  }

  /* ------------------------------------------------------------ recentes */
  function loadRecents() {
    try {
      return JSON.parse(localStorage.getItem(RECENTS_KEY)) || [];
    } catch {
      return [];
    }
  }
  function remember(item) {
    const { keys: _keys, ...saved } = item;
    const list = [saved, ...loadRecents().filter((entry) => entry.id !== item.id)].slice(0, RECENTS_MAX);
    try {
      localStorage.setItem(RECENTS_KEY, JSON.stringify(list));
    } catch {
      /* sem localStorage: sem recentes */
    }
  }

  /* --------------------------------------------------------------- modal */
  const dialog = document.createElement("dialog");
  dialog.id = "command-search";
  dialog.className = "pp-cmdk";
  dialog.setAttribute("aria-label", "Busca rápida");
  dialog.innerHTML = `
    <div class="pp-cmdk__bar">
      <pp-icon type="topbar" name="search" class="size-5 shrink-0" aria-hidden="true"></pp-icon>
      <div class="pp-cmdk__field">
        <span class="pp-cmdk__ghost" aria-hidden="true"><span class="pp-cmdk__ghost-typed"></span><span class="pp-cmdk__ghost-rest"></span></span>
        <input
          type="text"
          class="pp-cmdk__input"
          placeholder="Buscar profissional, plantão, setor ou página"
          role="combobox"
          aria-autocomplete="both"
          aria-expanded="true"
          aria-controls="command-search-list"
          aria-describedby="command-search-help"
          autocomplete="off"
          spellcheck="false"
        />
      </div>
      <kbd class="pp-cmdk__kbd" title="Atalho para abrir a busca">${SHORTCUT_LABEL}</kbd>
    </div>
    <div class="pp-tabs pp-cmdk__tabs" role="tablist" aria-label="Filtrar resultados" hidden></div>
    <div class="pp-cmdk__list scrollbar-slim" id="command-search-list" role="listbox" aria-label="Resultados"></div>
    <p class="sr-only" aria-live="polite" data-cmdk-status></p>
    <div class="pp-cmdk__footer" id="command-search-help">
      <span><kbd class="pp-cmdk__kbd">↑</kbd><kbd class="pp-cmdk__kbd">↓</kbd> navegar</span>
      <span><kbd class="pp-cmdk__kbd">Enter</kbd> abrir</span>
      <span><kbd class="pp-cmdk__kbd">Tab</kbd> completar</span>
      <span><kbd class="pp-cmdk__kbd">Ctrl</kbd><kbd class="pp-cmdk__kbd">←</kbd><kbd class="pp-cmdk__kbd">→</kbd> abas</span>
      <span class="ml-auto"><kbd class="pp-cmdk__kbd">Esc</kbd> fechar</span>
    </div>`;

  const input = dialog.querySelector(".pp-cmdk__input");
  const ghostTyped = dialog.querySelector(".pp-cmdk__ghost-typed");
  const ghostRest = dialog.querySelector(".pp-cmdk__ghost-rest");
  const tabsBar = dialog.querySelector(".pp-cmdk__tabs");
  const list = dialog.querySelector(".pp-cmdk__list");
  const status = dialog.querySelector("[data-cmdk-status]");

  let tab = "todos";
  let options = [];
  let active = 0;
  let lastFocus = null;
  let completion = "";

  function highlight(text, query) {
    const terms = normalize(query).trim().split(/\s+/).filter(Boolean);
    if (!terms.length) return escape(text);
    const plain = normalize(text);
    const marks = new Array(text.length).fill(false);
    terms.forEach((term) => {
      let index = plain.indexOf(term);
      while (index !== -1) {
        for (let i = index; i < index + term.length; i += 1) marks[i] = true;
        index = plain.indexOf(term, index + term.length);
      }
    });
    let html = "";
    let open = false;
    [...text].forEach((char, index) => {
      if (marks[index] && !open) (html += "<mark>"), (open = true);
      if (!marks[index] && open) (html += "</mark>"), (open = false);
      html += escape(char);
    });
    return open ? `${html}</mark>` : html;
  }

  function leading(item) {
    if (item.avatar) {
      return `<span class="pp-cmdk__avatar" aria-hidden="true">${escape(item.avatar)}${item.online ? '<span class="pp-cmdk__online"></span>' : ""}</span>`;
    }
    const icon = item.icon || { type: "tools", name: "search" };
    return `<span class="pp-cmdk__icon" aria-hidden="true"><pp-icon type="${escape(icon.type)}" name="${escape(icon.name)}" class="size-5"></pp-icon></span>`;
  }

  function optionMarkup(item, index, query) {
    const group = GROUPS.find(({ id }) => id === item.kind);
    return `<div class="pp-cmdk__option" role="option" id="command-search-option-${index}" aria-selected="${index === active}" data-index="${index}">
      ${leading(item)}
      <span class="min-w-0 flex-1">
        <span class="pp-cmdk__title">${highlight(item.title, query)}</span>
        <span class="pp-cmdk__sub">${item.online ? '<span class="sr-only">Online. </span>' : ""}${escape(item.subtitle)}</span>
      </span>
      <span class="pp-cmdk__kind">${group ? group.singular : ""}</span>
      <span class="pp-cmdk__enter" aria-hidden="true">Enter ↵</span>
    </div>`;
  }

  function groupHeader(label) {
    return `<div class="pp-cmdk__group" role="presentation">${escape(label)}</div>`;
  }

  function renderTabs(result) {
    const counts = Object.fromEntries(GROUPS.map(({ id }) => [id, result[id].length]));
    const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
    const tabs = [{ id: "todos", label: "Todos", count: total }, ...GROUPS.map((group) => ({ ...group, count: counts[group.id] }))];
    tabsBar.innerHTML = tabs
      .map(
        ({ id, label, count }) =>
          `<button type="button" role="tab" class="pp-tabs__tab" aria-selected="${tab === id}" tabindex="${tab === id ? 0 : -1}" data-cmdk-tab="${id}" ${count || id === "todos" ? "" : "disabled"}>${label}<span class="pp-tabs__count">${count}</span></button>`
      )
      .join("");
    return total;
  }

  function render() {
    const query = input.value;
    const trimmed = query.trim();
    let html = "";
    options = [];

    if (!trimmed) {
      tabsBar.hidden = true;
      const recents = loadRecents();
      if (recents.length) {
        html += groupHeader("Recentes");
        recents.forEach((item) => {
          html += optionMarkup(item, options.length, "");
          options.push(item);
        });
      }
      const pages = pageItems().filter((item) => item.href.startsWith("/escala/"));
      html += groupHeader("Ir para");
      pages.forEach((item) => {
        html += optionMarkup(item, options.length, "");
        options.push(item);
      });
      status.textContent = "";
    } else {
      const result = search(trimmed);
      tabsBar.hidden = false;
      if (tab !== "todos" && !result[tab].length) tab = "todos";
      const total = renderTabs(result);
      if (tab === "todos") {
        /* O grupo com o resultado mais parecido vem primeiro (empate: a ordem
           de GROUPS), e o primeiro item dele já fica escolhido para o Enter. */
        [...GROUPS].sort((a, b) => result.best[b.id] - result.best[a.id]).forEach(({ id, label }) => {
          const items = result[id].slice(0, PER_GROUP_ALL);
          if (!items.length) return;
          html += groupHeader(result[id].length > items.length ? `${label} · ${items.length} de ${result[id].length}` : label);
          items.forEach((item) => {
            html += optionMarkup(item, options.length, trimmed);
            options.push(item);
          });
        });
      } else {
        result[tab].slice(0, PER_GROUP).forEach((item) => {
          html += optionMarkup(item, options.length, trimmed);
          options.push(item);
        });
      }
      if (!total) {
        html = `<div class="pp-cmdk__empty" role="presentation">
          <strong>Nenhum resultado para “${escape(trimmed)}”.</strong>
          <span>Tente o nome do profissional, o setor, o local ou uma data (dd/mm).</span>
        </div>`;
      }
      status.textContent = total ? `${total} ${total === 1 ? "resultado" : "resultados"}.` : "Nenhum resultado.";
    }

    active = Math.min(active, Math.max(options.length - 1, 0));
    list.innerHTML = html;
    syncActive();
  }

  function syncActive() {
    list.querySelectorAll("[role=option]").forEach((option) => option.setAttribute("aria-selected", String(Number(option.dataset.index) === active)));
    const current = list.querySelector(`#command-search-option-${active}`);
    if (current) {
      input.setAttribute("aria-activedescendant", current.id);
      current.scrollIntoView({ block: "nearest" });
    } else input.removeAttribute("aria-activedescendant");
    syncGhost();
  }

  /* Texto sugerido em cinza: o título do item ativo, quando começa com o que
     foi digitado. */
  function syncGhost() {
    const typed = input.value;
    const item = options[active];
    completion = "";
    if (typed.trim() && item && normalize(item.title).startsWith(normalize(typed)) && item.title.length > typed.length) {
      completion = item.title;
    }
    ghostTyped.textContent = typed;
    ghostRest.textContent = completion.slice(typed.length);
  }

  function move(step) {
    if (!options.length) return;
    active = (active + step + options.length) % options.length;
    syncActive();
  }

  function choose(index = active) {
    const item = options[index];
    if (!item) return;
    remember(item);
    close();
    if (item.href) location.href = item.href;
  }

  function selectTab(id) {
    const button = tabsBar.querySelector(`[data-cmdk-tab="${id}"]`);
    if (!button || button.disabled) return;
    tab = id;
    active = 0;
    render();
  }

  function stepTab(step) {
    const enabled = [...tabsBar.querySelectorAll("[data-cmdk-tab]:not(:disabled)")].map((button) => button.dataset.cmdkTab);
    if (!enabled.length) return;
    const index = enabled.indexOf(tab);
    selectTab(enabled[(index + step + enabled.length) % enabled.length]);
  }

  input.addEventListener("input", () => {
    active = 0;
    render();
  });

  input.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      move(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      move(-1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      choose();
    } else if ((event.key === "Tab" && !event.shiftKey) || (event.key === "ArrowRight" && input.selectionStart === input.value.length && !event.ctrlKey && !event.metaKey)) {
      if (!completion) return;
      event.preventDefault();
      /* Completa com o título como ele é (maiúsculas e acentos). */
      input.value = completion;
      render();
    } else if ((event.ctrlKey || event.metaKey) && (event.key === "ArrowRight" || event.key === "ArrowLeft") && !tabsBar.hidden) {
      event.preventDefault();
      stepTab(event.key === "ArrowRight" ? 1 : -1);
    }
  });

  list.addEventListener("mousemove", (event) => {
    const option = event.target instanceof Element ? event.target.closest("[role=option]") : null;
    if (!option || Number(option.dataset.index) === active) return;
    active = Number(option.dataset.index);
    syncActive();
  });
  list.addEventListener("click", (event) => {
    const option = event.target instanceof Element ? event.target.closest("[role=option]") : null;
    if (option) choose(Number(option.dataset.index));
  });

  tabsBar.addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest("[data-cmdk-tab]") : null;
    if (button) {
      selectTab(button.dataset.cmdkTab);
      input.focus();
    }
  });

  /* Clique fora (no fundo) fecha. */
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) close();
  });
  dialog.addEventListener("close", () => {
    document.querySelectorAll("[data-command-search-open]").forEach((button) => button.setAttribute("aria-expanded", "false"));
    lastFocus?.focus?.({ preventScroll: true });
  });

  async function open() {
    if (dialog.open) {
      input.select();
      return;
    }
    lastFocus = document.activeElement;
    tab = "todos";
    active = 0;
    input.value = "";
    dialog.showModal();
    document.querySelectorAll("[data-command-search-open]").forEach((button) => button.setAttribute("aria-expanded", "true"));
    input.focus();
    render();
    await ensureShiftData();
    if (dialog.open) render();
  }

  function close() {
    if (dialog.open) dialog.close();
  }

  /* Atalhos: Ctrl/⌘ K em qualquer lugar; "/" fora de campos de texto. */
  document.addEventListener("keydown", (event) => {
    const typing = event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable=''], [contenteditable='true']");
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "k") {
      event.preventDefault();
      if (dialog.open) close();
      else open();
    } else if (event.key === "/" && !typing && !event.ctrlKey && !event.metaKey && !event.altKey && !document.querySelector("dialog[open]")) {
      event.preventDefault();
      open();
    }
  });

  function init() {
    document.body.append(dialog);
    document.addEventListener("click", (event) => {
      const trigger = event.target instanceof Element ? event.target.closest("[data-command-search-open]") : null;
      if (trigger) open();
    });
    document.querySelectorAll("[data-command-search-open]").forEach((button) => {
      button.title = `Buscar (${SHORTCUT_LABEL})`;
      button.setAttribute("aria-keyshortcuts", IS_MAC ? "Meta+K" : "Control+K");
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  window.ppCommandSearch = { open, close };
})();
