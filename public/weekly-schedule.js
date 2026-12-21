const weeklyMonth = document.querySelector("#weekly-month");
const weeklyDays = document.querySelector("#weekly-days");
const weeklySectors = document.querySelector("#weekly-sectors");
const weeklyEmpty = document.querySelector("#weekly-empty");
const sectorSearch = document.querySelector("#sector-search");
const shiftPreview = document.querySelector("#shift-preview");
const SHIFT_PREVIEW_DELAY = 500;
let shiftPreviewTimer;
let shiftPreviewCard;
const weeklyPlace = document.querySelector("#weekly-place");
const weeklyPlaceTitle = document.querySelector("#weekly-place-title");
const weeklyShowCheckinout = document.querySelector("#weekly-show-checkinout");

/* "Local": os locais do cadastro (Configurações › Locais e Setores, via
   ShiftData.places), no lugar das opções de exemplo do HTML. */
if (weeklyPlace) {
  const current = weeklyPlace.value;
  weeklyPlace.replaceChildren(...ShiftData.places.map(({ place }) => new Option(place, place)));
  weeklyPlace.value = ShiftData.places.some(({ place }) => place === current) ? current : ShiftData.places[0].place;
  if (weeklyPlaceTitle) weeklyPlaceTitle.textContent = weeklyPlace.value;
  if (typeof syncSelects === "function") syncSelects(weeklyPlace.parentElement);
}

/* Dados compartilhados com a mensal e a busca (shift-data.js): os setores
   são os do local escolhido em "Local" (menu da barra). */
let sectors = ShiftData.sectorsOf(weeklyPlace?.value) || ShiftData.places[0].sectors;
if (!sectors.length) sectors = ShiftData.places[0].sectors;

/* Ícones de check-in dos cartões (Lumen DS, type "services"). */
const checkinStatus = {
  done: { icon: "checkinDone", label: "Check-in realizado" },
  undone: { icon: "checkinUndone", label: "Check-in não realizado" },
  alert: { icon: "checkinAlert", label: "Alerta no check-in" },
  waiting: { icon: "checkinWaiting", label: "Aguardando check-in" },
};

function startOfWeek(date) {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  start.setDate(start.getDate() - (start.getDay() + 6) % 7);
  return start;
}

let today = new Date();
let weekStart = startOfWeek(today);


function formatMonth(date) {
  const month = new Intl.DateTimeFormat("pt-BR", { month: "short" }).format(date).replace(".", "");
  return `${month.charAt(0).toUpperCase()}${month.slice(1)}/${String(date.getFullYear()).slice(-2)}`;
}

/* Edição em massa: o botão de lápis da barra do local liga o modo. Cada
   plantão ganha um checkbox ao lado do nome e cada setor um checkbox abaixo
   do nome (marca todos os plantões do setor na semana). A barra mostra
   "Plantões selecionados x / y" (y = plantões visíveis na semana) e as ações
   Cancelar e Limpar seleção. A seleção vale para a semana e o filtro visíveis:
   trocar de semana ou filtrar descarta o que saiu da tela. */
let massEdit = false;
const massSelection = new Set();

function shiftKey(sector, key, ref) {
  return `${sector}|${key}|${ref}`;
}

/* Plantões vêm de shift-data.js (os mesmos da mensal e da busca). Mover de
   setor ou data também é lá: ShiftData.save devolve o novo lugar. */
function shiftFor(sector, key, ref) {
  return ShiftData.shiftAt(sector, key, ref);
}

function shiftRefsFor(sector, key) {
  return ShiftData.shiftsFor(sector, key).map((shift) => shift.ref);
}

/* Mostra o local de um setor (se for de outro local, troca o "Local"). */
function showPlaceOf(sector) {
  const place = ShiftData.placeOf(sector);
  if (!place || sectors.includes(sector) || !weeklyPlace) return;
  weeklyPlace.value = place;
  weeklyPlace.dispatchEvent(new Event("change", { bubbles: true }));
}

function shiftForCard(card) {
  return shiftFor(card.dataset.shiftEditSector, card.dataset.shiftEditDate, card.dataset.shiftEdit);
}

