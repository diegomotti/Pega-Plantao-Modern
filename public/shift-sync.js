/* Escala › Sincronização de plantões (escala/sincronizacao-de-plantoes.html).

   Igual à tela atual (alpha.pegaplantao.com.br/Escala/Sincronizar): um setor
   "cópia" espelha a escala de um setor "original". O coordenador escolhe o
   setor da cópia e o período e segue três passos:

   1. Buscar plantões: compara os plantões do original com os da cópia. Cada
      linha tem uma situação: Novo (criar na cópia), Atualizado (horário,
      duração ou profissional mudaram), Excluído (saiu do original, ou foi
      movido/excluído lá) ou Sem alteração. Campos alterados aparecem em azul,
      com o valor atual e o novo ao passar o mouse; mudanças de tipo e valor
      aparecem em amarelo e não são aplicadas (como na tela atual).
   2. Validar dados: confere cada linha com alteração; as com problema ganham
      a ocorrência (ex.: conflito de horário do profissional).
   3. Sincronizar dados válidos: depois de confirmar, aplica as linhas
      válidas; as que deram certo saem da lista e fica o resumo (enviados,
      criados, atualizados, excluídos, com erro).

   Trocar o setor depois de buscar limpa o resultado. "Limpar e refazer" volta
   ao início mantendo o setor e o período.

   Os dados são de exemplo: os pares original → cópia usam os setores de
   shift-data.js e os plantões do original vêm de lá; a diferença na cópia é
   gerada de forma determinística. O que foi sincronizado fica salvo no
   navegador (localStorage "pp-sincronizacao") e aparece como Sem alteração na
   próxima busca. */

(() => {
const STORAGE_KEY = "pp-sincronizacao";
const VALIDATE_DELAY = 45;
const APPLY_DELAY = 70;

const places = ShiftData.places;
const sectorAt = (placeIndex, sectorIndex) => ({ place: places[placeIndex]?.place, sector: places[placeIndex]?.sectors[sectorIndex] });
/* Pares de exemplo: cópia ← original. */
const PAIRS = [
  { copy: sectorAt(1, 2), original: sectorAt(0, 3) },
  { copy: sectorAt(2, 0), original: sectorAt(0, 1) },
  { copy: sectorAt(1, 0), original: sectorAt(0, 0) },
]
  /* Com locais e setores do cadastro, alguns pares podem não existir. */
  .filter((pair) => pair.copy.sector && pair.original.sector && pair.copy.sector !== pair.original.sector)
  .map((pair, index) => ({ ...pair, id: `par-${index + 1}` }));

const STATUS = {
  new: { label: "Novo", tone: "green", action: "criar" },
  updated: { label: "Atualizado", tone: "blue", action: "atualizar" },
  deleted: { label: "Excluído", tone: "red", action: "excluir" },
  originalMoved: { label: "Original movido", tone: "yellow", action: "excluir" },
  originalDeleted: { label: "Original excluído", tone: "red", action: "excluir" },
  equal: { label: "Sem alteração", tone: "gray", action: null },
};
const CHIPS = [
  { id: "todos", label: "Todos", match: () => true },
  { id: "novos", label: "Novos", match: (row) => row.status === "new" },
  { id: "atualizados", label: "Atualizados", match: (row) => row.status === "updated" },
  { id: "excluidos", label: "Excluídos", match: (row) => STATUS[row.status].action === "excluir" },
  { id: "sem-alteracao", label: "Sem alteração", match: (row) => row.status === "equal" },
  { id: "com-erro", label: "Com erro", match: (row) => row.errors.length > 0, afterValidation: true },
];
const ERRORS = {
  create: ["O profissional já tem outro plantão nesse horário.", "O profissional não está vinculado ao setor da cópia."],
  delete: ["O plantão da cópia já tem registro de entrada e não pode ser excluído."],
};
const FIELD_LABEL = { start: "Início", duration: "Duração", name: "Profissional", type: "Tipo", value: "Valor" };
const IGNORED_FIELDS = new Set(["type", "value"]);
const NO_PROFESSIONAL = "Sem profissional";

const pad2 = (number) => String(number).padStart(2, "0");
const dateKeyOf = (date) => `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
const dateFromKey = (key) => new Date(`${key}T00:00:00`);
const addDays = (key, days) => {
  const date = dateFromKey(key);
  date.setDate(date.getDate() + days);
  return dateKeyOf(date);
};
const shortDate = (key) => dateFromKey(key).toLocaleDateString("pt-BR");
const minutesOf = (time) => {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};
const timeOf = (minutes) => {
  const inDay = ((minutes % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(inDay / 60))}:${pad2(inDay % 60)}`;
};
const durationOf = (start, end) => {
  const minutes = (minutesOf(end) - minutesOf(start) + 1440) % 1440 || 1440;
  return `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`;
};
const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const moneyOf = (value) => (value || value === 0 ? money.format(value) : "-");
const escape = (value) =>
  String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function hash(text) {
  let value = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

function loadSynced() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch {
    return {};
  }
}
function saveSynced(pairId, ids) {
  const synced = loadSynced();
  synced[pairId] = [...new Set([...(synced[pairId] || []), ...ids])];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(synced));
  } catch {
    /* sem localStorage: vale só nesta página */
  }
}

