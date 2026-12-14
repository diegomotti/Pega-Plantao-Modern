/* Escala › Cancelamentos de agenda (escala/cancelamentos-de-agenda.html).

   Igual à tela atual (alpha.pegaplantao.com.br/CancelamentoDeAgenda): o
   profissional avisa que não vai cumprir um plantão e o coordenador registra
   o impacto (slots fechados, pacientes impactados, se precisa de reposição)
   e marca como concluído. Mesma estrutura das Justificativas de horário:
   filtros (período = data do plantão, setores, profissionais, motivos), abas
   Pendentes / Concluídos, lista paginada (25 por página) com seleção e
   "Marcar como concluído" em massa. Clicar numa linha abre o cancelamento.

   SLA: dias entre a solicitação e a data do plantão (como na tela atual);
   menos de 3 dias aparece em vermelho.

   Os dados são de exemplo: os cancelamentos saem dos plantões de
   shift-data.js (mesmos locais, setores e profissionais da Busca, e o "Ver
   plantão" abre o plantão na Busca). O que o coordenador registra fica
   salvo no navegador (localStorage "pp-cancelamentos"). */

(() => {
const PAGE_SIZE = 25;
const PAST_DAYS = 60;
const FUTURE_DAYS = 45;
const SLA_ALERT_DAYS = 3;
const STORAGE_KEY = "pp-cancelamentos";
const COORDINATOR = "Diego Motti";
const STATUS = {
  pendente: { label: "Pendente", tone: "yellow" },
  concluido: { label: "Concluído", tone: "green" },
};
const REASONS = [
  ["Particular", "Tive um imprevisto familiar e não vou conseguir assumir o plantão."],
  ["Feriado", "Vou viajar no feriado, combinei a troca com a coordenação no mês passado."],
  ["Alteração de horário", "Meu horário no consultório mudou e não consigo mais chegar a tempo."],
  ["Emenda de feriado", "Vou emendar o feriado conforme a escala de folgas aprovada."],
  ["Cancelamento definitivo", "Estou deixando a escala deste setor a partir deste mês."],
  ["Congresso/Evento científico", "Vou apresentar um trabalho no congresso regional nesta data."],
  ["Férias", "Minhas férias foram aprovadas para este período."],
  ["Cirurgia", "Vou passar por um procedimento cirúrgico e estarei afastado."],
  ["Não especificado", "Não vou conseguir comparecer."],
];
const REPLIES = [
  "Cancelamento registrado, vamos buscar outro profissional para o plantão.",
  "Ok, obrigado por avisar com antecedência.",
  "",
];

const pad2 = (number) => String(number).padStart(2, "0");
const dateKeyOf = (date) => `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
const dateFromKey = (key) => new Date(`${key}T00:00:00`);
const addDays = (key, days) => {
  const date = dateFromKey(key);
  date.setDate(date.getDate() + days);
  return dateKeyOf(date);
};
const daysBetween = (fromKey, toKey) => Math.round((dateFromKey(toKey) - dateFromKey(fromKey)) / 86400000);
const minutesOf = (time) => {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};
const shortDate = (key) => dateFromKey(key).toLocaleDateString("pt-BR");
const fullDateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "full" });
const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const escape = (value) =>
  String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const initialsOf = (name) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
const nowMoment = () => {
  const today = new Date();
  return { date: dateKeyOf(today), time: `${pad2(today.getHours())}:${pad2(today.getMinutes())}` };
};
const momentKey = (moment) => `${moment.date}T${moment.time}`;
const durationLabel = (start, end) => {
  const minutes = (minutesOf(end) - minutesOf(start) + 1440) % 1440 || 1440;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours}h${pad2(rest)}` : `${hours}h`;
};
const slaLabel = (days) => `${days} ${days === 1 ? "dia" : "dias"}`;

function hash(text) {
  let value = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

/* ------------------------------------------------------------------ dados
   Uma parte dos plantões com profissional (60 dias para trás, 45 para a
   frente) tem um cancelamento pedido antes do plantão (determinístico). */
const searchId = (shift) => `${shift.date}-${ShiftData.sectors.indexOf(shift.sector)}-${shift.ref}`;

function loadOverrides() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch {
    return {};
  }
}
let overrides = loadOverrides();
function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(overrides));
  } catch {
    /* sem localStorage: vale só até recarregar */
  }
}

