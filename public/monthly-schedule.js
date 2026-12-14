/* Escala mensal (Figma "Gestor e Coordenador" › Escala / Mensal, nó 151:139971).

   Grade de 7 colunas (Seg → Dom) com as semanas do mês; os dias do mês
   anterior/seguinte aparecem esmaecidos para completar as semanas. Cada dia
   tem o "+" (criar plantão) e os cartões de plantão, que reaproveitam o
   cartão da escala semanal (.pp-weekly-shift / .pp-weekly-time).

   Filtros: "Por setor" lista os setores e mostra a escala do setor escolhido;
   "Por profissional" lista os profissionais e mostra os plantões dele em
   todos os setores (o cartão mostra o setor no lugar do nome).

   Dados de exemplo gerados de forma determinística (mesmo setor + data =
   mesmos plantões), para a tela não mudar a cada recarga. */

const monthlyGrid = document.querySelector("#monthly-grid");
const monthlyTitle = document.querySelector("#monthly-title");
const monthlyEmpty = document.querySelector("#monthly-empty");
const monthlyMode = document.querySelector("#monthly-mode");
const monthlyFilter = document.querySelector("#monthly-filter");
const monthlyFilterLabel = document.querySelector("[data-monthly-filter-label]");

/* Setores e profissionais: os mesmos da semanal e da busca (shift-data.js). */
const monthlySectors = ShiftData.sectors;
const monthlyProfessionals = ShiftData.professionalNames;

/* Mesmas cores do select "Tipo" do modal de plantão (escala semanal). */
const monthlyShiftTypes = [
  { name: "CH Clínico", color: "var(--pp-palette-primary-500)" },
  { name: "Plantão", color: "var(--pp-palette-tertiary-500)" },
  { name: "Noturno", color: "var(--pp-palette-secondary-500)" },
  { name: "Fim de semana", color: "var(--pp-palette-green-500)" },
];


const monthlyToday = new Date();
let monthlyCursor = new Date(monthlyToday.getFullYear(), monthlyToday.getMonth(), 1);

function monthlyDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

const monthlyShiftKey = (sector, key, ref) => `${sector}|${key}|${ref}`;

/* Edição em massa (como na semanal): o lápis liga o modo; cada plantão do
   mês vira um checkbox e cada dia ganha um "marcar todos". A seleção vale
   para o mês e o filtro visíveis: trocar de mês descarta o que saiu da tela. */
let monthlyMassEdit = false;
const monthlyMassSelection = new Set();

/* Plantões de um setor num dia: shift-data.js (os mesmos da semanal e da
   busca, com as alterações salvas em qualquer uma delas). */
function monthlyShiftsFor(sector, date) {
  return ShiftData.shiftsFor(sector, monthlyDateKey(date));
}

function monthlyShiftAt(sector, key, ref) {
  return ShiftData.shiftAt(sector, key, ref);
}

/* Salva (e move, se o setor ou a data mudaram); devolve o novo lugar. */
const saveMonthlyShift = (place, data) => ShiftData.save(place, data);