/* Modal compartilhado (shift-modal.js): onde salvar e qual card focar. */
shiftModalHooks.save = (place, data) => {
  const saved = ShiftData.save(place, data);
  showPlaceOf(saved.sector);
  /* Mudou de semana: mostra a semana de destino. */
  if (saved.key !== place.key) {
    const [year, month, day] = saved.key.split("-").map(Number);
    weekStart = startOfWeek(new Date(year, month - 1, day));
  }
  renderWeeklySchedule();
  return saved;
};
/* Apagar plantão (menu do botão direito ou botão do modal). */
shiftModalHooks.remove = (place) => {
  ShiftData.remove(place);
  massSelection.delete(shiftKey(place.sector, place.key, place.ref));
  renderWeeklySchedule();
};
shiftModalHooks.cardFor = ({ sector, key, ref }) =>
  weeklySectors.querySelector(
    `[data-shift-edit="${ref}"][data-shift-edit-date="${key}"][data-shift-edit-sector="${CSS.escape(sector)}"]`
  );
/* Endereço /escala/semanal/plantao/<data>/<setor>/<ref>: mostra a semana do
   plantão e devolve os dados dele (shift-modal.js abre o modal). */
shiftModalHooks.findShift = ({ sector, key, ref }) => {
  if (!ShiftData.sectors.includes(sector) || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return undefined;
  const shift = shiftFor(sector, key, ref);
  if (!shift) return undefined;
  showPlaceOf(sector);
  const [year, month, day] = key.split("-").map(Number);
  weekStart = startOfWeek(new Date(year, month - 1, day));
  renderWeeklySchedule();
  return shift;
};

function shiftTypeName(shift) {
  return shift.type || "Plantão";
}

/* Recolher / Expandir setores: a seta à direita dos dias do setor esconde os
   cards da semana (e o "+", Replicar e Visualização Restrita), deixando só a
   quantidade de plantões por dia. "Recolher todos" / "Expandir todos" na
   barra do local faz o mesmo para todos os setores. Os setores recolhidos
   ficam salvos neste navegador. Na edição em massa, o checkbox do setor
   continua marcando os plantões dele, mesmo recolhido. */
const COLLAPSED_KEY = "pp-escala-semanal-recolhidos";
const collapsedSectors = new Set(
  (() => {
    try {
      return JSON.parse(localStorage.getItem(COLLAPSED_KEY)) || [];
    } catch {
      return [];
    }
  })()
);
const collapseAllButton = document.querySelector("[data-sectors-collapse-all]");

function saveCollapsedSectors() {
  try {
    localStorage.setItem(COLLAPSED_KEY, JSON.stringify([...collapsedSectors]));
  } catch {
    /* sem localStorage: vale só até recarregar a página */
  }
}

function setSectorCollapsed(row, collapsed) {
  const sector = row.getAttribute("aria-label");
  if (collapsed) collapsedSectors.add(sector);
  else collapsedSectors.delete(sector);
  row.classList.toggle("pp-weekly-sector--collapsed", collapsed);
  const toggle = row.querySelector("[data-sector-collapse]");
  toggle.setAttribute("aria-expanded", String(!collapsed));
  toggle.setAttribute("aria-label", `${collapsed ? "Expandir" : "Recolher"} ${sector}`);
  toggle.title = collapsed ? "Expandir setor" : "Recolher setor";
}

function syncCollapseAll() {
  const rows = [...weeklySectors.querySelectorAll(".pp-weekly-sector")];
  const allCollapsed = rows.length > 0 && rows.every((row) => row.classList.contains("pp-weekly-sector--collapsed"));
  collapseAllButton.disabled = rows.length === 0;
  collapseAllButton.setAttribute("aria-pressed", String(allCollapsed));
  collapseAllButton.querySelector("span").textContent = allCollapsed ? "Expandir todos" : "Recolher todos";
}

weeklySectors.addEventListener("click", (event) => {
  const toggle = event.target instanceof Element ? event.target.closest("[data-sector-collapse]") : null;
  if (!toggle) return;
  const row = toggle.closest(".pp-weekly-sector");
  setSectorCollapsed(row, !row.classList.contains("pp-weekly-sector--collapsed"));
  saveCollapsedSectors();
  syncCollapseAll();
});

collapseAllButton.addEventListener("click", () => {
  const collapse = collapseAllButton.getAttribute("aria-pressed") !== "true";
  weeklySectors.querySelectorAll(".pp-weekly-sector").forEach((row) => setSectorCollapsed(row, collapse));
  saveCollapsedSectors();
  syncCollapseAll();
});

function renderWeeklySchedule() {
  hideShiftPreview();
  const todayKey = dateKey(today);
  const dates = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(weekStart);
    date.setDate(date.getDate() + index);
    return date;
  });
  const end = dates[6];
  weeklyMonth.textContent = formatMonth(weekStart);
  if (weekStart.getMonth() !== end.getMonth() || weekStart.getFullYear() !== end.getFullYear()) {
    weeklyMonth.textContent += ` – ${formatMonth(end)}`;
  }

  weeklyDays.replaceChildren(...dates.map((date) => {
    const day = document.createElement("div");
    day.className = "pp-weekly-day";
    const isToday = dateKey(date) === todayKey;
    day.classList.toggle("pp-weekly-day--highlight", isToday);
    day.classList.toggle("pp-weekly-day--picked", !isToday && dateKey(date) === pickedDateKey);
    if (isToday) day.setAttribute("aria-current", "date");
    day.setAttribute("aria-label", new Intl.DateTimeFormat("pt-BR", { dateStyle: "full" }).format(date));
    const number = document.createElement("span");
    number.textContent = date.getDate();
    const weekday = document.createElement("small");
    weekday.textContent = new Intl.DateTimeFormat("pt-BR", { weekday: "short" }).format(date).replace(".", "");
    day.append(number, weekday);
    return day;
  }));

  const query = sectorSearch.value.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const visibleSectors = sectors.filter((sector) =>
    sector.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().includes(query)
  );
  weeklyEmpty.hidden = visibleSectors.length > 0;
  weeklySectors.replaceChildren(...visibleSectors.map((sector) => {
    const row = document.createElement("section");
    row.className = "pp-weekly-sector";
    row.setAttribute("aria-label", sector);

    const info = document.createElement("div");
    info.className = "pp-weekly-sector-info";
    const title = document.createElement("h2");
    title.className = "text-sm font-medium text-gray-800";
    title.textContent = sector;
    const columnsId = `weekly-sector-${sectors.indexOf(sector)}`;
    info.append(title);
    if (massEdit) {
      info.insertAdjacentHTML("beforeend", `
        <label class="pp-check pp-weekly-sector-check" title="Selecionar todos os plantões do setor">
          <input type="checkbox" class="sr-only" data-mass-sector />
          <pp-icon type="ui" name="check" stroke-width="3"></pp-icon>
        </label>
      `);
      const sectorCheck = info.querySelector("[data-mass-sector]");
      sectorCheck.dataset.massSector = sector;
      sectorCheck.setAttribute("aria-label", `Selecionar todos os plantões do ${sector}`);
    }
    info.insertAdjacentHTML("beforeend", `
      <button type="button" class="pp-weekly-outline-btn" data-weekly-placeholder="Replicar"${massEdit ? ' disabled title="Saia da edição em massa para replicar"' : ""}>
        <pp-icon type="tools" name="copy" class="size-4"></pp-icon>Replicar
      </button>
      <div class="pp-weekly-restricted">
        <span>Visualização Restrita<br><button type="button" class="text-primary-500 hover:underline" data-weekly-placeholder="Configurações">Configurações</button></span>
        <pp-icon type="tools" name="eyeClosed" tone="solid" color="red" class="size-4"></pp-icon>
      </div>
    `);

    const columns = document.createElement("div");
    columns.className = "pp-weekly-row";
    columns.id = columnsId;
    dates.forEach((date) => {
      const key = dateKey(date);
      const column = document.createElement("div");
      column.className = "pp-weekly-column";
      column.classList.toggle("pp-weekly-column--highlight", key === todayKey);
      column.classList.toggle("pp-weekly-column--picked", key !== todayKey && key === pickedDateKey);
      const add = document.createElement("button");
      add.type = "button";
      add.className = "pp-weekly-add";
      add.dataset.shiftDate = key;
      add.dataset.shiftSector = sector;
      add.setAttribute("aria-label", `Adicionar plantão em ${date.toLocaleDateString("pt-BR")}, ${sector}`);
      add.innerHTML = '<pp-icon type="services" name="add" class="size-5"></pp-icon>';
      /* Na edição em massa não se cria plantão: o "+" fica desabilitado. */
      add.disabled = massEdit;
      if (massEdit) add.title = "Saia da edição em massa para criar plantões";
      column.append(add);
      const weekday = (date.getDay() + 6) % 7;
      const orderByType = document.querySelector('input[name="weekly-order"]:checked')?.value === "type";
      const dayShifts = shiftRefsFor(sector, key).map((ref) => ({
        shift: shiftFor(sector, key, ref),
        ref,
      }));
      if (orderByType) {
        dayShifts.sort((a, b) => shiftTypeName(a.shift).localeCompare(shiftTypeName(b.shift), "pt-BR"));
      }
      dayShifts.forEach(({ shift, ref }) => {
        const card = document.createElement("button");
        card.type = "button";
        card.className = "pp-weekly-shift";
        card.dataset.shiftEdit = ref;
        card.dataset.shiftEditDate = key;
        card.dataset.shiftEditSector = sector;
        /* Check-in (fundo do cartão, ícone e horários) só com "Mostrar
           Entrada e Saída" marcado no filtro. */
        const showCheckin = Boolean(weeklyShowCheckinout?.checked);
        if (showCheckin && shift.tone) card.classList.add(`pp-weekly-shift--${shift.tone}`);
        const massKey = shiftKey(sector, key, ref);
        card.dataset.massKey = massKey;
        const person = document.createElement("span");
        person.textContent = shift.name;
        if (!shift.name) person.innerHTML = '<span class="pp-weekly-furo">Furo</span>';
        const checkin = showCheckin && checkinStatus[shift.status];
        if (checkin) {
          const status = document.createElement("pp-icon");
          status.className = "pp-weekly-checkin";
          status.setAttribute("type", "services");
          status.setAttribute("name", checkin.icon);
          status.setAttribute("role", "img");
          status.setAttribute("aria-label", checkin.label);
          status.title = checkin.label;
          person.append(status);
        }
        if (showCheckin && (shift.checkin || shift.checkout)) {
          const times = document.createElement("small");
          times.className = "pp-weekly-checkinout";
          times.textContent = `E ${shift.checkin || "--:--"} · S ${shift.checkout || "--:--"}`;
          person.append(times);
        }
        const time = document.createElement("span");
        time.className = "pp-weekly-time";
        time.innerHTML = `${shift.start}<br>${shift.end}`;
        const description = `${shift.name}, ${date.toLocaleDateString("pt-BR")}, ${shift.start} às ${shift.end}${checkin ? `, ${checkin.label}` : ""}`;
        if (massEdit) {
          // No modo de edição em massa o card vira um checkbox (é um <button>,
          // então o checkbox visual é só decorativo).
          card.setAttribute("role", "checkbox");
          card.setAttribute("aria-checked", String(massSelection.has(massKey)));
          card.setAttribute("aria-label", `Selecionar plantão de ${description}`);
          const check = document.createElement("span");
          check.className = "pp-check pp-weekly-shift-check";
          check.setAttribute("aria-hidden", "true");
          check.innerHTML = '<pp-icon type="ui" name="check" stroke-width="3"></pp-icon>';
          card.append(check);
        } else {
          card.setAttribute("aria-label", `Alterar plantão de ${description}`);
        }
        card.append(person, time);
        decorateShiftCard(card, shift);
        column.append(card);
      });
      /* Resumo do dia, visível só com o setor recolhido. */
      const count = document.createElement("p");
      count.className = "pp-weekly-count";
      count.textContent = dayShifts.length
        ? `${dayShifts.length} ${dayShifts.length === 1 ? "plantão" : "plantões"}`
        : "Sem plantões";
      column.append(count);
      columns.append(column);
    });

    /* Coluna da direita (32px): seta para recolher / expandir o setor. */
    const aside = document.createElement("div");
    aside.className = "pp-weekly-sector-aside";
    aside.innerHTML = `
      <button type="button" class="pp-weekly-collapse" aria-expanded="true" aria-controls="${columnsId}" data-sector-collapse>
        <pp-icon type="ui" name="chevronDown" class="pp-weekly-collapse-icon size-5" aria-hidden="true"></pp-icon>
      </button>
    `;
    row.append(info, columns, aside);
    setSectorCollapsed(row, collapsedSectors.has(sector));
    return row;
  }));
  syncCollapseAll();
  syncMassEdit();
}

