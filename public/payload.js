/* Painel › Carga horária (painel/carga-horaria.html).

   Mapa de calor de horas escaladas por setor × dia da semana, comparadas com
   a carga máxima configurada para cada setor em cada dia (como em
   /CargaHoraria do sistema atual):

   - Só contam plantões com profissional (vagas abertas não somam horas).
   - "Dividir à meia-noite": um plantão 19:00 → 07:00 soma 5 h no dia em que
     começa e 7 h no seguinte. Desligado, as 12 h ficam no dia do início.
   - Cor da célula: tons de âmbar (tertiary) para horas que faltam, mais
     escuro quanto mais falta; verde-claro quando a carga está completa;
     vermelho acima do máximo. Sem máximo, a célula fica neutra.
   - Configuração (máximos + meia-noite) salva por local no navegador
     (localStorage "pp-carga-horaria"). Na primeira visita os máximos vêm de
     exemplo (determinísticos por setor + dia).

   Depende de app.js (syncSelects) e shift-data.js (ShiftData). */

(() => {
  const STORAGE_KEY = "pp-carga-horaria";
  const PLACE_KEY = "pp-carga-horaria-local";
  const WEEKDAYS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
  const WEEKDAYS_LONG = ["segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado", "domingo"];
  const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

  const $ = (selector) => document.querySelector(selector);
  const placeSelect = $("[data-payload-place]");
  const placeTitle = $("[data-payload-place-title]");
  const splitToggle = $("[data-payload-split]");
  const period = $("[data-payload-period]");
  const head = $("[data-payload-head]");
  const body = $("[data-payload-body]");
  const caption = $("[data-payload-caption]");
  const empty = $("[data-payload-empty]");
  const table = $("[data-payload-table]");
  const modal = $("#payload-config-modal");
  const form = $("[data-payload-config-form]");

  const { dateKey, dateFromKey } = ShiftData;
  const todayKey = dateKey(new Date());

  /* ------------------------------------------------------------ helpers */
  const minutesOf = (time) => {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
  };
  const number = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
  const hoursText = (hours) => `${number.format(hours)} h`;
  const addDays = (date, days) => {
    const next = new Date(date);
    next.setDate(next.getDate() + days);
    return next;
  };
  /* Semana de segunda a domingo, como a Escala Semanal deste projeto. */
  const startOfWeek = (date) => {
    const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    return start;
  };
  const shortName = (sector) => sector.replace(/^Setor\s+/i, "");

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
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") || {};
    } catch {
      return {};
    }
  }

  function saveAll(all) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
    } catch {
      /* Sem localStorage: vale só nesta página. */
    }
  }

  /* Máximos de exemplo: alguns dias sem limite, os demais entre 12 e 48 h. */
  function sampleLimits(place) {
    const limits = {};
    ShiftData.sectorsOf(place).forEach((sector) => {
      limits[sector] = WEEKDAYS.map((_, weekday) => {
        const roll = hash(`${sector}|${weekday}`) % 10;
        return roll < 2 ? null : [12, 24, 24, 36, 36, 48, 12, 24][roll - 2];
      });
    });
    return limits;
  }

  function configOf(place) {
    const saved = loadAll()[place];
    const limits = { ...sampleLimits(place), ...(saved?.limits || {}) };
    return { split: saved?.split ?? false, limits };
  }

  function storeConfig(place, config) {
    const all = loadAll();
    all[place] = config;
    saveAll(all);
  }

  /* ------------------------------------------------------------- dados */
  /* Horas de cada setor em cada dia da semana (índice 0 = segunda). */
  function hoursByDay(sectors, weekStart, split) {
    const days = Array.from({ length: 7 }, (_, index) => dateKey(addDays(weekStart, index)));
    const previous = dateKey(addDays(weekStart, -1));
    const result = new Map(sectors.map((sector) => [sector, Array(7).fill(0)]));

    sectors.forEach((sector) => {
      const totals = result.get(sector);
      [previous, ...days].forEach((key, position) => {
        const index = position - 1; /* -1 = domingo anterior */
        ShiftData.shiftsFor(sector, key)
          .filter((shift) => shift.name)
          .forEach((shift) => {
            const start = minutesOf(shift.start);
            const length = (minutesOf(shift.end) - start + 1440) % 1440 || 1440;
            const firstDay = Math.min(length, 1440 - start);
            if (!split) {
              if (index >= 0) totals[index] += length / 60;
              return;
            }
            if (index >= 0) totals[index] += firstDay / 60;
            if (length > firstDay && index + 1 < 7) totals[index + 1] += (length - firstDay) / 60;
          });
      });
    });
    return result;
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
  let weekStart = startOfWeek(new Date());
  let place = "";

  function cell(hours, max, label, strong = false) {
    const td = document.createElement("td");
    const level = levelOf(hours, max);
    td.className = `pp-payload-cell pp-payload-cell--${level}`;
    td.title = `${label}\n${describe(hours, max)}`;
    const value = document.createElement(strong ? "strong" : "span");
    value.className = "pp-payload-cell__value";
    value.textContent = number.format(hours);
    td.append(value);
    if (max != null) {
      const limit = document.createElement("span");
      limit.className = "pp-payload-cell__max";
      limit.textContent = `/ ${number.format(max)}`;
      td.append(limit);
      const bar = document.createElement("span");
      bar.className = "pp-payload-cell__bar";
      bar.setAttribute("aria-hidden", "true");
      bar.style.setProperty("--pp-payload-fill", `${Math.min(100, max ? (hours / max) * 100 : 100)}%`);
      td.append(bar);
    }
    const hint = document.createElement("span");
    hint.className = "sr-only";
    hint.textContent = ` horas. ${describe(hours, max)}.`;
    td.append(hint);
    return td;
  }

  const sumMax = (values) => (values.some((value) => value != null) ? values.reduce((total, value) => total + (value ?? 0), 0) : null);

  function render() {
    const config = configOf(place);
    const sectors = ShiftData.sectorsOf(place);
    const days = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
    const end = days[6];

    placeTitle.textContent = place;
    splitToggle.checked = config.split;
    const sameMonth = weekStart.getMonth() === end.getMonth();
    period.textContent = sameMonth
      ? `${weekStart.getDate()} a ${end.getDate()} de ${MONTHS[end.getMonth()]} de ${end.getFullYear()}`
      : `${weekStart.getDate()} de ${MONTHS[weekStart.getMonth()]} a ${end.getDate()} de ${MONTHS[end.getMonth()]} de ${end.getFullYear()}`;
    caption.textContent = `Carga horária de ${place}, semana de ${period.textContent}, em horas`;

    /* Cabeçalho: Setor | dias | Semana. Hoje com destaque. */
    head.replaceChildren();
    const sectorHead = document.createElement("th");
    sectorHead.scope = "col";
    sectorHead.className = "pp-payload-table__sector";
    sectorHead.textContent = "Setor";
    head.append(sectorHead);
    const todayIndex = days.findIndex((date) => dateKey(date) === todayKey);
    days.forEach((date, index) => {
      const th = document.createElement("th");
      th.scope = "col";
      th.className = "pp-payload-day";
      if (index === todayIndex) {
        th.classList.add("pp-payload-day--today");
        th.setAttribute("aria-current", "date");
      }
      th.innerHTML = `<span class="pp-payload-day__number">${date.getDate()}</span><small>${WEEKDAYS[index]}</small>`;
      th.setAttribute("abbr", `${WEEKDAYS_LONG[index]}, ${date.getDate()}`);
      head.append(th);
    });
    const weekHead = document.createElement("th");
    weekHead.scope = "col";
    weekHead.className = "pp-payload-day pp-payload-day--week";
    weekHead.innerHTML = `<span class="pp-payload-day__number">Semana</span><small>Total</small>`;
    head.append(weekHead);


    body.replaceChildren();
    empty.hidden = sectors.length > 0;
    table.hidden = sectors.length === 0;
    if (!sectors.length) return;

    const hours = hoursByDay(sectors, weekStart, config.split);
    const dayLabel = (index) => `${WEEKDAYS_LONG[index]}, ${days[index].getDate()}/${String(days[index].getMonth() + 1).padStart(2, "0")}`;

    /* Total do local (soma dos setores; máximo = soma dos máximos definidos). */
    const totalRow = document.createElement("tr");
    totalRow.className = "pp-payload-row pp-payload-row--total";
    const totalHead = document.createElement("th");
    totalHead.scope = "row";
    totalHead.textContent = "Total do local";
    totalRow.append(totalHead);
    const totals = days.map((_, index) => sectors.reduce((total, sector) => total + hours.get(sector)[index], 0));
    const totalMaxes = days.map((_, index) => sumMax(sectors.map((sector) => config.limits[sector]?.[index] ?? null)));
    totals.forEach((value, index) => totalRow.append(cell(value, totalMaxes[index], `Total · ${dayLabel(index)}`, true)));
    totalRow.append(
      cell(
        totals.reduce((a, b) => a + b, 0),
        sumMax(totalMaxes),
        "Total da semana",
        true
      )
    );
    body.append(totalRow);

    sectors.forEach((sector, position) => {
      const row = document.createElement("tr");
      row.className = "pp-payload-row";
      const th = document.createElement("th");
      th.scope = "row";
      th.innerHTML = `<span class="pp-payload-row__index">${position + 1}.</span>`;
      th.append(document.createTextNode(shortName(sector)));
      th.title = sector;
      row.append(th);
      const values = hours.get(sector);
      const limits = config.limits[sector] || Array(7).fill(null);
      values.forEach((value, index) => row.append(cell(value, limits[index] ?? null, `${shortName(sector)} · ${dayLabel(index)}`)));
      row.append(cell(values.reduce((a, b) => a + b, 0), sumMax(limits), `${shortName(sector)} · semana`, true));
      body.append(row);
    });

    /* Coluna de hoje: contorno cyan-300 (padrão da Escala Semanal). */
    if (todayIndex >= 0) body.querySelectorAll("tr").forEach((row) => row.children[todayIndex + 1].classList.add("pp-payload-cell--today"));
  }

  /* --------------------------------------------------------- controles */
  ShiftData.places.forEach(({ place: name }) => placeSelect.append(new Option(name, name)));
  try {
    const remembered = localStorage.getItem(PLACE_KEY);
    if (remembered && ShiftData.places.some(({ place: name }) => name === remembered)) placeSelect.value = remembered;
  } catch {
    /* primeiro local */
  }
  place = placeSelect.value;
  if (typeof syncSelects === "function") syncSelects(placeSelect.closest("div"));

  placeSelect.addEventListener("change", () => {
    place = placeSelect.value;
    try {
      localStorage.setItem(PLACE_KEY, place);
    } catch {
      /* ok */
    }
    render();
  });

  splitToggle.addEventListener("change", () => {
    const config = configOf(place);
    storeConfig(place, { ...config, split: splitToggle.checked });
    render();
  });

  $("[data-payload-prev]").addEventListener("click", () => {
    weekStart = addDays(weekStart, -7);
    render();
  });
  $("[data-payload-next]").addEventListener("click", () => {
    weekStart = addDays(weekStart, 7);
    render();
  });
  $("[data-payload-today]").addEventListener("click", () => {
    weekStart = startOfWeek(new Date());
    render();
  });
  $("[data-payload-print]").addEventListener("click", () => window.print());

  /* Setas do teclado na página (fora de campos) trocam a semana. */
  document.addEventListener("keydown", (event) => {
    if (modal.open || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target.closest("input, select, textarea, [contenteditable]")) return;
    if (event.key === "ArrowLeft") $("[data-payload-prev]").click();
    if (event.key === "ArrowRight") $("[data-payload-next]").click();
  });

  /* Outra página/aba alterou plantões: redesenha. */
  ShiftData.onChange(render);
  window.addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY) render();
  });

  /* ------------------------------------------------------ Configurar */
  const configHead = $("[data-payload-config-head]");
  const configBody = $("[data-payload-config-body]");

  function openConfig() {
    const config = configOf(place);
    $("[data-payload-config-place]").textContent = place;
    form.elements.split.checked = config.split;

    configHead.replaceChildren();
    const corner = document.createElement("th");
    corner.scope = "col";
    corner.textContent = "Setor";
    configHead.append(corner);
    WEEKDAYS.forEach((day, index) => {
      const th = document.createElement("th");
      th.scope = "col";
      th.textContent = day;
      th.setAttribute("abbr", WEEKDAYS_LONG[index]);
      configHead.append(th);
    });
    const actions = document.createElement("th");
    actions.scope = "col";
    actions.innerHTML = '<span class="sr-only">Ações</span>';
    configHead.append(actions);

    configBody.replaceChildren();
    ShiftData.sectorsOf(place).forEach((sector, position) => {
      const row = document.createElement("tr");
      const th = document.createElement("th");
      th.scope = "row";
      th.textContent = `${position + 1}. ${shortName(sector)}`;
      th.title = sector;
      row.append(th);
      WEEKDAYS.forEach((_, index) => {
        const td = document.createElement("td");
        const input = document.createElement("input");
        input.type = "number";
        input.min = "0";
        input.max = "168";
        input.step = "0.5";
        input.inputMode = "decimal";
        input.placeholder = "—";
        input.className = "pp-number pp-number--table pp-payload-config__input";
        input.dataset.sector = sector;
        input.dataset.weekday = String(index);
        input.setAttribute("aria-label", `${shortName(sector)}, ${WEEKDAYS_LONG[index]}: carga máxima em horas`);
        const value = config.limits[sector]?.[index];
        input.value = value == null ? "" : String(value);
        td.append(input);
        row.append(td);
      });
      const fillCell = document.createElement("td");
      const fill = document.createElement("button");
      fill.type = "button";
      fill.className = "pp-btn pp-btn--text pp-payload-config__fill";
      fill.textContent = "Repetir segunda";
      fill.title = "Usar o valor de segunda-feira em todos os dias deste setor";
      fill.setAttribute("aria-label", `${shortName(sector)}: repetir o valor de segunda-feira em todos os dias`);
      fill.addEventListener("click", () => {
        const inputs = [...row.querySelectorAll("input")];
        inputs.slice(1).forEach((input) => {
          input.value = inputs[0].value;
        });
      });
      fillCell.append(fill);
      row.append(fillCell);
      configBody.append(row);
    });

    modal.showModal();
    configBody.querySelector("input")?.focus();
  }

  $("[data-payload-config-open]").addEventListener("click", openConfig);
  modal.querySelectorAll("[data-payload-config-close]").forEach((button) => button.addEventListener("click", () => modal.close()));
  modal.addEventListener("click", (event) => {
    if (event.target === modal) modal.close();
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    let valid = true;
    const limits = {};
    form.querySelectorAll("[data-sector]").forEach((input) => {
      const text = input.value.trim();
      const value = text === "" ? null : Number(text);
      const bad = value != null && (!Number.isFinite(value) || value < 0 || value > 168);
      input.toggleAttribute("aria-invalid", bad);
      if (bad) valid = false;
      (limits[input.dataset.sector] ||= Array(7).fill(null))[Number(input.dataset.weekday)] = bad ? null : value;
    });
    if (!valid) {
      form.querySelector("[aria-invalid]")?.focus();
      return;
    }
    storeConfig(place, { split: form.elements.split.checked, limits });
    modal.close();
    render();
    if (typeof showToast === "function") showToast("Carga horária salva.");
  });

  render();
})();
