/* Calendário dos campos de data (input type="date").

   Em telas com mouse ou trackpad, todo <input type="date"> abre o mesmo
   calendário do cabeçalho da escala semanal (pp-calendar) no lugar do seletor
   do navegador. O campo continua sendo um input de data de verdade: o valor
   segue em AAAA-MM-DD, pode ser digitado (dd/mm/aaaa) e os scripts que leem
   ou gravam input.value não mudam. Em telas só de toque fica o seletor nativo
   do aparelho.

   Abrir: clique no campo ou Alt+↓ / F4 (leva o foco para a grade). Clicar
   de novo no campo (ou dar duplo clique) mantém o calendário aberto; ele
   fecha com Esc, clique fora, Tab ou ao escolher um dia. Digitar a data com
   o calendário aberto leva o calendário ao dia digitado.
   Na grade: setas mudam o dia, PageUp/PageDown o mês, Home/End o início/fim
   da semana, Enter escolhe, Esc fecha. A roda do mouse troca o mês.

   Atributos opcionais no input:
     min / max                  limites fixos (AAAA-MM-DD)
     data-date-min="#outro"     o dia mínimo é o valor de outro campo
                                (ex.: "Repetir até" ≥ "Data de início")
     data-date-max="#outro"     idem para o máximo
     data-date-picker="native"  mantém o seletor do navegador

   O painel é um popover: fica na camada de cima, acima de modais, e não é
   cortado pelo overflow deles. Ele é colocado dentro do modal, menu ou <main>
   do campo, para herdar o zoom do tamanho do texto e não ser tratado como
   "clique fora" por esses painéis. */