/* ------------------------------------------------------ edição em massa */
const placeBar = document.querySelector("[data-place-bar]");
const weeklyControls = document.querySelector("[data-weekly-controls]");
const massEditToggle = document.querySelector("[data-mass-edit-toggle]");
const massEditStatus = document.querySelector("[data-mass-edit-status]");
const massEditActions = document.querySelector("[data-mass-edit-actions]");
const massEditClear = document.querySelector("[data-mass-edit-clear]");
const massEditOpen = document.querySelector("[data-mass-edit-open]");

/** Atualiza contador, checkboxes dos setores e botões a partir da seleção. */
function syncMassEdit() {
  const cards = [...weeklySectors.querySelectorAll("[data-mass-key]")];
  const visible = new Set(cards.map((card) => card.dataset.massKey));
  for (const key of massSelection) if (!visible.has(key)) massSelection.delete(key);
  if (!massEdit) return;

  for (const card of cards) card.setAttribute("aria-checked", String(massSelection.has(card.dataset.massKey)));
  for (const input of weeklySectors.querySelectorAll("[data-mass-sector]")) {
    const sectorCards = cards.filter((card) => card.dataset.shiftEditSector === input.dataset.massSector);
    const selected = sectorCards.filter((card) => massSelection.has(card.dataset.massKey)).length;
    input.checked = sectorCards.length > 0 && selected === sectorCards.length;
    input.indeterminate = selected > 0 && selected < sectorCards.length;
    input.disabled = sectorCards.length === 0;
  }
  massEditStatus.querySelector("[data-mass-edit-count]").textContent = massSelection.size;
  massEditStatus.querySelector("[data-mass-edit-total]").textContent = cards.length;
  massEditClear.disabled = massSelection.size === 0;
  massEditOpen.disabled = massSelection.size === 0;
}