function toCancellation(shift, now) {
  const id = searchId(shift);
  const seed = hash(`cancel-${id}`);
  if (seed % 9 !== 0) return null;

  const sla = (seed >>> 5) % 12;
  const requestedAt = { date: addDays(shift.date, -sla), time: `${pad2(7 + ((seed >>> 9) % 13))}:${pad2((seed >>> 13) % 60)}` };
  if (momentKey(requestedAt) > momentKey(now)) return null;

  /* Concluído: quase todos os de plantões que já passaram e alguns dos
     próximos, um tempo depois da solicitação. */
  const past = shift.date < now.date;
  const roll = (seed >>> 17) % 10;
  let completedAt = null;
  if ((past && roll < 8) || (!past && roll < 3)) {
    const candidate = new Date(`${requestedAt.date}T${requestedAt.time}:00`);
    candidate.setMinutes(candidate.getMinutes() + 20 + ((seed >>> 3) % 1800));
    const moment = { date: dateKeyOf(candidate), time: `${pad2(candidate.getHours())}:${pad2(candidate.getMinutes())}` };
    if (momentKey(moment) <= momentKey(now)) completedAt = moment;
  }
  const [reason, message] = REASONS[(seed >>> 21) % REASONS.length];
  const needsReplacement = (seed >>> 11) % 3 !== 0;

  const base = {
    id,
    name: shift.name,
    crm: shift.crm,
    sector: shift.sector,
    place: shift.place,
    type: shift.type,
    date: shift.date,
    start: shift.start,
    end: shift.end,
    sla,
    requestedAt,
    reason,
    message,
    status: completedAt ? "concluido" : "pendente",
    slots: completedAt ? (seed >>> 7) % 9 : null,
    patients: completedAt ? (seed >>> 15) % 14 : null,
    replacement: completedAt ? (needsReplacement ? "sim" : "nao") : null,
    reply: completedAt ? REPLIES[seed % REPLIES.length] : "",
    completedAt,
    completedBy: completedAt ? COORDINATOR : null,
  };
  return { ...base, ...overrides[id] };
}

let items = [];
let itemsById = new Map();
function loadItems() {
  const now = nowMoment();
  items = ShiftData.range(addDays(now.date, -PAST_DAYS), addDays(now.date, FUTURE_DAYS))
    .filter((shift) => shift.name)
    .map((shift) => toCancellation(shift, now))
    .filter(Boolean);
  itemsById = new Map(items.map((item) => [item.id, item]));
}
loadItems();
const itemById = (id) => itemsById.get(id);

function complete(id, { slots = 0, patients = 0, replacement = null, reply = "" } = {}) {
  const item = itemById(id);
  if (!item || item.status !== "pendente") return false;
  overrides[id] = { status: "concluido", slots, patients, replacement, reply, completedAt: nowMoment(), completedBy: COORDINATOR };
  persist();
  return true;
}

/* -------------------------------------------------------------- filtros */
const filtersForm = document.querySelector("[data-cancel-filters]");
const sectorsSelect = document.querySelector("#cancel-setores");
const professionalsSelect = document.querySelector("#cancel-profissionais");
const reasonsSelect = document.querySelector("#cancel-motivos");

sectorsSelect.replaceChildren(
  ...ShiftData.places.map(({ place, sectors }) => {
    const group = document.createElement("optgroup");
    group.label = place;
    group.append(...sectors.map((sector) => new Option(sector, sector)));
    return group;
  })
);
professionalsSelect.replaceChildren(...ShiftData.professionalNames.map((name) => new Option(name, name)));
reasonsSelect.replaceChildren(...REASONS.map(([reason]) => new Option(reason, reason)));
[sectorsSelect, professionalsSelect, reasonsSelect].forEach((select) => select.dispatchEvent(new Event("change")));

/* Período padrão: 30 dias para trás e 30 para a frente (cancelamentos são
   quase sempre de plantões futuros). */
function setDefaultPeriod() {
  const today = dateKeyOf(new Date());
  filtersForm.elements.inicio.value = addDays(today, -30);
  filtersForm.elements.fim.value = addDays(today, 30);
}

