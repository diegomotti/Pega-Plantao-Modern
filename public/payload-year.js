/* Painel › Carga horária anual (painel/carga-horaria-anual.html).

   Mapa de calor de UM setor: meses (linhas) × dias 1–31 (colunas), com as
   horas escaladas em cada dia comparadas com a carga máxima daquele dia
   (como em /CargaHorariaAnual do sistema atual). Mesmas cores e regras da
   Carga horária semanal (payload.js):

   - Só contam plantões com profissional.
   - "Dividir à meia-noite": um plantão 19:00 → 07:00 soma 5 h no dia em que
     começa e 7 h no seguinte (inclusive de 31/12 para 1/1).
   - "Visualizar furos": dias com plantões sem profissional ganham um ponto
     vermelho; as horas em furo aparecem no balão da célula e no rodapé.
   - "Bloquear carga horária" (por setor): só guardado e mostrado aqui; é a
     escala que impediria passar do máximo.
   - Máximos por dia do ano, por setor; em branco = sem limite. Na primeira
     visita vêm de exemplo (por dia da semana, determinísticos por setor).

   Configuração salva no navegador (localStorage "pp-carga-horaria-anual"):
   { options: { split, furos }, sectors: { [setor]: { lock, years: { [ano]: { "aaaa-mm-dd": horas } } } } }

   Depende de app.js (syncSelects, showToast) e shift-data.js (ShiftData). */

