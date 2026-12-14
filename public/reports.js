/* Painel › Relatórios (painel/relatorios.html) — Financeiro unificado.

   Igual ao relatório "Financeiro Unificado NOVO!" da tela atual
   (alpha.pegaplantao.com.br/Relatorios):
   - Filtros: período (data do plantão), setores, profissionais, tipos e
     faixa de horário de início.
   - Colunas: tipo de relatório (detalhado / consolidado), tipo de horas
     (previsto / realizado / realizado com tolerância de 15 min), dados de
     entrada e saída (só no detalhado), valor bruto, bonificação e
     produtividade (total ou com detalhes), pagamentos, dados bancários, de
     faturamento e valor por hora.
   - Agrupamento: profissional, CNPJ, profissional e CNPJ, ou profissional e
     CNPJ do local. Exibição: padrão ou um profissional por página (na
     impressão; só no detalhado).
   - Regras da tela atual: no detalhado, escolher Realizado (ou com
     tolerância) liga "Dados de entrada e saída: Sim, com detalhes"; no
     consolidado não há entrada/saída nem exibição por página; tirar a coluna
     de pagamentos pede confirmação.
   - Gerar mostra o relatório na tela (com totais por grupo e total geral);
     Exportar planilha cria um CSV na aba Arquivos (baixa de novo quando
     quiser); Criar fechamento guarda o período gerado e abre a página do
   fechamento (/financeiro/fechamento/<id>); Imprimir.

   Total do plantão = valor (previsto ou considerado) + bonificação +
   produtividade + pagamentos (pagamentos à vista, negativos); plantão marcado
   como pago fica com total zero.

   Dados de exemplo: plantões de shift-data.js; bonificação, produtividade,
   pagamentos à vista, dados bancários e de faturamento são gerados de forma fixa
   por plantão/profissional. Arquivos e fechamentos ficam no navegador
   (localStorage "pp-relatorios-arquivos" e "pp-fechamentos"). */

(() => {
const FILES_KEY = "pp-relatorios-arquivos";
const CLOSURES_KEY = "pp-fechamentos";
const COORDINATOR = "Diego Motti";
const TOLERANCE_MINUTES = 15;
const MAX_DAYS = 186;
const NO_PROFESSIONAL = "__sem-profissional";
const NO_PROFESSIONAL_LABEL = "<Sem responsável>";

/* ------------------------------------------------------------- helpers */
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
const span = (from, to) => ((minutesOf(to) - minutesOf(from) + 1440) % 1440) || 1440;
const circularGap = (a, b) => {
  const diff = Math.abs(minutesOf(a) - minutesOf(b));
  return Math.min(diff, 1440 - diff);
};
const hoursLabel = (minutes) => `${pad2(Math.floor(minutes / 60))}:${pad2(Math.round(minutes % 60))}`;
const moneyFormat = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const money = (value) => (Math.abs(value) < 0.005 ? "R$ -" : moneyFormat.format(value));
const numberCsv = (value) => (Math.round(value * 100) / 100).toFixed(2).replace(".", ",");
const round2 = (value) => Math.round(value * 100) / 100;
const escape = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const normalize = (text) =>
  String(text || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

function hash(text) {
  let value = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}
const digits = (seed, length) => {
  let out = "";
  let value = seed;
  for (let index = 0; index < length; index += 1) {
    value = Math.imul(value ^ (value >>> 13), 2654435761) >>> 0;
    out += String(value % 10);
  }
  return out;
};
const cnpjOf = (seed) => {
  const d = digits(seed, 12);
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/0001-${d.slice(10, 12)}`;
};
const cpfOf = (seed) => {
  const d = digits(seed, 11);
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9, 11)}`;
};
const readStore = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key)) || [];
  } catch {
    return [];
  }
};
const writeStore = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* sem localStorage: vale só nesta página */
  }
};

/* ------------------------------------------------- perfis de exemplo */
const BANKS = [
  ["001", "Banco do Brasil"],
  ["237", "Bradesco"],
  ["341", "Itaú"],
  ["104", "Caixa"],
  ["260", "Nu Pagamentos"],
];
const COMPANIES = ["Saúde Integrada Serviços Médicos Ltda", "Clínica Bem Viver Ltda", "MedPlantão Serviços Médicos Ltda", "Cuidar Saúde Sociedade Simples"];
const BONUS_REASONS = ["Plantão em feriado", "Cobertura de última hora", "Plantão extra no fim de semana", "Meta de atendimentos"];
const INTERNAL_NOTES = ["Conferido com a portaria.", "Trocou com a escala da noite.", "Aguardando assinatura da folha.", "Plantão remanejado do setor vizinho."];
const crmByName = new Map(ShiftData.professionals.map(([name, crm]) => [name, crm]));

const profiles = new Map();
function profileOf(name) {
  if (!name) return null;
  if (profiles.has(name)) return profiles.get(name);
  const seed = hash(`perfil|${name}`);
  const [bankCode, bankName] = BANKS[seed % BANKS.length];
  const pj = seed % 5 >= 2;
  const company = COMPANIES[(seed >>> 4) % COMPANIES.length];
  const profile = {
    name,
    crm: crmByName.get(name) || "",
    internalCode: `${normalize(name).replace(/[^a-z]/g, "").slice(0, 5).toUpperCase()}${10000 + (seed % 90000)}`,
    bank:
      seed % 3 === 0
        ? { method: "Pix", text: `Pix · chave ${pj ? "CNPJ" : "CPF"} ${pj ? cnpjOf(hash(company)) : cpfOf(seed)}` }
        : { method: "TED", text: `TED · ${bankCode} – ${bankName} · Ag. ${digits(seed, 4)} · Conta ${digits(seed >>> 3, 5)}-${digits(seed >>> 7, 1)} (conta corrente)` },
    billing: pj ? { kind: "CNPJ", doc: cnpjOf(hash(company)), name: company } : { kind: "CPF", doc: cpfOf(seed), name },
  };
  profiles.set(name, profile);
  return profile;
}
const placeEntity = (place) => ({ kind: "CNPJ", doc: cnpjOf(hash(`local|${place}`)), name: place });

/* --------------------------------------------------------------- linhas
   Uma linha por plantão, com tudo calculado; as colunas só escolhem o que
   mostrar. */