function readFilters() {
  const selected = (select) => new Set(Array.from(select.selectedOptions, (option) => option.value));
  return {
    from: filtersForm.elements.inicio.value,
    to: filtersForm.elements.fim.value,
    sectors: selected(sectorsSelect),
    professionals: selected(professionalsSelect),
    reasons: selected(reasonsSelect),
  };
}

function matches(item, filters) {
  if (filters.from && item.date < filters.from) return false;
  if (filters.to && item.date > filters.to) return false;
  if (filters.sectors.size && !filters.sectors.has(item.sector)) return false;
  if (filters.professionals.size && !filters.professionals.has(item.name)) return false;
  if (filters.reasons.size && !filters.reasons.has(item.reason)) return false;
  return true;
}

/* ---------------------------------------------------------------- abas
   Pendentes: plantão mais próximo primeiro (o mais urgente no topo).
   Concluídos: concluído mais recente primeiro. A aba fica no endereço
   (?aba=concluidos) para voltar nela ao recarregar. */
const tabs = [...document.querySelectorAll("[data-cancel-tab]")];
const panel = document.querySelector("[data-cancel-panel]");
const tabParam = { pendente: "pendentes", concluido: "concluidos" };
let tab = new URLSearchParams(location.search).get("aba") === tabParam.concluido ? "concluido" : "pendente";

function sortForTab(list) {
  return tab === "pendente"
    ? list.sort((a, b) => `${a.date}T${a.start}`.localeCompare(`${b.date}T${b.start}`))
    : list.sort((a, b) => momentKey(b.completedAt).localeCompare(momentKey(a.completedAt)));
}

function selectTab(name, { focus = false } = {}) {
  tab = name;
  tabs.forEach((button) => {
    const on = button.dataset.cancelTab === name;
    button.setAttribute("aria-selected", String(on));
    button.tabIndex = on ? 0 : -1;
    if (on) {
      panel.setAttribute("aria-labelledby", button.id);
      if (focus) button.focus();
    }
  });
  const url = new URL(location.href);
  if (name === "concluido") url.searchParams.set("aba", tabParam.concluido);
  else url.searchParams.delete("aba");
  history.replaceState(history.state, "", url);
  selection.clear();
  showResults({ keepPage: false });
}

tabs.forEach((button) => button.addEventListener("click", () => selectTab(button.dataset.cancelTab)));
/* Setas trocam de aba (padrão de tablist). */
document.querySelector("[data-cancel-tabs]").addEventListener("keydown", (event) => {
  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  event.preventDefault();
  const index = tabs.findIndex((button) => button.dataset.cancelTab === tab);
  const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
  selectTab(tabs[next].dataset.cancelTab, { focus: true });
});

/* ------------------------------------------------------------ resultado */
const tableBody = document.querySelector("[data-cancel-body]");
const emptyMessage = document.querySelector("[data-cancel-empty]");
const summary = document.querySelector("[data-cancel-summary]");
const pagination = document.querySelector("[data-cancel-pagination]");
const selectPage = document.querySelector("[data-cancel-select-page]");
const completeSelected = document.querySelector("[data-cancel-complete-selected]");
const scrollArea = document.querySelector("[data-cancel-scroll]");

let filters = null;
let filtered = [];
let results = [];
let page = 1;
/* Seleção: só cancelamentos pendentes (os concluídos não têm ação). */
const selection = new Set();
/* Concluídos nesta visita continuam na aba Pendentes (com a situação nova)
   até trocar de aba ou filtrar de novo, para a linha não sumir do nada. */
const justCompleted = new Set();

function showResults({ keepPage = true } = {}) {
  results = sortForTab(filtered.filter((item) => item.status === tab || (tab === "pendente" && justCompleted.has(item.id))));
  if (!keepPage) {
    page = 1;
    justCompleted.clear();
    results = results.filter((item) => item.status === tab);
  }
  document.querySelectorAll("[data-cancel-count]").forEach((count) => {
    const total = filtered.filter((item) => item.status === count.dataset.cancelCount).length;
    count.textContent = total.toLocaleString("pt-BR");
  });
  render();
}

function applyFilters() {
  filters = readFilters();
  filtered = items.filter((item) => matches(item, filters));
  selection.clear();
  showResults({ keepPage: false });
}

