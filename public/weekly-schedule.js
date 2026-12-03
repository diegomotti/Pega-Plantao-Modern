const weeklyMonth = document.querySelector("#weekly-month");
const weeklyDays = document.querySelector("#weekly-days");
const weeklySectors = document.querySelector("#weekly-sectors");
const weeklyEmpty = document.querySelector("#weekly-empty");
const sectorSearch = document.querySelector("#sector-search");
const shiftModal = document.querySelector("#create-shift-modal");
const shiftForm = document.querySelector("#create-shift-form");
const shiftNotice = document.querySelector("#shift-notice");
const shiftDate = document.querySelector("#shift-date");
const shiftSector = document.querySelector("#shift-sector");
const shiftRepeat = document.querySelector("#shift-repeat");
const shiftRepeatFields = document.querySelector("#shift-repeat-fields");
const shiftPreview = document.querySelector("#shift-preview");
const SHIFT_PREVIEW_DELAY = 500;
let shiftPreviewTimer;
let shiftPreviewCard;
const weeklyPlace = document.querySelector("#weekly-place");
const weeklyPlaceTitle = document.querySelector("#weekly-place-title");
const weeklyShowCheckinout = document.querySelector("#weekly-show-checkinout");

const sectors = ["Setor Omar Philips", "Setor Pediatria Delicada II", "Setor UTI Neonatal", "Setor Cardiologia"];
const exampleShifts = {
  1: [{
      name: "Alfonso Calzoni",
      tone: "green",
      status: "done",
      checkin: "19:04",
      checkout: "07:02",
      comment: "Cheguei alguns minutos depois por causa do trânsito.",
    }],
  2: [
    { name: "Gretchen George", tone: "yellow", status: "undone" },
    { name: "Gretchen Dias", tone: "red", status: "alert", checkin: "19:41" },
  ],
  3: [
    { name: "Alena Septimus", tone: "blue", status: "waiting" },
    { name: "Nolan Lubin" },
    { name: "Hanna Donin" },
  ],
  4: [
    { name: "Chance Workman" },
    { name: "Kaylynn Vetrovs" },
    { name: "Tiana Herwitz" },
    { name: "Gretchen Vaccaro" },
  ],
  5: [{ name: "Aspen Korsgaard" }, { name: "Jaxson Rosser" }, { name: "Skylar Saris" }],
  6: [{ name: "Nolan Lubin" }, { name: "Nolan Lubin" }],
};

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

function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatMonth(date) {
  const month = new Intl.DateTimeFormat("pt-BR", { month: "short" }).format(date).replace(".", "");
  return `${month.charAt(0).toUpperCase()}${month.slice(1)}/${String(date.getFullYear()).slice(-2)}`;
}

/* Alterações salvas pelo "Atualizar plantão", por card (setor + data + plantão).
   Os dados de exemplo se repetem em todos os setores; a alteração vale só
   para o card editado. */
const shiftOverrides = new Map();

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

function shiftFor(sector, key, ref) {
  const [weekday, index] = ref.split(":").map(Number);
  const base = exampleShifts[weekday]?.[index];
  if (!base) return undefined;
  return { start: "19:00", end: "07:00", situation: "Designado", ...base, ...shiftOverrides.get(shiftKey(sector, key, ref)) };
}

function shiftForCard(card) {
  return shiftFor(card.dataset.shiftEditSector, card.dataset.shiftEditDate, card.dataset.shiftEdit);
}