function monthlyCapitalize(text) {
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

/* "Dezembro 2026" */
function monthlyMonthLabel(date) {
  return monthlyCapitalize(new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(date).replace(" de ", " "));
}

function fillMonthlyFilter() {
  const bySector = monthlyMode.value === "sector";
  const values = bySector ? monthlySectors : monthlyProfessionals;
  monthlyFilterLabel.textContent = bySector ? "Setor" : "Profissional";
  monthlyFilter.replaceChildren(...values.map((value) => new Option(value, value)));
  syncSelects(monthlyFilter.closest(".pp-field"));
}

function monthlyShiftsForDay(date) {
  if (monthlyMode.value === "sector") return monthlyShiftsFor(monthlyFilter.value, date);
  const professional = monthlyFilter.value;
  return monthlySectors.flatMap((sector) => monthlyShiftsFor(sector, date)).filter((shift) => shift.name === professional);
}

function renderMonthlySchedule() {
  const year = monthlyCursor.getFullYear();
  const month = monthlyCursor.getMonth();
  monthlyTitle.textContent = monthlyMonthLabel(monthlyCursor);

  const first = new Date(year, month, 1);
  const start = new Date(year, month, 1 - ((first.getDay() + 6) % 7));
  const last = new Date(year, month + 1, 0);
  const end = new Date(year, month + 1, (7 - last.getDay()) % 7);
  const todayKey = monthlyDateKey(monthlyToday);
  const byProfessional = monthlyMode.value === "professional";
  const fullDate = new Intl.DateTimeFormat("pt-BR", { dateStyle: "full" });
  let total = 0;

  const cells = [];
  for (const date = new Date(start); date <= end; date.setDate(date.getDate() + 1)) {
    const key = monthlyDateKey(date);
    const outside = date.getMonth() !== month;
    const cell = document.createElement("div");
    cell.className = "pp-monthly-cell";
    cell.setAttribute("role", "listitem");
    cell.setAttribute("aria-label", fullDate.format(date));
    cell.classList.toggle("pp-monthly-cell--outside", outside);
    if (key === todayKey) {
      cell.classList.add("pp-monthly-cell--today");
      cell.setAttribute("aria-current", "date");
    }

    const head = document.createElement("div");
    head.className = "pp-monthly-day";
    /* Edição em massa: checkbox que marca todos os plantões do dia (só
       nos dias do mês; os de fora ficam só para referência). */
    if (monthlyMassEdit && !outside) {
      head.insertAdjacentHTML("beforeend", `
        <label class="pp-check pp-monthly-day-check" title="Selecionar todos os plantões do dia">
          <input type="checkbox" class="sr-only" data-mass-day="${key}" />
          <pp-icon type="ui" name="check" stroke-width="3"></pp-icon>
        </label>
      `);
      head.querySelector("[data-mass-day]").setAttribute("aria-label", `Selecionar todos os plantões de ${date.toLocaleDateString("pt-BR")}`);
    }
    const number = document.createElement("span");
    number.className = "pp-monthly-day-number";
    number.textContent = String(date.getDate()).padStart(2, "0");
    const add = document.createElement("button");
    add.type = "button";
    add.className = "pp-monthly-add";
    add.dataset.monthlyAdd = key;
    add.setAttribute("aria-label", `Adicionar plantão em ${date.toLocaleDateString("pt-BR")}`);
    add.title = "Adicionar plantão";
    /* Na edição em massa não se cria plantão. */
    add.disabled = monthlyMassEdit;
    if (monthlyMassEdit) add.title = "Saia da edição em massa para criar plantões";
    add.innerHTML = '<pp-icon type="services" name="add" class="size-5"></pp-icon>';
    head.append(number, add);
    cell.append(head);

    monthlyShiftsForDay(date).forEach((shift) => {
      if (!outside) total += 1;
      const label = byProfessional ? shift.sector : shift.name;
      const card = document.createElement("button");
      card.type = "button";
      card.className = "pp-weekly-shift pp-monthly-shift";
      card.dataset.monthlyShift = key;
      card.dataset.monthlySector = shift.sector;
      card.dataset.monthlyRef = shift.ref;
      const description = `${shift.name}, ${shift.sector}, ${date.toLocaleDateString("pt-BR")}, ${shift.start} às ${shift.end}`;
      const massKey = monthlyShiftKey(shift.sector, key, shift.ref);
      if (monthlyMassEdit && !outside) {
        /* O card vira um checkbox (o visual ao lado do nome é decorativo). */
        card.dataset.massKey = massKey;
        card.setAttribute("role", "checkbox");
        card.setAttribute("aria-checked", String(monthlyMassSelection.has(massKey)));
        card.setAttribute("aria-label", `Selecionar plantão de ${description}`);
        card.insertAdjacentHTML("beforeend",
          '<span class="pp-check pp-weekly-shift-check" aria-hidden="true"><pp-icon type="ui" name="check" stroke-width="3"></pp-icon></span>');
      } else if (monthlyMassEdit) {
        card.disabled = true;
        card.setAttribute("aria-label", `Plantão de ${description} (fora do mês)`);
      } else {
        card.setAttribute("aria-label", `Alterar plantão de ${description}`);
      }
      const person = document.createElement("span");
      person.textContent = label;
      person.title = label;
      if (!label) {
        person.innerHTML = '<span class="pp-weekly-furo">Furo</span>';
        person.title = "Furo: plantão sem profissional";
      }
      const time = document.createElement("span");
      time.className = "pp-weekly-time";
      time.innerHTML = `${shift.start}<br>${shift.end}`;
      card.append(person, time);
      decorateShiftCard(card, shift);
      cell.append(card);
    });
    cells.push(cell);
  }

  monthlyGrid.replaceChildren(...cells);
  syncMonthlyMassEdit();
  monthlyEmpty.hidden = total > 0;
}

function renderMonthlyTypeIndex() {
  const list = document.querySelector("[data-monthly-type-index]");
  list?.replaceChildren(...monthlyShiftTypes.map((type) => {
    const item = document.createElement("li");
    item.className = "pp-dialog-menu__type";
    item.textContent = type.name;
    item.style.setProperty("--pp-dialog-menu-type", type.color);
    return item;
  }));
}

document.querySelector("[data-monthly-prev]").addEventListener("click", () => {
  monthlyCursor.setMonth(monthlyCursor.getMonth() - 1);
  renderMonthlySchedule();
});
document.querySelector("[data-monthly-next]").addEventListener("click", () => {
  monthlyCursor.setMonth(monthlyCursor.getMonth() + 1);
  renderMonthlySchedule();
});
monthlyMode.addEventListener("change", () => {
  fillMonthlyFilter();
  renderMonthlySchedule();
});
monthlyFilter.addEventListener("change", renderMonthlySchedule);

/* ------------------------------------------------------------ Liberar até */
/* Até que data a escala fica liberada. "Sem restrição" (padrão) esconde a
   data. Salvar só avisa (sem backend) e guarda a escolha no título do botão. */
const releaseForm = document.querySelector("[data-monthly-release]");
const releaseDateField = releaseForm.querySelector("[data-monthly-release-date]");
const releaseDate = releaseForm.elements.until;
const releaseUnrestricted = releaseForm.elements.unrestricted;
const releaseTrigger = document.querySelector('[aria-controls="monthly-release"]');

function syncReleaseDate() {
  releaseDateField.hidden = releaseUnrestricted.checked;
  releaseDate.required = !releaseUnrestricted.checked;
}

releaseForm.addEventListener("dialog-menu-open", () => {
  if (!releaseDate.value) {
    releaseDate.value = monthlyDateKey(new Date(monthlyCursor.getFullYear(), monthlyCursor.getMonth() + 1, 0));
  }
  syncReleaseDate();
});
releaseUnrestricted.addEventListener("change", () => {
  syncReleaseDate();
  if (!releaseUnrestricted.checked) releaseDate.focus();
});
releaseForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!releaseForm.reportValidity()) return;
  const message = releaseUnrestricted.checked
    ? "Escala liberada sem restrição."
    : `Escala liberada até ${releaseDate.value.split("-").reverse().join("/")}.`;
  releaseTrigger.title = message.slice(0, -1);
  releaseForm.dispatchEvent(new CustomEvent("dialog-menu-close"));
  showToast(message);
});