function refresh() {
  loadItems();
  filtered = items.filter((item) => matches(item, filters));
  selection.forEach((id) => itemById(id)?.status === "pendente" || selection.delete(id));
  showResults();
}

const pageCount = () => Math.max(1, Math.ceil(results.length / PAGE_SIZE));
const pageItems = () => results.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

function rowMarkup(item) {
  const status = STATUS[item.status];
  const pending = item.status === "pendente";
  const label = `${item.name}, plantão de ${fullDateFormat.format(dateFromKey(item.date))}, ${item.sector}`;
  const last = tab === "concluido" ? item.completedAt : item.requestedAt;
  return `
    <tr class="pp-search-row" data-cancel-id="${item.id}" aria-selected="${selection.has(item.id)}">
      <td class="pp-search-table__check">
        <label class="pp-check" ${pending ? "" : 'title="Cancelamento já concluído"'}>
          <input type="checkbox" class="sr-only" data-cancel-select="${item.id}" aria-label="Selecionar cancelamento: ${escape(label)}" ${selection.has(item.id) ? "checked" : ""} ${pending ? "" : "disabled"} />
          <pp-icon type="ui" name="check" stroke-width="3"></pp-icon>
        </label>
      </td>
      <td>
        <button type="button" class="pp-search-open tabular-nums" data-cancel-open="${item.id}" aria-label="Abrir cancelamento: ${escape(label)}">${shortDate(item.date)} · ${item.start}</button>
        <span class="pp-search-sub">${durationLabel(item.start, item.end)} · ${escape(item.type)}${!pending && tab === "pendente" ? ` · <span class="pp-search-tag pp-search-tag--${status.tone} ml-1">${status.label}</span>` : ""}</span>
      </td>
      <td><span class="pp-search-strong" title="${escape(item.sector)}">${escape(item.sector)}</span><span class="pp-search-sub" title="${escape(item.place)}">${escape(item.place)}</span></td>
      <td>
        <span class="pp-search-pro">
          <span class="pp-search-avatar" aria-hidden="true">${initialsOf(item.name)}</span>
          <span class="min-w-0"><strong class="pp-search-strong" title="${escape(item.name)}">${escape(item.name)}</strong><span class="pp-search-sub">CRM ${escape(item.crm)}</span></span>
        </span>
      </td>
      <td><span class="pp-search-strong" title="${escape(item.reason)}">${escape(item.reason)}</span></td>
      <td><span class="pp-cancel-sla${item.sla < SLA_ALERT_DAYS ? " pp-cancel-sla--alert" : ""}">${slaLabel(item.sla)}</span></td>
      <td>
        <span class="pp-search-strong tabular-nums">${shortDate(last.date)}</span>
        <span class="pp-search-sub">${tab === "concluido" ? "Concluído" : "Solicitado"} às ${last.time}</span>
      </td>
    </tr>`;
}

function paginationMarkup() {
  const total = pageCount();
  /* Sempre visível quando há resultado, mesmo com uma página só. */
  if (!results.length) return "";
  const pages = [...new Set([1, total, page - 1, page, page + 1].filter((number) => number >= 1 && number <= total))].sort((a, b) => a - b);
  const buttons = [];
  pages.forEach((number, index) => {
    if (index && number - pages[index - 1] > 1) buttons.push('<span class="pp-pagination__gap" aria-hidden="true">…</span>');
    buttons.push(
      `<button type="button" class="pp-pagination__page" data-page="${number}" ${number === page ? 'aria-current="page"' : ""} aria-label="Página ${number}">${number}</button>`
    );
  });
  return `
    <button type="button" class="pp-pagination__nav" data-page="${page - 1}" aria-label="Página anterior" title="Página anterior" ${page === 1 ? "disabled" : ""}>
      <pp-icon type="ui" name="chevronRight" class="size-4 rotate-180" aria-hidden="true"></pp-icon>Anterior
    </button>
    <span class="pp-pagination__pages">${buttons.join("")}</span>
    <button type="button" class="pp-pagination__nav" data-page="${page + 1}" aria-label="Próxima página" title="Próxima página" ${page === total ? "disabled" : ""}>
      Próximo<pp-icon type="ui" name="chevronRight" class="size-4" aria-hidden="true"></pp-icon>
    </button>
    <label class="pp-pagination__jump"${total === 1 ? " hidden" : ""}>Ir para
      <input type="number" min="1" max="${total}" inputmode="numeric" class="pp-input" data-page-jump aria-label="Ir para a página (1 a ${total})" />
    </label>`;
}