/* ------------------------------------------------------------ comparação
   Cada plantão do original vira uma linha. A situação (e o que a cópia tem
   hoje) sai de um sorteio fixo por plantão; alguns dias também têm um
   plantão só na cópia (Excluído). Linhas já sincronizadas: Sem alteração. */
function compare(pair, from, to) {
  const synced = new Set(loadSynced()[pair.id] || []);
  const rows = [];

  ShiftData.range(from, to, [pair.original.sector]).forEach((shift) => {
    const id = `${shift.date}-${shift.ref}`;
    const seed = hash(`${pair.id}|${id}`);
    const roll = seed % 100;
    const next = {
      date: shift.date,
      start: shift.start,
      end: shift.end,
      name: shift.name || "",
      type: shift.type,
      value: shift.value,
      checkin: shift.checkin,
      checkout: shift.checkout,
      comment: shift.comment,
    };
    let status = roll < 58 ? "equal" : roll < 74 ? "updated" : roll < 88 ? "new" : roll < 94 ? "originalMoved" : roll < 98 ? "originalDeleted" : "equal";
    if (synced.has(id)) status = "equal";

    const changes = {};
    if (status === "updated") {
      const kind = (seed >>> 8) % 3;
      if (kind === 0) changes.start = { current: timeOf(minutesOf(next.start) - 60), next: next.start };
      if (kind === 1) {
        const others = ShiftData.professionalNames.filter((name) => name !== next.name);
        changes.name = { current: others[(seed >>> 12) % others.length], next: next.name || NO_PROFESSIONAL };
      }
      if (kind === 2) changes.duration = { current: durationOf(next.start, timeOf(minutesOf(next.end) - 120)), next: durationOf(next.start, next.end) };
      /* Às vezes o tipo ou o valor também mudaram: aparecem, mas não são aplicados. */
      if ((seed >>> 16) % 4 === 0) changes.value = { current: moneyOf(Math.round(next.value * 0.9)), next: moneyOf(next.value) };
      if ((seed >>> 18) % 5 === 0) changes.type = { current: next.type === "Noturno" ? "Plantão" : "Noturno", next: next.type };
    }
    rows.push({ id, status, data: next, changes, seed });
  });

  /* Plantões só da cópia (saíram do original). */
  for (let key = from; key <= to; key = addDays(key, 1)) {
    const seed = hash(`${pair.id}|extra|${key}`);
    if (seed % 9 !== 0) continue;
    const id = `${key}-copia`;
    const start = ["07:00", "13:00", "19:00"][(seed >>> 5) % 3];
    const end = timeOf(minutesOf(start) + (start === "19:00" ? 720 : 360));
    rows.push({
      id,
      status: synced.has(id) ? "equal" : "deleted",
      data: {
        date: key,
        start,
        end,
        name: ShiftData.professionalNames[(seed >>> 9) % ShiftData.professionalNames.length],
        type: start === "19:00" ? "Noturno" : "Plantão",
        value: start === "19:00" ? 1440 : 720,
      },
      changes: {},
      seed,
    });
  }

  return rows
    .sort((a, b) => `${a.data.date}T${a.data.start}`.localeCompare(`${b.data.date}T${b.data.start}`))
    .map((row, index) => ({ ...row, number: index + 1, validated: false, errors: [] }));
}

/* Validação de exemplo: ~1 em 7 linhas com alteração dá erro. */
function validateRow(row) {
  const action = STATUS[row.status].action;
  if (!action || (row.seed >>> 22) % 7 !== 0) return [];
  const list = action === "excluir" ? ERRORS.delete : ERRORS.create;
  return [list[(row.seed >>> 3) % list.length]];
}