/* ---------------------------------------------------------- Replicar mês */
/* Copia os plantões do mês exibido para o seguinte (só aviso, sem backend). */
const replicateForm = document.querySelector("[data-monthly-replicate]");
const replicateTarget = replicateForm.querySelector("[data-monthly-replicate-target]");

function nextMonth() {
  return new Date(monthlyCursor.getFullYear(), monthlyCursor.getMonth() + 1, 1);
}

replicateForm.addEventListener("dialog-menu-open", () => {
  replicateTarget.textContent = monthlyMonthLabel(nextMonth());
});
/* Exemplo animado de "Manter dias da semana" em tamanho grande. */
const weekdaysModal = document.querySelector("#monthly-weekdays-modal");
replicateForm.querySelector("[data-monthly-demo-open]").addEventListener("click", () => weekdaysModal.showModal());
weekdaysModal.querySelector("[data-monthly-demo-close]").addEventListener("click", () => weekdaysModal.close());
/* Clique no fundo escurecido fecha. */
weekdaysModal.addEventListener("click", (event) => {
  if (event.target === weekdaysModal) weekdaysModal.close();
});

replicateForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const longMonth = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" });
  const from = longMonth.format(monthlyCursor);
  const to = longMonth.format(nextMonth());
  replicateForm.dispatchEvent(new CustomEvent("dialog-menu-close"));
  showToast(`Plantões de ${from} replicados para ${to}.`);
});