function shiftTypeName(shift) {
  return shift.type || "Plantão";
}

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
    title.className = "text-[13px] font-medium text-gray-800";
    title.textContent = sector;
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
        <pp-icon type="tools" name="eyeClosed" class="size-4"></pp-icon>
      </div>
    `);

    const columns = document.createElement("div");
    columns.className = "pp-weekly-row";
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
      const dayShifts = (exampleShifts[weekday] || []).map((_, index) => ({
        shift: shiftFor(sector, key, `${weekday}:${index}`),
        index,
      }));
      if (orderByType) {
        dayShifts.sort((a, b) => shiftTypeName(a.shift).localeCompare(shiftTypeName(b.shift), "pt-BR"));
      }
      dayShifts.forEach(({ shift, index }) => {
        const card = document.createElement("button");
        card.type = "button";
        card.className = "pp-weekly-shift";
        card.dataset.shiftEdit = `${weekday}:${index}`;
        card.dataset.shiftEditDate = key;
        card.dataset.shiftEditSector = sector;
        if (shift.tone) card.classList.add(`pp-weekly-shift--${shift.tone}`);
        const massKey = shiftKey(sector, key, `${weekday}:${index}`);
        card.dataset.massKey = massKey;
        const person = document.createElement("span");
        person.textContent = shift.name;
        const checkin = checkinStatus[shift.status];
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
        if (weeklyShowCheckinout?.checked && (shift.checkin || shift.checkout)) {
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
        column.append(card);
      });
      columns.append(column);
    });

    row.append(info, columns, document.createElement("div"));
    return row;
  }));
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
massEditClear.addEventListener("click", () => {
  massSelection.clear();
  syncMassEdit();
  massEditActions.querySelector("[data-mass-edit-cancel]").focus();
});

/* ----------------------------------- "Alterar selecionados" (modal em massa) */
/* Cada campo começa com o valor comum dos plantões selecionados ou, quando
   eles diferem, com "Diferentes … selecionados" (= manter o valor de cada um).
   As listas mostram primeiro os valores presentes na seleção e depois as
   demais opções. Só os campos alterados são aplicados; a vassoura ao lado do
   campo volta ao valor inicial. Setor e Data só informam (mover plantões de
   setor ou de dia não faz parte da edição em massa). */
const massModal = document.querySelector("#mass-shift-modal");
const massForm = document.querySelector("#mass-shift-form");

/** Campos aplicáveis: chave no plantão, valor atual e opções da lista. */
const MASS_FIELDS = {
  sector: { mixed: "Diferentes setores selecionados", get: (item) => item.sector, options: () => sectors },
  type: {
    mixed: "Diferentes tipos selecionados",
    get: (item) => item.shift.type || "Plantão",
    options: () => Array.from(document.querySelector("#shift-type").options, (option) => option.value),
    color: (value) => Array.from(document.querySelector("#shift-type").options).find((option) => option.value === value)?.dataset.color,
    form: "type",
  },
  fixedName: {
    mixed: "Diferentes profissionais selecionados",
    get: (item) => item.shift.fixedName || item.shift.name,
    options: () => exampleProfessionals,
    form: "fixed-professional",
  },
  situation: {
    mixed: "Diferentes situações selecionadas",
    get: (item) => item.shift.situation,
    options: () => Array.from(document.querySelector("#shift-situation").options, (option) => option.value),
    form: "situation",
  },
  name: {
    mixed: "Diferentes profissionais selecionados",
    get: (item) => item.shift.name,
    options: () => exampleProfessionals,
    form: "shift-professional",
  },
  start: { get: (item) => item.shift.start, form: "start-time" },
  end: { get: (item) => item.shift.end, form: "end-time" },
  value: { get: (item) => String(item.shift.value ?? 1250), form: "value" },
};
let massItems = [];

const massControl = (name) => massForm.querySelector(`[data-mass-field="${name}"] :is(select, input)`);
const uniqueValues = (name) => [...new Set(massItems.map(MASS_FIELDS[name].get))];

function fillMassSelect(name) {
  const field = MASS_FIELDS[name];
  const select = massControl(name);
  const present = uniqueValues(name);
  const others = [...new Set(field.options())].filter((value) => !present.includes(value));
  const option = (value, text = value) => {
    const element = new Option(text, value);
    const color = field.color?.(value);
    if (color) element.dataset.color = color;
    return element;
  };
  const group = (text) => {
    const element = new Option(text, "");
    element.disabled = true;
    element.dataset.selectGroup = "";
    return element;
  };
  select.replaceChildren(
    ...(present.length > 1 ? [option("", field.mixed)] : []),
    group("Nos plantões selecionados"),
    ...present.map((value) => option(value)),
    ...(others.length ? [group("Outras opções"), ...others.map((value) => option(value))] : [])
  );
  select.value = present.length > 1 ? "" : present[0];
  select.dataset.initial = select.value;
}

function fillMassInput(name) {
  const input = massControl(name);
  const present = uniqueValues(name);
  input.value = present.length > 1 ? "" : present[0].replace(".", ",");
  input.placeholder = present.length > 1 ? "Diferentes" : "";
  input.dataset.initial = input.value;
}

function minutesOf(time) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

function updateMassDuration() {
  const start = minutesOf(massControl("start").value);
  const end = minutesOf(massControl("end").value);
  const output = massForm.querySelector("#mass-duration");
  if (start === null || end === null) {
    output.value = "";
    output.placeholder = "Diferentes";
    return;
  }
  const total = (end - start + 24 * 60) % (24 * 60) || 24 * 60;
  output.value = `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/* Abas Detalhes, Produtividade e Anunciar: os valores vêm do formulário
   salvo de cada plantão (shift.form, o mesmo do "Alterar Plantão"). */
const MASS_FORM_FIELDS = {
  otherInfo: "other-info",
  internalNote: "internal-note",
  exams: "productivity-exams",
  displacement: "productivity-displacement",
  announce: "announce",
};
const massAnnounceToggle = massForm.querySelector("#mass-announce");
const massAnnounceFields = massForm.querySelector("#mass-announce-fields");
const massAnnounceSearch = massForm.querySelector("#mass-announce-search");
const massAnnounceList = massForm.querySelector("#mass-announce-list");
massAnnounceList.innerHTML = document.querySelector("#shift-announce-list").innerHTML;

const formOf = (item) => item.shift.form || {};
const massGroupInputs = () => [...massAnnounceList.querySelectorAll("input:not([data-announce-all])")];

/* Controles de um campo (o "Todos" e a busca são derivados, ficam de fora). */
function massFieldControls(wrapper) {
  return [...wrapper.querySelectorAll("select[name], textarea[name], input[name]:not([type='search']):not([readonly]):not([data-announce-all])")];
}

/* Checkbox: "true", "false" ou "mixed" (marcado pela metade = diferentes). */
const controlState = (control) =>
  control.type === "checkbox" ? (control.indeterminate ? "mixed" : String(control.checked)) : control.value;

function setControlState(control, state) {
  if (control.type === "checkbox") {
    control.checked = state === "true";
    control.indeterminate = state === "mixed";
  } else {
    control.value = state;
  }
}

function fillMassText(control, values, mixedPlaceholder) {
  const present = [...new Set(values)];
  control.value = present.length > 1 ? "" : present[0];
  control.placeholder = present.length > 1 ? mixedPlaceholder : "";
  control.dataset.initial = control.value;
}

function fillMassCheck(input, values) {
  const all = values.every(Boolean);
  input.checked = all;
  input.indeterminate = !all && values.some(Boolean);
  input.dataset.initial = controlState(input);
}

function syncMassAnnounce() {
  massAnnounceFields.disabled = !(massAnnounceToggle.checked || massAnnounceToggle.indeterminate);
}

function syncMassResets() {
  massForm.querySelectorAll("[data-mass-field]").forEach((wrapper) => {
    wrapper.querySelector("[data-mass-reset]").hidden = massFieldControls(wrapper).every(
      (control) => controlState(control) === control.dataset.initial
    );
  });
}

function renderMassSkills() {
  const names = (name) => {
    const value = massControl(name).value;
    return value ? [value] : uniqueValues(name).filter(Boolean);
  };
  renderSkillsTable(
    massModal,
    [
      { role: "Profissional fixo", names: names("fixedName") },
      { role: "Profissional de plantão", names: names("name") },
    ],
    "Os plantões selecionados não têm profissionais para comparar."
  );
}