function setMassEdit(active) {
  massEdit = active;
  massSelection.clear();
  placeBar.classList.toggle("pp-weekly-place-bar--mass", active);
  document.querySelector(".pp-weekly-calendar")?.classList.toggle("pp-weekly-calendar--mass", active);
  weeklyControls.hidden = active;
  massEditStatus.hidden = !active;
  massEditActions.hidden = !active;
  massEditToggle.setAttribute("aria-pressed", String(active));
  renderWeeklySchedule();
  (active ? weeklySectors.querySelector("[data-mass-sector]") ?? massEditActions.querySelector("button") : massEditToggle)?.focus();
}

massEditToggle.addEventListener("click", () => setMassEdit(true));
massEditActions.querySelector("[data-mass-edit-cancel]").addEventListener("click", () => setMassEdit(false));
/* Modal compartilhado (mass-shift-modal.js). */
massShiftHooks.sectors = () => ShiftData.sectors;
massShiftHooks.professionals = () => ShiftData.professionalNames;
massShiftHooks.previous = ({ sector, date, ref }) => ShiftData.override({ sector, key: date, ref });
massShiftHooks.save = ({ sector, date, ref }, next) => ShiftData.save({ sector, key: date, ref }, next);
massShiftHooks.done = () => setMassEdit(false);

