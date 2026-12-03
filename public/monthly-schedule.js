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

const monthlySectors = ["Clínica médica", "Pediatria", "UTI Neonatal", "Cardiologia", "Pronto-socorro"];
const monthlyProfessionals = [
  "Ana Beatriz Souza", "Bruno Carvalho", "Camila Rocha", "Daniel Ferreira", "Eduarda Lima",
  "Felipe Martins", "Gabriela Nunes", "Henrique Alves", "Isabela Costa", "João Pedro Ramos",
  "Larissa Mendes", "Lucas Oliveira", "Mariana Teixeira", "Mateus Barbosa", "Natália Duarte",
  "Otávio Pires", "Paula Moreira", "Rafael Cunha", "Renata Azevedo", "Sofia Ribeiro",
  "Thiago Moura", "Vitória Santos",
];

/* Mesmas cores do select "Tipo" do modal de plantão (escala semanal). */
const monthlyShiftTypes = [
  { name: "CH Clínico", color: "var(--pp-palette-primary-500)" },
  { name: "Plantão", color: "var(--pp-palette-tertiary-500)" },
  { name: "Noturno", color: "var(--pp-palette-secondary-500)" },
  { name: "Fim de semana", color: "var(--pp-palette-green-500)" },
];

/* Plantões por dia da semana (Seg → Dom), como no Figma. */
const SHIFTS_PER_WEEKDAY = [2, 1, 2, 1, 2, 1, 2];

const monthlyToday = new Date();
let monthlyCursor = new Date(monthlyToday.getFullYear(), monthlyToday.getMonth(), 1);

function monthlyDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function monthlyHash(text) {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/* Alterações salvas pelo "Atualizar plantão" (modal compartilhado,
   shift-modal.js), por card: setor + data + posição no dia. */
const monthlyOverrides = new Map();
const monthlyShiftKey = (sector, key, ref) => `${sector}|${key}|${ref}`;

function monthlyShiftsFor(sector, date) {
  const key = monthlyDateKey(date);
  const weekday = (date.getDay() + 6) % 7;
  const seed = monthlyHash(`${sector}|${key}`);
  const used = new Set();
  return Array.from({ length: SHIFTS_PER_WEEKDAY[weekday] }, (_, index) => {
    let pick = (seed + index * 7) % monthlyProfessionals.length;
    while (used.has(pick)) pick = (pick + 1) % monthlyProfessionals.length;
    used.add(pick);
    const ref = String(index);
    return {
      name: monthlyProfessionals[pick],
      start: "19:00",
      end: "07:00",
      situation: "Designado",
      ...monthlyOverrides.get(monthlyShiftKey(sector, key, ref)),
      sector,
      key,
      ref,
    };
  });
}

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
    const number = document.createElement("span");
    number.className = "pp-monthly-day-number";
    number.textContent = String(date.getDate()).padStart(2, "0");
    const add = document.createElement("button");
    add.type = "button";
    add.className = "pp-monthly-add";
    add.dataset.monthlyAdd = key;
    add.setAttribute("aria-label", `Adicionar plantão em ${date.toLocaleDateString("pt-BR")}`);
    add.title = "Adicionar plantão";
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
      card.setAttribute("aria-label", `Alterar plantão de ${shift.name}, ${shift.sector}, ${date.toLocaleDateString("pt-BR")}, ${shift.start} às ${shift.end}`);
      const person = document.createElement("span");
      person.textContent = label;
      person.title = label;
      const time = document.createElement("span");
      time.className = "pp-weekly-time";
      time.innerHTML = `${shift.start}<br>${shift.end}`;
      card.append(person, time);
      cell.append(card);
    });
    cells.push(cell);
  }

  monthlyGrid.replaceChildren(...cells);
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
const weekdaysHelpButton = replicateForm.querySelector("[data-monthly-weekdays-help]");
const weekdaysHelp = document.querySelector("#monthly-weekdays-help");

function nextMonth() {
  return new Date(monthlyCursor.getFullYear(), monthlyCursor.getMonth() + 1, 1);
}

replicateForm.addEventListener("dialog-menu-open", () => {
  replicateTarget.textContent = monthlyMonthLabel(nextMonth());
});
weekdaysHelpButton.addEventListener("click", () => {
  weekdaysHelp.hidden = !weekdaysHelp.hidden;
  weekdaysHelpButton.setAttribute("aria-expanded", String(!weekdaysHelp.hidden));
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

shiftModalHooks.save = ({ sector, key, ref }, data) => {
  monthlyOverrides.set(monthlyShiftKey(sector, key, ref), data);
  renderMonthlySchedule();
};
shiftModalHooks.cardFor = ({ sector, key, ref }) =>
  monthlyGrid.querySelector(
    `[data-monthly-shift="${key}"][data-monthly-sector="${CSS.escape(sector)}"][data-monthly-ref="${ref}"]`
  );

document.querySelector("main").addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const card = event.target.closest("[data-monthly-shift]");
  if (card instanceof HTMLElement) {
    const { monthlyShift: key, monthlySector: sector, monthlyRef: ref } = card.dataset;
    const shift = monthlyShiftsFor(sector, monthlyDateFromKey(key))[Number(ref)];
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
  if (action) showToast(`${action.dataset.monthlyPlaceholder} — em construção.`);
});

fillMonthlyFilter();
renderMonthlyTypeIndex();
renderMonthlySchedule();