/* -------------------------------------------------- Solicitar confirmação */
/* Modal de confirmação (como no alpha): diz o que acontece, para qual setor
   (ou profissional) e mês, e quantos profissionais/plantões serão notificados.
   Enviar só avisa (sem backend). */
const confirmModal = document.querySelector("#monthly-confirm-modal");
const confirmForm = confirmModal.querySelector("[data-monthly-confirm-form]");
let confirmProfessionals = 0;

function monthlyMonthShifts() {
  const year = monthlyCursor.getFullYear();
  const month = monthlyCursor.getMonth();
  const days = new Date(year, month + 1, 0).getDate();
  return Array.from({ length: days }, (_, index) => monthlyShiftsForDay(new Date(year, month, index + 1))).flat();
}

function fillConfirmModal() {
  const scope = confirmModal.querySelector("[data-monthly-confirm-scope]");
  const bySector = monthlyMode.value === "sector";
  scope.replaceChildren(bySector ? "do setor " : "de ", Object.assign(document.createElement("strong"), { textContent: monthlyFilter.value }));
  confirmModal.querySelector("[data-monthly-confirm-month]").textContent =
    new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(monthlyCursor);
  const shifts = monthlyMonthShifts();
  confirmProfessionals = new Set(shifts.map((shift) => shift.name)).size;
  const people = confirmProfessionals === 1 ? "1 profissional" : `${confirmProfessionals} profissionais`;
  const total = shifts.length === 1 ? "1 plantão" : `${shifts.length} plantões`;
  confirmModal.querySelector("[data-monthly-confirm-count]").textContent =
    shifts.length ? `${people} · ${total}` : "Nenhum plantão neste mês.";
  confirmModal.querySelector("[data-monthly-confirm-accept]").disabled = shifts.length === 0;
}

document.querySelector("[data-monthly-confirm-open]").addEventListener("click", () => {
  fillConfirmModal();
  confirmModal.showModal();
});
confirmModal.querySelectorAll("[data-monthly-confirm-cancel]").forEach((button) => {
  button.addEventListener("click", () => confirmModal.close());
});
confirmModal.addEventListener("click", (event) => {
  if (event.target === confirmModal) confirmModal.close();
});
confirmForm.addEventListener("submit", () => {
  /* method="dialog" fecha o modal sozinho. */
  showToast(confirmProfessionals === 1
    ? "Solicitação de confirmação enviada para 1 profissional."
    : `Solicitação de confirmação enviada para ${confirmProfessionals} profissionais.`);
});

/* ------------------------------------------------------ edição em massa */
const massEditToggle = document.querySelector("[data-mass-edit-toggle]");
const massEditStatus = document.querySelector("[data-mass-edit-status]");
const massEditActions = document.querySelector("[data-mass-edit-actions]");
const massEditClear = document.querySelector("[data-mass-edit-clear]");
const massEditOpen = document.querySelector("[data-mass-edit-open]");

/** Contador, checkboxes dos dias e botões a partir da seleção. */
function syncMonthlyMassEdit() {
  const cards = [...monthlyGrid.querySelectorAll("[data-mass-key]")];
  const visible = new Set(cards.map((card) => card.dataset.massKey));
  for (const key of monthlyMassSelection) if (!visible.has(key)) monthlyMassSelection.delete(key);
  if (!monthlyMassEdit) return;

  for (const card of cards) card.setAttribute("aria-checked", String(monthlyMassSelection.has(card.dataset.massKey)));
  for (const input of monthlyGrid.querySelectorAll("[data-mass-day]")) {
    const dayCards = cards.filter((card) => card.dataset.monthlyShift === input.dataset.massDay);
    const selected = dayCards.filter((card) => monthlyMassSelection.has(card.dataset.massKey)).length;
    input.checked = dayCards.length > 0 && selected === dayCards.length;
    input.indeterminate = selected > 0 && selected < dayCards.length;
    input.disabled = dayCards.length === 0;
  }
  massEditStatus.querySelector("[data-mass-edit-count]").textContent = monthlyMassSelection.size;
  massEditStatus.querySelector("[data-mass-edit-total]").textContent = cards.length;
  massEditClear.disabled = monthlyMassSelection.size === 0;
  massEditOpen.disabled = monthlyMassSelection.size === 0;
}

