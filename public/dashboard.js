/* Painel › Resumo (painel/resumo.html): dashboard do gestor.

   Tudo sai dos mesmos dados de exemplo das outras telas:
   - Plantões, furos, coberturas, anúncios e check-ins: shift-data.js
     (os mesmos da Semanal, Mensal e Busca).
   - Cancelamentos de agenda e Justificativas de horário: as mesmas regras
     de cancellation-search.js e justification-search.js, com as respostas
     salvas no navegador ("pp-cancelamentos", "pp-justificativas").
   - Fechamentos: "pp-fechamentos" (closure.js).
   - Trocas, passagens e candidaturas aguardando aprovação: ainda não têm
     tela; são de exemplo (determinísticas por plantão).

   Gráficos em SVG feito aqui (sem biblioteca). Cores das séries validadas
   (skill dataviz): primary-500 / tertiary-600 / red-600; com legenda, rótulos
   e tabela de dados, porque o âmbar fica abaixo de 3:1 no branco. */

(() => {
  const $ = (selector) => document.querySelector(selector);
  const placeSelect = $("[data-dash-place]");
  const periodSelect = $("[data-dash-period]");
  const tip = $("[data-dash-tip]");
  const COORDINATOR = "Diego";
  const CANCEL_SLA_ALERT = 3;

  const pad2 = (number) => String(number).padStart(2, "0");
  const { dateKey } = ShiftData;
  const dateFromKey = (key) => new Date(`${key}T00:00:00`);
  const addDays = (key, days) => {
    const date = dateFromKey(key);
    date.setDate(date.getDate() + days);
    return dateKey(date);
  };
  const minutesOf = (time) => {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
  };
  const hoursOf = (shift) => ((minutesOf(shift.end) - minutesOf(shift.start) + 1440) % 1440 || 1440) / 60;
  const shortDate = (key) => key.split("-").reverse().slice(0, 2).join("/");
  const number = new Intl.NumberFormat("pt-BR");
  const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
  const WEEKDAY = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  const escape = (value) =>
    String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const plural = (count, one, many) => `${number.format(count)} ${count === 1 ? one : many}`;
  const shortSector = (sector) => sector.replace(/^Setor\s+/i, "");

  function hash(text) {
    let value = 2166136261;
    for (let index = 0; index < text.length; index += 1) {
      value ^= text.charCodeAt(index);
      value = Math.imul(value, 16777619);
    }
    return value >>> 0;
  }
  const readJSON = (key, fallback) => {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? fallback;
    } catch {
      return fallback;
    }
  };
  const searchId = (shift) => `${shift.date}-${ShiftData.sectors.indexOf(shift.sector)}-${shift.ref}`;
  const slug = (text) =>
    String(text).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const shiftHref = (shift) => `/escala/semanal/plantao/${shift.key}/${slug(shift.sector)}/${encodeURIComponent(String(shift.ref).replace(/:/g, "-"))}`;

  /* ------------------------------------------------------------- dados */
  const now = new Date();
  const todayKey = dateKey(now);
  const nowMoment = `${todayKey}T${pad2(now.getHours())}:${pad2(now.getMinutes())}`;

  const sectorsOf = () => (placeSelect.value ? ShiftData.sectorsOf(placeSelect.value) : ShiftData.sectors);

  /* Cancelamentos pendentes: mesma regra de cancellation-search.js. */
  function pendingCancellations(sectors) {
    const overrides = readJSON("pp-cancelamentos", {});
    return ShiftData.range(addDays(todayKey, -60), addDays(todayKey, 45), sectors)
      .filter((shift) => shift.name)
      .map((shift) => {
        const id = searchId(shift);
        const seed = hash(`cancel-${id}`);
        if (seed % 9 !== 0) return null;
        const sla = (seed >>> 5) % 12;
        const requested = `${addDays(shift.date, -sla)}T${pad2(7 + ((seed >>> 9) % 13))}:${pad2((seed >>> 13) % 60)}`;
        if (requested > nowMoment) return null;
        const past = shift.date < todayKey;
        const roll = (seed >>> 17) % 10;
        let done = false;
        if ((past && roll < 8) || (!past && roll < 3)) {
          const candidate = new Date(`${requested}:00`);
          candidate.setMinutes(candidate.getMinutes() + 20 + ((seed >>> 3) % 1800));
          done = candidate <= now;
        }
        const status = overrides[id]?.status || (done ? "concluido" : "pendente");
        return status === "pendente" ? { shift, sla } : null;
      })
      .filter(Boolean);
  }

  /* Justificativas pendentes: mesma regra de justification-search.js. */
  function pendingJustifications(sectors) {
    const overrides = readJSON("pp-justificativas", {});
    return ShiftData.range(addDays(todayKey, -60), todayKey, sectors)
      .filter((shift) => shift.name)
      .filter((shift) => {
        const id = searchId(shift);
        const seed = hash(id);
        if (seed % 6 !== 0) return false;
        const length = (minutesOf(shift.end) - minutesOf(shift.start) + 1440) % 1440 || 1440;
        const kind = (seed >>> 4) % 4;
        const late = 5 + ((seed >>> 8) % 8) * 5;
        const out = new Date(`${shift.date}T${shift.start}:00`);
        out.setMinutes(out.getMinutes() + length + (kind === 1 ? -late : kind === 3 ? 0 : 3));
        const requested = new Date(out);
        requested.setMinutes(requested.getMinutes() + 60 + ((seed >>> 16) % 72) * 60 + ((seed >>> 3) % 60));
        if (requested > now) return false;
        const ageDays = (dateFromKey(todayKey) - dateFromKey(dateKey(requested))) / 86400000;
        const roll = (seed >>> 20) % 20;
        const base = ageDays <= 4 ? "solicitado" : roll < 12 ? "aprovado" : roll < 17 ? "recusado" : "solicitado";
        return (overrides[id]?.status || base) === "solicitado";
      });
  }

  function closuresSummary() {
    const list = readJSON("pp-fechamentos", []);
    const closures = Array.isArray(list) ? list : [];
    const waiting = closures.reduce((total, item) => total + (item.remessas || []).filter((remessa) => remessa.status === "novo").length, 0);
    const errors = closures.reduce((total, item) => total + (item.professionals || []).filter((person) => person.error).length, 0);
    const noBank = closures.reduce((total, item) => total + (item.professionals || []).filter((person) => !person.bank).length, 0);
    const open = closures.filter((item) =>
      (item.professionals || []).some((person) => person.toReceive > 0 && (person.paid || 0) < person.toReceive)
    ).length;
    return { total: closures.length, waiting, errors, noBank, open };
  }

  function collect() {
    const sectors = sectorsOf();
    const days = Number(periodSelect.value);
    const end = addDays(todayKey, days - 1);
    const upcoming = ShiftData.range(todayKey, end, sectors);
    const furos = upcoming.filter((shift) => !shift.name);
    const covers = upcoming.filter((shift) => shift.name && shift.situation === "Trocado");
    const announced = upcoming.filter((shift) => shift.form?.announce?.length);

    /* Trocas e passagens pedidas pelos profissionais (exemplo): plantões com
       profissional nos próximos 30 dias. Candidaturas: anúncios com alguém. */
    const next30 = ShiftData.range(todayKey, addDays(todayKey, 29), sectors).filter((shift) => shift.name);
    const swaps = next30.filter((shift) => hash(`troca|${searchId(shift)}`) % 23 === 0);
    const handoffs = next30.filter((shift) => hash(`passagem|${searchId(shift)}`) % 29 === 0);
    const candidacies = announced.filter((shift) => !shift.name && hash(`candidato|${searchId(shift)}`) % 3 !== 0);

    const past14 = ShiftData.range(addDays(todayKey, -14), addDays(todayKey, -1), sectors).filter((shift) => shift.name);
    const checkin = {
      done: past14.filter((shift) => shift.status === "done").length,
      late: past14.filter((shift) => shift.status === "alert").length,
      missing: past14.filter((shift) => shift.status === "undone").length,
    };
    const recentMissing = ShiftData.range(addDays(todayKey, -2), addDays(todayKey, -1), sectors).filter(
      (shift) => shift.name && (shift.status === "undone" || shift.status === "alert")
    );

    const cancellations = pendingCancellations(sectors);
    return {
      sectors,
      days,
      end,
      upcoming,
      furos,
      covers,
      announced,
      swaps,
      handoffs,
      candidacies,
      checkin,
      recentMissing,
      cancellations,
      urgentCancellations: cancellations.filter(({ shift, sla }) => shift.date >= todayKey && sla < CANCEL_SLA_ALERT),
      justifications: pendingJustifications(sectors),
      closures: closuresSummary(),
    };
  }

  /* -------------------------------------------------------------- tela */
  function renderHeader() {
    const hour = now.getHours();
    const greeting = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
    $("[data-dash-greeting]").textContent = `${greeting}, ${COORDINATOR}`;
    const date = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(now);
    $("[data-dash-date]").textContent = `${date.charAt(0).toUpperCase()}${date.slice(1)} · resumo da escala e do que precisa da sua atenção.`;
  }

  function renderKpis(data) {
    const total = data.upcoming.length;
    const filled = total - data.furos.length;
    const coverage = total ? Math.round((filled / total) * 100) : 100;
    const hours = data.upcoming.reduce((sum, shift) => sum + hoursOf(shift), 0);
    const value = data.upcoming.reduce((sum, shift) => sum + (shift.value || 0), 0);
    const items = [
      ["Plantões no período", number.format(total), `${shortDate(todayKey)} a ${shortDate(data.end)}`, ""],
      ["Escala preenchida", `${coverage}%`, `${plural(filled, "plantão", "plantões")} com profissional`, coverage < 85 ? "warn" : "ok"],
      ["Furos", number.format(data.furos.length), `${plural(data.furos.filter((s) => s.form?.announce?.length).length, "anunciado", "anunciados")}`, data.furos.length ? "bad" : "ok"],
      ["Horas escaladas", number.format(Math.round(hours)), `${plural(data.covers.length, "cobertura", "coberturas")} por troca`, ""],
      ["Valor previsto", money.format(value), "Soma dos plantões do período", ""],
    ];
    $("[data-dash-kpis]").innerHTML = items
      .map(
        ([label, value_, note, tone]) =>
          `<div class="pp-report-kpi pp-dash-kpi${tone ? ` pp-dash-kpi--${tone}` : ""}"><dt>${label}</dt><dd>${value_}</dd><span>${escape(note)}</span></div>`
      )
      .join("");
  }

  /* Ações: severidade 3 = urgente, 2 = atenção, 1 = informação, 0 = em dia. */
  function renderActions(data) {
    const unannounced = data.furos.filter((shift) => !shift.form?.announce?.length);
    const actions = [
      {
        icon: ["sidebar", "announce"],
        count: unannounced.length,
        title: "Furos sem anúncio",
        detail: unannounced.length
          ? `Plantões sem profissional e sem anúncio até ${shortDate(data.end)}. Anuncie para receber candidaturas.`
          : "Todos os furos do período estão anunciados.",
        severity: unannounced.length ? 3 : 0,
        href: unannounced[0] ? shiftHref(unannounced[0]).replace(/$/, "/anunciar") : "/escala/semanal",
        cta: "Anunciar",
      },
      {
        icon: ["sidebar", "calendarCancel"],
        count: data.cancellations.length,
        title: "Cancelamentos de agenda pendentes",
        detail: data.urgentCancellations.length
          ? `${plural(data.urgentCancellations.length, "plantão", "plantões")} em menos de ${CANCEL_SLA_ALERT} dias. Registre o impacto e busque reposição.`
          : "Registre o impacto e marque como concluído.",
        severity: data.urgentCancellations.length ? 3 : data.cancellations.length ? 2 : 0,
        href: "/escala/cancelamentos-de-agenda",
        cta: "Ver cancelamentos",
      },
      {
        icon: ["notifications", "waitingApprovalUnread"],
        count: data.swaps.length + data.handoffs.length,
        title: "Trocas e passagens aguardando aprovação",
        detail: `${plural(data.swaps.length, "troca", "trocas")} e ${plural(data.handoffs.length, "passagem", "passagens")} pedidas pelos profissionais nos próximos 30 dias.`,
        severity: data.swaps.length + data.handoffs.length ? 2 : 0,
        href: "/escala/semanal",
        cta: "Ver na escala",
      },
      {
        icon: ["sidebarWorkscale", "checkinJustify"],
        count: data.justifications.length,
        title: "Justificativas de horário para responder",
        detail: "Pedidos de correção da entrada ou saída registrada.",
        severity: data.justifications.length ? 2 : 0,
        href: "/escala/justificativas-de-horario",
        cta: "Responder",
      },
      {
        icon: ["services", "checkinAlert"],
        count: data.recentMissing.length,
        title: "Check-ins com problema (últimas 48 h)",
        detail: "Entradas com atraso ou sem registro: confira com o profissional.",
        severity: data.recentMissing.length ? 2 : 0,
        href: "/escala/busca",
        cta: "Ver na busca",
      },
      {
        icon: ["notifications", "candidateAcceptUnread"],
        count: data.candidacies.length,
        title: "Anúncios com candidatos",
        detail: `${plural(data.announced.length, "plantão anunciado", "plantões anunciados")} no período; aprove ou recuse as candidaturas.`,
        severity: data.candidacies.length ? 1 : 0,
        href: "/escala/semanal",
        cta: "Ver anúncios",
      },
      {
        icon: ["sidebarFinance", "closure"],
        count: data.closures.waiting + data.closures.errors,
        title: "Fechamentos: remessas e erros",
        detail: data.closures.total
          ? `${plural(data.closures.waiting, "remessa aguardando", "remessas aguardando")} retorno do banco · ${plural(data.closures.errors, "erro", "erros")} no pagamento.`
          : "Nenhum fechamento criado neste navegador.",
        severity: data.closures.errors ? 3 : data.closures.waiting ? 2 : 0,
        href: "/financeiro/fechamento",
        cta: "Ver fechamentos",
      },
    ].sort((a, b) => b.severity - a.severity || b.count - a.count);

    const LEVEL = { 3: ["Urgente", "red"], 2: ["Atenção", "yellow"], 1: ["Para ver", "blue"], 0: ["Em dia", "green"] };
    const pending = actions.filter((action) => action.severity > 0);
    $("[data-dash-actions-note]").textContent = pending.length
      ? `${plural(pending.length, "item precisa", "itens precisam")} da sua atenção`
      : "Tudo em dia";
    $("[data-dash-actions]").innerHTML = actions
      .map((action) => {
        const [label, tone] = LEVEL[action.severity];
        return `<li class="pp-dash-action pp-dash-action--${tone}">
          <span class="pp-dash-action__icon" aria-hidden="true"><pp-icon type="${action.icon[0]}" name="${action.icon[1]}" class="size-6"></pp-icon></span>
          <span class="pp-dash-action__count">${number.format(action.count)}</span>
          <span class="pp-dash-action__text">
            <strong>${escape(action.title)}</strong>
            <span>${escape(action.detail)}</span>
          </span>
          <span class="pp-search-tag pp-search-tag--${tone}">${label}</span>
          <a class="pp-btn pp-btn--md ${action.severity ? "" : "pp-btn--secondary "}pp-btn--outline pp-dash-action__cta" href="${action.href}">${escape(action.cta)}</a>
        </li>`;
      })
      .join("");
  }

  function renderFuros(data) {
    const list = data.furos.slice(0, 7);
    $("[data-dash-furos]").innerHTML = list.length
      ? list
          .map((shift) => {
            const date = dateFromKey(shift.key);
            const announced = shift.form?.announce?.length;
            return `<li>
              <a class="pp-dash-furo" href="${shiftHref(shift)}">
                <span class="pp-dash-furo__date"><strong>${date.getDate()}</strong>${WEEKDAY[date.getDay()]}</span>
                <span class="pp-dash-furo__text">
                  <strong>${escape(shortSector(shift.sector))}</strong>
                  <span>${shift.start} às ${shift.end} · ${escape(shift.type || "Plantão")}</span>
                </span>
                <span class="pp-search-tag pp-search-tag--${announced ? "blue" : "red"}">${announced ? "Anunciado" : "Sem anúncio"}</span>
              </a>
            </li>`;
          })
          .join("") +
        (data.furos.length > list.length
          ? `<li class="pp-dash-list__more">E mais ${plural(data.furos.length - list.length, "furo", "furos")} até ${shortDate(data.end)}.</li>`
          : "")
      : '<li class="pp-dash-empty">Nenhum furo no período.</li>';
  }

  /* Gráfico: plantões por dia, barras empilhadas (de baixo para cima:
     preenchido, cobertura, furo), com 2px de espaço entre os segmentos. */
  function renderDays(data) {
    const days = Array.from({ length: data.days }, (_, index) => addDays(todayKey, index));
    const rows = days.map((key) => {
      const shifts = data.upcoming.filter((shift) => shift.key === key);
      const furo = shifts.filter((shift) => !shift.name).length;
      const cover = shifts.filter((shift) => shift.name && shift.situation === "Trocado").length;
      return { key, filled: shifts.length - furo - cover, cover, furo, total: shifts.length };
    });
    const max = Math.max(4, ...rows.map((row) => row.total));
    const step = max <= 8 ? 2 : max <= 20 ? 5 : 10;
    const top = Math.ceil(max / step) * step;
    const W = 720;
    const H = 220;
    const left = 28;
    const bottom = 34;
    const plotH = H - bottom - 8;
    const slot = (W - left) / rows.length;
    const bar = Math.min(28, slot * 0.6);
    const y = (value) => 8 + plotH - (value / top) * plotH;
    const grid = Array.from({ length: top / step + 1 }, (_, index) => index * step)
      .map(
        (value) =>
          `<line x1="${left}" x2="${W}" y1="${y(value)}" y2="${y(value)}" class="pp-dash-gridline${value ? "" : " pp-dash-gridline--base"}"/><text x="${left - 6}" y="${y(value) + 3}" class="pp-dash-axis" text-anchor="end">${value}</text>`
      )
      .join("");
    const labelEvery = rows.length > 16 ? 3 : 1;
    const bars = rows
      .map((row, index) => {
        const x = left + slot * index + (slot - bar) / 2;
        let base = row.total;
        const segments = [
          ["furo", row.furo],
          ["cover", row.cover],
          ["filled", row.filled],
        ]
          .filter(([, value]) => value > 0)
          .map(([kind, value], position) => {
            const yTop = y(base);
            const height = Math.max(1, y(base - value) - yTop - (position === 0 ? 0 : 0));
            base -= value;
            const gap = base > 0 ? 2 : 0;
            const radius = position === 0 ? 4 : 0;
            return `<path class="pp-dash-bar pp-dash-bar--${kind}" d="${roundedTop(x, yTop, bar, Math.max(1, height - gap), radius)}"/>`;
          })
          .join("");
        const date = dateFromKey(row.key);
        const label = index % labelEvery === 0 ? `<text x="${x + bar / 2}" y="${H - 18}" class="pp-dash-axis" text-anchor="middle">${date.getDate()}</text><text x="${x + bar / 2}" y="${H - 6}" class="pp-dash-axis pp-dash-axis--small" text-anchor="middle">${WEEKDAY[date.getDay()]}</text>` : "";
        const hit = `<rect class="pp-dash-hit" x="${left + slot * index}" y="8" width="${slot}" height="${plotH}" tabindex="0" data-tip-day="${index}" aria-label="${dayAria(row)}"/>`;
        return `<g>${segments}${label}${hit}</g>`;
      })
      .join("");
    const host = $("[data-dash-days]");
    host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Plantões por dia nos próximos ${data.days} dias">${grid}${bars}</svg>`;
    host.tipRows = rows;
    $("[data-dash-days-table]").innerHTML = table(
      ["Dia", "Preenchido", "Cobertura", "Furo", "Total"],
      rows.map((row) => [`${WEEKDAY[dateFromKey(row.key).getDay()]} ${shortDate(row.key)}`, row.filled, row.cover, row.furo, row.total])
    );
  }

  const dayAria = (row) =>
    `${WEEKDAY[dateFromKey(row.key).getDay()]} ${shortDate(row.key)}: ${row.total} plantões, ${row.filled} preenchidos, ${row.cover} coberturas, ${row.furo} furos`;

  /* Retângulo com os cantos de cima arredondados (ponta da barra). */
  function roundedTop(x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height);
    return `M${x},${y + height}V${y + r}Q${x},${y} ${x + r},${y}H${x + width - r}Q${x + width},${y} ${x + width},${y + r}V${y + height}Z`;
  }

  function table(head, rows) {
    return `<table class="pp-dash-data"><thead><tr>${head.map((cell) => `<th scope="col">${cell}</th>`).join("")}</tr></thead><tbody>${rows
      .map((row) => `<tr>${row.map((cell, index) => (index ? `<td>${cell}</td>` : `<th scope="row">${cell}</th>`)).join("")}</tr>`)
      .join("")}</tbody></table>`;
  }

  /* Check-in: barras horizontais (status) com número e porcentagem. */
  function renderCheckin(data) {
    const { done, late, missing } = data.checkin;
    const total = done + late + missing;
    const rows = [
      ["No horário", done, "good"],
      ["Com atraso", late, "warn"],
      ["Sem registro", missing, "bad"],
    ];
    const percent = (value) => (total ? Math.round((value / total) * 100) : 0);
    $("[data-dash-checkin]").innerHTML = `
      <p class="pp-dash-big"><strong>${percent(done)}%</strong> dos ${plural(total, "plantão", "plantões")} com check-in no horário</p>
      <ul class="pp-dash-hbars">
        ${rows
          .map(
            ([label, value, tone]) => `<li>
              <span class="pp-dash-hbars__label">${label}</span>
              <span class="pp-dash-hbars__track"><span class="pp-dash-hbars__fill pp-dash-hbars__fill--${tone}" style="width:${percent(value)}%"></span></span>
              <span class="pp-dash-hbars__value">${number.format(value)} <small>(${percent(value)}%)</small></span>
            </li>`
          )
          .join("")}
      </ul>
      <a href="/escala/justificativas-de-horario" class="pp-dash-card__link mt-3 inline-block">Ver justificativas de horário</a>`;
  }

  /* Furos por setor: barras horizontais, uma série (furo), maiores primeiro. */
  function renderSectors(data) {
    const counts = data.sectors
      .map((sector) => ({ sector, furos: data.furos.filter((shift) => shift.sector === sector).length, total: data.upcoming.filter((shift) => shift.sector === sector).length }))
      .sort((a, b) => b.furos - a.furos || a.sector.localeCompare(b.sector, "pt-BR"));
    const max = Math.max(1, ...counts.map((row) => row.furos));
    $("[data-dash-sectors]").innerHTML = `<ul class="pp-dash-hbars pp-dash-hbars--sectors">${counts
      .slice(0, 8)
      .map(
        (row) => `<li title="${escape(row.sector)}: ${row.furos} de ${row.total} plantões sem profissional">
          <span class="pp-dash-hbars__label">${escape(shortSector(row.sector))}</span>
          <span class="pp-dash-hbars__track"><span class="pp-dash-hbars__fill pp-dash-hbars__fill--furo" style="width:${(row.furos / max) * 100}%"></span></span>
          <span class="pp-dash-hbars__value">${number.format(row.furos)} <small>de ${number.format(row.total)}</small></span>
        </li>`
      )
      .join("")}</ul>`;
    $("[data-dash-sectors-table]").innerHTML = table(
      ["Setor", "Furos", "Plantões"],
      counts.map((row) => [escape(row.sector), row.furos, row.total])
    );
  }

  function renderClosures(data) {
    const summary = data.closures;
    $("[data-dash-closures]").innerHTML = summary.total
      ? `<dl class="pp-dash-stats">
          <div><dt>Fechamentos</dt><dd>${number.format(summary.total)}</dd></div>
          <div><dt>Com pagamentos em aberto</dt><dd>${number.format(summary.open)}</dd></div>
          <div class="${summary.waiting ? "pp-dash-stats--warn" : ""}"><dt>Remessas aguardando retorno</dt><dd>${number.format(summary.waiting)}</dd></div>
          <div class="${summary.errors ? "pp-dash-stats--bad" : ""}"><dt>Erros no pagamento</dt><dd>${number.format(summary.errors)}</dd></div>
          <div class="${summary.noBank ? "pp-dash-stats--bad" : ""}"><dt>Sem dados bancários</dt><dd>${number.format(summary.noBank)}</dd></div>
        </dl>`
      : `<p class="pp-dash-empty">Nenhum fechamento ainda. Crie um em <a class="pp-dash-card__link" href="/painel/relatorios">Relatórios</a> › Criar fechamento.</p>`;
  }

  /* Balão das barras do "Plantões por dia" (mouse e teclado). */
  function showTip(target) {
    const row = $("[data-dash-days]").tipRows?.[Number(target.dataset.tipDay)];
    if (!row) return;
    const date = dateFromKey(row.key);
    tip.innerHTML = `<strong>${WEEKDAY[date.getDay()]}, ${shortDate(row.key)}</strong>
      <span><i class="pp-dash-swatch pp-dash-swatch--filled"></i>Preenchido <b>${row.filled}</b></span>
      <span><i class="pp-dash-swatch pp-dash-swatch--cover"></i>Cobertura <b>${row.cover}</b></span>
      <span><i class="pp-dash-swatch pp-dash-swatch--furo"></i>Furo <b>${row.furo}</b></span>
      <span class="pp-dash-tip__total">Total <b>${row.total}</b></span>`;
    tip.hidden = false;
    const rect = target.getBoundingClientRect();
    const box = tip.getBoundingClientRect();
    tip.style.left = `${Math.min(window.innerWidth - box.width - 8, Math.max(8, rect.left + rect.width / 2 - box.width / 2))}px`;
    tip.style.top = `${Math.max(8, rect.top - box.height - 8)}px`;
    target.closest("g")?.classList.add("pp-dash-day--hover");
  }
  function hideTip() {
    tip.hidden = true;
    document.querySelectorAll(".pp-dash-day--hover").forEach((group) => group.classList.remove("pp-dash-day--hover"));
  }
  const daysHost = $("[data-dash-days]");
  daysHost.addEventListener("pointerover", (event) => {
    const target = event.target.closest?.("[data-tip-day]");
    if (target) {
      hideTip();
      showTip(target);
    }
  });
  daysHost.addEventListener("pointerleave", hideTip);
  daysHost.addEventListener("focusin", (event) => event.target.matches("[data-tip-day]") && showTip(event.target));
  daysHost.addEventListener("focusout", hideTip);
  $("main").addEventListener("scroll", hideTip, { passive: true });

  function render() {
    const data = collect();
    renderKpis(data);
    renderActions(data);
    renderFuros(data);
    renderDays(data);
    renderCheckin(data);
    renderSectors(data);
    renderClosures(data);
  }

  /* --------------------------------------------------------- controles */
  ShiftData.places.forEach(({ place }) => placeSelect.append(new Option(place, place)));
  try {
    const saved = JSON.parse(localStorage.getItem("pp-resumo") || "{}");
    if (saved.place && ShiftData.places.some(({ place }) => place === saved.place)) placeSelect.value = saved.place;
    if (["7", "14", "30"].includes(saved.period)) periodSelect.value = saved.period;
  } catch {
    /* padrão */
  }
  if (typeof syncSelects === "function") {
    syncSelects(placeSelect.closest("div"));
    syncSelects(periodSelect.closest("div"));
  }
  [placeSelect, periodSelect].forEach((select) =>
    select.addEventListener("change", () => {
      try {
        localStorage.setItem("pp-resumo", JSON.stringify({ place: placeSelect.value, period: periodSelect.value }));
      } catch {
        /* ok */
      }
      render();
    })
  );
  ShiftData.onChange(render);
  window.addEventListener("storage", (event) => {
    if (["pp-cancelamentos", "pp-justificativas", "pp-fechamentos", "pp-escala-dados", null].includes(event.key)) render();
  });

  renderHeader();
  render();
})();