(() => {
  if (!window.matchMedia("(any-pointer: fine)").matches) return;

  const WEEKDAYS = [
    ["S", "Segunda-feira"],
    ["T", "Terça-feira"],
    ["Q", "Quarta-feira"],
    ["Q", "Quinta-feira"],
    ["S", "Sexta-feira"],
    ["S", "Sábado"],
    ["D", "Domingo"],
  ];
  const monthFormat = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" });
  const fullFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "full" });
  const pad = (number) => String(number).padStart(2, "0");
  const keyOf = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const parse = (value) => (/^\d{4}-\d{2}-\d{2}$/.test(value || "") ? new Date(`${value}T00:00:00`) : null);
  const addDays = (date, days) => {
    const next = new Date(date);
    next.setDate(next.getDate() + days);
    return next;
  };
  const addMonths = (date, months) => {
    const next = new Date(date.getFullYear(), date.getMonth() + months, 1);
    const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
    next.setDate(Math.min(date.getDate(), lastDay));
    return next;
  };
  const startOfWeek = (date) => addDays(new Date(date.getFullYear(), date.getMonth(), date.getDate()), -((date.getDay() + 6) % 7));

  const isDateInput = (element) =>
    element instanceof HTMLInputElement && element.type === "date" && element.dataset.datePicker !== "native";
  const isEditable = (element) => !element.matches(":disabled") && !element.readOnly; // :disabled cobre fieldset desabilitado

  let panel;
  let title;
  let body;
  let todayButton;
  let input = null;
  let focusDate = new Date();
  let wheelDelta = 0;
  let wheelLock = 0;

  const isOpen = () => Boolean(panel?.matches(":popover-open"));

  function build() {
    panel = document.createElement("div");
    panel.id = "pp-date-picker";
    panel.className = "pp-calendar pp-date-picker";
    panel.setAttribute("popover", "manual");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-labelledby", "pp-date-picker-title");
    panel.innerHTML = `
      <div class="pp-calendar__header">
        <h2 id="pp-date-picker-title" class="pp-calendar__title" aria-live="polite"></h2>
        <div class="pp-calendar__navs">
          <button type="button" class="pp-calendar__nav" aria-label="Mês anterior" title="Mês anterior" data-calendar-prev>
            <pp-icon type="ui" name="chevronRight" class="size-5 -rotate-90" aria-hidden="true"></pp-icon>
          </button>
          <button type="button" class="pp-calendar__nav" aria-label="Próximo mês" title="Próximo mês (ou role o mouse sobre o calendário)" data-calendar-next>
            <pp-icon type="ui" name="chevronRight" class="size-5 rotate-90" aria-hidden="true"></pp-icon>
          </button>
        </div>
      </div>
      <table class="pp-calendar__grid" role="grid" aria-labelledby="pp-date-picker-title">
        <thead><tr>${WEEKDAYS.map(([letter, name]) => `<th scope="col" abbr="${name}">${letter}</th>`).join("")}</tr></thead>
        <tbody data-calendar-body></tbody>
      </table>
      <div class="pp-calendar__footer">
        <button type="button" class="pp-btn pp-btn--text py-1.5" data-calendar-today>Hoje</button>
      </div>`;
    title = panel.querySelector(".pp-calendar__title");
    body = panel.querySelector("[data-calendar-body]");
    todayButton = panel.querySelector("[data-calendar-today]");

    panel.querySelector("[data-calendar-prev]").addEventListener("click", () => shiftMonth(-1));
    panel.querySelector("[data-calendar-next]").addEventListener("click", () => shiftMonth(1));
    todayButton.addEventListener("click", () => pick(new Date()));
    body.addEventListener("click", (event) => {
      const day = event.target instanceof Element ? event.target.closest("[data-calendar-date]") : null;
      if (day && !day.disabled) pick(parse(day.dataset.calendarDate));
    });
    body.addEventListener("keydown", (event) => {
      const moves = {
        ArrowLeft: (date) => addDays(date, -1),
        ArrowRight: (date) => addDays(date, 1),
        ArrowUp: (date) => addDays(date, -7),
        ArrowDown: (date) => addDays(date, 7),
        PageUp: (date) => addMonths(date, -1),
        PageDown: (date) => addMonths(date, 1),
        Home: (date) => startOfWeek(date),
        End: (date) => addDays(startOfWeek(date), 6),
      };
      const move = moves[event.key];
      if (!move) return;
      event.preventDefault();
      const monthIndex = (date) => date.getFullYear() * 12 + date.getMonth();
      const before = monthIndex(focusDate);
      focusDate = clamp(move(focusDate));
      render(true, Math.sign(monthIndex(focusDate) - before));
    });
    /* Roda do mouse: um mês por "clique" da roda; trackpads somam até um
       limite, com intervalo mínimo, para um gesto não pular vários meses. */
    panel.addEventListener(
      "wheel",
      (event) => {
        if (event.ctrlKey || Math.abs(event.deltaY) < Math.abs(event.deltaX)) return;
        event.preventDefault();
        const pixels = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 16 : event.deltaY;
        if (Math.sign(pixels) !== Math.sign(wheelDelta)) wheelDelta = 0;
        wheelDelta += pixels;
        if (Math.abs(wheelDelta) < 40 || event.timeStamp < wheelLock) return;
        shiftMonth(Math.sign(wheelDelta));
        wheelDelta = 0;
        wheelLock = event.timeStamp + 180;
      },
      { passive: false }
    );
  }

  /** Limites do campo aberto: min/max e data-date-min/max (outro campo). */
  function limits() {
    const fromField = (selector) => (selector ? parse(document.querySelector(selector)?.value) : null);
    const later = (a, b) => (a && b ? (a > b ? a : b) : a || b);
    const earlier = (a, b) => (a && b ? (a < b ? a : b) : a || b);
    return {
      min: later(parse(input.min), fromField(input.dataset.dateMin)),
      max: earlier(parse(input.max), fromField(input.dataset.dateMax)),
    };
  }

  function clamp(date) {
    const { min, max } = limits();
    if (min && date < min) return new Date(min);
    if (max && date > max) return new Date(max);
    return date;
  }

  /** direction: -1 (mês anterior) ou 1 (próximo) anima a grade nesse sentido. */
  function render(focusDay = false, direction = 0) {
    const month = focusDate.getMonth();
    title.textContent = monthFormat.format(focusDate);
    const { min, max } = limits();
    const selectedKey = input.value;
    const todayKey = keyOf(new Date());
    const focusKey = keyOf(focusDate);
    let cursor = startOfWeek(new Date(focusDate.getFullYear(), month, 1));
    const rows = [];
    while (rows.length === 0 || cursor.getMonth() === month) {
      const row = document.createElement("tr");
      row.className = "pp-calendar__week";
      for (let index = 0; index < 7; index += 1) {
        const date = new Date(cursor);
        const key = keyOf(date);
        const cell = document.createElement("td");
        cell.setAttribute("role", "gridcell");
        const day = document.createElement("button");
        day.type = "button";
        day.className = "pp-calendar__day";
        day.textContent = date.getDate();
        day.dataset.calendarDate = key;
        day.tabIndex = key === focusKey ? 0 : -1;
        day.setAttribute("aria-label", fullFormat.format(date));
        if (date.getMonth() !== month) day.dataset.outside = "";
        if (key === todayKey) day.setAttribute("aria-current", "date");
        if (key === selectedKey) {
          day.dataset.selected = "";
          cell.setAttribute("aria-selected", "true");
        }
        if ((min && date < min) || (max && date > max)) day.disabled = true;
        cell.append(day);
        row.append(cell);
        cursor = addDays(cursor, 1);
      }
      rows.push(row);
    }
    body.replaceChildren(...rows);
    const today = new Date(`${todayKey}T00:00:00`);
    todayButton.disabled = Boolean((min && today < min) || (max && today > max));
    if (direction) {
      body.classList.remove("pp-calendar__body--next", "pp-calendar__body--prev");
      void body.offsetWidth; // reinicia a animação a cada troca
      body.classList.add(direction > 0 ? "pp-calendar__body--next" : "pp-calendar__body--prev");
    }
    if (focusDay) body.querySelector('[tabindex="0"]')?.focus();
  }

  function shiftMonth(direction) {
    focusDate = addMonths(focusDate, direction);
    render(body.contains(document.activeElement), direction);
  }

  /* Junto ao campo (abaixo; acima se não couber). Com o zoom do tamanho do
     texto o painel é ampliado, então as coordenadas da tela são divididas
     pela escala real dele. */
  function position() {
    if (!isOpen() || !input) return;
    if (!input.isConnected || !input.getClientRects().length) {
      close();
      return;
    }
    const gap = 6;
    const margin = 8;
    const rect = input.getBoundingClientRect();
    const scale = panel.getBoundingClientRect().width / panel.offsetWidth || 1;
    const width = panel.offsetWidth * scale;
    const height = panel.offsetHeight * scale;
    const fitsBelow = rect.bottom + gap + height <= window.innerHeight - margin;
    const fitsAbove = rect.top - gap - height >= margin;
    let left = Math.min(Math.max(rect.left, margin), window.innerWidth - width - margin);
    let top = fitsBelow ? rect.bottom + gap : rect.top - height - gap;
    if (!fitsBelow && !fitsAbove) {
      /* Tela baixa (ou texto ampliado): ao lado do campo, sem cobri-lo. */
      const right = rect.right + gap;
      left = right + width <= window.innerWidth - margin ? right : Math.max(rect.left - width - gap, margin);
      top = Math.min(Math.max(rect.top + rect.height / 2 - height / 2, margin), window.innerHeight - height - margin);
    }
    panel.style.left = `${left / scale}px`;
    panel.style.top = `${top / scale}px`;
  }

  function open(target, { focusGrid = false } = {}) {
    if (!panel) build();
    if (isOpen()) panel.hidePopover();
    input = target;
    (target.closest("dialog, .pp-dialog-menu") || target.closest("main") || document.body).append(panel);
    focusDate = clamp(parse(target.value) || new Date());
    render();
    panel.showPopover();
    target.setAttribute("aria-expanded", "true");
    position();
    if (focusGrid) body.querySelector('[tabindex="0"]')?.focus();
  }

  function close({ returnFocus = false } = {}) {
    if (!isOpen()) return;
    const target = input;
    if (returnFocus || panel.contains(document.activeElement)) target?.focus({ preventScroll: true });
    panel.hidePopover();
    target?.setAttribute("aria-expanded", "false");
    input = null;
  }

  function pick(date) {
    if (!date || !input) return;
    const target = input;
    target.value = keyOf(date);
    target.dispatchEvent(new Event("input", { bubbles: true }));
    target.dispatchEvent(new Event("change", { bubbles: true }));
    close({ returnFocus: true });
  }

  /* Leitores de tela: o campo anuncia que abre um calendário. */
  document.addEventListener("focusin", (event) => {
    const target = event.target;
    if (isDateInput(target) && !target.hasAttribute("aria-haspopup")) {
      target.setAttribute("aria-haspopup", "dialog");
      target.setAttribute("aria-expanded", "false");
    }
  });

  /* Clicar no campo abre o calendário (ou o mantém aberto). Não alterna:
     um segundo clique (duplo clique, ou clicar para digitar um trecho da
     data) fechava o calendário logo depois de abrir. */
  document.addEventListener("click", (event) => {
    const target = event.target;
    if (!isDateInput(target) || !isEditable(target)) return;
    event.preventDefault(); // Firefox: não abre o seletor nativo junto
    if (isOpen() && input === target) return;
    open(target);
  });

  /* Data digitada no campo com o calendário aberto: o calendário acompanha. */
  document.addEventListener("input", (event) => {
    if (!isOpen() || event.target !== input) return;
    const typed = parse(input.value);
    /* Enquanto o ano é digitado o navegador passa por 0002, 0020, 0202…:
       só acompanha datas completas. */
    if (!typed || typed.getFullYear() < 1900 || typed.getFullYear() > 2100) return;
    focusDate = clamp(typed);
    render();
  });

  /* Captura no document: roda antes dos menus e modais, para o Esc fechar só
     o calendário (e não o modal ou o menu onde o campo está). */
  document.addEventListener(
    "keydown",
    (event) => {
      const target = event.target;
      if (event.key === "Escape" && isOpen() && (target === input || panel.contains(target))) {
        event.preventDefault();
        event.stopPropagation();
        close({ returnFocus: true });
        return;
      }
      if (isDateInput(target) && isEditable(target) && ((event.altKey && event.key === "ArrowDown") || event.key === "F4")) {
        event.preventDefault();
        open(target, { focusGrid: true });
      }
    },
    true
  );

  document.addEventListener("pointerdown", (event) => {
    if (isOpen() && event.target instanceof Node && event.target !== input && !panel.contains(event.target)) close();
  });
  document.addEventListener("focusin", (event) => {
    if (isOpen() && event.target instanceof Node && event.target !== input && !panel.contains(event.target)) close();
  });
  /* Modal fechado com o calendário aberto ("close" não borbulha: captura). */
  document.addEventListener("close", () => isOpen() && position(), true);
  window.addEventListener("resize", position);
  document.addEventListener("scroll", position, true);
})();