massEditOpen.addEventListener("click", () => {
  openMassEdit([...massSelection].map((key) => {
    const [sector, date, ref] = key.split("|");
    return { sector, date, ref, shift: shiftFor(sector, date, ref) };
  }));
});

massEditClear.addEventListener("click", () => {
  massSelection.clear();
  syncMassEdit();
  massEditActions.querySelector("[data-mass-edit-cancel]").focus();
});

weeklySectors.addEventListener("change", (event) => {
  const input = event.target instanceof HTMLInputElement ? event.target : null;
  if (!input?.dataset.massSector) return;
  for (const card of weeklySectors.querySelectorAll("[data-mass-key]")) {
    if (card.dataset.shiftEditSector !== input.dataset.massSector) continue;
    if (input.checked) massSelection.add(card.dataset.massKey);
    else massSelection.delete(card.dataset.massKey);
  }
  syncMassEdit();
});

/* ------------------------------------------- calendário (ícone do período) */
/* Igual à escala atual: o ícone de calendário abre um mês; escolher um dia
   leva a escala para a semana dele. As setas ↑/↓ do cabeçalho e a roda do
   mouse sobre o calendário trocam o mês (rolar para baixo = próximo).
   Teclado: setas mudam o dia, PageUp/PageDown o mês, Home/End o início/fim
   da semana, Enter escolhe. */
const datePicker = document.querySelector("#weekly-date-picker");
const datePickerTitle = document.querySelector("#weekly-date-picker-title");
const datePickerBody = datePicker?.querySelector("[data-calendar-body]");
let calendarFocus = new Date(weekStart);

function addCalendarDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function addCalendarMonths(date, months) {
  const next = new Date(date.getFullYear(), date.getMonth() + months, 1);
  const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
  next.setDate(Math.min(date.getDate(), lastDay));
  return next;
}