function selectMassSection(section) {
  massModal.querySelectorAll("[data-shift-section]").forEach((button) => {
    if (button.dataset.shiftSection === section) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  massModal.querySelectorAll("[data-shift-panel]").forEach((panel) => {
    panel.hidden = panel.dataset.shiftPanel !== section;
  });
  if (section === "habilidades") renderMassSkills();
}

massModal.querySelectorAll("[data-shift-section]").forEach((button) => {
  button.addEventListener("click", () => selectMassSection(button.dataset.shiftSection));
});
massAnnounceToggle.addEventListener("change", syncMassAnnounce);
massAnnounceList.addEventListener("change", (event) => onAnnounceListChange(massAnnounceList, event));
massAnnounceSearch.addEventListener("input", () =>
  filterAnnounceList(massAnnounceList, massAnnounceSearch, massForm.querySelector("#mass-announce-empty"))
);

function openMassEdit() {
  massItems = [...massSelection].map((key) => {
    const [sector, date, ref] = key.split("|");
    return { key, sector, date, ref, shift: shiftFor(sector, date, ref) };
  }).filter((item) => item.shift);
  if (!massItems.length) return;

  ["sector", "type", "fixedName", "situation", "name"].forEach(fillMassSelect);
  ["start", "end", "value"].forEach(fillMassInput);
  const dates = [...new Set(massItems.map((item) => item.date))];
  const dateInput = massForm.querySelector("#mass-date");
  dateInput.value = dates.length > 1 ? "" : new Date(`${dates[0]}T00:00`).toLocaleDateString("pt-BR");
  dateInput.placeholder = "Diferentes datas";
  massModal.querySelector("[data-mass-modal-count]").textContent =
    `${massItems.length} ${massItems.length === 1 ? "plantão selecionado" : "plantões selecionados"}`;

  const differentTexts = "Diferentes textos nos plantões selecionados. O que você escrever aqui substitui o de todos.";
  fillMassText(massForm.querySelector("#mass-other-info"), massItems.map((item) => formOf(item)["other-info"] ?? ""), differentTexts);
  fillMassText(massForm.querySelector("#mass-internal-note"), massItems.map((item) => formOf(item)["internal-note"] ?? ""), differentTexts);
  fillMassText(massForm.querySelector("#mass-productivity-exams"), massItems.map((item) => formOf(item)["productivity-exams"] ?? ""), "Diferentes");
  const checked = (name, value) => (item) => (formOf(item)[name] ?? []).some((saved) => value === undefined || saved === value);
  fillMassCheck(massForm.querySelector('[name="productivity-displacement"]'), massItems.map(checked("productivity-displacement")));
  fillMassCheck(massAnnounceToggle, massItems.map(checked("announce")));
  massGroupInputs().forEach((input) => fillMassCheck(input, massItems.map(checked("announce-groups", input.value))));
  syncAnnounceAll(massAnnounceList);
  syncMassAnnounce();
  massAnnounceSearch.value = "";
  filterAnnounceList(massAnnounceList, massAnnounceSearch, massForm.querySelector("#mass-announce-empty"));
  selectMassSection("informacoes");
  updateMassDuration();
  syncMassResets();
  syncSelects(massForm);
  massModal.showModal();
}

massEditOpen.addEventListener("click", () => {
  massModal.querySelector("[data-mass-notice]").hidden = false;
  openMassEdit();
});
massModal.querySelector("[data-mass-notice-close]").addEventListener("click", () => {
  massModal.querySelector("[data-mass-notice]").hidden = true;
  massModal.querySelector('[data-shift-section="informacoes"]')?.focus();
});
massModal.querySelector("[data-mass-modal-close]").addEventListener("click", () => massModal.close());

massForm.addEventListener("input", () => {
  updateMassDuration();
  syncMassResets();
});
massForm.addEventListener("change", syncMassResets);

massForm.addEventListener("click", (event) => {
  const reset = event.target instanceof Element ? event.target.closest("[data-mass-reset]") : null;
  if (!reset) return;
  const wrapper = reset.closest("[data-mass-field]");
  const controls = massFieldControls(wrapper);
  controls.forEach((control) => setControlState(control, control.dataset.initial));
  if (controls.some((control) => control instanceof HTMLSelectElement)) syncSelects(wrapper);
  syncAnnounceAll(massAnnounceList);
  syncMassAnnounce();
  updateMassDuration();
  syncMassResets();
  const [control] = controls;
  (control instanceof HTMLSelectElement ? control.closest("[data-select]")?.querySelector("[data-select-trigger]") : control)?.focus();
});

massForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const changes = {};
  for (const name of ["type", "fixedName", "situation", "name", "start", "end", "value"]) {
    const control = massControl(name);
    if (control.value === control.dataset.initial || control.value === "") continue;
    changes[name] = name === "value" ? Number(control.value.replace(",", ".")) : control.value;
  }
  /* Detalhes, Produtividade e Anunciar: entram no formulário salvo. */
  const formChanges = {};
  for (const [name, formName] of Object.entries(MASS_FORM_FIELDS)) {
    const [control] = massFieldControls(massForm.querySelector(`[data-mass-field="${name}"]`));
    if (controlState(control) === control.dataset.initial) continue;
    formChanges[formName] = control.type === "checkbox" ? (control.checked ? [control.value] : []) : control.value;
  }
  /* Grupos do anúncio: só os itens alterados; os "Diferentes" ficam como estão. */
  const groupChanges = massGroupInputs()
    .filter((input) => controlState(input) !== input.dataset.initial)
    .map((input) => [input.value, input.checked]);
  if (!Object.keys(changes).length && !Object.keys(formChanges).length && !groupChanges.length) {
    showToast("Nenhum campo foi alterado.");
    return;
  }
  const groupValues = massGroupInputs().map((input) => input.value);
  for (const item of massItems) {
    const key = shiftKey(item.sector, item.date, item.ref);
    const previous = shiftOverrides.get(key) || {};
    const next = { ...previous, ...changes };
    /* O "Alterar Plantão" individual restaura o formulário salvo (form): os
       campos alterados aqui também são atualizados nele. */
    if (previous.form || Object.keys(formChanges).length || groupChanges.length) {
      next.form = { ...previous.form, ...formChanges };
      for (const [name, value] of Object.entries(changes)) next.form[MASS_FIELDS[name].form] = String(value);
      if (groupChanges.length) {
        const groups = new Set(next.form["announce-groups"] ?? []);
        for (const [value, on] of groupChanges) on ? groups.add(value) : groups.delete(value);
        const ordered = groupValues.filter((value) => groups.has(value));
        next.form["announce-groups"] = ordered.length === groupValues.length ? ["todos", ...ordered] : ordered;
      }
    }
    shiftOverrides.set(key, next);
  }
  const count = massItems.length;
  massModal.close();
  setMassEdit(false);
  showToast(`${count} ${count === 1 ? "plantão atualizado" : "plantões atualizados"} com sucesso!`);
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
    openShiftEdit(card);
    return;
  }
  const add = event.target.closest("[data-shift-date]");
  if (add && !add.disabled && !massEdit) {
    prepareShiftForm("create");
    shiftDate.value = add.dataset.shiftDate;
    shiftSector.value = add.dataset.shiftSector;
    syncSelects(shiftForm);
    selectShiftSection("informacoes");
    shiftModal.showModal();
    return;
  }
  const button = event.target.closest("[data-weekly-placeholder]");
  if (button) showToast(`${button.dataset.weeklyPlaceholder} — em construção.`);
});