function setMonthlyMassEdit(active) {
  monthlyMassEdit = active;
  monthlyMassSelection.clear();
  document.querySelectorAll("[data-monthly-normal]").forEach((element) => (element.hidden = active));
  massEditStatus.hidden = !active;
  massEditActions.hidden = !active;
  massEditToggle.setAttribute("aria-pressed", String(active));
  document.querySelector(".pp-monthly-calendar").classList.toggle("pp-monthly-calendar--mass", active);
  renderMonthlySchedule();
  (active ? monthlyGrid.querySelector("[data-mass-day]:not(:disabled)") ?? massEditActions.querySelector("button") : massEditToggle)?.focus();
}

massEditToggle.addEventListener("click", () => setMonthlyMassEdit(true));
massEditActions.querySelector("[data-mass-edit-cancel]").addEventListener("click", () => setMonthlyMassEdit(false));
massEditClear.addEventListener("click", () => {
  monthlyMassSelection.clear();
  syncMonthlyMassEdit();
  massEditActions.querySelector("[data-mass-edit-cancel]").focus();
});
monthlyGrid.addEventListener("change", (event) => {
  const input = event.target instanceof HTMLInputElement ? event.target : null;
  if (!input?.dataset.massDay) return;
  for (const card of monthlyGrid.querySelectorAll(`[data-mass-key][data-monthly-shift="${input.dataset.massDay}"]`)) {
    if (input.checked) monthlyMassSelection.add(card.dataset.massKey);
    else monthlyMassSelection.delete(card.dataset.massKey);
  }
  syncMonthlyMassEdit();
});

/* Modal compartilhado "Alterar selecionados" (mass-shift-modal.js). */
massShiftHooks.sectors = () => monthlySectors;
massShiftHooks.professionals = () => monthlyProfessionals;
massShiftHooks.previous = ({ sector, date, ref }) => ShiftData.override({ sector, key: date, ref });
massShiftHooks.save = ({ sector, date, ref }, next) => saveMonthlyShift({ sector, key: date, ref }, next);
massShiftHooks.done = () => setMonthlyMassEdit(false);

massEditOpen.addEventListener("click", () => {
  openMassEdit([...monthlyMassSelection].map((massKey) => {
    const [sector, date, ref] = massKey.split("|");
    return { sector, date, ref, shift: monthlyShiftAt(sector, date, ref) };
  }));
});

/* ------------------------------------------ Criar / Alterar Plantão */
/* Mesmo modal da escala semanal (shift-modal.js). O card abre o "Alterar
   Plantão" com os dados dele; o "+" abre o "Criar Plantão" com a data e o
   setor (em "Por profissional", o primeiro setor e o profissional
   escolhido). */
fillSelect(shiftSector, monthlySectors, false);
fillSelect(document.querySelector("#shift-fixed-professional"), monthlyProfessionals, true);
fillSelect(document.querySelector("#shift-professional"), monthlyProfessionals, true);

function monthlyDateFromKey(key) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}