function buildRows(options) {
  const sectors = options.sectors.length ? options.sectors : null;
  const shifts = sectors ? ShiftData.range(options.from, options.to, sectors) : ShiftData.range(options.from, options.to);
  return shifts
    .filter((shift) => {
      const key = shift.name || NO_PROFESSIONAL;
      if (options.professionals.length && !options.professionals.includes(key)) return false;
      if (options.types.length && !options.types.includes(shift.type)) return false;
      if (options.hourFrom || options.hourTo) {
        const start = shift.start;
        const from = options.hourFrom || "00:00";
        const to = options.hourTo || "23:59";
        const inside = from <= to ? start >= from && start <= to : start >= from || start <= to;
        if (!inside) return false;
      }
      return true;
    })
    .map((shift) => {
      const id = `${shift.date}-${ShiftData.sectors.indexOf(shift.sector)}-${shift.ref}`;
      const seed = hash(`linha|${id}`);
      const planned = span(shift.start, shift.end);
      const realized = shift.checkin && shift.checkout ? span(shift.checkin, shift.checkout) : 0;
      const withinTolerance =
        shift.checkin && shift.checkout && circularGap(shift.checkin, shift.start) <= TOLERANCE_MINUTES && circularGap(shift.checkout, shift.end) <= TOLERANCE_MINUTES;
      const toleranceMinutes = withinTolerance ? planned : realized;
      const considered = options.hours === "previsto" ? planned : options.hours === "realizado" ? realized : toleranceMinutes;
      const plannedValue = shift.value;
      const consideredValue = round2((plannedValue * considered) / planned);
      const base = options.hours === "previsto" ? plannedValue : consideredValue;
      const bonus = seed % 7 === 0 ? { amount: 50 * (1 + ((seed >>> 3) % 6)), reason: BONUS_REASONS[(seed >>> 6) % BONUS_REASONS.length] } : null;
      const productivity = seed % 5 === 0 ? { count: 3 + ((seed >>> 9) % 15), unit: 12 } : null;
      const productivityAmount = productivity ? productivity.count * productivity.unit : 0;
      const advance = shift.name && seed % 17 === 0 ? -100 * (1 + ((seed >>> 11) % 5)) : 0;
      const paid = Boolean(shift.paid);
      const endDate = minutesOf(shift.end) <= minutesOf(shift.start) ? addDays(shift.date, 1) : shift.date;
      const total = paid ? 0 : round2(base + (bonus?.amount || 0) + productivityAmount + advance);
      return {
        id,
        professional: shift.name || "",
        place: shift.place,
        sector: shift.sector,
        type: shift.type,
        start: `${shortDate(shift.date)} ${shift.start}`,
        end: `${shortDate(endDate)} ${shift.end}`,
        sort: `${shift.date}T${shift.start}|${shift.sector}`,
        checkin: shift.checkin || "",
        checkout: shift.checkout || "",
        comment: shift.comment || "",
        internalNote: seed % 11 === 0 ? INTERNAL_NOTES[(seed >>> 5) % INTERNAL_NOTES.length] : "",
        planned,
        plannedValue,
        considered,
        consideredValue,
        base,
        gross: round2(base * 1.3047),
        bonus: bonus?.amount || 0,
        bonusReason: bonus?.reason || "",
        productivity: productivityAmount,
        productivityCount: productivity?.count || 0,
        payments: advance,
        paid,
        hourly: considered ? round2((base / considered) * 60) : round2((plannedValue / planned) * 60),
        total,
      };
    })
    .sort((a, b) => a.sort.localeCompare(b.sort));
}

/* -------------------------------------------------------------- colunas
   type: text | hours | money | number. sum: entra nos totais. */
function detailedColumns(options) {
  const columns = [
    { label: "Local · Setor", type: "text", get: (row) => `${row.place} – ${row.sector}`, wide: true },
    { label: "Tipo", type: "text", get: (row) => row.type },
    { label: "Início", type: "date", get: (row) => row.start },
    { label: "Fim", type: "date", get: (row) => row.end },
  ];
  if (options.entryExit !== "nao") {
    columns.push({ label: "Entrada", type: "date", get: (row) => row.checkin || "-" }, { label: "Saída", type: "date", get: (row) => row.checkout || "-" });
    if (options.entryExit === "detalhes") {
      columns.push(
        { label: "Observação do profissional", type: "text", get: (row) => row.comment },
        { label: "Observação interna", type: "text", get: (row) => row.internalNote }
      );
    }
  }
  return [...columns, ...valueColumns(options)];
}

function valueColumns(options) {
  const columns = [
    { label: "Duração prevista (h)", type: "hours", get: (row) => row.planned, sum: true },
    { label: "Valor previsto", type: "money", get: (row) => row.plannedValue, sum: true },
  ];
  if (options.hours !== "previsto") {
    columns.push(
      { label: "Duração considerada (h)", type: "hours", get: (row) => row.considered, sum: true },
      { label: "Valor considerado", type: "money", get: (row) => row.consideredValue, sum: true }
    );
  }
  if (options.gross) columns.push({ label: "Valor bruto", type: "money", get: (row) => row.gross, sum: true });
  if (options.bonus !== "nao") {
    columns.push({ label: "Bonificação", type: "money", get: (row) => row.bonus, sum: true });
    if (options.bonus === "detalhes" && options.format === "detalhado") columns.push({ label: "Motivo da bonificação", type: "text", get: (row) => row.bonusReason });
  }
  if (options.productivity !== "nao") {
    columns.push({ label: "Produtividade", type: "money", get: (row) => row.productivity, sum: true });
    if (options.productivity === "detalhes") columns.push({ label: "Atendimentos", type: "number", get: (row) => row.productivityCount, sum: true });
  }
  if (options.payments) {
    columns.push({ label: "Pagamentos", type: "money", get: (row) => row.payments, sum: true });
    if (options.format === "detalhado") columns.push({ label: "Marcado como pago", type: "text", get: (row) => (row.paid ? "Sim" : "Não"), center: true });
  }
  if (options.hourly) columns.push({ label: "Valor por hora", type: "money", get: (row) => row.hourly, hourly: true });
  columns.push({ label: "Total", type: "money", get: (row) => row.total, sum: true, strong: true });
  return columns;
}

/* Soma uma lista de linhas nas colunas somáveis; valor por hora é a média
   ponderada pelas horas. */
function sumRows(rows) {
  const keys = ["planned", "plannedValue", "considered", "consideredValue", "gross", "bonus", "productivity", "productivityCount", "payments", "total", "base"];
  const totals = Object.fromEntries(keys.map((key) => [key, 0]));
  rows.forEach((row) => keys.forEach((key) => (totals[key] += row[key])));
  totals.count = rows.length;
  const hours = totals.considered || totals.planned;
  totals.hourly = hours ? round2((totals.base / hours) * 60) : 0;
  return totals;
}

/* --------------------------------------------------------------- grupos
   Entidade de CNPJ de uma linha conforme o agrupamento. */
function entityOf(row, grouping) {
  if (!row.professional) return { kind: "", doc: "", name: "Sem responsável", key: "sem" };
  if (grouping === "profissional-cnpj-local") {
    const entity = placeEntity(row.place);
    return { ...entity, key: entity.doc };
  }
  const billing = profileOf(row.professional).billing;
  return billing.kind === "CNPJ" ? { ...billing, key: billing.doc } : { kind: "CPF", doc: "", name: "Pessoa física (sem CNPJ)", key: "pf" };
}

function groupBy(list, keyOf) {
  const map = new Map();
  list.forEach((item) => {
    const key = keyOf(item);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(item);
  });
  return map;
}

const professionalOrder = (a, b) => (a === "" ? -1 : b === "" ? 1 : a.localeCompare(b, "pt-BR"));
const entityTitle = (entity) => (entity.doc ? `CNPJ ${entity.doc} · ${entity.name}` : entity.name);

