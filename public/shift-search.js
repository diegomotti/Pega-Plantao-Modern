/* Escala › Busca (escala/busca.html).

   Igual à busca atual (alpha.pegaplantao.com.br/BuscaPlantoes): filtros por
   período, hora, duração, dias da semana, setores, profissionais, condição,
   anúncio, tipo e pagamento; resultado paginado (25 por página) com seleção
   (vale entre páginas) e ações em massa: Alterar e Alterar anúncio (modal em
   massa, mass-shift-modal.js), Marcar como pago e Apagar (confirmação) e
   Imprimir. Clicar num plantão abre o "Alterar Plantão" (shift-modal.js).
   Os dados são de exemplo, gerados aqui. */

/* IIFE: os outros scripts da página (shift-modal.js…) são clássicos e
   compartilham o escopo global; aqui nada vaza para ele. */
(() => {
const PAGE_SIZE = 25;
const SEARCH_PLACES = [
  {
    place: "HMPP - Hospital e Maternidade Pega Plantão",
    sectors: ["Setor Omar Philips", "Setor Pediatria Delicada II", "Setor UTI Neonatal", "Setor Cardiologia"],
  },
  {
    place: "Hospital Volatile Informática",
    sectors: ["Ambulatório de Especialidades", "Laboratório de Análises Clínicas", "UTI Cardiológica", "Gastroenterologia", "Unidade de Dor"],
  },
  { place: "Maternidade Sanga Puitã", sectors: ["Centro Obstétrico", "Alojamento Conjunto", "Berçário"] },
];
const SEARCH_PROFESSIONALS = [
  ["Alfonso Calzoni", "78901/BA"],
  ["Alena Septimus", "33445/MT"],
  ["Aspen Korsgaard", "23456/RJ"],
  ["Chance Workman", "73849/MS"],
  ["Gretchen Dias", "53900/MS"],
  ["Gretchen George", "89387/MS"],
  ["Gretchen Vaccaro", "91891/MS"],
  ["Hanna Donin", "90630/MS"],
  ["Jaxson Rosser", "44120/SP"],
  ["Kaylynn Vetrovs", "61732/PR"],
  ["Nolan Lubin", "28455/MS"],
  ["Skylar Saris", "70218/GO"],
  ["Tiana Herwitz", "35570/MS"],
];
const SHIFT_TIMES = [
  ["07:00", "19:00"],
  ["19:00", "07:00"],
  ["07:00", "13:00"],
  ["13:00", "19:00"],
  ["08:00", "12:00"],
];
const CONDITIONS = {
  preenchido: { label: "Preenchido", tone: "green" },
  furo: { label: "Furo", tone: "red" },
  cobertura: { label: "Cobertura", tone: "blue" },
};

const currencyFormat = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const weekdayFormat = new Intl.DateTimeFormat("pt-BR", { weekday: "long" });
const fullDateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "full" });
const pad2 = (number) => String(number).padStart(2, "0");
const dateKeyOf = (date) => `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
const dateFromKey = (key) => new Date(`${key}T00:00:00`);
const minutesOf = (time) => {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};
const durationOf = (shift) => (minutesOf(shift.end) - minutesOf(shift.start) + 1440) % 1440 || 1440;
const formatDuration = (minutes) => `${pad2(Math.floor(minutes / 60))}h${minutes % 60 ? pad2(minutes % 60) : ""}`;
const initialsOf = (name) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

/* Tipos de plantão: as mesmas opções (e cores) do select Tipo do modal. */
const typeSelect = document.querySelector("#shift-type");
const SHIFT_TYPES = Array.from(typeSelect.options).map((option) => ({ name: option.text, color: option.dataset.color }));
const typeColor = (name) => SHIFT_TYPES.find((type) => type.name === name)?.color || "var(--pp-palette-gray-300)";

/* --------------------------------------------------- dados de exemplo */
function seededRandom(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function buildExampleShifts() {
  const random = seededRandom(2026);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const allSectors = SEARCH_PLACES.flatMap(({ place, sectors }) => sectors.map((sector) => ({ place, sector })));
  const today = new Date();
  const first = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 14);
  const list = [];
  for (let day = 0; day < 60; day += 1) {
    const date = new Date(first.getFullYear(), first.getMonth(), first.getDate() + day);
    const key = dateKeyOf(date);
    const weekend = date.getDay() === 0 || date.getDay() === 6;
    const count = 4 + Math.floor(random() * 5);
    for (let index = 0; index < count; index += 1) {
      const { place, sector } = pick(allSectors);
      const [start, end] = pick(SHIFT_TIMES);
      const roll = random();
      const condition = roll < 0.72 ? "preenchido" : roll < 0.86 ? "furo" : "cobertura";
      const [name, crm] = pick(SEARCH_PROFESSIONALS);
      const [fixedName] = condition === "cobertura" ? pick(SEARCH_PROFESSIONALS) : [name];
      const hours = durationOf({ start, end }) / 60;
      const type = start === "19:00" ? "Noturno" : weekend ? "Fim de semana" : random() < 0.5 ? "CH Clínico" : "Plantão";
      list.push({
        id: `${key}-${index}`,
        place,
        sector,
        date: key,
        start,
        end,
        type,
        value: Math.round(hours * (100 + Math.floor(random() * 10) * 2.5) * 100) / 100,
        name: condition === "furo" ? "" : name,
        crm: condition === "furo" ? "" : crm,
        fixedName,
        situation: "Designado",
        condition,
        announced: condition === "furo" ? random() < 0.6 : random() < 0.05,
        paid: condition !== "furo" && date < today && random() < 0.5,
      });
    }
  }
  return list.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
}

let shifts = buildExampleShifts();
const shiftById = (id) => shifts.find((shift) => shift.id === id);

/* -------------------------------------------------------------- filtros */
const filtersForm = document.querySelector("[data-search-filters]");
const sectorsSelect = document.querySelector("#busca-setores");
const professionalsSelect = document.querySelector("#busca-profissionais");
const typesSelect = document.querySelector("#busca-tipo");

sectorsSelect.replaceChildren(
  ...SEARCH_PLACES.map(({ place, sectors }) => {
    const group = document.createElement("optgroup");
    group.label = place;
    group.append(...sectors.map((sector) => new Option(sector, sector)));
    return group;
  })
);
professionalsSelect.replaceChildren(...SEARCH_PROFESSIONALS.map(([name]) => new Option(name, name)));
typesSelect.replaceChildren(
  ...SHIFT_TYPES.map(({ name, color }) => {
    const option = new Option(name, name);
    option.dataset.color = color;
    return option;
  })
);
[sectorsSelect, professionalsSelect, typesSelect].forEach((select) => select.dispatchEvent(new Event("change")));

function setDefaultPeriod() {
  const today = new Date();
  filtersForm.elements.inicio.value = dateKeyOf(today);
  filtersForm.elements.fim.value = dateKeyOf(new Date(today.getFullYear(), today.getMonth() + 1, today.getDate()));
}

function readFilters() {
  const form = filtersForm.elements;
  const selected = (select) => new Set(Array.from(select.selectedOptions, (option) => option.value));
  const duration = form.duracao.value.trim().match(/^(\d{1,2}):(\d{2})$/);
  return {
    from: form.inicio.value,
    to: form.fim.value,
    hour: form.hora.value,
    duration: duration ? Number(duration[1]) * 60 + Number(duration[2]) : null,
    weekdays: new Set(Array.from(filtersForm.querySelectorAll('input[name="dias"]:checked'), (input) => Number(input.value))),
    sectors: selected(sectorsSelect),
    professionals: selected(professionalsSelect),
    professionalKind: form["profissional-tipo"].value,
    conditions: selected(document.querySelector("#busca-condicao")),
    announced: form.anunciado.value,
    types: selected(typesSelect),
    paid: form.pagamento.value,
  };
}

function matches(shift, filters) {
  if (filters.from && shift.date < filters.from) return false;
  if (filters.to && shift.date > filters.to) return false;
  if (filters.hour && shift.start !== filters.hour) return false;
  if (filters.duration !== null && durationOf(shift) !== filters.duration) return false;
  if (!filters.weekdays.has(dateFromKey(shift.date).getDay())) return false;
  if (filters.sectors.size && !filters.sectors.has(shift.sector)) return false;
  const who = filters.professionalKind === "fixo" ? shift.fixedName : shift.name;
  if (filters.professionals.size && !filters.professionals.has(who)) return false;
  if (filters.conditions.size && !filters.conditions.has(shift.condition)) return false;
  if (filters.announced !== "todos" && shift.announced !== (filters.announced === "sim")) return false;
  if (filters.types.size && !filters.types.has(shift.type)) return false;
  if (filters.paid !== "todos" && shift.paid !== (filters.paid === "sim")) return false;
  return true;
}

/* ------------------------------------------------------------ resultado */
const tableBody = document.querySelector("[data-search-body]");
const emptyMessage = document.querySelector("[data-search-empty]");
const summary = document.querySelector("[data-search-summary]");
const pagination = document.querySelector("[data-search-pagination]");
const selectPage = document.querySelector("[data-search-select-page]");
const actionButtons = document.querySelectorAll("[data-search-action]");
const scrollArea = document.querySelector("[data-search-scroll]");

let filters = null;
let results = [];
let page = 1;
const selection = new Set();

function applyFilters() {
  filters = readFilters();
  results = shifts.filter((shift) => matches(shift, filters));
  page = 1;
  /* A seleção fica só com o que ainda aparece no resultado. */
  const visible = new Set(results.map((shift) => shift.id));
  selection.forEach((id) => visible.has(id) || selection.delete(id));
  render();
}

function refresh() {
  const visible = new Set(results.map((shift) => shift.id));
  results = shifts.filter((shift) => matches(shift, filters) || visible.has(shift.id));
  selection.forEach((id) => shiftById(id) || selection.delete(id));
  render();
}

function pageCount() {
  return Math.max(1, Math.ceil(results.length / PAGE_SIZE));
}

/* Fundo da linha: só Furo e Anunciado (o resto está na coluna Condição). */
function rowState(shift) {
  if (shift.condition === "furo") return " pp-search-row--furo";
  return shift.announced ? " pp-search-row--announced" : "";
}

function rowMarkup(shift) {
  const date = dateFromKey(shift.date);
  const condition = CONDITIONS[shift.condition];
  const weekday = weekdayFormat.format(date).replace(/^./, (letter) => letter.toUpperCase());
  const label = `${fullDateFormat.format(date)}, ${shift.start} às ${shift.end}, ${shift.sector}`;
  const professional = shift.name
    ? `<span class="pp-search-avatar" aria-hidden="true">${initialsOf(shift.name)}</span>
       <span class="min-w-0"><strong class="pp-search-strong" title="${shift.name}">${shift.name}</strong><span class="pp-search-sub">CRM ${shift.crm}</span></span>`
    : `<span class="pp-search-avatar pp-search-avatar--empty" aria-hidden="true"></span><span class="pp-search-sub">Sem responsável</span>`;
  return `
    <tr class="pp-search-row${rowState(shift)}" data-shift-id="${shift.id}" aria-selected="${selection.has(shift.id)}">
      <td class="pp-search-table__check">
        <label class="pp-check">
          <input type="checkbox" class="sr-only" data-search-select="${shift.id}" aria-label="Selecionar plantão: ${label}" ${selection.has(shift.id) ? "checked" : ""} />
          <pp-icon type="ui" name="check" stroke-width="3"></pp-icon>
        </label>
      </td>
      <td><span class="pp-search-time" style="--pp-search-type: ${typeColor(shift.type)}"><span>${shift.start}</span><span>${shift.end}</span></span></td>
      <td>
        <button type="button" class="pp-search-open" data-search-open="${shift.id}" aria-label="Abrir plantão: ${label}">${date.toLocaleDateString("pt-BR")}</button>
        <span class="pp-search-sub">${weekday} (${formatDuration(durationOf(shift))})</span>
      </td>
      <td><span class="pp-search-pro">${professional}</span></td>
      <td class="text-right">
        <span class="pp-search-strong">${currencyFormat.format(shift.value)}</span>
        ${shift.paid ? '<span class="pp-search-sub pp-search-paid"><pp-icon type="tools" name="fullyPaid" class="size-3.5" aria-hidden="true"></pp-icon>Pago</span>' : ""}
      </td>
      <td><span class="pp-search-strong" title="${shift.sector}">${shift.sector}</span><span class="pp-search-sub" title="${shift.place}">${shift.place}</span></td>
      <td><span class="pp-search-type" style="--pp-search-type: ${typeColor(shift.type)}">${shift.type}</span></td>
      <td>
        <span class="pp-search-tags">
          <span class="pp-search-tag pp-search-tag--${condition.tone}">${condition.label}</span>
          ${shift.announced ? '<span class="pp-search-tag pp-search-tag--yellow">Anunciado</span>' : ""}
        </span>
      </td>
    </tr>`;
}

function paginationMarkup() {
  const total = pageCount();
  if (results.length <= PAGE_SIZE) return "";
  const pages = new Set([1, total, page - 1, page, page + 1].filter((number) => number >= 1 && number <= total));
  const ordered = [...pages].sort((a, b) => a - b);
  const items = [];
  ordered.forEach((number, index) => {
    if (index && number - ordered[index - 1] > 1) items.push('<span class="pp-pagination__gap" aria-hidden="true">…</span>');
    items.push(
      `<button type="button" class="pp-pagination__page" data-page="${number}" ${number === page ? 'aria-current="page"' : ""} aria-label="Página ${number}">${number}</button>`
    );
  });
  return `
    <button type="button" class="pp-pagination__nav" data-page="${page - 1}" ${page === 1 ? "disabled" : ""}>
      <pp-icon type="ui" name="chevronRight" class="size-4 rotate-180" aria-hidden="true"></pp-icon>Anterior
    </button>
    <span class="pp-pagination__pages">${items.join("")}</span>
    <button type="button" class="pp-pagination__nav" data-page="${page + 1}" ${page === total ? "disabled" : ""}>
      Próximo<pp-icon type="ui" name="chevronRight" class="size-4" aria-hidden="true"></pp-icon>
    </button>
    <label class="pp-pagination__jump">Ir para
      <input type="number" min="1" max="${total}" inputmode="numeric" class="pp-input" data-page-jump aria-label="Ir para a página (1 a ${total})" />
    </label>`;
}

function render() {
  page = Math.min(page, pageCount());
  const start = (page - 1) * PAGE_SIZE;
  const pageRows = results.slice(start, start + PAGE_SIZE);
  tableBody.innerHTML = pageRows.map(rowMarkup).join("");
  emptyMessage.hidden = results.length > 0;
  pagination.innerHTML = paginationMarkup();
  renderSelection();
}

function renderSelection() {
  const start = (page - 1) * PAGE_SIZE;
  const pageIds = results.slice(start, start + PAGE_SIZE).map((shift) => shift.id);
  const checkedOnPage = pageIds.filter((id) => selection.has(id)).length;
  selectPage.checked = pageIds.length > 0 && checkedOnPage === pageIds.length;
  selectPage.indeterminate = checkedOnPage > 0 && checkedOnPage < pageIds.length;
  selectPage.disabled = pageIds.length === 0;
  tableBody.querySelectorAll("[data-shift-id]").forEach((row) => {
    const on = selection.has(row.dataset.shiftId);
    row.setAttribute("aria-selected", String(on));
    row.querySelector("[data-search-select]").checked = on;
  });
  actionButtons.forEach((button) => (button.disabled = selection.size === 0));

  const number = (value) => value.toLocaleString("pt-BR");
  const range = results.length
    ? `Exibindo <strong>${number(start + 1)}–${number(Math.min(start + PAGE_SIZE, results.length))}</strong> de <strong>${number(results.length)}</strong> ${results.length === 1 ? "plantão" : "plantões"}`
    : "Nenhum plantão encontrado";
  const selected = selection.size
    ? ` · <span class="pp-search-summary__selected">${number(selection.size)} ${selection.size === 1 ? "selecionado" : "selecionados"}</span> <button type="button" class="pp-search-summary__clear" data-search-clear-selection>Limpar seleção</button>`
    : "";
  summary.innerHTML = range + selected;
}

/* ------------------------------------------------------------- eventos */
filtersForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const { inicio, fim } = filtersForm.elements;
  if (!inicio.value || !fim.value) {
    showToast("Informe o início e o fim do período.");
    (inicio.value ? fim : inicio).focus();
    return;
  }
  if (fim.value < inicio.value) {
    showToast("O fim do período não pode ser antes do início.");
    fim.focus();
    return;
  }
  moreMenu.dispatchEvent(new CustomEvent("dialog-menu-close"));
  applyFilters();
});

/* "+ Filtros": os filtros de seleção ficam num painel, um abaixo do outro.
   O botão mostra quantos deles estão em uso. "Limpar estes filtros" volta os
   do painel ao padrão e "Aplicar" só fecha o painel: as escolhas ficam
   guardadas e a busca só roda no "Filtrar". */
const moreRoot = document.querySelector("[data-search-more]");
const moreMenu = moreRoot.querySelector(".pp-dialog-menu");
const moreCount = moreRoot.querySelector("[data-search-more-count]");
const moreSelects = Array.from(moreMenu.querySelectorAll("select"));

function syncMoreCount() {
  const active = moreSelects.filter((select) =>
    select.multiple ? select.selectedOptions.length > 0 : select.selectedIndex > 0
  ).length;
  moreCount.hidden = active === 0;
  moreCount.textContent = String(active);
  moreRoot.querySelector("[data-dialog-menu-trigger]").setAttribute(
    "aria-label",
    active ? `Filtros, ${active} em uso` : "Filtros"
  );
}

moreMenu.addEventListener("change", syncMoreCount);
moreMenu.querySelector("[data-search-more-apply]").addEventListener("click", () => {
  moreMenu.dispatchEvent(new CustomEvent("dialog-menu-close"));
});
moreMenu.querySelector("[data-search-more-clear]").addEventListener("click", () => {
  moreSelects.forEach((select) => {
    if (select.multiple) Array.from(select.options).forEach((option) => (option.selected = false));
    else select.selectedIndex = 0;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
});

summary.addEventListener("click", (event) => {
  if (!(event.target instanceof Element) || !event.target.closest("[data-search-clear-selection]")) return;
  selection.clear();
  renderSelection();
  selectPage.focus();
});

selectPage.addEventListener("change", () => {
  const start = (page - 1) * PAGE_SIZE;
  results.slice(start, start + PAGE_SIZE).forEach((shift) => (selectPage.checked ? selection.add(shift.id) : selection.delete(shift.id)));
  renderSelection();
});

tableBody.addEventListener("change", (event) => {
  const input = event.target instanceof HTMLInputElement ? event.target : null;
  if (!input?.dataset.searchSelect) return;
  if (input.checked) selection.add(input.dataset.searchSelect);
  else selection.delete(input.dataset.searchSelect);
  renderSelection();
});

/* Clicar na linha (fora do checkbox) abre o plantão. */
tableBody.addEventListener("click", (event) => {
  if (!(event.target instanceof Element) || event.target.closest(".pp-check")) return;
  const row = event.target.closest("[data-shift-id]");
  if (row) openSearchShift(row.dataset.shiftId);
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
  else showToast(`Digite uma página de 1 a ${pageCount()}.`);
});

function goToPage(number) {
  page = Math.min(Math.max(number, 1), pageCount());
  render();
  /* A paginação fica no título: a lista volta ao começo da nova página. */
  scrollArea.scrollTo({ top: 0, behavior: "smooth" });
  pagination.querySelector('[aria-current="page"]')?.focus({ preventScroll: true });
}

document.querySelector("[data-search-print]").addEventListener("click", () => window.print());

/* ------------------------------------------- Alterar Plantão (um plantão) */
const allSectorNames = SEARCH_PLACES.flatMap(({ sectors }) => sectors);
const professionalNames = SEARCH_PROFESSIONALS.map(([name]) => name);
fillSelect(shiftSector, allSectorNames, false);
fillSelect(document.querySelector("#shift-fixed-professional"), professionalNames, true);
fillSelect(document.querySelector("#shift-professional"), professionalNames, true);

/* Anunciar: a lista do modal (shift-modal.js) só traz alguns locais e setores;
   aqui entram todos os da busca, nos dois modais (o de massa copiou a lista ao
   carregar), agrupados como no app atual: cada local seguido dos seus setores
   (recuados pelo CSS). Os plantões anunciados de exemplo abrem marcados para
   o local inteiro (com todos os setores) ou só para o próprio setor. */
const announceValues = new Map();
const slugOf = (text) =>
  text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const announceLabelOf = (item) => item.querySelector("label > span:not(.pp-check):not(.pp-shift-tag)");

/* O item do local ou setor na lista; se ainda não existe, um novo (fora da lista). */
function announceItem(list, label, kind) {
  const items = [...list.querySelectorAll("li")];
  const existing = items.find((item) => announceLabelOf(item)?.textContent.trim() === label);
  if (existing) return existing;
  const template = items.find((item) => item.querySelector(`.pp-shift-tag--${kind}`));
  if (!template) return null;
  const item = template.cloneNode(true);
  const input = item.querySelector("input");
  input.value = announceValues.get(label) || slugOf(label);
  input.checked = false;
  announceLabelOf(item).textContent = label;
  return item;
}

const announceLists = ["#shift-announce-list", "#mass-announce-list"].map((selector) => document.querySelector(selector)).filter(Boolean);
announceLists.forEach((list) => {
  /* Depois dos grupos: local, seus setores, próximo local… */
  SEARCH_PLACES.forEach(({ place, sectors }) => {
    [[place, "local"], ...sectors.map((sector) => [sector, "setor"])].forEach(([label, kind]) => {
      const item = announceItem(list, label, kind);
      if (!item) return;
      list.append(item);
      if (!announceValues.has(label)) announceValues.set(label, item.querySelector("input").value);
    });
  });
});

shifts.forEach((shift) => {
  if (!shift.announced || shift.form) return;
  const wholePlace = Number(shift.id.split("-").pop()) % 2 === 0;
  const { sectors = [] } = SEARCH_PLACES.find(({ place }) => place === shift.place) || {};
  const labels = wholePlace ? [shift.place, ...sectors] : [shift.sector];
  shift.form = {
    announce: ["on"],
    "announce-groups": labels.map((label) => announceValues.get(label)).filter(Boolean),
  };
});

function openSearchShift(id) {
  const shift = shiftById(id);
  if (shift) openShiftEdit(shift, { sector: shift.sector, key: shift.date, ref: shift.id });
}

/* Dados salvos no modal: o plantão muda; a condição acompanha o profissional
   (sem profissional de plantão = furo). */
function updateShift(shift, data) {
  Object.assign(shift, data);
  if (data.sector) shift.place = SEARCH_PLACES.find(({ sectors }) => sectors.includes(data.sector))?.place || shift.place;
  if ("name" in data) {
    if (!shift.name) shift.condition = "furo";
    else if (shift.condition === "furo") shift.condition = "preenchido";
    shift.crm = SEARCH_PROFESSIONALS.find(([name]) => name === shift.name)?.[1] || "";
  }
  if (data.form && "announce" in data.form) shift.announced = Boolean(data.form.announce?.length);
}

shiftModalHooks.save = ({ ref }, data) => {
  const shift = shiftById(ref);
  if (shift) updateShift(shift, data);
  refresh();
};
shiftModalHooks.cardFor = ({ ref }) => tableBody.querySelector(`[data-search-open="${CSS.escape(ref)}"]`);

/* -------------------------------------- Alterar / Alterar anúncio (massa) */
massShiftHooks.sectors = () => allSectorNames;
massShiftHooks.professionals = () => professionalNames;
massShiftHooks.previous = ({ ref }) => {
  const { form } = shiftById(ref) || {};
  return form ? { form } : undefined;
};
massShiftHooks.save = ({ ref }, next) => {
  const shift = shiftById(ref);
  if (shift) updateShift(shift, next);
};
massShiftHooks.done = () => {
  selection.clear();
  refresh();
};

function selectedItems() {
  return [...selection].map(shiftById).filter(Boolean).map((shift) => ({ sector: shift.sector, date: shift.date, ref: shift.id, shift }));
}

/* ------------------------------------ Marcar como pago / Apagar (confirmar) */
const confirmModal = document.querySelector("#search-confirm-modal");
let confirmAction = null;

const CONFIRM_TEXTS = {
  paid: {
    title: "Marcar como pago",
    icon: ["tools", "fullyPaid"],
    heading: (count) => `Marcar ${count} ${count === 1 ? "plantão" : "plantões"} como pago${count === 1 ? "" : "s"}?`,
    text: "Plantões pagos não podem mais ser alterados e o saldo deles é zerado nos relatórios. Furos (sem profissional) não são marcados.",
    accept: "Marcar como pago",
    danger: false,
  },
  delete: {
    title: "Apagar plantões",
    icon: ["tools", "delete"],
    heading: (count) => `Apagar ${count} ${count === 1 ? "plantão" : "plantões"}?`,
    text: "Os plantões apagados saem da escala. Essa ação não pode ser desfeita.",
    accept: "Apagar",
    danger: true,
  },
};

function openConfirm(action) {
  const texts = CONFIRM_TEXTS[action];
  confirmAction = action;
  confirmModal.querySelector("[data-search-confirm-title]").textContent = texts.title;
  const icon = confirmModal.querySelector("[data-search-confirm-icon]");
  icon.setAttribute("type", texts.icon[0]);
  icon.setAttribute("name", texts.icon[1]);
  confirmModal.querySelector("[data-search-confirm-heading]").textContent = texts.heading(selection.size);
  confirmModal.querySelector("[data-search-confirm-text]").textContent = texts.text;
  confirmModal.querySelector("[data-search-confirm-label]").textContent = texts.accept;
  confirmModal.querySelector("[data-search-confirm-accept]").classList.toggle("pp-btn--red", texts.danger);
  confirmModal.showModal();
}

confirmModal.querySelectorAll("[data-search-confirm-cancel]").forEach((button) => button.addEventListener("click", () => confirmModal.close()));
confirmModal.querySelector("[data-search-confirm-form]").addEventListener("submit", () => {
  const items = [...selection].map(shiftById).filter(Boolean);
  if (confirmAction === "paid") {
    const payable = items.filter((shift) => shift.name);
    payable.forEach((shift) => (shift.paid = true));
    const skipped = items.length - payable.length;
    showToast(
      `${payable.length} ${payable.length === 1 ? "plantão marcado" : "plantões marcados"} como pago${payable.length === 1 ? "" : "s"}.` +
        (skipped ? ` ${skipped} sem profissional ficaram de fora.` : "")
    );
  } else if (confirmAction === "delete") {
    const ids = new Set(items.map((shift) => shift.id));
    shifts = shifts.filter((shift) => !ids.has(shift.id));
    results = results.filter((shift) => !ids.has(shift.id));
    showToast(`${items.length} ${items.length === 1 ? "plantão apagado" : "plantões apagados"}.`);
  }
  selection.clear();
  refresh();
});

actionButtons.forEach((button) =>
  button.addEventListener("click", () => {
    const action = button.dataset.searchAction;
    if (action === "edit" || action === "announce") {
      openMassEdit(selectedItems());
      if (action === "announce") selectMassSection("anunciar");
      return;
    }
    openConfirm(action);
  })
);

/* ---------------------------------------------------------------- início */
setDefaultPeriod();
syncMoreCount();
applyFilters();
})();