function selectShiftSection(section) {
  shiftModal.querySelectorAll("[data-shift-section]").forEach((button) => {
    if (button.dataset.shiftSection === section) {
      button.setAttribute("aria-current", "page");
    } else {
      button.removeAttribute("aria-current");
    }
  });
  shiftModal.querySelectorAll("[data-shift-panel]").forEach((panel) => {
    panel.hidden = panel.dataset.shiftPanel !== section;
  });
  shiftModal.querySelector("[data-shift-history]").setAttribute("aria-pressed", String(section === "historico"));
  if (section === "habilidades") renderShiftSkills();
  if (section === "pagamentos") syncPaymentValues();
}

shiftModal.querySelectorAll("[data-shift-section]").forEach((button) => {
  button.addEventListener("click", () => selectShiftSection(button.dataset.shiftSection));
});
shiftModal.querySelector("[data-shift-close]").addEventListener("click", () => shiftModal.close());
shiftModal.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || event.defaultPrevented) return;
  event.preventDefault();
  shiftModal.close();
});
shiftRepeat.addEventListener("change", () => {
  shiftRepeatFields.disabled = !shiftRepeat.checked;
});

function updateShiftDuration() {
  const start = document.querySelector("#shift-start-time").value;
  const end = document.querySelector("#shift-end-time").value;
  const duration = document.querySelector("#shift-duration");
  const isTime = (value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  if (!isTime(start) || !isTime(end)) {
    duration.value = "";
    return;
  }
  const [startHour, startMinute] = start.split(":").map(Number);
  const [endHour, endMinute] = end.split(":").map(Number);
  const minutes = (endHour * 60 + endMinute - startHour * 60 - startMinute + 1440) % 1440;
  duration.value = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

shiftForm.addEventListener("input", (event) => {
  if (event.target.id === "shift-start-time" || event.target.id === "shift-end-time") updateShiftDuration();
});
shiftModal.querySelector("[data-shift-reset]").addEventListener("click", () => {
  shiftForm.reset();
  syncSelects(shiftForm);
  shiftRepeatFields.disabled = true;
  updateShiftDuration();
  hideShiftNotice();
  resetShiftTabs();
});

/* Aviso dentro do modal: some sozinho após 6s (pausa com o mouse em cima ou
   com o foco no botão de fechar) e pode ser fechado pelo X. */
const shiftNoticeText = shiftNotice.querySelector("[data-shift-notice-text]");
const SHIFT_NOTICE_TIMEOUT = 6000;
let shiftNoticeTimer;

function hideShiftNotice() {
  clearTimeout(shiftNoticeTimer);
  shiftNotice.hidden = true;
}

function startShiftNoticeTimer() {
  clearTimeout(shiftNoticeTimer);
  if (!shiftNotice.hidden) shiftNoticeTimer = setTimeout(hideShiftNotice, SHIFT_NOTICE_TIMEOUT);
}

function showShiftNotice(message, tone) {
  shiftNotice.classList.toggle("pp-shift-notice--success", tone === "success");
  shiftNotice.hidden = false;
  shiftNoticeText.textContent = "";
  requestAnimationFrame(() => {
    shiftNoticeText.textContent = message;
  });
  startShiftNoticeTimer();
}

shiftNotice.addEventListener("pointerenter", () => clearTimeout(shiftNoticeTimer));
shiftNotice.addEventListener("pointerleave", startShiftNoticeTimer);
shiftNotice.addEventListener("focusin", () => clearTimeout(shiftNoticeTimer));
shiftNotice.addEventListener("focusout", startShiftNoticeTimer);
shiftNotice.querySelector("[data-shift-notice-close]").addEventListener("click", () => {
  hideShiftNotice();
  shiftForm.querySelector('[type="submit"]').focus();
});

/* "Atualizar plantão": guarda os dados do modal para o card editado, atualiza
   a escala, fecha o modal e mostra o toast verde do pp-app-header. */
let editingShift;
let shiftFocusAfterClose;

function collectShiftData() {
  const field = (selector) => shiftForm.querySelector(selector).value.trim();
  const checkin = field("#shift-checkin-time");
  const checkout = field("#shift-checkout-time");
  const base = shiftFor(editingShift.sector, editingShift.key, editingShift.ref);
  return {
    name: field("#shift-professional"),
    fixedName: field("#shift-fixed-professional"),
    type: field("#shift-type"),
    situation: field("#shift-situation"),
    start: field("#shift-start-time"),
    end: field("#shift-end-time"),
    value: Number(shiftValue.value) || 0,
    checkin: checkin || undefined,
    checkout: checkout || undefined,
    status: checkin && checkout ? "done" : checkin ? "alert" : base.status,
    paid: shiftForm.querySelector('input[name="paid"]:checked')?.value === "sim",
    payments: Array.from(paymentsBody.querySelectorAll('tr[data-payment-state="saved"]')).map((row) =>
      JSON.parse(row.dataset.snapshot || "{}")
    ),
    form: serializeShiftForm(),
  };
}

/* Todos os campos com name do modal (inputs, selects, textareas, checkboxes
   e radios de todas as abas). Ficam de fora as linhas de pagamento (salvas à
   parte, com seu próprio estado) e campos calculados/só leitura. */
function shiftFormControls() {
  return Array.from(shiftForm.elements).filter(
    (element) =>
      element.name &&
      !element.name.startsWith("payment-") &&
      !element.readOnly &&
      (element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement)
  );
}

function serializeShiftForm() {
  const state = {};
  shiftFormControls().forEach((element) => {
    if (element.type === "checkbox" || element.type === "radio") {
      state[element.name] ??= [];
      if (element.checked) state[element.name].push(element.value);
    } else {
      state[element.name] = element.value;
    }
  });
  return state;
}

function applyShiftForm(state) {
  if (!state) return;
  shiftFormControls().forEach((element) => {
    if (!(element.name in state)) return;
    const saved = state[element.name];
    if (element.type === "checkbox" || element.type === "radio") {
      element.checked = saved.includes(element.value);
    } else if (element instanceof HTMLSelectElement) {
      setSelectValue(element, saved);
    } else {
      element.value = saved;
    }
  });
  /* Estados que dependem dos campos: repetição, duração, anúncio e "Todos". */
  shiftRepeatFields.disabled = !shiftRepeat.checked;
  updateShiftDuration();
  syncAnnounce();
  syncAnnounceAll(announceList);
}

const paidConfirmModal = document.querySelector("#paid-confirm-modal");
let paidConfirmed = false;

paidConfirmModal.querySelector("[data-paid-confirm-accept]").addEventListener("click", () => {
  paidConfirmed = true;
  paidConfirmModal.close();
  shiftForm.requestSubmit();
});
paidConfirmModal.querySelectorAll("[data-paid-confirm-cancel]").forEach((button) =>
  button.addEventListener("click", () => paidConfirmModal.close())
);

shiftForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (shiftModal.dataset.mode !== "edit" || !editingShift) {
    showShiftNotice("A criação de plantões ainda não está disponível. Nenhum dado foi salvo.");
    return;
  }
  const { sector, key, ref } = editingShift;
  /* Marcar como pago (Sim) num plantão que ainda não estava pago pede
     confirmação antes de salvar (#paid-confirm-modal). */
  const markingPaid =
    shiftForm.querySelector('input[name="paid"]:checked')?.value === "sim" && !shiftFor(sector, key, ref)?.paid;
  if (markingPaid && !paidConfirmed) {
    paidConfirmModal.showModal();
    paidConfirmModal.querySelector("[data-paid-confirm-accept]").focus();
    return;
  }
  paidConfirmed = false;
  shiftOverrides.set(shiftKey(sector, key, ref), collectShiftData());
  renderWeeklySchedule();
  shiftFocusAfterClose = { sector, key, ref };
  shiftModal.close();
  showToast("Plantão atualizado com sucesso!");
});