function professionalHeader(name, options) {
  if (!name) return `<div class="pp-report-group__head"><strong class="pp-report-group__name">${escape(NO_PROFESSIONAL_LABEL)}</strong></div>`;
  const profile = profileOf(name);
  const lines = [`<span>Código interno: ${escape(profile.internalCode)}</span>`];
  if (options.bank) lines.push(`<span>Dados bancários: ${escape(profile.bank.text)}</span>`);
  if (options.billing) lines.push(`<span>Faturamento: ${escape(profile.billing.kind)} ${escape(profile.billing.doc)}${profile.billing.kind === "CNPJ" ? ` · ${escape(profile.billing.name)}` : ""}</span>`);
  return `<div class="pp-report-group__head">
    <strong class="pp-report-group__name">${escape(name)}${profile.crm ? ` – ${escape(profile.crm)}` : ""}</strong>
    <span class="pp-report-group__meta">${lines.join("")}</span>
  </div>`;
}

function cellHtml(column, value) {
  if (column.type === "money") return money(value);
  if (column.type === "hours") return hoursLabel(value);
  if (column.type === "number") return value ? String(value) : "-";
  return escape(value || (column.type === "text" ? "" : "-"));
}

function cellClass(column) {
  const classes = [];
  if (column.type === "money" || column.type === "hours" || column.type === "number") classes.push("pp-report-num");
  if (column.type === "date" || column.center) classes.push("pp-report-center");
  if (column.strong) classes.push("pp-report-strong");
  if (column.wide) classes.push("pp-report-wide");
  if (column.nowrap) classes.push("whitespace-nowrap");
  return classes.join(" ");
}

function tableHtml(columns, rows, { totalLabel = "Total", extraFirst = null } = {}) {
  const all = extraFirst ? [extraFirst, ...columns] : columns;
  const totals = sumRows(rows);
  const head = all.map((column) => `<th scope="col" class="${cellClass(column)}">${escape(column.label)}</th>`).join("");
  const body = rows
    .map((row) => `<tr${row.paid ? ' class="pp-report-row--paid"' : ""}>${all.map((column) => `<td class="${cellClass(column)}">${cellHtml(column, column.get(row))}</td>`).join("")}</tr>`)
    .join("");
  let labelUsed = false;
  const foot = all
    .map((column) => {
      if (column.sum || column.hourly) {
        const value = column.hourly ? totals.hourly : totals[keyOfColumn(column)];
        return `<td class="${cellClass(column)}">${cellHtml(column, value)}</td>`;
      }
      if (!labelUsed) {
        labelUsed = true;
        return `<th scope="row" class="text-left">${escape(totalLabel)}</th>`;
      }
      return "<td></td>";
    })
    .join("");
  return `<div class="pp-report-table-wrap scrollbar-slim"><table class="pp-report-table">
    <thead><tr>${head}</tr></thead>
    <tbody>${body}</tbody>
    <tfoot><tr>${foot}</tr></tfoot>
  </table></div>`;
}

/* Liga a coluna somável ao campo de sumRows. */
const COLUMN_FIELDS = {
  "Duração prevista (h)": "planned",
  "Valor previsto": "plannedValue",
  "Duração considerada (h)": "considered",
  "Valor considerado": "consideredValue",
  "Valor bruto": "gross",
  Bonificação: "bonus",
  Produtividade: "productivity",
  Atendimentos: "productivityCount",
  Pagamentos: "payments",
  Total: "total",
  "Qtde de plantões": "count",
};
const keyOfColumn = (column) => COLUMN_FIELDS[column.label];

/* Só a linha de totais (total do CNPJ, total geral): cabeçalho com as
   colunas somáveis e uma linha com os valores. */
function totalsTable(columns, rows, label) {
  const summable = columns.filter((column) => column.sum || column.hourly);
  const totals = sumRows(rows);
  const head = summable.map((column) => `<th scope="col" class="${cellClass(column)}">${escape(column.label)}</th>`).join("");
  const values = summable
    .map((column) => `<td class="${cellClass(column)}">${cellHtml(column, column.hourly ? totals.hourly : totals[keyOfColumn(column)])}</td>`)
    .join("");
  return `<div class="pp-report-table-wrap scrollbar-slim"><table class="pp-report-table pp-report-table--totals">
    <thead><tr><th scope="col"><span class="sr-only">Total</span></th>${head}</tr></thead>
    <tbody><tr><th scope="row" class="text-left">${escape(label)}</th>${values}</tr></tbody>
  </table></div>`;
}

/* --------------------------------------------------- relatório na tela */
function renderDetailed(rows, options) {
  const columns = detailedColumns(options);
  const perPage = options.display === "por-pagina";
  const professionalBlocks = (list) =>
    [...groupBy(list, (row) => row.professional)]
      .sort(([a], [b]) => professionalOrder(a, b))
      .map(([name, items]) => `<section class="pp-report-group${perPage ? " pp-report-group--page" : ""}">${professionalHeader(name, options)}${tableHtml(columns, items)}</section>`)
      .join("");

  if (options.grouping === "profissional") return professionalBlocks(rows);

  const entities = [...groupBy(rows, (row) => entityOf(row, options.grouping).key)].map(([, items]) => ({ entity: entityOf(items[0], options.grouping), items }));
  entities.sort((a, b) => (a.entity.key === "sem" ? -1 : b.entity.key === "sem" ? 1 : a.entity.name.localeCompare(b.entity.name, "pt-BR")));
  return entities
    .map(({ entity, items }) => {
      const head = `<h3 class="pp-report-entity">${escape(entityTitle(entity))}<span>${items.length} ${items.length === 1 ? "plantão" : "plantões"}</span></h3>`;
      if (options.grouping === "cnpj") {
        const withProfessional = { label: "Profissional", type: "text", get: (row) => row.professional || NO_PROFESSIONAL_LABEL };
        return `<section class="pp-report-group${perPage ? " pp-report-group--page" : ""}">${head}${tableHtml(columns, items, { extraFirst: withProfessional })}</section>`;
      }
      return `<div class="pp-report-entity-block">${head}${professionalBlocks(items)}<div class="pp-report-entity-total">${totalsTable(columns, items, entity.doc ? "Total do CNPJ" : "Total")}</div></div>`;
    })
    .join("");
}

function consolidatedColumns(options, unit) {
  const first =
    unit === "entity"
      ? [{ label: "CNPJ", type: "text", get: (row) => row.label, wide: true }]
      : [
          { label: "Profissional", type: "text", get: (row) => row.label, wide: true },
          { label: "Registro profissional", type: "text", get: (row) => row.crm },
          { label: "Código interno", type: "text", get: (row) => row.internalCode },
        ];
  const extra = [];
  if (unit !== "entity" && options.bank) extra.push({ label: "Dados bancários", type: "text", get: (row) => row.bank, nowrap: true });
  if (unit !== "entity" && options.billing) extra.push({ label: "Faturamento", type: "text", get: (row) => row.billing, nowrap: true });
  return [...first, { label: "Qtde de plantões", type: "number", get: (row) => row.count, sum: true }, ...valueColumns(options).slice(0, -1), ...extra, valueColumns(options).at(-1)];
}