/* ---------------------------------------------------------------- estado */
const PHASE = { idle: 0, found: 1, validating: 2, validated: 3, applying: 4, applied: 5 };
let phase = PHASE.idle;
let pair = null;
let rows = [];
let chip = "todos";
let report = null;

const filtersForm = document.querySelector("[data-sync-filters]");
const sectorSelect = document.querySelector("#sync-setor");
const searchButton = document.querySelector("[data-sync-search]");
const intro = document.querySelector("[data-sync-intro]");
const result = document.querySelector("[data-sync-result]");
const title = document.querySelector("[data-sync-title]");
const summary = document.querySelector("[data-sync-summary]");
const steps = document.querySelector("[data-sync-steps]");
const chipsBar = document.querySelector("[data-sync-chips]");
const tableBody = document.querySelector("[data-sync-body]");
const emptyMessage = document.querySelector("[data-sync-empty]");
const resetButton = document.querySelector("[data-sync-reset]");
const validateButton = document.querySelector("[data-sync-validate]");
const applyButton = document.querySelector("[data-sync-apply]");
const progress = document.querySelector("[data-sync-progress]");
const progressBar = document.querySelector("[data-sync-progress-bar]");
const progressFill = document.querySelector("[data-sync-progress-fill]");
const progressText = document.querySelector("[data-sync-progress-text]");
const reportBox = document.querySelector("[data-sync-report]");
const reportList = document.querySelector("[data-sync-report-list]");

/* Setores da cópia, agrupados pelo local. */
const byPlace = new Map();
PAIRS.forEach((entry) => byPlace.set(entry.copy.place, [...(byPlace.get(entry.copy.place) || []), entry]));
byPlace.forEach((entries, place) => {
  const header = new Option(place, "", false, false);
  header.disabled = true;
  header.dataset.selectGroup = "";
  sectorSelect.append(header, ...entries.map((entry) => new Option(entry.copy.sector, entry.id)));
});
sectorSelect.dispatchEvent(new Event("change"));

/* Período padrão: os últimos 30 dias, como nos outros filtros. */
setLastDays(filtersForm.elements.inicio, filtersForm.elements.fim);

const syncable = () => rows.filter((row) => STATUS[row.status].action);
const validRows = () => syncable().filter((row) => row.validated && row.errors.length === 0);
const errorRows = () => rows.filter((row) => row.errors.length > 0);
const busy = () => phase === PHASE.validating || phase === PHASE.applying;

/* ---------------------------------------------------------------- tela */
function cell(row, field, text) {
  const change = row.changes[field];
  if (!change) return escape(text);
  const ignored = IGNORED_FIELDS.has(field);
  return `<span class="pp-sync-diff${ignored ? " pp-sync-diff--ignored" : ""}" tabindex="0" aria-describedby="sync-diff-tip"
    data-diff-label="${escape(FIELD_LABEL[field])}" data-diff-current="${escape(change.current)}" data-diff-next="${escape(change.next)}"${ignored ? " data-diff-ignored" : ""}>${escape(text)}</span>`;
}

function rowMarkup(row) {
  const status = STATUS[row.status];
  const { data } = row;
  const checks =
    data.checkin || data.checkout
      ? `<span class="pp-content-strong tabular-nums">${data.checkin || "--:--"} ~ ${data.checkout || "--:--"}</span>`
      : '<span class="text-muted">-</span>';
  const comment = data.comment ? `<span class="pp-content-sub" title="${escape(data.comment)}">${escape(data.comment)}</span>` : "";
  let occurrence = '<span class="text-muted">-</span>';
  if (row.errors.length) occurrence = `<span class="pp-sync-error">${row.errors.map(escape).join("<br />")}</span>`;
  else if (row.validated && status.action) occurrence = '<span class="pp-sync-ok">Pronto para sincronizar</span>';
  const classes = ["pp-content-row", "pp-sync-row"];
  if (!status.action) classes.push("pp-sync-row--equal");
  if (row.errors.length) classes.push("pp-sync-row--error");
  if (row.processing) classes.push("pp-sync-row--processing");
  return `
    <tr class="${classes.join(" ")}" data-sync-row="${row.id}">
      <td class="text-muted tabular-nums">${row.number}</td>
      <td>
        <span class="pp-content-strong tabular-nums">${shortDate(data.date)}</span>
        <span class="pp-content-sub tabular-nums">${cell(row, "start", data.start)}</span>
      </td>
      <td class="tabular-nums">${cell(row, "duration", durationOf(data.start, data.end))}</td>
      <td><span class="pp-content-strong${data.name ? "" : " text-muted"}">${cell(row, "name", data.name || NO_PROFESSIONAL)}</span></td>
      <td>${cell(row, "type", data.type)}</td>
      <td class="tabular-nums">${cell(row, "value", moneyOf(data.value))}</td>
      <td>${checks}${comment}</td>
      <td><span class="pp-content-tag pp-content-tag--${status.tone}">${status.label}</span></td>
      <td>${occurrence}</td>
    </tr>`;
}