/** direction: -1 (mês anterior) ou 1 (próximo) anima a grade nesse sentido. */
function renderDatePicker(focusDay = false, direction = 0) {
  if (!datePicker) return;
  const month = calendarFocus.getMonth();
  const year = calendarFocus.getFullYear();
  datePickerTitle.textContent = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(calendarFocus);
  const selectedWeek = dateKey(weekStart);
  const todayKey = dateKey(today);
  const focusKey = dateKey(calendarFocus);
  let cursor = startOfWeek(new Date(year, month, 1));
  const rows = [];
  while (rows.length === 0 || cursor.getMonth() === month) {
    const row = document.createElement("tr");
    row.className = "pp-calendar__week";
    row.classList.toggle("pp-calendar__week--selected", dateKey(cursor) === selectedWeek);
    for (let index = 0; index < 7; index += 1) {
      const date = new Date(cursor);
      const key = dateKey(date);
      const cell = document.createElement("td");
      cell.setAttribute("role", "gridcell");
      const day = document.createElement("button");
      day.type = "button";
      day.className = "pp-calendar__day";
      day.textContent = date.getDate();
      day.dataset.calendarDate = key;
      day.tabIndex = key === focusKey ? 0 : -1;
      day.setAttribute("aria-label", new Intl.DateTimeFormat("pt-BR", { dateStyle: "full" }).format(date));
      if (key === focusKey) day.dataset.dialogMenuAutofocus = "";
      if (date.getMonth() !== month) day.dataset.outside = "";
      if (key === todayKey) day.setAttribute("aria-current", "date");
      if (row.classList.contains("pp-calendar__week--selected")) cell.setAttribute("aria-selected", "true");
      cell.append(day);
      row.append(cell);
      cursor = addCalendarDays(cursor, 1);
    }
    rows.push(row);
  }
  datePickerBody.replaceChildren(...rows);
  if (direction) {
    datePickerBody.classList.remove("pp-calendar__body--next", "pp-calendar__body--prev");
    void datePickerBody.offsetWidth; // reinicia a animação a cada troca
    datePickerBody.classList.add(direction > 0 ? "pp-calendar__body--next" : "pp-calendar__body--prev");
  }
  if (focusDay) datePickerBody.querySelector('[tabindex="0"]')?.focus();
}

function shiftCalendarMonth(direction) {
  calendarFocus = addCalendarMonths(calendarFocus, direction);
  /* Mantém o foco do teclado dentro da grade, se ele já estava lá. */
  renderDatePicker(datePickerBody.contains(document.activeElement), direction);
}

/* Dia escolhido no calendário: o cabeçalho e a coluna dele ganham só o fundo
   do destaque de hoje (sem a borda), até outro dia ser escolhido. */
let pickedDateKey = null;

function pickCalendarDate(date) {
  pickedDateKey = dateKey(date);
  weekStart = startOfWeek(date);
  renderWeeklySchedule();
  datePicker.dispatchEvent(new CustomEvent("dialog-menu-close"));
}

datePicker?.addEventListener("dialog-menu-open", () => {
  calendarFocus = new Date(weekStart);
  renderDatePicker();
});
datePicker?.querySelector("[data-calendar-prev]").addEventListener("click", () => shiftCalendarMonth(-1));
datePicker?.querySelector("[data-calendar-next]").addEventListener("click", () => shiftCalendarMonth(1));

/* Roda do mouse: um mês por "clique" da roda. Trackpads mandam muitos
   eventos pequenos, então o deslocamento é somado até um limite e há um
   intervalo mínimo entre trocas, para um gesto não pular vários meses. */
let calendarWheelDelta = 0;
let calendarWheelLock = 0;
datePicker?.addEventListener(
  "wheel",
  (event) => {
    if (event.ctrlKey || Math.abs(event.deltaY) < Math.abs(event.deltaX)) return; // zoom ou rolagem lateral
    event.preventDefault();
    const pixels = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 16 : event.deltaY;
    if (Math.sign(pixels) !== Math.sign(calendarWheelDelta)) calendarWheelDelta = 0;
    calendarWheelDelta += pixels;
    if (Math.abs(calendarWheelDelta) < 40 || event.timeStamp < calendarWheelLock) return;
    shiftCalendarMonth(Math.sign(calendarWheelDelta));
    calendarWheelDelta = 0;
    calendarWheelLock = event.timeStamp + 180;
  },
  { passive: false }
);
datePicker?.querySelector("[data-calendar-today]").addEventListener("click", () => pickCalendarDate(today));
datePickerBody?.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const day = event.target.closest("[data-calendar-date]");
  if (day) pickCalendarDate(new Date(`${day.dataset.calendarDate}T00:00:00`));
});
datePickerBody?.addEventListener("keydown", (event) => {
  const moves = {
    ArrowLeft: (date) => addCalendarDays(date, -1),
    ArrowRight: (date) => addCalendarDays(date, 1),
    ArrowUp: (date) => addCalendarDays(date, -7),
    ArrowDown: (date) => addCalendarDays(date, 7),
    PageUp: (date) => addCalendarMonths(date, -1),
    PageDown: (date) => addCalendarMonths(date, 1),
    Home: (date) => startOfWeek(date),
    End: (date) => addCalendarDays(startOfWeek(date), 6),
  };
  const move = moves[event.key];
  if (!move) return;
  event.preventDefault();
  calendarFocus = move(calendarFocus);
  renderDatePicker(true);
});