/* Resume várias linhas de plantão numa linha do consolidado. */
function summaryRow(label, items, name) {
  const totals = sumRows(items);
  const profile = name ? profileOf(name) : null;
  return {
    label,
    crm: profile?.crm || "",
    internalCode: profile?.internalCode || "",
    bank: profile?.bank.text || "",
    billing: profile ? `${profile.billing.kind} ${profile.billing.doc}` : "",
    ...totals,
    paid: false,
  };
}

function renderConsolidated(rows, options) {
  if (options.grouping === "cnpj") {
    const columns = consolidatedColumns(options, "entity");
    const list = [...groupBy(rows, (row) => entityOf(row, options.grouping).key)].map(([, items]) => summaryRow(entityTitle(entityOf(items[0], options.grouping)), items));
    return `<section class="pp-report-group">${consolidatedTable(columns, list)}</section>`;
  }
  const columns = consolidatedColumns(options, "professional");
  const professionalRows = (list) =>
    [...groupBy(list, (row) => row.professional)].sort(([a], [b]) => professionalOrder(a, b)).map(([name, items]) => summaryRow(name || NO_PROFESSIONAL_LABEL, items, name));
  if (options.grouping === "profissional") return `<section class="pp-report-group">${consolidatedTable(columns, professionalRows(rows))}</section>`;
  return [...groupBy(rows, (row) => entityOf(row, options.grouping).key)]
    .map(([, items]) => ({ entity: entityOf(items[0], options.grouping), items }))
    .sort((a, b) => (a.entity.key === "sem" ? -1 : b.entity.key === "sem" ? 1 : a.entity.name.localeCompare(b.entity.name, "pt-BR")))
    .map(({ entity, items }) => `<section class="pp-report-group"><h3 class="pp-report-entity">${escape(entityTitle(entity))}</h3>${consolidatedTable(columns, professionalRows(items))}</section>`)
    .join("");
}

function consolidatedTable(columns, list) {
  /* sumRows soma campos de plantão; aqui as linhas já são resumos, então a
     soma usa os mesmos campos (count incluído). */
  const totals = {};
  ["planned", "plannedValue", "considered", "consideredValue", "gross", "bonus", "productivity", "productivityCount", "payments", "total", "base", "count"].forEach(
    (key) => (totals[key] = list.reduce((sum, row) => sum + row[key], 0))
  );
  const hours = totals.considered || totals.planned;
  totals.hourly = hours ? round2((totals.base / hours) * 60) : 0;
  const head = columns.map((column) => `<th scope="col" class="${cellClass(column)}">${escape(column.label)}</th>`).join("");
  const body = list.map((row) => `<tr>${columns.map((column) => `<td class="${cellClass(column)}">${cellHtml(column, column.get(row))}</td>`).join("")}</tr>`).join("");
  let labelUsed = false;
  const foot = columns
    .map((column) => {
      if (column.sum || column.hourly) return `<td class="${cellClass(column)}">${cellHtml(column, column.hourly ? totals.hourly : totals[keyOfColumn(column)])}</td>`;
      if (!labelUsed) {
        labelUsed = true;
        return '<th scope="row" class="text-left">Total</th>';
      }
      return "<td></td>";
    })
    .join("");
  return `<div class="pp-report-table-wrap scrollbar-slim"><table class="pp-report-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody><tfoot><tr>${foot}</tr></tfoot></table></div>`;
}

/* ------------------------------------------------------------ planilha
   CSV com ";" e vírgula decimal (abre direto no Excel em português). */