shiftModalHooks.save = (place, data) => {
  const saved = saveMonthlyShift(place, data);
  /* Movido: mostra o mês (e, na visão por setor, o setor) de destino. */
  if (saved.key !== place.key) {
    const date = monthlyDateFromKey(saved.key);
    monthlyCursor = new Date(date.getFullYear(), date.getMonth(), 1);
  }
  if (saved.sector !== place.sector && monthlyMode.value === "sector") {
    monthlyFilter.value = saved.sector;
    syncSelects(monthlyFilter.closest(".pp-field"));
  }
  renderMonthlySchedule();
  return saved;
};
/* Apagar plantão (menu do botão direito ou botão do modal). */
shiftModalHooks.remove = (place) => {
  ShiftData.remove(place);
  monthlyMassSelection.delete(monthlyShiftKey(place.sector, place.key, place.ref));
  renderMonthlySchedule();
};
shiftModalHooks.cardFor = ({ sector, key, ref }) =>
  monthlyGrid.querySelector(
    `[data-monthly-shift="${key}"][data-monthly-sector="${CSS.escape(sector)}"][data-monthly-ref="${ref}"]`
  );
/* Endereço /escala/mensal/plantao/<data>/<setor>/<ref>: mostra o mês (e o
   setor, na visão por setor) do plantão e devolve os dados dele. */
shiftModalHooks.findShift = ({ sector, key, ref }) => {
  if (!monthlySectors.includes(sector) || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return undefined;
  const date = monthlyDateFromKey(key);
  const shift = monthlyShiftAt(sector, key, ref);
  if (!shift) return undefined;
  monthlyCursor = new Date(date.getFullYear(), date.getMonth(), 1);
  if (monthlyMode.value === "sector" && monthlyFilter.value !== sector) {
    monthlyFilter.value = sector;
    syncSelects(monthlyFilter.closest(".pp-field"));
  }
  renderMonthlySchedule();
  return shift;
};

/* Botão direito no card: menu Anunciar / Cancelar agenda / Apagar plantão
   (shift-modal.js). Na edição em massa fica o menu normal do navegador. */
document.querySelector("main").addEventListener("contextmenu", (event) => {
  if (!(event.target instanceof Element) || monthlyMassEdit) return;
  const card = event.target.closest("[data-monthly-shift]");
  if (!(card instanceof HTMLElement)) return;
  const { monthlyShift: key, monthlySector: sector, monthlyRef: ref } = card.dataset;
  openShiftMenu(event, monthlyShiftAt(sector, key, ref), { sector, key, ref }, card);
});

document.querySelector("main").addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const card = event.target.closest("[data-monthly-shift]");
  if (card instanceof HTMLElement && monthlyMassEdit) {
    const key = card.dataset.massKey;
    if (!key) return;
    if (monthlyMassSelection.has(key)) monthlyMassSelection.delete(key);
    else monthlyMassSelection.add(key);
    syncMonthlyMassEdit();
    return;
  }
  if (card instanceof HTMLElement) {
    const { monthlyShift: key, monthlySector: sector, monthlyRef: ref } = card.dataset;
    const shift = monthlyShiftAt(sector, key, ref);
    openShiftEdit(shift, { sector, key, ref });
    return;
  }
  const add = event.target.closest("[data-monthly-add]");
  if (add instanceof HTMLElement) {
    const bySector = monthlyMode.value === "sector";
    openShiftCreate(add.dataset.monthlyAdd, bySector ? monthlyFilter.value : monthlySectors[0]);
    if (!bySector) {
      setSelectValue(document.querySelector("#shift-professional"), monthlyFilter.value);
      setSelectValue(document.querySelector("#shift-fixed-professional"), monthlyFilter.value);
      syncSelects(shiftForm);
    }
    return;
  }
  const action = event.target.closest("[data-monthly-placeholder]");
  if (action) showToast(`${action.dataset.monthlyPlaceholder} — em construção.`, { tone: "info" });
});

fillMonthlyFilter();
renderMonthlyTypeIndex();
/* Cabeçalho dos dias (Seg → Dom): linha e sombra quando o calendário rola. */
const monthlyScroll = monthlyGrid.closest(".pp-schedule-scroll");
if (monthlyScroll) {
  const syncScrolled = () => monthlyScroll.toggleAttribute("data-scrolled", monthlyScroll.scrollTop > 0);
  monthlyScroll.addEventListener("scroll", syncScrolled, { passive: true });
  syncScrolled();
}

/* Alterações feitas em outra aba (semanal, busca): redesenha. */
ShiftData.onChange(renderMonthlySchedule);
renderMonthlySchedule();