function renderChips() {
  const validated = phase >= PHASE.validated;
  chipsBar.innerHTML = CHIPS.filter((entry) => !entry.afterValidation || validated)
    .map((entry) => {
      const count = rows.filter(entry.match).length;
      const on = chip === entry.id;
      return `<button type="button" class="pp-sync-chip${entry.id === "com-erro" && count ? " pp-sync-chip--error" : ""}" aria-pressed="${on}" data-chip="${entry.id}" ${count || entry.id === "todos" ? "" : "disabled"}>
        ${entry.label}<span class="pp-sync-chip__count">${count.toLocaleString("pt-BR")}</span>
      </button>`;
    })
    .join("");
  chipsBar.hidden = phase === PHASE.applied && rows.length === 0;
}

function renderSteps() {
  const state = (step) => {
    if (step === "buscar") return phase >= PHASE.found ? "done" : "current";
    if (step === "validar") return phase >= PHASE.validated ? "done" : phase >= PHASE.found ? "current" : "todo";
    return phase === PHASE.applied ? "done" : phase >= PHASE.validated ? "current" : "todo";
  };
  steps.querySelectorAll("[data-step]").forEach((item) => {
    const value = state(item.dataset.step);
    item.dataset.state = value;
    if (value === "current") item.setAttribute("aria-current", "step");
    else item.removeAttribute("aria-current");
  });
}

function renderSummary() {
  const number = (value) => value.toLocaleString("pt-BR");
  const changed = syncable().length;
  if (phase === PHASE.applied) {
    summary.innerHTML = rows.length
      ? `<strong class="text-red-700">${number(rows.length)}</strong> ${rows.length === 1 ? "plantão não foi sincronizado" : "plantões não foram sincronizados"}. Corrija as ocorrências e busque de novo.`
      : "Todos os plantões válidos foram sincronizados.";
    return;
  }
  let text = `<strong>${number(rows.length)}</strong> ${rows.length === 1 ? "plantão encontrado" : "plantões encontrados"} · <strong>${number(changed)}</strong> com alteração`;
  if (phase >= PHASE.validated) {
    const errors = errorRows().length;
    text += ` · <strong class="text-green-700">${number(validRows().length)}</strong> ${validRows().length === 1 ? "válido" : "válidos"}`;
    text += ` · <strong class="${errors ? "text-red-700" : ""}">${number(errors)}</strong> com erro`;
  }
  summary.innerHTML = text;
}

function renderTable() {
  const entry = CHIPS.find(({ id }) => id === chip) || CHIPS[0];
  const visible = rows.filter(entry.match);
  tableBody.innerHTML = visible.map(rowMarkup).join("");
  emptyMessage.hidden = visible.length > 0;
  emptyMessage.textContent =
    phase === PHASE.applied && rows.length === 0
      ? "Plantões sincronizados com sucesso."
      : rows.length === 0
        ? "Nenhum plantão encontrado no período selecionado."
        : "Nenhum plantão nesta situação.";
}

function render() {
  intro.hidden = phase !== PHASE.idle;
  result.hidden = phase === PHASE.idle;
  if (phase === PHASE.idle) return;
  title.textContent =
    phase === PHASE.applied ? (rows.length ? "Plantões não sincronizados" : "Plantões sincronizados com sucesso") : "Resumo dos plantões a sincronizar";
  renderSteps();
  renderSummary();
  renderChips();
  renderTable();

  const hasChanges = syncable().length > 0;
  validateButton.hidden = phase === PHASE.applied;
  applyButton.hidden = phase === PHASE.applied;
  validateButton.disabled = busy() || !hasChanges;
  applyButton.disabled = busy() || phase < PHASE.validated || validRows().length === 0;
  resetButton.disabled = phase === PHASE.applying;
  resetButton.lastChild.textContent = phase === PHASE.applied ? "Nova sincronização" : "Limpar e refazer";
  searchButton.disabled = busy();
  sectorSelect.disabled = phase === PHASE.applying;
  filtersForm.querySelectorAll("input").forEach((input) => (input.disabled = phase === PHASE.applying));
  result.toggleAttribute("aria-busy", busy());
}

