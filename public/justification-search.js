/* Escala › Justificativas de horário (escala/justificativas-de-horario.html).

   Igual à tela atual (alpha.pegaplantao.com.br/JustificativasDeHorario):
   o profissional pede para corrigir a entrada/saída registrada de um plantão
   e o coordenador aprova ou recusada. Filtros por período (data do plantão),
   setores, profissionais e situação; lista paginada (25 por página), na
   estrutura da Busca, com seleção das pendentes e ações em massa (Aprovar,
   Recusar, Imprimir). Clicar numa linha abre a justificativa, com os
   horários previsto / realizado / solicitado, a mensagem do profissional e
   a resposta.

   Os dados são de exemplo: as justificativas saem dos plantões de
   shift-data.js (mesmos locais, setores e profissionais da Busca, e o "Ver
   plantão" abre o plantão na Busca). As respostas ficam salvas no navegador
   (localStorage "pp-justificativas"). */

(() => {
const PAGE_SIZE = 25;
const HISTORY_DAYS = 60;
const STORAGE_KEY = "pp-justificativas";
const COORDINATOR = "Diego Motti";
const STATUS = {
  solicitado: { label: "Solicitado", tone: "blue" },
  aprovado: { label: "Aprovado", tone: "green" },
  recusado: { label: "Recusado", tone: "red" },
};
const MESSAGES = [
  "Esqueci de registrar a entrada no aplicativo, cheguei no horário.",
  "O celular descarregou e não consegui registrar a saída.",
  "Fiquei além do horário para acompanhar uma intercorrência no leito 6.",
  "O registro facial não funcionou na portaria, registrei depois.",
  "Cheguei mais cedo para a passagem de plantão com a equipe da noite.",
  "Fui chamado para uma transferência e registrei a saída só no fim.",
  "Estava sem internet no setor, o registro ficou atrasado.",
];
const REPLIES = {
  aprovado: ["Horário ajustado conforme o registro da portaria.", "Aprovado, obrigado por avisar.", ""],
  recusado: ["O registro da portaria não confirma o horário pedido.", "Não houve autorização para estender o plantão."],
};

const pad2 = (number) => String(number).padStart(2, "0");
const dateKeyOf = (date) => `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
const dateFromKey = (key) => new Date(`${key}T00:00:00`);
const addDays = (key, days) => {
  const date = dateFromKey(key);
  date.setDate(date.getDate() + days);
  return dateKeyOf(date);
};
const minutesOf = (time) => {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};
const shortDate = (key) => dateFromKey(key).toLocaleDateString("pt-BR");
const fullDateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "full" });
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

function hash(text) {
  let value = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

/* Momento (data + hora) somado a minutos: { date, time }. */
function shiftMoment({ date, time }, minutes) {
  const total = minutesOf(time) + minutes;
  const days = Math.floor(total / 1440);
  const inDay = ((total % 1440) + 1440) % 1440;
  return { date: addDays(date, days), time: `${pad2(Math.floor(inDay / 60))}:${pad2(inDay % 60)}` };
}
const momentKey = (moment) => `${moment.date}T${moment.time}`;
const sameMoment = (a, b) => a && b && a.date === b.date && a.time === b.time;

/* ------------------------------------------------------------------ dados
   Uma parte dos plantões com profissional dos últimos 60 dias tem uma
   justificativa (determinístico: o mesmo plantão gera sempre a mesma). */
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
    /* sem localStorage: a resposta vale só até recarregar */
  }
}

function toJustification(shift, now) {
  const id = searchId(shift);
  const seed = hash(id);
  if (seed % 6 !== 0) return null;

  const plannedIn = { date: shift.date, time: shift.start };
  const plannedOut = shiftMoment(plannedIn, (minutesOf(shift.end) - minutesOf(shift.start) + 1440) % 1440 || 1440);

  /* Realizado: atrasos/saídas fora do horário. Solicitado: o que o
     profissional pede (quase sempre o previsto; às vezes saiu mais tarde). */
  const kind = (seed >>> 4) % 4;
  const late = 5 + ((seed >>> 8) % 8) * 5;
  const realizedIn = kind === 2 ? plannedIn : shiftMoment(plannedIn, late);
  const realizedOut = kind === 1 ? shiftMoment(plannedOut, -late) : kind === 3 ? plannedOut : shiftMoment(plannedOut, 3);
  const requestedIn = kind === 3 ? shiftMoment(plannedIn, -10) : plannedIn;
  const requestedOut = kind === 2 || kind === 3 ? shiftMoment(plannedOut, 30 + ((seed >>> 12) % 4) * 15) : plannedOut;

  const requestedAt = shiftMoment(
    { date: realizedOut.date, time: realizedOut.time },
    60 + ((seed >>> 16) % 72) * 60 + ((seed >>> 3) % 60)
  );
  if (momentKey(requestedAt) > momentKey(now)) return null;

  const ageDays = (dateFromKey(dateKeyOf(new Date())) - dateFromKey(requestedAt.date)) / 86400000;
  const roll = (seed >>> 20) % 20;
  const status = ageDays <= 4 ? "solicitado" : roll < 12 ? "aprovado" : roll < 17 ? "recusado" : "solicitado";
  const decidedAt = status === "solicitado" ? null : shiftMoment(requestedAt, 180 + (seed % 1200));
  const replies = REPLIES[status] || [""];

  const base = {
    id,
    shift,
    name: shift.name,
    crm: shift.crm,
    sector: shift.sector,
    place: shift.place,
    date: shift.date,
    planned: { in: plannedIn, out: plannedOut },
    realized: { in: realizedIn, out: realizedOut },
    requested: { in: requestedIn, out: requestedOut },
    requestedAt,
    message: MESSAGES[seed % MESSAGES.length],
    status,
    approved: status === "aprovado" ? { in: requestedIn, out: requestedOut } : null,
    reply: replies[seed % replies.length],
    decidedAt,
    decidedBy: decidedAt ? COORDINATOR : null,
  };
  return { ...base, ...overrides[id] };
}

let items = [];
let itemsById = new Map();
function loadItems() {
  const today = new Date();
  const now = { date: dateKeyOf(today), time: `${pad2(today.getHours())}:${pad2(today.getMinutes())}` };
  const from = dateKeyOf(new Date(today.getFullYear(), today.getMonth(), today.getDate() - HISTORY_DAYS));
  items = ShiftData.range(from, now.date)
    .filter((shift) => shift.name)
    .map((shift) => toJustification(shift, now))
    .filter(Boolean)
    .sort((a, b) => momentKey(b.requestedAt).localeCompare(momentKey(a.requestedAt)));
  itemsById = new Map(items.map((item) => [item.id, item]));
}
loadItems();
const itemById = (id) => itemsById.get(id);

function decide(id, status, { approved, reply } = {}) {
  const item = itemById(id);
  if (!item || item.status !== "solicitado") return false;
  const today = new Date();
  overrides[id] = {
    status,
    approved: status === "aprovado" ? approved || item.requested : null,
    reply: reply || "",
    decidedAt: { date: dateKeyOf(today), time: `${pad2(today.getHours())}:${pad2(today.getMinutes())}` },
    decidedBy: COORDINATOR,
  };
  persist();
  return true;
}

/* -------------------------------------------------------------- filtros */
const filtersForm = document.querySelector("[data-justify-filters]");
const sectorsSelect = document.querySelector("#justify-setores");
const professionalsSelect = document.querySelector("#justify-profissionais");

sectorsSelect.replaceChildren(
  ...ShiftData.places.map(({ place, sectors }) => {
    const group = document.createElement("optgroup");
    group.label = place;
    group.append(...sectors.map((sector) => new Option(sector, sector)));
    return group;
  })
);
professionalsSelect.replaceChildren(...ShiftData.professionalNames.map((name) => new Option(name, name)));
[sectorsSelect, professionalsSelect].forEach((select) => select.dispatchEvent(new Event("change")));

function setDefaultPeriod() {
  const today = new Date();
  filtersForm.elements.inicio.value = dateKeyOf(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 30));
  filtersForm.elements.fim.value = dateKeyOf(today);
}

function readFilters() {
  const selected = (select) => new Set(Array.from(select.selectedOptions, (option) => option.value));
  return {
    from: filtersForm.elements.inicio.value,
    to: filtersForm.elements.fim.value,
    sectors: selected(sectorsSelect),
    professionals: selected(professionalsSelect),
    status: filtersForm.elements.situacao.value,
  };
}

function matches(item, filters) {
  if (filters.from && item.date < filters.from) return false;
  if (filters.to && item.date > filters.to) return false;
  if (filters.sectors.size && !filters.sectors.has(item.sector)) return false;
  if (filters.professionals.size && !filters.professionals.has(item.name)) return false;
  if (filters.status !== "todas" && item.status !== filters.status) return false;
  return true;
}

/* ------------------------------------------------------------ resultado */
const tableBody = document.querySelector("[data-justify-body]");
const emptyMessage = document.querySelector("[data-justify-empty]");
const summary = document.querySelector("[data-justify-summary]");
const pagination = document.querySelector("[data-justify-pagination]");
const selectPage = document.querySelector("[data-justify-select-page]");
const actionButtons = document.querySelectorAll("[data-justify-action]");
const scrollArea = document.querySelector("[data-justify-scroll]");

let filters = null;
let results = [];
let page = 1;
/* Seleção: só justificativas pendentes (as respondidas não têm ação). */
const selection = new Set();

function applyFilters() {
  filters = readFilters();
  results = items.filter((item) => matches(item, filters));
  page = 1;
  const visible = new Set(results.map((item) => item.id));
  selection.forEach((id) => visible.has(id) || selection.delete(id));
  render();
}

/* Depois de responder: a linha continua na lista (mesmo que o filtro de
   situação já não a pegue), só com a situação nova. */
function refresh() {
  const visible = new Set(results.map((item) => item.id));
  loadItems();
  results = items.filter((item) => matches(item, filters) || visible.has(item.id));
  selection.forEach((id) => itemById(id)?.status === "solicitado" || selection.delete(id));
  render();
}

const pageCount = () => Math.max(1, Math.ceil(results.length / PAGE_SIZE));
const pageItems = () => results.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

/* Horário na lista: o que vale (aprovado, ou o pedido), com o previsto
   embaixo quando é diferente. */
function timesLabel({ in: entry, out: exit }) {
  return `${entry.time} ~ ${exit.time}`;
}

function rowMarkup(item) {
  const status = STATUS[item.status];
  const pending = item.status === "solicitado";
  const shown = item.approved || item.requested;
  const label = `${item.name}, plantão de ${fullDateFormat.format(dateFromKey(item.date))}, ${item.sector}`;
  const changed = !sameMoment(shown.in, item.planned.in) || !sameMoment(shown.out, item.planned.out);
  return `
    <tr class="pp-search-row" data-justify-id="${item.id}" aria-selected="${selection.has(item.id)}">
      <td class="pp-search-table__check">
        <label class="pp-check${pending ? "" : " pp-check--disabled"}" ${pending ? "" : 'title="Justificativa já respondida"'}>
          <input type="checkbox" class="sr-only" data-justify-select="${item.id}" aria-label="Selecionar justificativa: ${escape(label)}" ${selection.has(item.id) ? "checked" : ""} ${pending ? "" : "disabled"} />
          <pp-icon type="ui" name="check" stroke-width="3"></pp-icon>
        </label>
      </td>
      <td>
        <button type="button" class="pp-search-open" data-justify-open="${item.id}" aria-label="Abrir justificativa: ${escape(label)}">${shortDate(item.requestedAt.date)}</button>
        <span class="pp-search-sub">às ${item.requestedAt.time}</span>
      </td>
      <td>
        <span class="pp-search-pro">
          <span class="pp-search-avatar" aria-hidden="true">${initialsOf(item.name)}</span>
          <span class="min-w-0"><strong class="pp-search-strong" title="${escape(item.name)}">${escape(item.name)}</strong><span class="pp-search-sub">CRM ${escape(item.crm)}</span></span>
        </span>
      </td>
      <td>
        <span class="pp-search-strong tabular-nums">${shortDate(item.date)} · ${timesLabel(shown)}</span>
        <span class="pp-search-sub tabular-nums">${changed ? `Previsto ${timesLabel(item.planned)}` : "Igual ao previsto"}</span>
      </td>
      <td><span class="pp-search-strong" title="${escape(item.sector)}">${escape(item.sector)}</span><span class="pp-search-sub" title="${escape(item.place)}">${escape(item.place)}</span></td>
      <td><span class="pp-search-tag pp-search-tag--${status.tone}">${status.label}</span></td>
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
  pagination.innerHTML = paginationMarkup();
  renderSelection();
}

function renderSelection() {
  const pendingIds = pageItems()
    .filter((item) => item.status === "solicitado")
    .map((item) => item.id);
  const checkedOnPage = pendingIds.filter((id) => selection.has(id)).length;
  selectPage.checked = pendingIds.length > 0 && checkedOnPage === pendingIds.length;
  selectPage.indeterminate = checkedOnPage > 0 && checkedOnPage < pendingIds.length;
  selectPage.disabled = pendingIds.length === 0;
  tableBody.querySelectorAll("[data-justify-id]").forEach((row) => {
    const on = selection.has(row.dataset.justifyId);
    row.setAttribute("aria-selected", String(on));
    row.querySelector("[data-justify-select]").checked = on;
  });
  actionButtons.forEach((button) => (button.disabled = selection.size === 0));

  const number = (value) => value.toLocaleString("pt-BR");
  const start = (page - 1) * PAGE_SIZE;
  const pending = results.filter((item) => item.status === "solicitado").length;
  const range = results.length
    ? `Exibindo <strong>${number(start + 1)}–${number(Math.min(start + PAGE_SIZE, results.length))}</strong> de <strong>${number(results.length)}</strong> ${results.length === 1 ? "justificativa" : "justificativas"}` +
      (pending ? ` · <strong>${number(pending)}</strong> ${pending === 1 ? "pendente" : "pendentes"}` : "")
    : "Nenhuma justificativa encontrada";
  const selected = selection.size
    ? ` · <span class="pp-search-summary__selected">${number(selection.size)} ${selection.size === 1 ? "selecionada" : "selecionadas"}</span> <button type="button" class="pp-search-summary__clear" data-justify-clear-selection>Limpar seleção</button>`
    : "";
  summary.innerHTML = range + selected;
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
  if (!(event.target instanceof Element) || !event.target.closest("[data-justify-clear-selection]")) return;
  selection.clear();
  renderSelection();
  selectPage.focus();
});