shiftModal.addEventListener("close", () => {
  editingShift = undefined;
  /* O card antigo foi recriado: devolve o foco ao card atualizado. */
  if (shiftFocusAfterClose) {
    const { sector, key, ref } = shiftFocusAfterClose;
    shiftFocusAfterClose = undefined;
    /* Depois da restauração de foco do próprio <dialog>. */
    setTimeout(() => {
      weeklySectors
        .querySelector(`[data-shift-edit="${ref}"][data-shift-edit-date="${key}"][data-shift-edit-sector="${CSS.escape(sector)}"]`)
        ?.focus();
    });
  }
});

/* --------------------------------------- modo "Alterar Plantão" (edição) */
const shiftTimeFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "medium" });

function setShiftMode(mode) {
  const edit = mode === "edit";
  shiftModal.dataset.mode = mode;
  shiftModal.querySelector("[data-shift-title]").textContent = edit ? "Alterar Plantão" : "Criar Plantão";
  shiftModal.querySelector("[data-shift-submit]").textContent = edit ? "Atualizar plantão" : "Salvar e criar plantão";
  shiftModal.querySelectorAll("[data-edit-only]").forEach((element) => (element.hidden = !edit));
  shiftModal.querySelectorAll("[data-create-only]").forEach((element) => (element.hidden = edit));
}

function prepareShiftForm(mode) {
  setShiftMode(mode);
  shiftForm.reset();
  shiftRepeatFields.disabled = true;
  hideShiftNotice();
  document.querySelector("#shift-professional-comment").textContent = "";
  document.querySelector("#shift-history-list").replaceChildren();
  setTimesCopied(false);
  resetShiftTabs();
}

function setSelectValue(select, value) {
  if (!Array.from(select.options).some((option) => option.value === value)) select.add(new Option(value));
  select.value = value;
}

function addDays(key, days) {
  const [year, month, day] = key.split("-").map(Number);
  return dateKey(new Date(year, month - 1, day + days));
}

function renderShiftHistory(shift, key, sector) {
  const [year, month, day] = key.split("-").map(Number);
  const created = new Date(year, month - 1, day - 30, 12, 5, 50);
  const confirmation = new Date(year, month - 1, day - 10, 15, 34, 42);
  const entries = [
    { when: confirmation, changes: [["Solicitação de confirmação", "Aguardando"]] },
    {
      when: created,
      changes: [
        ["Data", new Date(year, month - 1, day).toLocaleDateString("pt-BR")],
        ["Início", "19:00"],
        ["Duração", "12:00"],
        ["Anunciado", "Não"],
        ["Precisa de cobertura", "Não"],
        ["Profissional fixo", shift.name],
        ["Profissional de plantão", shift.name],
        ["Situação", "Designado"],
        ["Tipo", shift.type || "Plantão"],
        ["Valor", currency.format(shift.value ?? 1250)],
        ["Setor", sector],
        ["Solicitação de confirmação", "Não solicitado"],
        ["Status de pagamento", "Não pago"],
      ],
    },
  ];
  document.querySelector("#shift-history-list").replaceChildren(
    ...entries.map((entry) => {
      const item = document.createElement("li");
      const title = document.createElement("p");
      title.className = "pp-shift-history__title";
      title.innerHTML = `<strong>Pega Plantão</strong> - ${shiftTimeFormat.format(entry.when).replace(",", " às")}`;
      const list = document.createElement("dl");
      entry.changes.forEach(([label, value]) => {
        const row = document.createElement("div");
        const term = document.createElement("dt");
        term.textContent = `${label}:`;
        const detail = document.createElement("dd");
        detail.textContent = value;
        row.append(term, detail);
        list.append(row);
      });
      item.append(title, list);
      return item;
    })
  );
}