function csvOf(rows, options) {
  const cell = (value) => {
    const text = String(value ?? "");
    return /[;"\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const value = (column, row) => {
    const raw = column.get(row);
    if (column.type === "money") return numberCsv(raw);
    if (column.type === "hours") return hoursLabel(raw);
    return raw;
  };
  let header;
  let lines;
  if (options.format === "consolidado") {
    const unit = options.grouping === "cnpj" ? "entity" : "professional";
    const columns = consolidatedColumns(options, unit);
    let list;
    if (unit === "entity") list = [...groupBy(rows, (row) => entityOf(row, options.grouping).key)].map(([, items]) => ({ ...summaryRow(entityTitle(entityOf(items[0], options.grouping)), items), group: "" }));
    else if (options.grouping === "profissional")
      list = [...groupBy(rows, (row) => row.professional)]
        .sort(([a], [b]) => professionalOrder(a, b))
        .map(([name, items]) => ({ ...summaryRow(name || NO_PROFESSIONAL_LABEL, items, name), group: "" }));
    else
      list = [...groupBy(rows, (row) => `${entityOf(row, options.grouping).key}|${row.professional}`)].map(([, items]) => ({
        ...summaryRow(items[0].professional || NO_PROFESSIONAL_LABEL, items, items[0].professional),
        group: entityTitle(entityOf(items[0], options.grouping)),
      }));
    const withGroup = options.grouping !== "profissional" && unit !== "entity";
    header = [...(withGroup ? ["CNPJ"] : []), ...columns.map((column) => column.label)];
    lines = list.map((row) => [...(withGroup ? [row.group] : []), ...columns.map((column) => value(column, row))]);
  } else {
    const columns = detailedColumns(options);
    const lead = ["Profissional", "Registro profissional", "Código interno"];
    if (options.bank) lead.push("Dados bancários");
    if (options.billing) lead.push("Faturamento");
    if (options.grouping !== "profissional") lead.unshift("CNPJ");
    header = [...lead, ...columns.map((column) => column.label)];
    lines = rows.map((row) => {
      const profile = profileOf(row.professional);
      const leadValues = [row.professional || NO_PROFESSIONAL_LABEL, profile?.crm || "", profile?.internalCode || ""];
      if (options.bank) leadValues.push(profile?.bank.text || "");
      if (options.billing) leadValues.push(profile ? `${profile.billing.kind} ${profile.billing.doc}` : "");
      if (options.grouping !== "profissional") leadValues.unshift(entityTitle(entityOf(row, options.grouping)));
      return [...leadValues, ...columns.map((column) => value(column, row))];
    });
  }
  return `﻿${[header, ...lines].map((line) => line.map(cell).join(";")).join("\r\n")}`;
}

/* ------------------------------------------------------------- tela */
const form = document.querySelector("[data-report-form]");
const field = (name) => form.elements[name];
const doc = document.querySelector("[data-report-doc]");
const docBody = document.querySelector("[data-report-body]");
const emptyState = document.querySelector("[data-report-empty]");
const closureButton = document.querySelector("[data-report-closure]");
const printButton = document.querySelector("[data-report-print]");
const exportButton = document.querySelector("[data-report-export]");
let lastReport = null;

/* Opções dos filtros */
const sectorsSelect = document.querySelector("#report-setores");
const professionalsSelect = document.querySelector("#report-profissionais");
const typesSelect = document.querySelector("#report-tipos");
sectorsSelect.replaceChildren(
  ...ShiftData.places.map(({ place, sectors }) => {
    const group = document.createElement("optgroup");
    group.label = place;
    group.append(...sectors.map((sector) => new Option(sector, sector)));
    return group;
  })
);
professionalsSelect.replaceChildren(...ShiftData.professionalNames.map((name) => new Option(name, name)), new Option("Sem profissional", NO_PROFESSIONAL));
typesSelect.replaceChildren(...["Plantão", "CH Clínico", "Noturno", "Fim de semana"].map((type) => new Option(type, type)));
[sectorsSelect, professionalsSelect, typesSelect].forEach((select) => select.dispatchEvent(new Event("change")));

/* Período padrão: o mês atual. */
{
  const today = new Date();
  field("inicio").value = dateKeyOf(new Date(today.getFullYear(), today.getMonth(), 1));
  field("fim").value = dateKeyOf(new Date(today.getFullYear(), today.getMonth() + 1, 0));
}
emptyState.hidden = false;
emptyState.textContent = "Escolha o período, os filtros e as colunas e clique em Gerar relatório.";

function readOptions() {
  const selected = (select) => Array.from(select.selectedOptions, (option) => option.value);
  return {
    from: field("inicio").value,
    to: field("fim").value,
    sectors: selected(sectorsSelect),
    professionals: selected(professionalsSelect),
    types: selected(typesSelect),
    hourFrom: field("hora-inicio").value,
    hourTo: field("hora-fim").value,
    format: field("formato").value,
    hours: field("horas").value,
    entryExit: field("formato").value === "detalhado" ? field("entradaSaida").value : "nao",
    gross: field("bruto").value === "sim",
    bonus: field("bonificacao").value,
    productivity: field("produtividade").value,
    payments: field("pagamentos").value === "sim",
    bank: field("bancarios").value === "sim",
    billing: field("faturamento").value === "sim",
    hourly: field("valorHora").value === "sim",
    grouping: field("agrupamento").value,
    display: field("formato").value === "detalhado" ? field("exibicao").value : "padrao",
  };
}

function validPeriod(options) {
  if (!options.from || !options.to) {
    showToast("Informe o início e o fim do período.", { tone: "error" });
    (options.from ? field("fim") : field("inicio")).focus();
    return false;
  }
  if (options.to < options.from) {
    showToast("O fim do período não pode ser antes do início.", { tone: "error" });
    field("fim").focus();
    return false;
  }
  const days = (dateFromKey(options.to) - dateFromKey(options.from)) / 86400000;
  if (days > MAX_DAYS) {
    showToast("Escolha um período de até 6 meses.", { tone: "error" });
    field("fim").focus();
    return false;
  }
  return true;
}

const HOURS_LABEL = { previsto: "horas previstas", realizado: "horas realizadas", tolerancia: "horas realizadas com tolerância" };

function generate() {
  const options = readOptions();
  if (!validPeriod(options)) return;
  const rows = buildRows(options);
  lastReport = { options, rows, generatedAt: new Date() };
  emptyState.hidden = rows.length > 0;
  doc.hidden = rows.length === 0;
  closureButton.disabled = rows.length === 0;
  closureButton.title = rows.length ? "Criar o fechamento do período gerado" : "Gere o relatório para criar o fechamento do período";
  if (!rows.length) {
    emptyState.textContent = "Nenhum plantão encontrado com esses filtros.";
    showToast("Nenhum plantão encontrado com esses filtros.", { tone: "warning" });
    return;
  }
  doc.classList.remove("pp-report-doc--stale");
  document.querySelector("[data-report-period]").textContent = `${shortDate(options.from)} a ${shortDate(options.to)} · ${options.format === "detalhado" ? "Detalhado" : "Consolidado"}, ${HOURS_LABEL[options.hours]}`;
  const when = lastReport.generatedAt;
  document.querySelector("[data-report-generated]").textContent = `Gerado em ${when.toLocaleDateString("pt-BR")} às ${pad2(when.getHours())}:${pad2(when.getMinutes())} por ${COORDINATOR}`;

  const totals = sumRows(rows);
  const professionals = new Set(rows.map((row) => row.professional).filter(Boolean)).size;
  const items = [
    ["Plantões", `${totals.count.toLocaleString("pt-BR")}`, `${professionals} ${professionals === 1 ? "profissional" : "profissionais"}`],
    [options.hours === "previsto" ? "Horas previstas" : "Horas consideradas", hoursLabel(options.hours === "previsto" ? totals.planned : totals.considered), options.hours === "previsto" ? "" : `de ${hoursLabel(totals.planned)} previstas`],
    ["Valor previsto", money(totals.plannedValue), options.hours === "previsto" ? "" : `considerado ${money(totals.consideredValue)}`],
  ];
  if (options.payments) items.push(["Pagamentos", money(totals.payments), `${rows.filter((row) => row.paid).length} plantões marcados como pagos`]);
  items.push(["Total", money(totals.total), "a pagar no período"]);
  /* Indicadores no fim do relatório: são o total geral (não há tabela de
     Total geral, que repetia os mesmos valores). */
  const kpisHtml = `<dl class="pp-report-kpis">${items.map(([label, value, note]) => `<div class="pp-report-kpi"><dt>${label}</dt><dd>${value}</dd>${note ? `<span>${escape(note)}</span>` : ""}</div>`).join("")}</dl>`;

  /* Entrada do relatório: o mesmo fade com subida dos modais. */
  doc.classList.remove("pp-report-doc--enter");
  void doc.offsetWidth;
  doc.classList.add("pp-report-doc--enter");

  docBody.innerHTML =
    (options.format === "detalhado" ? renderDetailed(rows, options) : renderConsolidated(rows, options)) +
    `<section class="pp-report-grand" aria-label="Total geral">${kpisHtml}</section>`;
  doc.scrollIntoView({ behavior: "smooth", block: "start" });
  updateJump();
  showToast(`Relatório gerado: ${totals.count.toLocaleString("pt-BR")} plantões.`);
}

/* Gerar relatório: o ícone gira e o rótulo vira "Gerando relatório…" por
   um instante antes de montar as tabelas. Cliques repetidos são ignorados
   enquanto gira; sem animação (prefers-reduced-motion) a pausa é menor. */
const generateButton = document.querySelector("[data-report-generate]");
const generateLabel = generateButton.querySelector("[data-report-generate-label]");
const GENERATE_DELAY = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 250 : 700;
let generating = false;

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (generating) return;
  if (!validPeriod(readOptions())) return;
  generating = true;
  generateButton.setAttribute("aria-busy", "true");
  generateLabel.textContent = "Gerando relatório…";
  window.setTimeout(() => {
    try {
      generate();
    } finally {
      generating = false;
      generateButton.removeAttribute("aria-busy");
      generateLabel.textContent = "Gerar relatório";
    }
  }, GENERATE_DELAY);
});