(() => {
  const STORAGE_KEY = "pp-carga-horaria-anual";
  const SECTOR_KEY = "pp-carga-horaria-anual-setor";
  const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const MONTHS_SHORT = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
  /* Índice = Date#getDay() (0 = domingo). */
  const WEEKDAY_LETTER = ["D", "S", "T", "Q", "Q", "S", "S"];
  const WEEKDAY_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  const WEEKDAY_LONG = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];

  const $ = (selector) => document.querySelector(selector);
  const sectorSelect = $("[data-annual-sector]");
  const title = $("[data-annual-title]");
  const subtitle = $("[data-annual-subtitle]");
  const yearTitle = $("[data-annual-year]");
  const optionsList = $("[data-annual-options]");
  const legendFuro = $("[data-annual-legend-furo]");
  const head = $("[data-annual-head]");
  const body = $("[data-annual-body]");
  const foot = $("[data-annual-foot]");
  const caption = $("[data-annual-caption]");
  const modal = $("#annual-config-modal");
  const form = $("[data-annual-config-form]");
  const configError = $("[data-annual-config-error]");

  const { dateKey } = ShiftData;
  const todayKey = dateKey(new Date());

  /* ------------------------------------------------------------ helpers */
  const minutesOf = (time) => {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
  };
  const number = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
  const hoursText = (hours) => `${number.format(hours)} h`;
  const daysIn = (year, month) => new Date(year, month + 1, 0).getDate();
  const keyOf = (year, month, day) => `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const shortName = (sector) => sector.replace(/^Setor\s+/i, "");
  const dayLabel = (year, month, day) => `${WEEKDAY_LONG[new Date(year, month, day).getDay()]}, ${day} de ${MONTHS[month]} de ${year}`;

  function hash(text) {
    let value = 2166136261;
    for (let index = 0; index < text.length; index += 1) {
      value ^= text.charCodeAt(index);
      value = Math.imul(value, 16777619);
    }
    return value >>> 0;
  }

  /* ------------------------------------------------------ configuração */
  function loadAll() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") || {};
      return { options: { split: false, furos: true, ...(saved.options || {}) }, sectors: saved.sectors || {} };
    } catch {
      return { options: { split: false, furos: true }, sectors: {} };
    }
  }

  function saveAll(all) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
    } catch {
      /* Sem localStorage: vale só nesta página. */
    }
  }

  /* Máximos de exemplo por dia da semana (alguns dias sem limite). */
  function sampleLimits(sector, year) {
    const byWeekday = Array.from({ length: 7 }, (_, weekday) => {
      const roll = hash(`${sector}|anual|${weekday}`) % 10;
      return roll < 2 ? null : [12, 24, 24, 36, 36, 48, 12, 24][roll - 2];
    });
    const limits = {};
    for (let month = 0; month < 12; month += 1) {
      for (let day = 1; day <= daysIn(year, month); day += 1) {
        const value = byWeekday[new Date(year, month, day).getDay()];
        if (value != null) limits[keyOf(year, month, day)] = value;
      }
    }
    return limits;
  }

  function sectorConfig(all, sector, year) {
    const entry = all.sectors[sector] || {};
    const limits = entry.years?.[year] ?? sampleLimits(sector, year);
    return { lock: Boolean(entry.lock), limits };
  }

  /* ------------------------------------------------------------- dados */
  /* Horas com profissional e horas em furo de cada dia do ano. */
  function hoursOfYear(sector, year, split) {
    const hours = new Map();
    const furos = new Map();
    const add = (map, key, value) => map.set(key, (map.get(key) || 0) + value);
    const first = new Date(year, 0, 0); /* 31/12 do ano anterior: leva a sobra da meia-noite */
    const last = new Date(year, 11, 31);
    for (let date = first; date <= last; date.setDate(date.getDate() + 1)) {
      const key = dateKey(date);
      const next = new Date(date);
      next.setDate(next.getDate() + 1);
      const nextKey = dateKey(next);
      const inYear = date.getFullYear() === year;
      ShiftData.shiftsFor(sector, key).forEach((shift) => {
        const start = minutesOf(shift.start);
        const length = (minutesOf(shift.end) - start + 1440) % 1440 || 1440;
        if (!shift.name) {
          if (inYear) add(furos, key, length / 60);
          return;
        }
        const firstDay = Math.min(length, 1440 - start);
        if (!split) {
          if (inYear) add(hours, key, length / 60);
          return;
        }
        if (inYear) add(hours, key, firstDay / 60);
        if (length > firstDay && next.getFullYear() === year) add(hours, nextKey, (length - firstDay) / 60);
      });
    }
    return { hours, furos };
  }

  /* Nível da célula: none (sem máximo), over, full ou low-1..4. */
  function levelOf(hours, max) {
    if (max == null) return "none";
    if (hours > max + 1e-9) return "over";
    if (hours >= max - 1e-9) return "full";
    const missing = 1 - hours / max;
    return `low-${Math.min(4, Math.max(1, Math.ceil(missing * 4)))}`;
  }

  function describe(hours, max) {
    if (max == null) return `${hoursText(hours)} escaladas, sem carga máxima`;
    if (hours > max + 1e-9) return `${hoursText(hours)} de ${hoursText(max)}: ${hoursText(hours - max)} acima do máximo`;
    if (hours >= max - 1e-9) return `${hoursText(hours)} de ${hoursText(max)}: carga completa`;
    return `${hoursText(hours)} de ${hoursText(max)}: faltam ${hoursText(max - hours)}`;
  }

  /* -------------------------------------------------------------- tela */
  let year = new Date().getFullYear();
  let sector = "";

  function dayCell(month, day, hours, max, furo) {
    const td = document.createElement("td");
    const level = levelOf(hours, max);
    const date = new Date(year, month, day);
    const key = keyOf(year, month, day);
    td.className = `pp-annual-cell pp-payload-cell--${level}`;
    if (date.getDay() === 0 || date.getDay() === 6) td.classList.add("pp-annual-cell--weekend");
    if (key === todayKey) {
      td.classList.add("pp-annual-cell--today");
      td.setAttribute("aria-current", "date");
    }
    const furoText = furo ? `\nFuros: ${hoursText(furo)} em vagas sem profissional` : "";
    td.title = `${dayLabel(year, month, day)}\n${describe(hours, max)}${furoText}`;
    td.innerHTML = `
      <span class="pp-annual-cell__weekday" aria-hidden="true">${WEEKDAY_LETTER[date.getDay()]}</span>
      <span class="pp-annual-cell__value">${number.format(hours)}</span>
      ${max != null ? `<span class="pp-annual-cell__max" aria-hidden="true">/${number.format(max)}</span>` : ""}
      ${furo ? '<span class="pp-annual-furo-dot pp-annual-cell__furo" aria-hidden="true"></span>' : ""}
      <span class="sr-only"> horas. ${describe(hours, max)}.${furo ? ` Furos: ${hoursText(furo)}.` : ""}</span>`;
    return td;
  }

  function totalCell(hours, max, label, furo) {
    const td = document.createElement("td");
    td.className = `pp-payload-cell pp-annual-total pp-payload-cell--${levelOf(hours, max)}`;
    const furoText = furo ? `\nFuros: ${hoursText(furo)}` : "";
    td.title = `${label}\n${describe(hours, max)}${furoText}`;
    td.innerHTML = `
      <strong class="pp-payload-cell__value">${number.format(hours)}</strong>
      ${max != null ? `<span class="pp-payload-cell__max">/ ${number.format(max)}</span>` : ""}
      ${
        max != null
          ? `<span class="pp-payload-cell__bar" aria-hidden="true" style="--pp-payload-fill:${Math.min(100, max ? (hours / max) * 100 : 100)}%"></span>`
          : ""
      }
      <span class="sr-only"> horas. ${describe(hours, max)}.${furo ? ` Furos: ${hoursText(furo)}.` : ""}</span>`;
    return td;
  }

  function renderOptions(all, config) {
    const items = [
      ["Meia-noite", all.options.split ? "divide" : "não divide"],
      ["Furos", all.options.furos ? "visíveis" : "ocultos"],
      ["Bloqueio da carga", config.lock ? "sim" : "não"],
    ];
    optionsList.innerHTML = items
      .map(([label, value]) => `<li${label === "Bloqueio da carga" && config.lock ? ' class="pp-annual-options__on"' : ""}>${label}: <strong>${value}</strong></li>`)
      .join("");
  }

  function render() {
    const all = loadAll();
    const config = sectorConfig(all, sector, year);
    const { hours, furos } = hoursOfYear(sector, year, all.options.split);
    const showFuros = all.options.furos;

    title.textContent = shortName(sector);
    subtitle.textContent = `${ShiftData.placeOf(sector)} · horas escaladas em cada dia do ano, comparadas com a carga máxima do dia.`;
    yearTitle.textContent = String(year);
    caption.textContent = `Carga horária anual de ${sector} em ${year}, em horas`;
    legendFuro.hidden = !showFuros;
    renderOptions(all, config);

    /* Cabeçalho: Mês | 1–31 | Total. */
    head.innerHTML =
      '<th scope="col" class="pp-payload-table__sector pp-annual-month">Mês</th>' +
      Array.from({ length: 31 }, (_, index) => `<th scope="col" class="pp-annual-day">${index + 1}</th>`).join("") +
      '<th scope="col" class="pp-payload-day pp-payload-day--week pp-annual-total-head"><span class="pp-payload-day__number">Total</span><small>do mês</small></th>';

    body.replaceChildren();
    const year_ = { hours: 0, max: 0, hasMax: false, furo: 0, missing: 0, missingDays: 0, overDays: 0, fullDays: 0, furoDays: 0 };

    for (let month = 0; month < 12; month += 1) {
      const row = document.createElement("tr");
      row.className = "pp-payload-row pp-annual-row";
      const th = document.createElement("th");
      th.scope = "row";
      th.className = "pp-annual-month";
      th.innerHTML = `${MONTHS_SHORT[month]}<small>${year}</small>`;
      th.title = `${MONTHS[month]} de ${year}`;
      row.append(th);

      const total = { hours: 0, max: 0, hasMax: false, furo: 0 };
      const length = daysIn(year, month);
      for (let day = 1; day <= 31; day += 1) {
        if (day > length) {
          const td = document.createElement("td");
          td.className = "pp-annual-cell pp-annual-cell--void";
          td.setAttribute("aria-hidden", "true");
          row.append(td);
          continue;
        }
        const key = keyOf(year, month, day);
        const value = hours.get(key) || 0;
        const max = config.limits[key] ?? null;
        const furo = showFuros ? furos.get(key) || 0 : 0;
        row.append(dayCell(month, day, value, max, furo));

        total.hours += value;
        total.furo += furos.get(key) || 0;
        if (max != null) {
          total.max += max;
          total.hasMax = true;
          const level = levelOf(value, max);
          if (level === "over") year_.overDays += 1;
          else if (level === "full") year_.fullDays += 1;
          else {
            year_.missingDays += 1;
            year_.missing += max - value;
          }
        }
        if (furos.get(key)) year_.furoDays += 1;
      }
      row.append(totalCell(total.hours, total.hasMax ? total.max : null, `${MONTHS[month]} de ${year}`, showFuros ? total.furo : 0));
      body.append(row);

      year_.hours += total.hours;
      year_.furo += total.furo;
      if (total.hasMax) {
        year_.max += total.max;
        year_.hasMax = true;
      }
    }

    /* Rodapé: resumo do ano + total. */
    const summary = [];
    if (year_.hasMax) {
      summary.push(
        `<span><strong>${number.format(year_.missingDays)}</strong> ${year_.missingDays === 1 ? "dia" : "dias"} com horas a preencher (faltam <strong>${hoursText(year_.missing)}</strong>)</span>`,
        `<span><strong>${number.format(year_.fullDays)}</strong> com carga completa</span>`,
        `<span class="pp-annual-summary__over"><strong>${number.format(year_.overDays)}</strong> acima do máximo</span>`
      );
    } else summary.push("<span>Nenhuma carga máxima configurada para este ano.</span>");
    if (showFuros) summary.push(`<span class="pp-annual-summary__furo"><strong>${hoursText(year_.furo)}</strong> em furos (${number.format(year_.furoDays)} ${year_.furoDays === 1 ? "dia" : "dias"})</span>`);

    foot.innerHTML = `
      <tr class="pp-payload-row pp-payload-row--total pp-annual-footer">
        <th scope="row" class="pp-annual-month">Total/Ano</th>
        <td colspan="31" class="pp-annual-summary">${summary.join('<span aria-hidden="true">·</span>')}</td>
      </tr>`;
    foot.firstElementChild.append(totalCell(year_.hours, year_.hasMax ? year_.max : null, `Total de ${year}`, showFuros ? year_.furo : 0));
  }

  /* --------------------------------------------------------- controles */
  /* Setores agrupados pelo local (o grupo é uma opção desabilitada, como na
     Sincronização de plantões). */
  ShiftData.places.forEach(({ place, sectors }) => {
    const header = new Option(place, "", false, false);
    header.disabled = true;
    header.dataset.selectGroup = "";
    sectorSelect.append(header, ...sectors.map((name) => new Option(shortName(name), name)));
  });
  try {
    const remembered = localStorage.getItem(SECTOR_KEY);
    if (remembered && ShiftData.sectors.includes(remembered)) sectorSelect.value = remembered;
  } catch {
    /* primeiro setor */
  }
  if (!sectorSelect.value) sectorSelect.value = ShiftData.sectors[0];
  sector = sectorSelect.value;
  if (typeof syncSelects === "function") syncSelects(sectorSelect.closest("div"));

  sectorSelect.addEventListener("change", () => {
    if (!sectorSelect.value) return;
    sector = sectorSelect.value;
    try {
      localStorage.setItem(SECTOR_KEY, sector);
    } catch {
      /* ok */
    }
    render();
  });

  const setYear = (value) => {
    year = value;
    render();
  };
  $("[data-annual-prev]").addEventListener("click", () => setYear(year - 1));
  $("[data-annual-next]").addEventListener("click", () => setYear(year + 1));
  $("[data-annual-print]").addEventListener("click", () => window.print());

  /* Setas do teclado na página (fora de campos) trocam o ano. */
  document.addEventListener("keydown", (event) => {
    if (modal.open || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target.closest("input, select, textarea, [contenteditable]")) return;
    if (event.key === "ArrowLeft") $("[data-annual-prev]").click();
    if (event.key === "ArrowRight") $("[data-annual-next]").click();
  });

  ShiftData.onChange(render);
  window.addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY) render();
  });

  /* ------------------------------------------------------ Configurar */
  const configHead = $("[data-annual-config-head]");
  const configBody = $("[data-annual-config-body]");
  const inputsOf = () => [...configBody.querySelectorAll("input[data-key]")];

  function numberInput(className) {
    const input = document.createElement("input");
    input.type = "number";
    input.min = "0";
    input.max = "999";
    input.step = "0.5";
    input.inputMode = "decimal";
    input.placeholder = "—";
    input.className = `pp-number pp-number--table ${className}`;
    return input;
  }

  /* Valor do campo: null (vazio), número válido ou NaN (inválido). */
  function readValue(input) {
    const text = input.value.trim().replace(",", ".");
    if (text === "") return null;
    const value = Number(text);
    return Number.isFinite(value) && value >= 0 && value <= 999 ? value : Number.NaN;
  }

  function showError(message) {
    configError.textContent = message;
    configError.hidden = !message;
  }

  function openConfig() {
    const all = loadAll();
    const config = sectorConfig(all, sector, year);
    $("[data-annual-config-sector]").textContent = sector;
    $("[data-annual-config-year]").textContent = String(year);
    form.elements.split.checked = all.options.split;
    form.elements.furos.checked = all.options.furos;
    form.elements.lock.checked = config.lock;
    showError("");

    configHead.innerHTML =
      '<th scope="col">Mês</th>' + Array.from({ length: 31 }, (_, index) => `<th scope="col">${index + 1}</th>`).join("");
    configBody.replaceChildren();
    for (let month = 0; month < 12; month += 1) {
      const row = document.createElement("tr");
      const th = document.createElement("th");
      th.scope = "row";
      th.textContent = MONTHS_SHORT[month];
      row.append(th);
      for (let day = 1; day <= 31; day += 1) {
        const td = document.createElement("td");
        if (day <= daysIn(year, month)) {
          const date = new Date(year, month, day);
          const key = keyOf(year, month, day);
          const input = numberInput("pp-annual-config__input");
          input.dataset.key = key;
          input.dataset.weekday = String(date.getDay());
          input.setAttribute("aria-label", `${dayLabel(year, month, day)}: carga máxima em horas`);
          input.title = `${WEEKDAY_SHORT[date.getDay()]}, ${day}/${String(month + 1).padStart(2, "0")}`;
          if (date.getDay() === 0 || date.getDay() === 6) input.classList.add("pp-annual-config__input--weekend");
          const value = config.limits[key];
          input.value = value == null ? "" : String(value);
          td.append(input);
        }
        row.append(td);
      }
      configBody.append(row);
    }

    modal.showModal();
    configBody.querySelector("input")?.focus();
  }

  $("[data-annual-config-open]").addEventListener("click", openConfig);
  modal.querySelectorAll("[data-annual-config-close]").forEach((button) => button.addEventListener("click", () => modal.close()));
  modal.addEventListener("click", (event) => {
    if (event.target === modal) modal.close();
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const limits = {};
    let invalid = 0;
    inputsOf().forEach((input) => {
      const value = readValue(input);
      const bad = Number.isNaN(value);
      input.toggleAttribute("aria-invalid", bad);
      if (bad) invalid += 1;
      else if (value != null) limits[input.dataset.key] = value;
    });
    if (invalid) {
      showError(`${invalid} ${invalid === 1 ? "dia tem" : "dias têm"} valor inválido. Use de 0 a 999 horas, ou deixe em branco.`);
      configBody.querySelector("[aria-invalid]")?.focus();
      return;
    }
    const all = loadAll();
    all.options = { split: form.elements.split.checked, furos: form.elements.furos.checked };
    const entry = (all.sectors[sector] ||= {});
    entry.lock = form.elements.lock.checked;
    (entry.years ||= {})[year] = limits;
    saveAll(all);
    modal.close();
    render();
    if (typeof showToast === "function") showToast(`Carga horária anual de ${shortName(sector)} salva.`);
  });

  /* CSV: data;carga_maxima (vazio = sem limite). Exporta o que está nos
     campos; a importação preenche os campos (salvar confirma). */
  $("[data-annual-export]").addEventListener("click", () => {
    const lines = ["data;carga_maxima", ...inputsOf().map((input) => `${input.dataset.key};${input.value.trim()}`)];
    const blob = new Blob([`﻿${lines.join("\r\n")}\r\n`], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `carga-horaria-anual-${shortName(sector).toLowerCase().replace(/\s+/g, "-")}-${year}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });

  const importFile = $("[data-annual-import-file]");
  $("[data-annual-import]").addEventListener("click", () => importFile.click());
  importFile.addEventListener("change", async () => {
    const file = importFile.files?.[0];
    importFile.value = "";
    if (!file) return;
    const text = (await file.text()).replace(/^﻿/, "");
    const byKey = new Map(inputsOf().map((input) => [input.dataset.key, input]));
    let applied = 0;
    let ignored = 0;
    text.split(/\r?\n/).forEach((line, index) => {
      if (!line.trim() || (index === 0 && /data/i.test(line))) return;
      const [rawDate = "", rawValue = ""] = line.split(/[;,\t]/).map((part) => part.trim());
      /* Aceita aaaa-mm-dd ou dd/mm/aaaa. */
      const match = rawDate.match(/^(\d{4})-(\d{2})-(\d{2})$/) || rawDate.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
      const key = match ? (match[1].length === 4 ? `${match[1]}-${match[2]}-${match[3]}` : `${match[3]}-${match[2]}-${match[1]}`) : "";
      const input = byKey.get(key);
      const probe = { value: rawValue };
      const value = readValue(probe);
      if (!input || Number.isNaN(value)) {
        ignored += 1;
        return;
      }
      input.value = value == null ? "" : String(value);
      input.removeAttribute("aria-invalid");
      applied += 1;
    });
    if (typeof showToast === "function") {
      showToast(
        applied
          ? `${applied} ${applied === 1 ? "dia importado" : "dias importados"}${ignored ? ` (${ignored} ${ignored === 1 ? "linha ignorada" : "linhas ignoradas"})` : ""}. Salve para confirmar.`
          : `Nenhum dia de ${year} encontrado no arquivo.`,
        { tone: !applied ? "error" : ignored ? "warning" : "success" }
      );
    }
  });

  render();
})();