selectPage.addEventListener("change", () => {
  pageItems()
    .filter((item) => item.status === "solicitado")
    .forEach((item) => (selectPage.checked ? selection.add(item.id) : selection.delete(item.id)));
  renderSelection();
});

tableBody.addEventListener("change", (event) => {
  const input = event.target instanceof HTMLInputElement ? event.target : null;
  if (!input?.dataset.justifySelect) return;
  if (input.checked) selection.add(input.dataset.justifySelect);
  else selection.delete(input.dataset.justifySelect);
  renderSelection();
});

/* Clicar na linha (fora do checkbox) abre a justificativa. */
tableBody.addEventListener("click", (event) => {
  if (!(event.target instanceof Element) || event.target.closest(".pp-check")) return;
  const row = event.target.closest("[data-justify-id]");
  if (row) openJustification(row.dataset.justifyId);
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

document.querySelector("[data-justify-print]").addEventListener("click", () => window.print());

/* ------------------------------------------------- modal da justificativa */
const modal = document.querySelector("#justify-modal");
const modalForm = modal.querySelector("[data-justify-form]");
const answer = modal.querySelector("[data-justify-answer]");
const decision = modal.querySelector("[data-justify-decision]");
const decideButtons = modal.querySelectorAll("[data-justify-decide]");
const field = (selector) => modal.querySelector(selector);
let openId = null;

/* Endereço /escala/justificativas-de-horario/justificativa/<id>: abre direto. */
const ROUTE = /\/justificativa\/([^/]+)\/?$/;
const basePath = location.pathname.replace(ROUTE, "").replace(/\.html$/, "");

function timeCell(moment, state, item) {
  const otherDay = moment.date !== item.date ? `<span class="pp-justify-times__day">${shortDate(moment.date)}</span>` : "";
  return `<td><span class="pp-justify-time pp-justify-time--${state}">${moment.time}</span>${otherDay}</td>`;
}

function timesMarkup(item) {
  const { planned, realized, requested, approved } = item;
  const differs = (moment, reference) => !sameMoment(moment, reference);
  const rows = [
    ["Previsto", planned.in, "same", planned.out, "same"],
    ["Realizado", realized.in, differs(realized.in, planned.in) ? "late" : "same", realized.out, differs(realized.out, planned.out) ? "late" : "same"],
    ["Solicitado", requested.in, differs(requested.in, realized.in) ? "requested" : "same", requested.out, differs(requested.out, realized.out) ? "requested" : "same"],
  ];
  if (approved) rows.push(["Aprovado", approved.in, "approved", approved.out, "approved"]);
  return rows
    .map(([label, entry, entryState, exit, exitState]) => `<tr><th scope="row">${label}</th>${timeCell(entry, entryState, item)}${timeCell(exit, exitState, item)}</tr>`)
    .join("");
}

function fillModal(item) {
  const status = STATUS[item.status];
  const pending = item.status === "solicitado";
  field("[data-justify-title]").textContent = `Justificativa de ${item.name}`;
  const tag = field("[data-justify-status]");
  tag.className = `pp-search-tag pp-search-tag--${status.tone}`;
  tag.textContent = status.label;
  field("[data-justify-requested]").textContent = `Solicitado por ${item.name} em ${shortDate(item.requestedAt.date)}, às ${item.requestedAt.time}`;
  field("[data-justify-place]").textContent = item.place;
  field("[data-justify-sector]").textContent = item.sector;
  const date = fullDateFormat.format(dateFromKey(item.date));
  field("[data-justify-date]").textContent = date.charAt(0).toUpperCase() + date.slice(1);
  field("[data-justify-shift-link]").href = `/escala/busca/plantao/${encodeURIComponent(item.id)}`;
  field("[data-justify-times]").innerHTML = timesMarkup(item);
  field("[data-justify-message]").textContent = item.message;

  answer.hidden = !pending;
  answer.disabled = !pending;
  decision.hidden = pending;
  /* Respondida: sem ações, fecha pelo X (ou Esc). */
  field("[data-justify-footer]").hidden = !pending;

  if (pending) {
    const form = modalForm.elements;
    form["entrada-data"].value = item.requested.in.date;
    form["entrada-hora"].value = item.requested.in.time;
    form["saida-data"].value = item.requested.out.date;
    form["saida-hora"].value = item.requested.out.time;
    form.resposta.value = "";
  } else {
    const reply = field("[data-justify-reply]");
    reply.textContent = item.reply || "Sem mensagem.";
    reply.classList.toggle("pp-justify-message--empty", !item.reply);
    field("[data-justify-decided]").textContent = `${STATUS[item.status].label} por ${item.decidedBy} em ${shortDate(item.decidedAt.date)}, às ${item.decidedAt.time}`;
  }
}

function openJustification(id, { push = true } = {}) {
  const item = itemById(id);
  if (!item) {
    showToast("Justificativa não encontrada.", { tone: "error" });
    return;
  }
  openId = id;
  fillModal(item);
  if (push && !ROUTE.test(location.pathname)) history.pushState({ justify: id }, "", `${basePath}/justificativa/${encodeURIComponent(id)}`);
  if (!modal.open) modal.showModal();
  /* Foco no próprio diálogo (não no X, que ficava com o contorno de foco). */
  modal.focus({ preventScroll: true });
}

function closeJustification() {
  if (modal.open) modal.close();
}

modal.addEventListener("close", () => {
  const row = openId && tableBody.querySelector(`[data-justify-open="${CSS.escape(openId)}"]`);
  openId = null;
  if (ROUTE.test(location.pathname)) {
    if (history.state?.justify) history.back();
    else history.replaceState(null, "", basePath);
  }
  row?.focus({ preventScroll: true });
});

modal.querySelectorAll("[data-justify-close]").forEach((button) => button.addEventListener("click", closeJustification));

window.addEventListener("popstate", () => {
  const match = location.pathname.match(ROUTE);
  if (match) openJustification(decodeURIComponent(match[1]), { push: false });
  else if (modal.open) {
    openId = null;
    modal.close();
  }
});

decideButtons.forEach((button) =>
  button.addEventListener("click", () => {
    const item = itemById(openId);
    if (!item) return;
    const status = button.dataset.justifyDecide;
    const form = modalForm.elements;
    const reply = form.resposta.value.trim();
    let approved = null;
    if (status === "aprovado") {
      const fields = ["entrada-data", "entrada-hora", "saida-data", "saida-hora"].map((name) => form[name]);
      const missing = fields.find((input) => !input.value);
      if (missing) {
        showToast("Informe a data e o horário de entrada e de saída.", { tone: "error" });
        missing.focus();
        return;
      }
      approved = {
        in: { date: form["entrada-data"].value, time: form["entrada-hora"].value },
        out: { date: form["saida-data"].value, time: form["saida-hora"].value },
      };
      if (momentKey(approved.out) <= momentKey(approved.in)) {
        showToast("A saída precisa ser depois da entrada.", { tone: "error" });
        form["saida-hora"].focus();
        return;
      }
    }
    decide(item.id, status, { approved, reply });
    selection.delete(item.id);
    closeJustification();
    refresh();
    showToast(status === "aprovado" ? `Justificativa de ${item.name} aprovada.` : `Justificativa de ${item.name} recusada.`);
  })
);

/* --------------------------------- Aprovar / Recusar em massa (confirmar) */
const confirmModal = document.querySelector("#justify-confirm-modal");
let confirmAction = null;

const CONFIRM_TEXTS = {
  aprovado: {
    title: "Aprovar justificativas",
    heading: (count) => `Aprovar ${count} ${count === 1 ? "justificativa" : "justificativas"}?`,
    text: "Os horários de entrada e saída passam a ser os que cada profissional pediu. Para ajustar um horário antes de aprovar, abra a justificativa.",
    accept: "Aprovar",
    danger: false,
  },
  recusado: {
    title: "Recusar justificativas",
    heading: (count) => `Recusar ${count} ${count === 1 ? "justificativa" : "justificativas"}?`,
    text: "Os horários continuam como foram registrados e os profissionais são avisados. Para deixar uma mensagem, abra a justificativa.",
    accept: "Recusar",
    danger: true,
  },
};

function openConfirm(action) {
  const texts = CONFIRM_TEXTS[action];
  confirmAction = action;
  confirmModal.querySelector("[data-justify-confirm-title]").textContent = texts.title;
  confirmModal.querySelector("[data-justify-confirm-heading]").textContent = texts.heading(selection.size);
  confirmModal.querySelector("[data-justify-confirm-text]").textContent = texts.text;
  confirmModal.querySelector("[data-justify-confirm-label]").textContent = texts.accept;
  confirmModal.querySelector("[data-justify-confirm-accept]").classList.toggle("pp-btn--red", texts.danger);
  confirmModal.showModal();
}

confirmModal.querySelectorAll("[data-justify-confirm-cancel]").forEach((button) => button.addEventListener("click", () => confirmModal.close()));
confirmModal.querySelector("[data-justify-confirm-form]").addEventListener("submit", () => {
  const done = [...selection].filter((id) => decide(id, confirmAction)).length;
  selection.clear();
  refresh();
  showToast(
    `${done} ${done === 1 ? "justificativa" : "justificativas"} ${confirmAction === "aprovado" ? (done === 1 ? "aprovada" : "aprovadas") : done === 1 ? "recusada" : "recusadas"}.`
  );
});

actionButtons.forEach((button) => button.addEventListener("click", () => openConfirm(button.dataset.justifyAction)));

/* ---------------------------------------------------------------- início */
setDefaultPeriod();
applyFilters();
const initial = location.pathname.match(ROUTE);
if (initial) openJustification(decodeURIComponent(initial[1]), { push: false });

/* Plantões alterados em outra aba (semanal, mensal, busca), ou respostas
   dadas em outra aba: recarrega. */
ShiftData.onChange(refresh);
window.addEventListener("storage", (event) => {
  if (event.key !== STORAGE_KEY && event.key !== null) return;
  overrides = loadOverrides();
  refresh();
});
})();