/* Filtros mudaram depois de gerar: avisa que o relatório está desatualizado. */
form.addEventListener("change", () => {
  if (lastReport && !doc.hidden) doc.classList.add("pp-report-doc--stale");
});

/* ---------------------------------------------------- regras das colunas */
const setSelect = (name, value) => {
  const select = field(name);
  if (select.value === value) return;
  select.value = value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
};
const onlyDetailed = document.querySelectorAll("[data-report-only-detailed]");
function syncFormatRules() {
  const detailed = field("formato").value === "detalhado";
  onlyDetailed.forEach((element) => (element.hidden = !detailed));
  if (!detailed) {
    setSelect("entradaSaida", "nao");
    setSelect("exibicao", "padrao");
  }
}
field("formato").addEventListener("change", syncFormatRules);
field("horas").addEventListener("change", () => {
  if (field("formato").value === "detalhado" && field("horas").value !== "previsto") setSelect("entradaSaida", "detalhes");
});
syncFormatRules();

/* ------------------------------------- pular para o resumo / ir para o início
   Botão flutuante ao lado do chat de suporte enquanto há relatório na tela. Com
   o título do relatório à vista, leva ao resumo (os indicadores no fim);
   depois de passar do título, volta ao início do relatório. Some quando o
   resumo já está à vista e o título também (relatório curto). */
const scroller = document.querySelector("[data-report-scroll]");
const jump = document.querySelector("[data-report-jump]");
const jumpButton = document.querySelector("[data-report-jump-btn]");
const jumpLabel = document.querySelector("[data-report-jump-label]");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let jumpMode = "resumo";

function updateJump() {
  const head = doc.querySelector(".pp-report-doc__head");
  const summary = docBody.querySelector(".pp-report-grand");
  if (doc.hidden || !summary || doc.closest("[hidden]")) {
    jump.hidden = true;
    return;
  }
  jump.hidden = false;
  const view = scroller.getBoundingClientRect();
  const headGone = head.getBoundingClientRect().bottom < view.top;
  const summaryRect = summary.getBoundingClientRect();
  const summaryInView = summaryRect.top < view.bottom && summaryRect.bottom > view.top;
  jumpMode = headGone ? "inicio" : "resumo";
  const show = headGone || !summaryInView;
  jumpLabel.textContent = jumpMode === "inicio" ? "Ir para o início" : "Pular para o resumo";
  jump.querySelectorAll("[data-jump-icon]").forEach((icon) => (icon.hidden = icon.dataset.jumpIcon !== jumpMode));
  jumpButton.hidden = !show;
}

let jumpFrame = 0;
scroller.addEventListener(
  "scroll",
  () => {
    cancelAnimationFrame(jumpFrame);
    jumpFrame = requestAnimationFrame(updateJump);
  },
  { passive: true }
);
window.addEventListener("resize", updateJump);

jumpButton.addEventListener("click", () => {
  const behavior = reduceMotion.matches ? "auto" : "smooth";
  if (jumpMode === "inicio") doc.scrollIntoView({ behavior, block: "start" });
  /* Até o fim da área: o resumo fica acima da faixa reservada à pílula. */
  else scroller.scrollTo({ top: scroller.scrollHeight, behavior });
});

/* ------------------------------------------------- linha de filtros rolável
   A linha de filtros rola na horizontal em telas estreitas, e a rolagem
   cortaria as listas dos selects (absolutas, abaixo do campo). Enquanto uma
   lista está aberta nessa linha, ela fica fixa na tela, no mesmo lugar, e
   acompanha a rolagem da linha e da página. */
const filtersRow = document.querySelector("[data-report-filters]");

function placeFilterMenu(menu) {
  const anchor = menu.parentElement.getBoundingClientRect();
  menu.style.position = "fixed";
  menu.style.width = `${anchor.width}px`;
  if (menu.classList.contains("pp-select-menu--above")) {
    menu.style.top = "auto";
    menu.style.bottom = `${window.innerHeight - anchor.top + 1}px`;
  } else {
    menu.style.bottom = "auto";
    menu.style.top = `${anchor.bottom + 1}px`;
  }
  if (menu.classList.contains("pp-select-menu--right")) {
    menu.style.left = "auto";
    menu.style.right = `${window.innerWidth - anchor.right}px`;
  } else {
    menu.style.right = "auto";
    menu.style.left = `${anchor.left}px`;
  }
}

function syncFilterMenus() {
  filtersRow.querySelectorAll(".pp-select-menu").forEach((menu) => {
    if (menu.hidden) {
      ["position", "width", "top", "bottom", "left", "right"].forEach((prop) => menu.style.removeProperty(prop));
    } else {
      placeFilterMenu(menu);
    }
  });
}

new MutationObserver(syncFilterMenus).observe(filtersRow, { subtree: true, attributes: true, attributeFilter: ["hidden", "class"] });
filtersRow.addEventListener("scroll", syncFilterMenus, { passive: true });
document.querySelector("[data-report-scroll]")?.addEventListener("scroll", syncFilterMenus, { passive: true });
window.addEventListener("resize", syncFilterMenus);

/* ------------------------------------------- recolher o cartão de filtros
   Recolher/Expandir (centrado no rodapé do cartão) esconde filtros, colunas
   e o aviso beta; recolhido, mostra um resumo de uma linha. Só recolhe
   pelo botão (gerar o relatório não recolhe; a página rola até ele). */
const formToggle = document.querySelector("[data-report-form-toggle]");
const formToggleLabel = document.querySelector("[data-report-form-toggle-label]");
const formSummary = document.querySelector("[data-report-form-summary]");
const selectedText = (name) => field(name).selectedOptions[0]?.textContent.trim() || "";
const pickedLabel = (name, singular, plural, all) => {
  const count = field(name).selectedOptions.length;
  if (!count || count === field(name).options.length) return all;
  return count === 1 ? field(name).selectedOptions[0].textContent.trim() : `${count} ${plural}`;
};

function filtersSummaryText() {
  const from = field("inicio").value;
  const to = field("fim").value;
  const parts = [from && to ? `${shortDate(from)} a ${shortDate(to)}` : "Período não informado"];
  parts.push(pickedLabel("setores", "setor", "setores", "Todos os setores"));
  parts.push(pickedLabel("profissionais", "profissional", "profissionais", "Todos os profissionais"));
  parts.push(pickedLabel("tipos", "tipo", "tipos", "Todos os tipos"));
  const startTime = field("hora-inicio").value;
  const endTime = field("hora-fim").value;
  if (startTime || endTime) parts.push(`Início ${startTime ? `das ${startTime}` : ""}${startTime && endTime ? " " : ""}${endTime ? `até ${endTime}` : ""}`);
  return parts.join(" · ");
}