function render() {
  page = Math.min(page, pageCount());
  tableBody.innerHTML = pageItems().map(rowMarkup).join("");
  emptyMessage.hidden = results.length > 0;
  emptyMessage.textContent =
    tab === "pendente" ? "Nenhum cancelamento pendente com esses filtros." : "Nenhum cancelamento concluído com esses filtros.";
  pagination.innerHTML = paginationMarkup();
  /* Concluídos: sem seleção nem ação em massa. */
  panel.classList.toggle("pp-cancel-panel--readonly", tab === "concluido");
  document.querySelector("[data-cancel-last-head]").textContent = tab === "concluido" ? "Concluído em" : "Solicitado em";
  renderSelection();
}

function renderSelection() {
  const pendingIds = pageItems()
    .filter((item) => item.status === "pendente")
    .map((item) => item.id);
  const checkedOnPage = pendingIds.filter((id) => selection.has(id)).length;
  selectPage.checked = pendingIds.length > 0 && checkedOnPage === pendingIds.length;
  selectPage.indeterminate = checkedOnPage > 0 && checkedOnPage < pendingIds.length;
  selectPage.disabled = pendingIds.length === 0;
  tableBody.querySelectorAll("[data-cancel-id]").forEach((row) => {
    const on = selection.has(row.dataset.cancelId);
    row.setAttribute("aria-selected", String(on));
    row.querySelector("[data-cancel-select]").checked = on;
  });
  completeSelected.disabled = selection.size === 0;
  completeSelected.hidden = tab === "concluido";

  const number = (value) => value.toLocaleString("pt-BR");
  const start = (page - 1) * PAGE_SIZE;
  const noun = (count) => (count === 1 ? "cancelamento" : "cancelamentos");
  let text = results.length
    ? `Exibindo <strong>${number(start + 1)}–${number(Math.min(start + PAGE_SIZE, results.length))}</strong> de <strong>${number(results.length)}</strong> ${noun(results.length)}`
    : "Nenhum cancelamento encontrado";
  if (tab === "pendente") {
    const urgent = results.filter((item) => item.status === "pendente" && item.sla < SLA_ALERT_DAYS).length;
    if (urgent) text += ` · <strong class="text-red-700">${number(urgent)}</strong> com SLA abaixo de ${SLA_ALERT_DAYS} dias`;
  }
  const selected = selection.size
    ? ` · <span class="pp-search-summary__selected">${number(selection.size)} ${selection.size === 1 ? "selecionado" : "selecionados"}</span> <button type="button" class="pp-search-summary__clear" data-cancel-clear-selection>Limpar seleção</button>`
    : "";
  summary.innerHTML = text + selected;
}

/* ------------------------------------------------------------- eventos */
filtersForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const { inicio, fim } = filtersForm.elements;
  if (!inicio.value || !fim.value) {
    showToast("Informe o início e o fim do período.", { tone: "error" });
    (inicio.value ? fim : inicio).focus();
    return;
  }
  if (fim.value < inicio.value) {
    showToast("O fim do período não pode ser antes do início.", { tone: "error" });
    fim.focus();
    return;
  }
  applyFilters();
});

summary.addEventListener("click", (event) => {
  if (!(event.target instanceof Element) || !event.target.closest("[data-cancel-clear-selection]")) return;
  selection.clear();
  renderSelection();
  selectPage.focus();
});

selectPage.addEventListener("change", () => {
  pageItems()
    .filter((item) => item.status === "pendente")
    .forEach((item) => (selectPage.checked ? selection.add(item.id) : selection.delete(item.id)));
  renderSelection();
});

tableBody.addEventListener("change", (event) => {
  const input = event.target instanceof HTMLInputElement ? event.target : null;
  if (!input?.dataset.cancelSelect) return;
  if (input.checked) selection.add(input.dataset.cancelSelect);
  else selection.delete(input.dataset.cancelSelect);
  renderSelection();
});