function setProgress(done, total, text) {
  const percent = total ? Math.round((done / total) * 100) : 0;
  progress.hidden = false;
  progressFill.style.width = `${percent}%`;
  progressBar.setAttribute("aria-valuenow", String(percent));
  progressText.textContent = text;
}

function renderReport() {
  reportBox.hidden = !report;
  if (!report) return;
  const items = [
    ["Enviados", report.sent],
    ["Criados", report.created],
    ["Atualizados", report.updated],
    ["Excluídos", report.deleted],
    ["Com erro", report.errors],
  ];
  reportBox.classList.toggle("pp-sync-report--warning", report.errors > 0);
  reportList.innerHTML = items
    .map(([label, value]) => `<div><dt>${label}</dt><dd>${value.toLocaleString("pt-BR")}</dd></div>`)
    .join("");
}

/* --------------------------------------------------------------- passos */
function currentPair() {
  return PAIRS.find((entry) => entry.id === sectorSelect.value) || null;
}

function reset() {
  phase = PHASE.idle;
  rows = [];
  report = null;
  chip = "todos";
  progress.hidden = true;
  renderReport();
  render();
}

filtersForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const { inicio, fim } = filtersForm.elements;
  if (!sectorSelect.value) {
    showToast("Selecione o setor da cópia.", { tone: "error" });
    filtersForm.querySelector("[data-select-trigger]")?.focus();
    return;
  }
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
  pair = currentPair();
  const originalName = document.querySelector("[data-sync-original]");
  const copyName = document.querySelector("[data-sync-copy]");
  originalName.textContent = originalName.title = `${pair.original.place} – ${pair.original.sector}`;
  copyName.textContent = copyName.title = `${pair.copy.place} – ${pair.copy.sector}`;
  rows = compare(pair, inicio.value, fim.value);
  report = null;
  chip = "todos";
  progress.hidden = true;
  phase = PHASE.found;
  renderReport();
  render();
  showToast(rows.length ? "Plantões encontrados." : "Nenhum plantão encontrado no período selecionado.", { tone: rows.length ? "success" : "warning" });
});

/* Trocar o setor depois de buscar: o resultado era de outro par, limpa. */
sectorSelect.addEventListener("change", () => {
  if (phase !== PHASE.idle && pair && sectorSelect.value !== pair.id) reset();
});

resetButton.addEventListener("click", reset);

validateButton.addEventListener("click", async () => {
  const list = syncable();
  if (!list.length || busy()) return;
  phase = PHASE.validating;
  list.forEach((row) => Object.assign(row, { validated: false, errors: [] }));
  render();
  for (const [index, row] of list.entries()) {
    setProgress(index, list.length, `${index} de ${list.length} plantões validados`);
    await wait(VALIDATE_DELAY);
    row.errors = validateRow(row);
    row.validated = true;
  }
  setProgress(list.length, list.length, `${list.length} de ${list.length} plantões validados`);
  phase = PHASE.validated;
  render();
  const errors = errorRows().length;
  showToast(errors ? `Validação concluída: ${errors} ${errors === 1 ? "plantão com erro" : "plantões com erro"}.` : "Todos os plantões têm dados válidos.", { tone: errors ? "error" : "success" });
});

/* Confirmação */
const confirmModal = document.querySelector("#sync-confirm-modal");
applyButton.addEventListener("click", () => {
  const list = validRows();
  const count = (action) => list.filter((row) => STATUS[row.status].action === action).length;
  confirmModal.querySelector("[data-sync-confirm-heading]").textContent = `Sincronizar ${list.length} ${list.length === 1 ? "plantão" : "plantões"} com a cópia?`;
  confirmModal.querySelector("[data-sync-confirm-list]").innerHTML = [
    [count("criar"), "criado", "criados"],
    [count("atualizar"), "atualizado", "atualizados"],
    [count("excluir"), "excluído", "excluídos"],
  ]
    .filter(([value]) => value)
    .map(([value, one, many]) => `<li><strong>${value}</strong> ${value === 1 ? `será ${one}` : `serão ${many}`} em ${escape(pair.copy.sector)}</li>`)
    .join("");
  const errors = errorRows().length;
  const warning = confirmModal.querySelector("[data-sync-confirm-warning]");
  warning.hidden = errors === 0;
  warning.textContent = `${errors} ${errors === 1 ? "plantão com erro não será sincronizado" : "plantões com erro não serão sincronizados"}. Recomendamos ajustar os dados antes de prosseguir.`;
  confirmModal.showModal();
});
confirmModal.querySelectorAll("[data-sync-confirm-cancel]").forEach((button) => button.addEventListener("click", () => confirmModal.close()));