document.querySelector("#previous-week").addEventListener("click", () => {
  weekStart.setDate(weekStart.getDate() - 7);
  renderWeeklySchedule();
});
document.querySelector("#next-week").addEventListener("click", () => {
  weekStart.setDate(weekStart.getDate() + 7);
  renderWeeklySchedule();
});
sectorSearch.addEventListener("input", renderWeeklySchedule);
document.querySelector("main").addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const card = event.target.closest("[data-shift-edit]");
  if (card instanceof HTMLElement && massEdit) {
    const key = card.dataset.massKey;
    if (massSelection.has(key)) massSelection.delete(key);
    else massSelection.add(key);
    syncMassEdit();
    return;
  }
  if (card instanceof HTMLElement) {
    openShiftEdit(shiftForCard(card), {
      sector: card.dataset.shiftEditSector,
      key: card.dataset.shiftEditDate,
      ref: card.dataset.shiftEdit,
    });
    return;
  }
  const add = event.target.closest("[data-shift-date]");
  if (add && !add.disabled && !massEdit) {
    openShiftCreate(add.dataset.shiftDate, add.dataset.shiftSector);
    return;
  }
  const button = event.target.closest("[data-weekly-placeholder]");
  if (button) showToast(`${button.dataset.weeklyPlaceholder} — em construção.`, { tone: "info" });
});

/* Botão direito no card: menu Anunciar / Cancelar agenda / Apagar plantão
   (shift-modal.js). Na edição em massa fica o menu normal do navegador. */
document.querySelector("main").addEventListener("contextmenu", (event) => {
  if (!(event.target instanceof Element) || massEdit) return;
  const card = event.target.closest("[data-shift-edit]");
  if (!(card instanceof HTMLElement)) return;
  hideShiftPreview();
  openShiftMenu(event, shiftForCard(card), {
    sector: card.dataset.shiftEditSector,
    key: card.dataset.shiftEditDate,
    ref: card.dataset.shiftEdit,
  }, card);
});

/* Setores e profissionais das listas: os mesmos da mensal e da busca
   (shift-data.js). O Setor do modal lista todos os locais, para mover um
   plantão para um setor de outro local. */
fillSelect(shiftSector, ShiftData.sectors, false);
fillSelect(document.querySelector("#shift-fixed-professional"), ShiftData.professionalNames, true);
fillSelect(document.querySelector("#shift-professional"), ShiftData.professionalNames, true);
/* Alterações feitas em outra aba (mensal, busca): redesenha. */
ShiftData.onChange(renderWeeklySchedule);

renderWeeklySchedule();

/* ------------------------------------ legenda "Tipos de Plantão" (ícone i) */
/* A lista vem das opções do select Tipo do modal: uma única fonte de cores. */
function renderServiceTypeIndex() {
  const list = document.querySelector("[data-service-type-index]");
  const typeSelect = document.querySelector("#shift-type");
  if (!list || !typeSelect) return;
  list.replaceChildren(...Array.from(typeSelect.options).map((option) => {
    const item = document.createElement("li");
    item.className = "pp-dialog-menu__type";
    item.textContent = option.text;
    if (option.dataset.color) item.style.setProperty("--pp-dialog-menu-type", option.dataset.color);
    return item;
  }));
}
renderServiceTypeIndex();

/* ------------------------------------------------- filtro (pp-dialog-menu) */
/* Local: troca os setores da escala (os do local escolhido). */
weeklyPlace?.addEventListener("change", () => {
  weeklyPlaceTitle.textContent = weeklyPlace.value;
  sectors = ShiftData.sectorsOf(weeklyPlace.value);
  renderWeeklySchedule();
});
document.querySelectorAll('input[name="weekly-order"], #weekly-show-checkinout').forEach((input) => {
  input.addEventListener("change", renderWeeklySchedule);
});

/* ------------------------------------- prévia do plantão (hover no card) */
/* Igual à escala atual: passar o mouse sobre o card mostra, após um atraso,
   um pp-dialog-menu só de leitura com profissionais, situação, registros e
   tipo. Com o teclado, a prévia aparece no foco do card. */

function shiftPreviewSection(title, value) {
  const section = document.createElement("div");
  section.className = "pp-dialog-menu__section";
  const label = document.createElement("span");
  label.className = "pp-dialog-menu__title";
  label.textContent = title;
  const text = document.createElement("span");
  text.className = "pp-dialog-menu__value";
  text.textContent = value;
  section.append(label, text);
  return section;
}