function columnsSummaryText() {
  const detailed = field("formato").value === "detalhado";
  const extras = [];
  if (detailed && field("entradaSaida").value !== "nao") extras.push(field("entradaSaida").value === "horas" ? "entrada e saída (horas)" : "entrada e saída");
  if (field("bruto").value === "sim") extras.push("valor bruto");
  if (field("bonificacao").value !== "nao") extras.push(field("bonificacao").value === "total" ? "bonificação (total)" : "bonificação");
  if (field("produtividade").value !== "nao") extras.push(field("produtividade").value === "total" ? "produtividade (total)" : "produtividade");
  if (field("pagamentos").value === "sim") extras.push("pagamentos");
  if (field("bancarios").value === "sim") extras.push("dados bancários");
  if (field("faturamento").value === "sim") extras.push("faturamento");
  if (field("valorHora").value === "sim") extras.push("valor por hora");
  const parts = [selectedText("formato"), selectedText("horas"), extras.length ? `Com ${extras.join(", ")}` : "Sem colunas extras", `Agrupado por ${selectedText("agrupamento").toLowerCase()}`];
  if (detailed && field("exibicao").value === "por-pagina") parts.push("um profissional por página");
  return parts.join(" · ");
}

const formSummaryText = () => `${filtersSummaryText()} · ${columnsSummaryText()}`;

function setFormCollapsed(collapsed) {
  form.toggleAttribute("data-collapsed", collapsed);
  formToggle.setAttribute("aria-expanded", String(!collapsed));
  formToggleLabel.textContent = collapsed ? "Expandir filtros" : "Recolher";
  formSummary.textContent = collapsed ? formSummaryText() : "";
  formSummary.title = formSummary.textContent;
}

formToggle.addEventListener("click", () => setFormCollapsed(!form.hasAttribute("data-collapsed")));
form.addEventListener("change", () => {
  if (form.hasAttribute("data-collapsed")) setFormCollapsed(true);
});

/* --------------------------------------------------------- confirmação */
/* Opcional: field ({ label, value }) mostra um campo de texto, cujo valor
   vai para onAccept; busy ("Criando fechamento…") deixa o modal aberto com
   o botão girando antes de chamar onAccept (que pode sair da página). */
const confirmModal = document.querySelector("#report-confirm-modal");
const confirmField = confirmModal.querySelector("[data-report-confirm-field]");
const confirmInput = confirmModal.querySelector("[data-report-confirm-input]");
const confirmSubmit = confirmModal.querySelector("[data-report-confirm-submit]");
const confirmAcceptLabel = confirmModal.querySelector("[data-report-confirm-accept]");
let confirmAccept = null;
let confirmCancel = null;
let confirmBusy = "";
function confirmAction({ title, heading, paragraphs, accept, onAccept, onCancel, field: input, busy }) {
  confirmModal.querySelector("[data-report-confirm-title]").textContent = title;
  confirmModal.querySelector("[data-report-confirm-heading]").textContent = heading;
  confirmModal.querySelector("[data-report-confirm-heading]").hidden = !heading;
  confirmModal.querySelector("[data-report-confirm-text]").innerHTML = paragraphs.map((text) => `<p>${text}</p>`).join("");
  confirmAcceptLabel.textContent = accept;
  confirmSubmit.removeAttribute("aria-busy");
  confirmField.hidden = !input;
  if (input) {
    confirmModal.querySelector("[data-report-confirm-field-label]").textContent = input.label;
    confirmInput.value = input.value;
    confirmInput.required = true;
  } else {
    confirmInput.required = false;
  }
  confirmAccept = onAccept;
  confirmCancel = onCancel || null;
  confirmBusy = busy || "";
  confirmModal.showModal();
  if (input) {
    confirmInput.focus();
    confirmInput.select();
  }
}
confirmModal.querySelectorAll("[data-report-confirm-cancel]").forEach((button) =>
  button.addEventListener("click", () => {
    if (confirmSubmit.getAttribute("aria-busy") !== "true") confirmModal.close("cancel");
  })
);
confirmModal.addEventListener("cancel", (event) => {
  if (confirmSubmit.getAttribute("aria-busy") === "true") event.preventDefault();
  else confirmModal.returnValue = "cancel";
});
confirmModal.querySelector("[data-report-confirm-form]").addEventListener("submit", (event) => {
  if (!confirmBusy) {
    confirmModal.returnValue = "ok";
    return;
  }
  event.preventDefault();
  if (confirmSubmit.getAttribute("aria-busy") === "true") return;
  const value = confirmInput.value.trim();
  if (!confirmField.hidden && !value) {
    confirmInput.focus();
    return;
  }
  confirmSubmit.setAttribute("aria-busy", "true");
  confirmAcceptLabel.textContent = confirmBusy;
  const accept = confirmAccept;
  window.setTimeout(() => accept?.(value), GENERATE_DELAY + 300);
});
confirmModal.addEventListener("close", () => {
  const accepted = confirmModal.returnValue === "ok";
  confirmModal.returnValue = "";
  const callback = accepted ? confirmAccept : confirmCancel;
  confirmAccept = confirmCancel = null;
  callback?.();
});

/* Tirar pagamentos: aviso da tela atual. */
field("pagamentos").addEventListener("change", () => {
  if (field("pagamentos").value !== "nao") return;
  confirmAction({
    title: "Atenção",
    heading: "Existem plantões que podem já ter sido pagos",
    paragraphs: [
      "Você está tirando as colunas de pagamento deste relatório. Sem elas não dá para ver quais plantões já foram pagos, o que pode levar a pagamentos em duplicidade.",
      "<strong>Recomendamos manter as colunas de pagamento.</strong>",
    ],
    accept: "Tirar mesmo assim",
    onAccept: () => {},
    onCancel: () => setSelect("pagamentos", "sim"),
  });
});

/* ------------------------------------------------------------- fechamento
   Criar fechamento pede o nome (sugestão: "Fechamento de 01/12/2026 a
   31/12/2026"), guarda os valores do relatório por profissional (com os
   dados bancários) em "pp-fechamentos" e abre a página do fechamento
   (/financeiro/fechamento/<id>). Plantões sem responsável ficam de fora. */