confirmModal.querySelector("[data-sync-confirm-form]").addEventListener("submit", async () => {
  const list = validRows();
  phase = PHASE.applying;
  report = { sent: list.length, created: 0, updated: 0, deleted: 0, errors: errorRows().length };
  /* Durante a sincronização a lista mostra só o que vai ser aplicado. */
  rows = rows.filter((row) => list.includes(row) || row.errors.length);
  chip = "todos";
  render();
  const done = [];
  for (const [index, row] of list.entries()) {
    setProgress(index, list.length, `${index} de ${list.length} plantões sincronizados`);
    row.processing = true;
    renderTable();
    await wait(APPLY_DELAY);
    const action = STATUS[row.status].action;
    report[action === "criar" ? "created" : action === "atualizar" ? "updated" : "deleted"] += 1;
    done.push(row.id);
    rows = rows.filter((item) => item !== row);
    renderTable();
  }
  saveSynced(pair.id, done);
  setProgress(list.length, list.length, `${list.length} de ${list.length} plantões sincronizados`);
  phase = PHASE.applied;
  progress.hidden = true;
  renderReport();
  render();
  showToast(`${done.length} ${done.length === 1 ? "plantão sincronizado" : "plantões sincronizados"}.`);
});

chipsBar.addEventListener("click", (event) => {
  const button = event.target instanceof Element ? event.target.closest("[data-chip]") : null;
  if (!button || button.disabled) return;
  chip = button.dataset.chip;
  renderChips();
  renderTable();
});

/* --------------------------------------- balão "atual × nova" dos campos */
const tip = document.querySelector("#sync-diff-tip");
function showTip(target) {
  const ignored = target.hasAttribute("data-diff-ignored");
  tip.innerHTML = `<strong class="pp-sync-diff-tip__title">${escape(target.dataset.diffLabel)}</strong>
    <span><span class="opacity-70">Atual na cópia:</span> ${escape(target.dataset.diffCurrent)}</span>
    <span><span class="opacity-70">Novo, do original:</span> ${escape(target.dataset.diffNext)}</span>
    ${ignored ? '<span class="pp-sync-diff-tip__note">Essa alteração não será aplicada.</span>' : ""}`;
  tip.hidden = false;
  const rect = target.getBoundingClientRect();
  const width = tip.offsetWidth;
  const left = Math.min(Math.max(rect.left + rect.width / 2 - width / 2, 8), window.innerWidth - width - 8);
  const below = rect.bottom + 8 + tip.offsetHeight < window.innerHeight;
  tip.style.left = `${left}px`;
  tip.style.top = `${below ? rect.bottom + 8 : rect.top - tip.offsetHeight - 8}px`;
}
const hideTip = () => (tip.hidden = true);
tableBody.addEventListener("mouseover", (event) => {
  const target = event.target instanceof Element ? event.target.closest("[data-diff-label]") : null;
  if (target) showTip(target);
});
tableBody.addEventListener("mouseout", (event) => {
  if (event.target instanceof Element && event.target.closest("[data-diff-label]")) hideTip();
});
tableBody.addEventListener("focusin", (event) => {
  const target = event.target instanceof Element ? event.target.closest("[data-diff-label]") : null;
  if (target) showTip(target);
});
tableBody.addEventListener("focusout", hideTip);
document.querySelector("[data-sync-scroll]").addEventListener("scroll", hideTip, { passive: true });

/* A página rola inteira: o balão de diferença some ao rolar. */
document.querySelector("[data-sync-scroller]").addEventListener("scroll", hideTip, { passive: true });
document.addEventListener("keydown", (event) => event.key === "Escape" && hideTip());

/* Sair no meio da sincronização: avisa. */
window.addEventListener("beforeunload", (event) => {
  if (phase === PHASE.applying) event.preventDefault();
});

render();
})();