function fillShiftPreview(card) {
  const shift = shiftForCard(card);
  if (!shift) return false;
  const date = new Date(`${card.dataset.shiftEditDate}T00:00:00`);
  const header = shiftPreviewSection(
    card.dataset.shiftEditSector,
    `${new Intl.DateTimeFormat("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" }).format(date)} · ${shift.start} às ${shift.end}`
  );
  const sections = [
    header,
    shiftPreviewSection("Profissional fixo", shift.fixedName || shift.name),
    shiftPreviewSection("Profissional de plantão", shift.name),
  ];

  const details = document.createElement("div");
  details.className = "pp-dialog-menu__section";
  const situation = document.createElement("span");
  situation.append("Situação: ");
  const situationValue = document.createElement("strong");
  situationValue.className = "pp-dialog-menu__value";
  situationValue.textContent = shift.situation;
  situation.append(situationValue);
  details.append(situation);
  const checkin = checkinStatus[shift.status];
  if (checkin) {
    const status = document.createElement("span");
    status.textContent = checkin.label;
    details.append(status);
  }
  if (shift.checkin || shift.checkout) {
    const times = document.createElement("span");
    times.textContent = `Entrada ${shift.checkin || "--:--"} · Saída ${shift.checkout || "--:--"}`;
    details.append(times);
  }
  const typeName = shiftTypeName(shift);
  const typeOption = Array.from(document.querySelector("#shift-type")?.options || []).find((option) => option.text === typeName);
  const type = document.createElement("span");
  type.className = "pp-dialog-menu__type";
  type.textContent = typeName;
  if (typeOption?.dataset.color) type.style.setProperty("--pp-dialog-menu-type", typeOption.dataset.color);
  details.append(type);
  sections.push(details);

  shiftPreview.replaceChildren(...sections);
  return true;
}

function positionShiftPreview(card) {
  const gap = 8;
  const rect = card.getBoundingClientRect();
  const width = shiftPreview.offsetWidth;
  const height = shiftPreview.offsetHeight;
  const left = Math.min(Math.max(rect.left + rect.width / 2 - width / 2, gap), window.innerWidth - width - gap);
  const below = rect.bottom + gap;
  const top = below + height <= window.innerHeight - gap ? below : Math.max(rect.top - height - gap, gap);
  shiftPreview.style.left = `${left}px`;
  shiftPreview.style.top = `${top}px`;
}

function showShiftPreview(card) {
  if (shiftModal.open || !fillShiftPreview(card)) return;
  shiftPreviewCard = card;
  shiftPreview.hidden = false;
  positionShiftPreview(card);
  card.setAttribute("aria-describedby", shiftPreview.id);
}

function hideShiftPreview() {
  clearTimeout(shiftPreviewTimer);
  if (!shiftPreview) return;
  shiftPreview.hidden = true;
  shiftPreviewCard?.removeAttribute("aria-describedby");
  shiftPreviewCard = undefined;
}

weeklySectors.addEventListener("pointerover", (event) => {
  if (event.pointerType !== "mouse" || !(event.target instanceof Element)) return;
  const card = event.target.closest(".pp-weekly-shift");
  if (!card || card === shiftPreviewCard) return;
  hideShiftPreview();
  shiftPreviewTimer = setTimeout(() => showShiftPreview(card), SHIFT_PREVIEW_DELAY);
});
weeklySectors.addEventListener("pointerout", (event) => {
  if (!(event.target instanceof Element)) return;
  const card = event.target.closest(".pp-weekly-shift");
  if (card && !(event.relatedTarget instanceof Node && card.contains(event.relatedTarget))) hideShiftPreview();
});
weeklySectors.addEventListener("focusin", (event) => {
  if (!(event.target instanceof Element)) return;
  const card = event.target.closest(".pp-weekly-shift");
  if (card?.matches(":focus-visible")) showShiftPreview(card);
});
weeklySectors.addEventListener("focusout", hideShiftPreview);
weeklySectors.addEventListener("click", hideShiftPreview);
document.addEventListener("scroll", hideShiftPreview, true);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && shiftPreview && !shiftPreview.hidden) hideShiftPreview();
});

let midnightTimer;
function refreshToday() {
  const now = new Date();
  if (dateKey(now) !== dateKey(today)) {
    if (dateKey(weekStart) === dateKey(startOfWeek(today))) {
      weekStart = startOfWeek(now);
    }
    today = now;
    renderWeeklySchedule();
  }
  const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  clearTimeout(midnightTimer);
  midnightTimer = setTimeout(refreshToday, nextMidnight.getTime() - now.getTime());
}

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refreshToday();
});
refreshToday();
