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

   Gráficos em SVG feito aqui (sem biblioteca). Azul (cor do tema) = plantão
   com profissional; cinza = furo (o que falta preencher). Com legenda, balão
   e tabela de dados, porque o cinza fica abaixo de 3:1 no branco. */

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
    const previous = ShiftData.range(addDays(todayKey, -days), addDays(todayKey, -1), sectors);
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
      previous,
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
    $("[data-dash-date]").textContent = `${date.charAt(0).toUpperCase()}${date.slice(1)}`;
  }

  /* Números de um período (o escolhido e o anterior, do mesmo tamanho). */
  function totals(shifts) {
    const filled = shifts.filter((shift) => shift.name).length;
    return {
      total: shifts.length,
      filled,
      furos: shifts.length - filled,
      coverage: shifts.length ? (filled / shifts.length) * 100 : 100,
      hours: shifts.reduce((sum, shift) => sum + hoursOf(shift), 0),
      value: shifts.reduce((sum, shift) => sum + (shift.value || 0), 0),
    };
  }
  const oneDecimal = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
  const TREND_PATH = {
    up: "M2 11.5 6 7.5l2.5 2.5L14 4.5M10 4.5h4v4",
    down: "M2 4.5l4 4L8.5 6l5.5 5.5M10 11.5h4v-4",
    flat: "M2 8h12",
  };
  /* Variação sobre o período anterior. good: "up"/"down" diz qual sentido é
     bom (verde; o outro, vermelho); sem good, a cor é neutra. */
  function trendMarkup(current, before, { good = "", points = false, days }) {
    if (!points && !before) return "";
    const change = points ? current - before : ((current - before) / before) * 100;
    const rounded = Math.round(change * 10) / 10;
    const way = rounded > 0 ? "up" : rounded < 0 ? "down" : "flat";
    const tone = !good || way === "flat" ? "neutral" : way === good ? "good" : "bad";
    const text = `${oneDecimal.format(Math.abs(rounded))}${points ? " p.p." : "%"}`;
    const spoken = way === "flat" ? "Igual aos" : `${way === "up" ? "Subiu" : "Caiu"} ${text} em relação aos`;
    return `<span class="pp-dash-trend pp-dash-trend--${tone}" title="${spoken} ${days} dias anteriores"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="${TREND_PATH[way]}"/></svg><span aria-hidden="true">${text}</span><span class="sr-only">${spoken} ${days} dias anteriores.</span></span>`;
  }

  function renderKpis(data) {
    const now_ = totals(data.upcoming);
    const before = totals(data.previous);
    const { days } = data;
    const announced = data.furos.filter((shift) => shift.form?.announce?.length).length;
    const items = [
      { label: "Plantões", icon: ["sidebar", "workscale"], value: number.format(now_.total), trend: trendMarkup(now_.total, before.total, { days }), note: `${shortDate(todayKey)} a ${shortDate(data.end)}` },
      { label: "Escala preenchida", icon: ["services", "checkinDone"], value: `${Math.round(now_.coverage)}%`, trend: trendMarkup(now_.coverage, before.coverage, { good: "up", points: true, days }), note: `${number.format(now_.filled)} plantões` },
      { label: "Furos", icon: ["sidebarandtopbar", "pendenciesOrAlerts"], value: number.format(now_.furos), trend: trendMarkup(now_.furos, before.furos, { good: "down", days }), note: plural(announced, "anunciado", "anunciados") },
      { label: "Horas escaladas", icon: ["sidebarDashboard", "hours"], value: number.format(Math.round(now_.hours)), trend: trendMarkup(now_.hours, before.hours, { days }), note: plural(data.covers.length, "cobertura", "coberturas") },
      { label: "Valor previsto", icon: ["sidebarDashboard", "finance"], value: money.format(now_.value), trend: trendMarkup(now_.value, before.value, { days }), note: "no período" },
    ];
    $("[data-dash-kpis]").innerHTML = items
      .map(
        ({ label, icon, value, trend, note }) => `<div class="pp-dash-kpi">
          <dt>${label}</dt>
          <dd class="pp-dash-kpi__value">${value}</dd>
          <dd class="pp-dash-kpi__foot">${trend}<span>${escape(note)}</span></dd>
          <span class="pp-dash-icon" aria-hidden="true"><pp-icon type="${icon[0]}" name="${icon[1]}" tone="solid" color="currentColor" class="size-5"></pp-icon></span>
        </div>`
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
        return `<tr>
          <td><span class="pp-dash-action">
            <span class="pp-dash-icon" aria-hidden="true"><pp-icon type="${action.icon[0]}" name="${action.icon[1]}" tone="solid" color="currentColor" class="size-5"></pp-icon></span>
            <span class="pp-dash-action__text"><strong>${escape(action.title)}</strong><span>${escape(action.detail)}</span></span>
          </span></td>
          <td class="pp-dash-actions__count">${number.format(action.count)}</td>
          <td><span class="pp-dash-status pp-dash-status--${tone}">${label}</span></td>
          <td class="pp-dash-actions__cta"><a class="pp-dash-card__link" href="${action.href}">${escape(action.cta)}<pp-icon type="ui" name="chevronRight" stroke-width="2.2" class="size-3.5"></pp-icon></a></td>
        </tr>`;
      })
      .join("");
  }

  /* Semana: 7 dias por vez dentro do período. O dia escolhido (clicar de
     novo desmarca) filtra a lista de furos. */
  let pickedDay = "";
  let weekPage = 0;
  function renderWeek(data) {
    const lastPage = Math.ceil(data.days / 7) - 1;
    weekPage = Math.min(Math.max(weekPage, 0), lastPage);
    if (pickedDay > data.end) pickedDay = "";
    const keys = Array.from({ length: 7 }, (_, index) => addDays(todayKey, weekPage * 7 + index));
    const month = (key, options) => new Intl.DateTimeFormat("pt-BR", options).format(dateFromKey(key));
    const first = month(keys[0], { month: "long" });
    const last = month(keys[6], { month: "long" });
    const title = first === last ? `${first} de ${keys[0].slice(0, 4)}` : `${first} – ${last}`;
    $("[data-dash-week-title]").textContent = title.charAt(0).toUpperCase() + title.slice(1);
    $('[data-dash-week-move="-1"]').disabled = weekPage === 0;
    $('[data-dash-week-move="1"]').disabled = weekPage === lastPage;
    $("[data-dash-week]").innerHTML = keys
      .map((key) => {
        const date = dateFromKey(key);
        const furos = data.furos.filter((shift) => shift.key === key).length;
        const label = `${WEEKDAY[date.getDay()]}, ${shortDate(key)}${key === todayKey ? " (hoje)" : ""}: ${furos ? plural(furos, "furo", "furos") : "nenhum furo"}`;
        return `<button type="button" class="pp-dash-day${key === todayKey ? " pp-dash-day--today" : ""}" data-dash-day="${key}" aria-pressed="${key === pickedDay}" aria-label="${label}" title="${label}" ${key > data.end ? "disabled" : ""}>
          <span>${WEEKDAY[date.getDay()]}</span><strong>${date.getDate()}</strong><i${furos ? ' class="pp-dash-day__dot"' : ""}></i>
        </button>`;
      })
      .join("");
  }
  $("[data-dash-week]").addEventListener("click", (event) => {
    const key = event.target.closest?.("[data-dash-day]")?.dataset.dashDay;
    if (!key) return;
    pickedDay = pickedDay === key ? "" : key;
    renderWeek(lastData);
    renderFuros(lastData);
    $(`[data-dash-day="${key}"]`).focus();
  });
  document.querySelectorAll("[data-dash-week-move]").forEach((button) =>
    button.addEventListener("click", () => {
      weekPage += Number(button.dataset.dashWeekMove);
      renderWeek(lastData);
    })
  );

  function renderFuros(data) {
    const furos = pickedDay ? data.furos.filter((shift) => shift.key === pickedDay) : data.furos;
    const list = furos.slice(0, 5);
    const rest = furos.length - list.length;
    const dayText = pickedDay && `${WEEKDAY[dateFromKey(pickedDay).getDay()].toLowerCase()}, ${shortDate(pickedDay)}`;
    $("[data-dash-furos-title]").textContent = pickedDay ? `Furos de ${dayText}` : "Próximos furos";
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
                <span class="pp-dash-status pp-dash-status--${announced ? "blue" : "red"}">${announced ? "Anunciado" : "Sem anúncio"}</span>
              </a>
            </li>`;
          })
          .join("") +
        (rest ? `<li class="pp-dash-list__more">E mais ${plural(rest, "furo", "furos")} ${pickedDay ? "nesse dia" : `até ${shortDate(data.end)}`}.</li>` : "")
      : `<li class="pp-dash-empty">${pickedDay ? "Nenhum furo nesse dia." : "Nenhum furo no período."}</li>`;
  }

  /* Gráfico: plantões por dia. A barra cinza é o total do dia e a azul, na
     frente, os preenchidos: o cinza que sobra em cima são os furos. O SVG é
     desenhado no tamanho do cartão, para o texto não esticar. */
  /* Movimento: os cartões entram uma vez por visita (CSS, .pp-dash--enter) e
     cada gráfico cresce da base na primeira vez que aparece na tela. Trocar
     o local leva as barras do tamanho antigo ao novo; os números trocam na
     hora. Com "reduzir movimento", só um esmaecer curto na entrada. */
  const EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)";
  const EASE_IN_OUT = "cubic-bezier(0.77, 0, 0.175, 1)";
  const calmMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const seen = new Set();
  function whenSeen(element, play) {
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      seen.add(element);
      play();
    });
    observer.observe(element);
  }
  /* from = tamanho inicial em relação ao final (0 = cresce da base). */
  function growBar(element, axis, from, { delay = 0, elapsed = 0 } = {}) {
    if (from === 1) return;
    const growing = from === 0;
    if (calmMotion.matches && !growing) return;
    const frames = calmMotion.matches ? { opacity: [0, 1] } : { transform: [`scale${axis}(${from})`, `scale${axis}(1)`] };
    const animation = element.animate(frames, {
      duration: calmMotion.matches ? 200 : growing ? 500 : 280,
      delay: calmMotion.matches ? 0 : delay,
      easing: growing ? EASE_OUT : EASE_IN_OUT,
      fill: "backwards",
    });
    if (elapsed) animation.currentTime = elapsed;
  }
  /* Guardado à parte: se o gráfico for redesenhado (mudança de tamanho) no
     meio do movimento, ele continua de onde estava. */
  let daysMotion = null;
  function runDaysMotion() {
    if (!daysMotion) return;
    const elapsed = performance.now() - daysMotion.started;
    if (elapsed > 800) return;
    const host = $("[data-dash-days]");
    host.querySelectorAll("[data-bar]").forEach((bar) => {
      const index = Number(bar.dataset.bar);
      const size = ({ rows, top }) => (bar.dataset.kind === "furo" ? rows[index].total : rows[index].filled + rows[index].cover) / top;
      const from = daysMotion.from ? size(daysMotion.from) / size(host.drawn) : 0;
      growBar(bar, "Y", from, { delay: daysMotion.from ? 0 : 120 + (index / host.drawn.rows.length) * 180, elapsed });
    });
  }
  function playDays(from = null) {
    daysMotion = { from, started: performance.now() };
    runDaysMotion();
  }

  function renderDays(data, { redraw = false } = {}) {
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
    const host = $("[data-dash-days]");
    const W = Math.max(280, host.clientWidth);
    const H = Math.max(200, host.clientHeight);
    const left = 30;
    const bottom = 40;
    const plotH = H - bottom - 8;
    const slot = (W - left) / rows.length;
    const bar = Math.min(24, slot * 0.6);
    const y = (value) => 8 + plotH - (value / top) * plotH;
    const grid = Array.from({ length: top / step + 1 }, (_, index) => index * step)
      .map(
        (value) =>
          `<line x1="${left}" x2="${W}" y1="${y(value)}" y2="${y(value)}" class="pp-dash-gridline${value ? "" : " pp-dash-gridline--base"}"/><text x="${left - 6}" y="${y(value) + 3}" class="pp-dash-axis" text-anchor="end">${value}</text>`
      )
      .join("");
    const labelEvery = Math.ceil(26 / slot);
    const bars = rows
      .map((row, index) => {
        const x = left + slot * index + (slot - bar) / 2;
        const column = (kind, value) =>
          value ? `<path class="pp-dash-bar pp-dash-bar--${kind}" data-bar="${index}" data-kind="${kind}" d="${roundedTop(x, y(value), bar, y(0) - y(value), 6)}"/>` : "";
        const segments = column("furo", row.furo ? row.total : 0) + column("filled", row.filled + row.cover);
        const date = dateFromKey(row.key);
        const label = index % labelEvery === 0 ? `<text x="${x + bar / 2}" y="${H - 20}" class="pp-dash-axis" text-anchor="middle">${date.getDate()}</text><text x="${x + bar / 2}" y="${H - 6}" class="pp-dash-axis pp-dash-axis--small" text-anchor="middle">${WEEKDAY[date.getDay()]}</text>` : "";
        const hit = `<rect class="pp-dash-hit" x="${left + slot * index}" y="8" width="${slot}" height="${plotH}" tabindex="0" data-tip-day="${index}" aria-label="${dayAria(row)}"/>`;
        return `<g>${segments}${label}${hit}</g>`;
      })
      .join("");
    host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="group" aria-label="Plantões por dia nos próximos ${data.days} dias">${grid}${bars}</svg>`;
    const before = host.drawn;
    host.drawn = { rows, top };
    if (redraw) runDaysMotion();
    else if (seen.has(host)) playDays(before?.rows.length === rows.length ? before : null);
    $("[data-dash-days-table]").innerHTML = table(
      ["Dia", "Preenchido", "Por troca", "Furo", "Total"],
      rows.map((row) => [`${WEEKDAY[dateFromKey(row.key).getDay()]} ${shortDate(row.key)}`, row.filled + row.cover, row.cover, row.furo, row.total])
    );
  }

  const dayAria = (row) =>
    `${WEEKDAY[dateFromKey(row.key).getDay()]} ${shortDate(row.key)}: ${row.total} plantões, ${row.filled + row.cover} preenchidos (${row.cover} por troca), ${row.furo} furos`;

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

  /* Check-in: uma barra dividida por situação e a lista com os números. */
  function renderCheckin(data) {
    const { done, late, missing } = data.checkin;
    const total = done + late + missing;
    const rows = [
      ["No horário", done, "green"],
      ["Com atraso", late, "yellow"],
      ["Sem registro", missing, "red"],
    ];
    const percent = (value) => (total ? Math.round((value / total) * 100) : 0);
    $("[data-dash-checkin]").innerHTML = `
      <p class="pp-dash-big"><strong>${percent(done)}%</strong> no horário, de ${plural(total, "plantão", "plantões")}</p>
      <div class="pp-dash-split" aria-hidden="true">${rows
        .filter(([, value]) => value)
        .map(([, value, tone]) => `<span class="pp-dash-split__part pp-dash-split__part--${tone}" style="flex-grow:${value}"></span>`)
        .join("")}</div>
      <ul class="pp-dash-stats">${rows
        .map(
          ([label, value, tone]) =>
            `<li><span class="pp-dash-status pp-dash-status--${tone}">${label}</span><span><strong>${number.format(value)}</strong> <small>${percent(value)}%</small></span></li>`
        )
        .join("")}</ul>`;
  }

  /* Setores com mais furos: a barra mostra quanto da escala do setor está
     preenchida (azul); o cinza que sobra são os furos. */
  function renderSectors(data) {
    const counts = data.sectors
      .map((sector) => ({ sector, furos: data.furos.filter((shift) => shift.sector === sector).length, total: data.upcoming.filter((shift) => shift.sector === sector).length }))
      .sort((a, b) => b.furos - a.furos || a.sector.localeCompare(b.sector, "pt-BR"));
    const worst = counts.filter((row) => row.furos).slice(0, 5);
    $("[data-dash-sectors]").innerHTML = worst.length
      ? `<ul class="pp-dash-sectors">${worst
          .map(
            (row) => `<li>
          <span class="pp-dash-sectors__label" title="${escape(row.sector)}">${escape(shortSector(row.sector))}</span>
          <span class="pp-dash-sectors__value"><strong>${plural(row.furos, "furo", "furos")}</strong> de ${number.format(row.total)}</span>
          <span class="pp-dash-sectors__track" aria-hidden="true"><span style="width:${((row.total - row.furos) / row.total) * 100}%"></span></span>
        </li>`
          )
          .join("")}</ul>`
      : '<p class="pp-dash-empty">Nenhum furo no período.</p>';
    $("[data-dash-sectors-table]").innerHTML = table(
      ["Setor", "Furos", "Plantões"],
      counts.map((row) => [escape(row.sector), row.furos, row.total])
    );
  }

  function renderClosures(data) {
    const summary = data.closures;
    $("[data-dash-closures]").innerHTML = summary.total
      ? `<ul class="pp-dash-stats">${[
          ["Fechamentos", summary.total, "gray"],
          ["Com pagamentos em aberto", summary.open, summary.open ? "blue" : "gray"],
          ["Remessas aguardando retorno", summary.waiting, summary.waiting ? "yellow" : "gray"],
          ["Erros no pagamento", summary.errors, summary.errors ? "red" : "gray"],
          ["Sem dados bancários", summary.noBank, summary.noBank ? "red" : "gray"],
        ]
          .map(([label, value, tone]) => `<li><span class="pp-dash-status pp-dash-status--${tone}">${label}</span><strong>${number.format(value)}</strong></li>`)
          .join("")}</ul>`
      : `<p class="pp-dash-empty">Nenhum fechamento ainda. Crie um em <a class="pp-dash-card__link" href="/painel/relatorios">Relatórios</a> › Criar fechamento.</p>`;
  }

  /* Balão das barras do "Plantões por dia" (mouse e teclado). */
  function showTip(target) {
    const row = $("[data-dash-days]").drawn?.rows[Number(target.dataset.tipDay)];
    if (!row) return;
    const date = dateFromKey(row.key);
    tip.innerHTML = `<strong>${WEEKDAY[date.getDay()]}, ${shortDate(row.key)}</strong>
      <span><i class="pp-dash-swatch pp-dash-swatch--filled"></i>Preenchido <b>${row.filled + row.cover}</b></span>
      ${row.cover ? `<span class="pp-dash-tip__sub">por troca <b>${row.cover}</b></span>` : ""}
      <span><i class="pp-dash-swatch pp-dash-swatch--furo"></i>Furo <b>${row.furo}</b></span>
      <span class="pp-dash-tip__total">Total <b>${row.total}</b></span>`;
    tip.hidden = false;
    const rect = target.getBoundingClientRect();
    const box = tip.getBoundingClientRect();
    tip.style.left = `${Math.min(window.innerWidth - box.width - 8, Math.max(8, rect.left + rect.width / 2 - box.width / 2))}px`;
    tip.style.top = `${Math.max(8, rect.top - box.height - 8)}px`;
    target.closest("g")?.classList.add("pp-dash-column--hover");
  }
  function hideTip() {
    tip.hidden = true;
    document.querySelectorAll(".pp-dash-column--hover").forEach((group) => group.classList.remove("pp-dash-column--hover"));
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

  let lastData = null;
  function render() {
    const data = collect();
    lastData = data;
    renderKpis(data);
    renderActions(data);
    renderWeek(data);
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
  /* O gráfico acompanha o tamanho do cartão. */
  let drawnSize = "";
  new ResizeObserver(() => {
    const size = `${daysHost.clientWidth}x${daysHost.clientHeight}`;
    if (size === drawnSize) return;
    drawnSize = size;
    hideTip();
    renderDays(lastData, { redraw: true });
  }).observe(daysHost);

  /* Movimento de entrada (ver "Movimento" acima de renderDays) */
  whenSeen(daysHost, () => playDays());
  const sectorsHost = $("[data-dash-sectors]");
  whenSeen(sectorsHost, () =>
    sectorsHost.querySelectorAll(".pp-dash-sectors__track > span").forEach((bar, index) => growBar(bar, "X", 0, { delay: 80 + index * 40 }))
  );
  const checkinHost = $("[data-dash-checkin]");
  whenSeen(checkinHost, () => {
    const split = checkinHost.querySelector(".pp-dash-split");
    if (split) growBar(split, "X", 0, { delay: 80 });
  });
  /* Sem a classe, redesenhar os números ao trocar o filtro não repete a entrada. */
  setTimeout(() => $("main").classList.remove("pp-dash--enter"), 1000);
})();