const closureId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`);

function closureProfessionals(rows) {
  const byName = new Map();
  rows.forEach((row) => {
    if (!row.professional) return;
    const entry = byName.get(row.professional) || { shifts: 0, toReceive: 0 };
    entry.shifts += 1;
    entry.toReceive = round2(entry.toReceive + row.total);
    byName.set(row.professional, entry);
  });
  return [...byName.entries()]
    .sort(([a], [b]) => a.localeCompare(b, "pt-BR"))
    .map(([name, entry]) => {
      const profile = profileOf(name);
      const seed = hash(`fechamento|${name}`);
      /* Alguns profissionais sem dados bancários, como no sistema atual. */
      const bank =
        seed % 9 === 4
          ? null
          : {
              favorite: profile.bank.text,
              method: profile.bank.method,
              cpf: `Pix · chave CPF ${profile.billing.kind === "CPF" ? profile.billing.doc : cpfOf(seed)}`,
              cnpj: profile.billing.kind === "CNPJ" ? `Pix · chave CNPJ ${profile.billing.doc}` : "",
            };
      return { name, crm: profile.crm, shifts: entry.shifts, toReceive: entry.toReceive, paid: 0, bank };
    });
}

closureButton.addEventListener("click", () => {
  if (!lastReport) return;
  const { options, rows } = lastReport;
  const professionals = closureProfessionals(rows);
  const shifts = professionals.reduce((sum, item) => sum + item.shifts, 0);
  const total = round2(professionals.reduce((sum, item) => sum + item.toReceive, 0));
  const withoutProfessional = rows.filter((row) => !row.professional).length;
  const paragraphs = [
    `${shifts.toLocaleString("pt-BR")} plantões de ${professionals.length} ${professionals.length === 1 ? "profissional" : "profissionais"}, total de <strong>${money(total)}</strong>.`,
    "O fechamento guarda os valores deste relatório para o pagamento do período.",
  ];
  if (withoutProfessional) paragraphs.push(`${withoutProfessional.toLocaleString("pt-BR")} ${withoutProfessional === 1 ? "plantão sem responsável fica" : "plantões sem responsável ficam"} de fora.`);
  confirmAction({
    title: "Criar fechamento",
    heading: "",
    field: { label: "Nome do fechamento", value: `Fechamento de ${shortDate(options.from)} a ${shortDate(options.to)}` },
    paragraphs,
    accept: "Criar fechamento",
    busy: "Criando fechamento…",
    onAccept: (name) => {
      const closure = {
        id: closureId(),
        name,
        from: options.from,
        to: options.to,
        hours: options.hours,
        createdAt: new Date().toISOString(),
        createdBy: COORDINATOR,
        professionals,
        remessas: [],
        retornos: [],
      };
      const closures = readStore(CLOSURES_KEY);
      closures.unshift(closure);
      writeStore(CLOSURES_KEY, closures);
      location.href = `/financeiro/fechamento/${closure.id}`;
    },
  });
});

printButton.addEventListener("click", () => window.print());

/* --------------------------------------------------------------- arquivos */
const filesBody = document.querySelector("[data-report-files]");
const filesEmpty = document.querySelector("[data-report-files-empty]");
const filesCount = document.querySelector("[data-report-files-count]");

function renderFiles() {
  const files = readStore(FILES_KEY);
  filesCount.textContent = files.length ? String(files.length) : "";
  filesEmpty.hidden = files.length > 0;
  filesBody.innerHTML = files
    .map((file) => {
      const requested = new Date(file.requestedAt);
      const ready = file.status === "pronto";
      return `<tr>
        <td><span class="pp-search-strong">Financeiro unificado</span><span class="pp-search-sub">${escape(file.summary)}</span></td>
        <td>CSV (Excel)</td>
        <td class="tabular-nums">${shortDate(file.options.from)} a ${shortDate(file.options.to)}</td>
        <td class="tabular-nums">${requested.toLocaleDateString("pt-BR")} às ${pad2(requested.getHours())}:${pad2(requested.getMinutes())}</td>
        <td><span class="pp-search-tag pp-search-tag--${ready ? "green" : "yellow"}">${ready ? "Disponível" : "Gerando…"}</span></td>
        <td class="text-right whitespace-nowrap">
          <button type="button" class="pp-btn pp-btn--md pp-btn--outline px-3" data-file-download="${file.id}" ${ready ? "" : "disabled"}>
            <pp-icon type="tools" name="download" color="currentColor" class="size-4" aria-hidden="true"></pp-icon>Baixar
          </button>
          <button type="button" class="pp-btn pp-btn--md pp-btn--red pp-btn--outline pp-btn--icon ml-1" aria-label="Remover da lista" title="Remover da lista" data-file-remove="${file.id}">
            <pp-icon type="tools" name="delete" tone="solid" color="currentColor" class="size-4" aria-hidden="true"></pp-icon>
          </button>
        </td>
      </tr>`;
    })
    .join("");
}

function fileName(options) {
  return `financeiro-unificado_${options.from}_a_${options.to}_${options.format}.csv`;
}

function download(options) {
  const blob = new Blob([csvOf(buildRows(options), options)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName(options);
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

exportButton.addEventListener("click", () => {
  const options = readOptions();
  if (!validPeriod(options)) return;
  const files = readStore(FILES_KEY);
  const file = {
    id: `arquivo-${Date.now()}`,
    options,
    summary: `${options.format === "detalhado" ? "Detalhado" : "Consolidado"} · ${HOURS_LABEL[options.hours]} · por ${field("agrupamento").selectedOptions[0].textContent.toLowerCase()}`,
    requestedAt: new Date().toISOString(),
    status: "gerando",
  };
  files.unshift(file);
  writeStore(FILES_KEY, files.slice(0, 30));
  renderFiles();
  showToast("A planilha está sendo gerada. Ela fica na aba Arquivos.");
  /* A geração demora um pouco (como na tela atual); depois fica disponível. */
  setTimeout(() => {
    writeStore(
      FILES_KEY,
      readStore(FILES_KEY).map((item) => (item.id === file.id ? { ...item, status: "pronto" } : item))
    );
    renderFiles();
    showToast("Planilha pronta na aba Arquivos.");
  }, 1500);
});

filesBody.addEventListener("click", (event) => {
  const target = event.target instanceof Element ? event.target : null;
  const downloadButton = target?.closest("[data-file-download]");
  const removeButton = target?.closest("[data-file-remove]");
  if (downloadButton) {
    const file = readStore(FILES_KEY).find((item) => item.id === downloadButton.dataset.fileDownload);
    if (file) download(file.options);
  } else if (removeButton) {
    writeStore(
      FILES_KEY,
      readStore(FILES_KEY).filter((item) => item.id !== removeButton.dataset.fileRemove)
    );
    renderFiles();
    showToast("Arquivo removido da lista.");
  }
});

/* Arquivos que ficaram "gerando" (página fechada no meio): ficam prontos. */
writeStore(
  FILES_KEY,
  readStore(FILES_KEY).map((item) => ({ ...item, status: "pronto" }))
);
renderFiles();

/* ------------------------------------------------------------------ abas */
const tabs = [...document.querySelectorAll("[data-report-tab]")];
function selectTab(name, focus = false) {
  tabs.forEach((button) => {
    const on = button.dataset.reportTab === name;
    button.setAttribute("aria-selected", String(on));
    button.tabIndex = on ? 0 : -1;
    if (on && focus) button.focus();
  });
  document.querySelectorAll("[data-report-panel]").forEach((panel) => (panel.hidden = panel.dataset.reportPanel !== name));
  /* Exportar e Gerar (e, no rodapé, Criar fechamento) só na aba Relatórios. */
  document.querySelector("[data-report-actions]").hidden = name !== "gerar";
  updateJump();
}
tabs.forEach((button) => button.addEventListener("click", () => selectTab(button.dataset.reportTab)));
document.querySelector("[data-report-tabs]").addEventListener("keydown", (event) => {
  if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
  event.preventDefault();
  const index = tabs.findIndex((button) => button.getAttribute("aria-selected") === "true");
  selectTab(tabs[(index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length].dataset.reportTab, true);
});
})();