function openShiftEdit(card) {
  const shift = shiftForCard(card);
  if (!shift) return;
  const key = card.dataset.shiftEditDate;
  const sector = card.dataset.shiftEditSector;
  prepareShiftForm("edit");
  editingShift = { sector, key, ref: card.dataset.shiftEdit };

  setSelectValue(shiftSector, sector);
  setSelectValue(document.querySelector("#shift-type"), shift.type || "Plantão");
  shiftDate.value = key;
  document.querySelector("#shift-start-time").value = shift.start;
  document.querySelector("#shift-end-time").value = shift.end;
  updateShiftDuration();
  shiftValue.value = String(shift.value ?? 1250);
  setSelectValue(document.querySelector("#shift-fixed-professional"), shift.fixedName || shift.name);
  setSelectValue(document.querySelector("#shift-professional"), shift.name);
  setSelectValue(document.querySelector("#shift-situation"), shift.situation);
  const paid = shiftForm.querySelector(`input[name="paid"][value="${shift.paid ? "sim" : "nao"}"]`);
  if (paid) paid.checked = true;

  document.querySelector("#shift-checkin-date").value = shift.checkin ? key : "";
  document.querySelector("#shift-checkin-time").value = shift.checkin || "";
  document.querySelector("#shift-checkout-date").value = shift.checkout ? addDays(key, 1) : "";
  document.querySelector("#shift-checkout-time").value = shift.checkout || "";
  document.querySelector("#shift-professional-comment").textContent =
    shift.comment || "O profissional não deixou um comentário.";
  renderShiftHistory(shift, key, sector);
  (shift.payments || []).forEach(restorePayment);
  applyShiftForm(shift.form);

  syncSelects(shiftForm);
  syncPaymentValues();
  selectShiftSection("informacoes");
  shiftModal.showModal();
}

shiftModal.querySelector("[data-shift-history]").addEventListener("click", (event) => {
  const showing = event.currentTarget.getAttribute("aria-pressed") === "true";
  selectShiftSection(showing ? "informacoes" : "historico");
});
/* "Copiar dados do plantão": depois de copiar, o botão (outline) fica verde com
   "Dados do plantão copiados"; volta ao normal ao mexer nos registros. */
const copyTimesButton = shiftModal.querySelector("[data-shift-copy-times]");
const copyTimesFields = ["#shift-checkin-date", "#shift-checkin-time", "#shift-checkout-date", "#shift-checkout-time"];

function setTimesCopied(copied) {
  copyTimesButton.classList.toggle("pp-btn--green", copied);
  copyTimesButton.querySelector("[data-copy-label]").textContent = copied
    ? "Dados do plantão copiados"
    : "Copiar dados do plantão";
  const icon = copyTimesButton.querySelector("[data-copy-icon]");
  icon.setAttribute("type", copied ? "tools" : "tools");
  icon.setAttribute("name", copied ? "save" : "copy");
  icon.setAttribute("monochrome", copied ? "true" : "false");
}

copyTimesFields.forEach((selector) => {
  document.querySelector(selector).addEventListener("input", () => setTimesCopied(false));
});

copyTimesButton.addEventListener("click", () => {
  setTimesCopied(true);
  const start = document.querySelector("#shift-start-time").value;
  const end = document.querySelector("#shift-end-time").value;
  document.querySelector("#shift-checkin-date").value = shiftDate.value;
  document.querySelector("#shift-checkin-time").value = start;
  document.querySelector("#shift-checkout-date").value =
    shiftDate.value && end && start && end <= start ? addDays(shiftDate.value, 1) : shiftDate.value;
  document.querySelector("#shift-checkout-time").value = end;
});
shiftModal.querySelector("[data-shift-delete]").addEventListener("click", () => {
  showShiftNotice("A exclusão de plantões ainda não está disponível. Nenhum dado foi alterado.");
});
shiftModal.querySelector("[data-shift-cancel-schedule]").addEventListener("click", () => {
  showShiftNotice("O cancelamento de agenda ainda não está disponível. Nenhum dado foi alterado.");
});

/* Setores e profissionais das listas vêm dos dados de exemplo da escala. */
function fillSelect(select, values, keepFirst) {
  const first = keepFirst ? select.options[0] : null;
  select.replaceChildren(...(first ? [first] : []), ...values.map((value) => new Option(value)));
}
const exampleProfessionals = [...new Set(Object.values(exampleShifts).flat().map((shift) => shift.name))].sort((a, b) =>
  a.localeCompare(b, "pt-BR")
);
fillSelect(shiftSector, sectors, false);
fillSelect(document.querySelector("#shift-fixed-professional"), exampleProfessionals, true);
fillSelect(document.querySelector("#shift-professional"), exampleProfessionals, true);

/* ------------------------------------------- abas extras do Criar Plantão */
const shiftValue = shiftForm.querySelector('input[name="value"]');
const paymentValue = document.querySelector("#shift-payment-value");
const paymentsBody = document.querySelector("#shift-payments-body");
const announceToggle = document.querySelector("#shift-announce");
const announceFields = document.querySelector("#shift-announce-fields");
const announceSearch = document.querySelector("#shift-announce-search");
const announceList = document.querySelector("#shift-announce-list");
const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const decimal = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/* Habilidades de exemplo, só para ilustrar a comparação. */
const exampleSkills = {
  "Alfonso Calzoni": ["Suporte avançado de vida (ACLS)", "Intubação orotraqueal", "Plantão em UTI"],
  "Gretchen George": ["Suporte avançado de vida (ACLS)", "Atendimento pediátrico", "Ultrassonografia"],
  "Alena Septimus": ["Atendimento pediátrico", "Plantão em UTI", "Ultrassonografia"],
};

/* Tabela "Compare as habilidades": uma coluna por profissional (role + nome).
   O modal individual tem um fixo e um de plantão; o de edição em massa pode
   ter vários quando os plantões selecionados têm profissionais diferentes. */