/* Clicar na linha (fora do checkbox) abre o cancelamento. */
tableBody.addEventListener("click", (event) => {
  if (!(event.target instanceof Element) || event.target.closest(".pp-check")) return;
  const row = event.target.closest("[data-cancel-id]");
  if (row) openCancellation(row.dataset.cancelId);
});

pagination.addEventListener("click", (event) => {
  const button = event.target instanceof Element ? event.target.closest("[data-page]") : null;
  if (!button || button.disabled) return;
  goToPage(Number(button.dataset.page));
});
pagination.addEventListener("keydown", (event) => {
  const input = event.target instanceof HTMLInputElement && event.target.matches("[data-page-jump]") ? event.target : null;
  if (!input || event.key !== "Enter") return;
  event.preventDefault();
  const number = Number(input.value);
  if (Number.isInteger(number) && number >= 1 && number <= pageCount()) goToPage(number);
  else showToast(`Digite uma página de 1 a ${pageCount()}.`, { tone: "error" });
});

function goToPage(number) {
  page = Math.min(Math.max(number, 1), pageCount());
  render();
  scrollArea.scrollTo({ top: 0, behavior: "smooth" });
  pagination.querySelector('[aria-current="page"]')?.focus({ preventScroll: true });
}

document.querySelector("[data-cancel-print]").addEventListener("click", () => window.print());

/* ------------------------------------------------- modal do cancelamento */
const modal = document.querySelector("#cancel-modal");
const modalForm = modal.querySelector("[data-cancel-form]");
const answer = modal.querySelector("[data-cancel-answer]");
const field = (selector) => modal.querySelector(selector);
let openId = null;

/* Endereço /escala/cancelamentos-de-agenda/cancelamento/<id>: abre direto. */
const ROUTE = /\/cancelamento\/([^/]+)\/?$/;
const basePath = location.pathname.replace(ROUTE, "").replace(/\.html$/, "");

function fillModal(item) {
  const status = STATUS[item.status];
  const pending = item.status === "pendente";
  field("[data-cancel-title]").textContent = `Cancelamento de ${item.name}`;
  const tag = field("[data-cancel-status]");
  tag.className = `pp-search-tag pp-search-tag--${status.tone}`;
  tag.textContent = status.label;
  field("[data-cancel-requested]").textContent = `Solicitado por ${item.name} em ${shortDate(item.requestedAt.date)}, às ${item.requestedAt.time}`;
  field("[data-cancel-place]").textContent = item.place;
  field("[data-cancel-sector]").textContent = item.sector;
  field("[data-cancel-date]").textContent = capitalize(fullDateFormat.format(dateFromKey(item.date)));
  field("[data-cancel-time]").textContent = `${item.start} às ${item.end} (${durationLabel(item.start, item.end)})`;
  field("[data-cancel-type]").textContent = item.type;
  const sla = field("[data-cancel-sla]");
  sla.innerHTML = `<span class="pp-cancel-sla${item.sla < SLA_ALERT_DAYS ? " pp-cancel-sla--alert" : ""}">${slaLabel(item.sla)}</span> <span class="font-normal text-muted">de antecedência</span>`;
  field("[data-cancel-shift-link]").href = `/escala/busca/plantao/${encodeURIComponent(item.id)}`;
  field("[data-cancel-reason]").textContent = item.reason;
  field("[data-cancel-message]").textContent = item.message;

  const form = modalForm.elements;
  form.slots.value = pending ? "" : String(item.slots ?? 0);
  form.pacientes.value = pending ? "" : String(item.patients ?? 0);
  form.reposicao.value = pending ? "" : item.replacement || "";
  if (!pending && !item.replacement) form.reposicao.selectedIndex = 0;
  form.resposta.value = pending ? "" : item.reply || "";
  form.resposta.placeholder = pending ? "Ex.: Cancelamento registrado, vamos buscar outro profissional para o plantão." : "Sem resposta.";
  answer.disabled = !pending;

  const completed = field("[data-cancel-completed]");
  completed.hidden = pending;
  if (!pending) completed.textContent = `Concluído por ${item.completedBy} em ${shortDate(item.completedAt.date)}, às ${item.completedAt.time}`;
  /* Concluído: sem ações, fecha pelo X (ou Esc). */
  field("[data-cancel-footer]").hidden = !pending;
}