function renderSkillsTable(container, columns, emptyText) {
  const cols = columns.flatMap(({ role, names }) => (names.length ? names.map((name) => ({ role, name })) : [{ role, name: "" }]));
  const head = container.querySelector("[data-skills-head]");
  const habilidade = document.createElement("th");
  habilidade.scope = "col";
  habilidade.textContent = "Habilidade";
  head.replaceChildren(
    habilidade,
    ...cols.map(({ role, name }) => {
      const th = document.createElement("th");
      th.scope = "col";
      const span = document.createElement("span");
      span.textContent = name || "Nenhum selecionado";
      th.append(role, span);
      return th;
    })
  );
  const skillsOf = (name) => exampleSkills[name] ?? [];
  const skills = [...new Set(cols.flatMap(({ name }) => skillsOf(name)))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const mark = (has) =>
    has
      ? '<pp-icon type="ui" name="check" stroke-width="3" class="text-green-500" aria-hidden="true"></pp-icon><span class="sr-only">Possui</span>'
      : '<span aria-hidden="true">—</span><span class="sr-only">Não possui</span>';
  container.querySelector("[data-skills-body]").innerHTML = skills
    .map((skill) => `<tr><td>${skill}</td>${cols.map(({ name }) => `<td>${mark(skillsOf(name).includes(skill))}</td>`).join("")}</tr>`)
    .join("");
  const empty = container.querySelector("[data-skills-empty]");
  empty.hidden = skills.length > 0;
  empty.textContent = cols.some(({ name }) => name) ? "Os profissionais selecionados não têm habilidades cadastradas." : emptyText;
}

/* --------------------------- botão Habilidades ao lado dos profissionais */
/* Ao lado de "Profissional fixo" e "Profissional de plantão" (Alterar Plantão
   e edição em massa): o "i" é só um tooltip (pp-tooltip, no HTML) e o botão
   de Habilidades leva à aba Habilidades do modal. */
document.querySelectorAll("[data-professional-for]").forEach((actions) => {
  const select = document.getElementById(actions.dataset.professionalFor);
  actions.querySelector("[data-professional-skills-tab]").addEventListener("click", () => {
    const inMass = massForm.contains(select);
    if (inMass) selectMassSection("habilidades");
    else selectShiftSection("habilidades");
    (inMass ? massModal : shiftModal).querySelector('[data-shift-section="habilidades"]')?.focus();
  });
});

function renderShiftSkills() {
  const fixed = document.querySelector("#shift-fixed-professional").value;
  const onDuty = document.querySelector("#shift-professional").value;
  renderSkillsTable(
    shiftModal,
    [
      { role: "Profissional fixo", names: [fixed].filter(Boolean) },
      { role: "Profissional de plantão", names: [onDuty].filter(Boolean) },
    ],
    "Selecione o profissional fixo ou o profissional de plantão na aba Informações para comparar as habilidades."
  );
}

/* "Todos os profissionais" acompanha os itens: marcado com todos, pela metade
   com alguns (ou com itens "Diferentes" na edição em massa). */
function syncAnnounceAll(list) {
  const items = [...list.querySelectorAll("input:not([data-announce-all])")];
  const all = list.querySelector("[data-announce-all]");
  const checked = items.filter((item) => item.checked && !item.indeterminate).length;
  all.checked = checked === items.length;
  all.indeterminate = !all.checked && (checked > 0 || items.some((item) => item.indeterminate));
}

function onAnnounceListChange(list, event) {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  const all = list.querySelector("[data-announce-all]");
  if (input === all) {
    list.querySelectorAll("input:not([data-announce-all])").forEach((item) => {
      item.checked = all.checked;
      item.indeterminate = false;
    });
  }
  syncAnnounceAll(list);
}

function filterAnnounceList(list, search, empty) {
  const term = search.value.trim().toLocaleLowerCase("pt-BR");
  let visible = 0;
  list.querySelectorAll("li").forEach((item) => {
    const match = !term || item.textContent.toLocaleLowerCase("pt-BR").includes(term);
    item.hidden = !match;
    if (match) visible += 1;
  });
  empty.hidden = visible > 0;
}

function syncAnnounce() {
  announceFields.disabled = !announceToggle.checked;
}

function filterAnnounce() {
  filterAnnounceList(announceList, announceSearch, document.querySelector("#shift-announce-empty"));
}

announceToggle.addEventListener("change", syncAnnounce);
announceSearch.addEventListener("input", filterAnnounce);
announceList.addEventListener("change", (event) => onAnnounceListChange(announceList, event));

/* Só pagamentos salvos entram no total "Pago". */
function parsePaymentValue(value) {
  return Number(String(value).trim().replace(",", ".")) || 0;
}

function paymentsTotal() {
  return Array.from(paymentsBody.querySelectorAll('tr[data-payment-state="saved"]')).reduce(
    (sum, row) => sum + parsePaymentValue(row.dataset.savedValue),
    0
  );
}

function syncPaymentValues() {
  const value = Number(shiftValue.value) || 0;
  if (document.activeElement !== paymentValue) paymentValue.value = shiftValue.value;
  document.querySelector("#shift-configured-value").value = decimal.format(Number(shiftValue.defaultValue) || 0);
  document.querySelector("#shift-gross-value").value = decimal.format(value * 1.2);
  document.querySelector("#shift-paid-total").textContent = currency.format(paymentsTotal());
  document.querySelector("#shift-payments-empty").hidden = paymentsBody.children.length > 0;
}

paymentValue.addEventListener("input", () => {
  shiftValue.value = paymentValue.value;
  syncPaymentValues();
});
shiftValue.addEventListener("input", syncPaymentValues);

let paymentId = 0;
function addPayment() {
  paymentId += 1;
  const today = new Date();
  const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const row = document.createElement("tr");
  row.innerHTML = `
    <td><input type="date" name="payment-date" class="pp-input w-52" value="${iso}" aria-label="Data do pagamento ${paymentId}" /></td>
    <td><input type="text" name="payment-value" class="pp-input w-52" placeholder="${shiftValue.value}" aria-label="Valor pago ${paymentId}" /></td>
    <td><input type="text" name="payment-note" class="pp-input w-full" placeholder="Observação" aria-label="Observação do pagamento ${paymentId}" /></td>
    <td><div class="pp-shift-row-actions"></div></td>`;
  row.dataset.paymentId = paymentId;
  paymentsBody.append(row);
  setPaymentState(row, "new");
  syncPaymentValues();
  row.querySelector('input[name="payment-value"]').focus();
}

/* Estados da linha de pagamento:
   new/editing → campos editáveis, botões Cancelar + Salvar;
   saved       → campos só leitura, botões Remover + Editar. */
const paymentFields = ["payment-date", "payment-value", "payment-note"];

function paymentActionsHtml(state, id) {
  if (state === "saved") {
    return `
      <button type="button" class="pp-btn pp-btn--red pp-btn--outline pp-btn--icon" title="Remover pagamento" aria-label="Remover pagamento ${id}" data-remove-payment>
        <pp-icon type="tools" name="delete" class="size-5"></pp-icon>
      </button>
      <button type="button" class="pp-btn pp-btn--outline pp-btn--icon" title="Editar pagamento" aria-label="Editar pagamento ${id}" data-edit-payment>
        <pp-icon type="tools" name="edit" class="size-5"></pp-icon>
      </button>`;
  }
  return `
    <button type="button" class="pp-btn pp-btn--gray pp-btn--outline pp-btn--icon" title="Cancelar" aria-label="Cancelar ${state === "new" ? "novo pagamento" : "edição do pagamento"} ${id}" data-cancel-payment>
      <pp-icon type="tools" name="cancel" class="size-5"></pp-icon>
    </button>
    <button type="button" class="pp-btn pp-btn--primary" title="Salvar" aria-label="Salvar pagamento ${id}" data-save-payment>
      <pp-icon type="tools" name="save" monochrome="true" class="size-5"></pp-icon> Salvar
    </button>`;
}

function setPaymentState(row, state) {
  row.dataset.paymentState = state;
  const readonly = state === "saved";
  paymentFields.forEach((name) => {
    const input = row.querySelector(`[name="${name}"]`);
    input.readOnly = readonly;
    input.tabIndex = readonly ? -1 : 0;
  });
  row.querySelector(".pp-shift-row-actions").innerHTML = paymentActionsHtml(state, row.dataset.paymentId);
}

function paymentSnapshot(row) {
  return Object.fromEntries(paymentFields.map((name) => [name, row.querySelector(`[name="${name}"]`).value]));
}

/* Recria uma linha já salva (ao reabrir um plantão atualizado). */
function restorePayment(payment) {
  paymentId += 1;
  const row = document.createElement("tr");
  row.innerHTML = `
    <td><input type="date" name="payment-date" class="pp-input w-52" aria-label="Data do pagamento ${paymentId}" /></td>
    <td><input type="text" name="payment-value" class="pp-input w-52" aria-label="Valor pago ${paymentId}" /></td>
    <td><input type="text" name="payment-note" class="pp-input w-full" placeholder="Observação" aria-label="Observação do pagamento ${paymentId}" /></td>
    <td><div class="pp-shift-row-actions"></div></td>`;
  row.dataset.paymentId = paymentId;
  paymentFields.forEach((name) => {
    row.querySelector(`[name="${name}"]`).value = payment[name] ?? "";
  });
  row.dataset.savedValue = payment["payment-value"] ?? "";
  row.dataset.snapshot = JSON.stringify(payment);
  paymentsBody.append(row);
  setPaymentState(row, "saved");
}

function savePayment(row) {
  const date = row.querySelector('[name="payment-date"]');
  const value = row.querySelector('[name="payment-value"]');
  date.required = true;
  if (!date.reportValidity()) return;
  if (!value.value.trim()) value.value = value.placeholder;
  const wasNew = row.dataset.paymentState === "new";
  row.dataset.savedValue = value.value;
  row.dataset.snapshot = JSON.stringify(paymentSnapshot(row));
  setPaymentState(row, "saved");
  syncPaymentValues();
  showShiftNotice(wasNew ? "Pagamento salvo." : "Pagamento atualizado.", "success");
  row.querySelector("[data-edit-payment]").focus();
}

function editPayment(row) {
  setPaymentState(row, "editing");
  row.querySelector('[name="payment-value"]').focus();
}

function cancelPayment(row) {
  if (row.dataset.paymentState === "new") {
    row.remove();
    syncPaymentValues();
    shiftModal.querySelector("[data-shift-add-payment]").focus();
    return;
  }
  const snapshot = JSON.parse(row.dataset.snapshot || "{}");
  paymentFields.forEach((name) => {
    row.querySelector(`[name="${name}"]`).value = snapshot[name] ?? "";
  });
  setPaymentState(row, "saved");
  row.querySelector("[data-edit-payment]").focus();
}

shiftModal.querySelector("[data-shift-add-payment]").addEventListener("click", addPayment);
paymentsBody.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const row = event.target.closest("tr");
  if (!row) return;
  if (event.target.closest("[data-save-payment]")) savePayment(row);
  else if (event.target.closest("[data-edit-payment]")) editPayment(row);
  else if (event.target.closest("[data-cancel-payment]")) cancelPayment(row);
  else if (event.target.closest("[data-remove-payment]")) {
    row.remove();
    syncPaymentValues();
    shiftModal.querySelector("[data-shift-add-payment]").focus();
  }
});
/* Enter num campo salva a linha; Esc cancela a edição (sem fechar o modal). */
paymentsBody.addEventListener("keydown", (event) => {
  if (!(event.target instanceof HTMLInputElement)) return;
  const row = event.target.closest("tr");
  if (!row || row.dataset.paymentState === "saved") return;
  if (event.key === "Enter") {
    event.preventDefault();
    savePayment(row);
  } else if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    cancelPayment(row);
  }
});
paymentsBody.addEventListener("input", syncPaymentValues);
shiftModal.querySelector("[data-shift-placeholder]").addEventListener("click", (event) => {
  showToast(`${event.currentTarget.dataset.shiftPlaceholder} — em construção.`);
});

function resetShiftTabs() {
  paymentsBody.replaceChildren();
  announceList.querySelector("[data-announce-all]").indeterminate = false;
  announceSearch.value = "";
  filterAnnounce();
  syncAnnounce();
  renderShiftSkills();
  syncPaymentValues();
}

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
weeklyPlace?.addEventListener("change", () => {
  weeklyPlaceTitle.textContent = weeklyPlace.value;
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