function openCancellation(id, { push = true } = {}) {
  const item = itemById(id);
  if (!item) {
    showToast("Cancelamento não encontrado.", { tone: "error" });
    return;
  }
  openId = id;
  fillModal(item);
  if (push && !ROUTE.test(location.pathname)) history.pushState({ cancel: id }, "", `${basePath}/cancelamento/${encodeURIComponent(id)}${location.search}`);
  if (!modal.open) modal.showModal();
  /* Foco no próprio diálogo (não no X, que ficava com o contorno de foco). */
  modal.focus({ preventScroll: true });
}

function closeCancellation() {
  if (modal.open) modal.close();
}

modal.addEventListener("close", () => {
  const row = openId && tableBody.querySelector(`[data-cancel-open="${CSS.escape(openId)}"]`);
  openId = null;
  if (ROUTE.test(location.pathname)) {
    if (history.state?.cancel) history.back();
    else history.replaceState(null, "", `${basePath}${location.search}`);
  }
  row?.focus({ preventScroll: true });
});

modal.querySelectorAll("[data-cancel-close]").forEach((button) => button.addEventListener("click", closeCancellation));

window.addEventListener("popstate", () => {
  const match = location.pathname.match(ROUTE);
  if (match) openCancellation(decodeURIComponent(match[1]), { push: false });
  else if (modal.open) {
    openId = null;
    modal.close();
  }
});

field("[data-cancel-complete]").addEventListener("click", () => {
  const item = itemById(openId);
  if (!item) return;
  const form = modalForm.elements;
  const count = (input) => {
    if (input.value === "") return 0;
    const value = Number(input.value);
    return Number.isInteger(value) && value >= 0 ? value : null;
  };
  const slots = count(form.slots);
  const patients = count(form.pacientes);
  if (slots === null || patients === null) {
    showToast("Use números inteiros a partir de 0.", { tone: "error" });
    (slots === null ? form.slots : form.pacientes).focus();
    return;
  }
  if (!form.reposicao.value) {
    showToast("Informe se o plantão precisa de reposição.", { tone: "error" });
    form.reposicao.focus();
    return;
  }
  complete(item.id, { slots, patients, replacement: form.reposicao.value, reply: form.resposta.value.trim() });
  selection.delete(item.id);
  justCompleted.add(item.id);
  closeCancellation();
  refresh();
  showToast(`Cancelamento de ${item.name} concluído.`);
});

/* ---------------------------------- Marcar como concluído em massa */
const confirmModal = document.querySelector("#cancel-confirm-modal");

completeSelected.addEventListener("click", () => {
  const count = selection.size;
  confirmModal.querySelector("[data-cancel-confirm-heading]").textContent = `Marcar ${count} ${count === 1 ? "cancelamento" : "cancelamentos"} como ${count === 1 ? "concluído" : "concluídos"}?`;
  confirmModal.showModal();
});
confirmModal.querySelectorAll("[data-cancel-confirm-cancel]").forEach((button) => button.addEventListener("click", () => confirmModal.close()));
confirmModal.querySelector("[data-cancel-confirm-form]").addEventListener("submit", () => {
  const ids = [...selection].filter((id) => complete(id));
  ids.forEach((id) => justCompleted.add(id));
  selection.clear();
  refresh();
  showToast(`${ids.length} ${ids.length === 1 ? "cancelamento concluído" : "cancelamentos concluídos"}.`);
});

/* ---------------------------------------------------------------- início */
setDefaultPeriod();
filters = readFilters();
filtered = items.filter((item) => matches(item, filters));
selectTab(tab);
const initial = location.pathname.match(ROUTE);
if (initial) openCancellation(decodeURIComponent(initial[1]), { push: false });

/* Plantões alterados em outra aba (semanal, mensal, busca), ou cancelamentos
   concluídos em outra aba: recarrega. */
ShiftData.onChange(refresh);
window.addEventListener("storage", (event) => {
  if (event.key !== STORAGE_KEY && event.key !== null) return;
  overrides = loadOverrides();
  refresh();
});
})();
