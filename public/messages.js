/* Mensagens (atual: alpha.pegaplantao.com.br/Avisos).

   Mensagens que a coordenação enviou aos profissionais, da mais nova à mais
   antiga, numa linha do tempo como a dos Comunicados (um rótulo por mês e um
   cartão por mensagem). Filtros: profissional, título/assunto e período,
   que valem ao clicar em Filtrar.

   - "Nova mensagem": destinatários (profissionais e/ou grupos, locais e
     setores), canais (E-mail e Push no aplicativo), título e corpo (até 500
     caracteres). Tudo é obrigatório; a mensagem entra no topo da lista.
   - "Ver": detalhes só de leitura (quem enviou, quando, por onde, para quem,
     título e texto).
   - Lixeira: confirma e exclui; o aviso tem "Desfazer".

   As enviadas e excluídas ficam no navegador ("pp-mensagens"). Precisa de
   shift-data.js (profissionais, locais e setores) e multi-select.js. */
(() => {
  const STORAGE_KEY = "pp-mensagens";
  const SENDER = "Diego Félix";
  const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const GROUPS = ["Bloqueio - Pagamentos", "Bloqueio - Plantões", "Coringas", "Intervalo Interjornada", "Web Check-In"];
  const ALL = "Todos os profissionais";
  const CHANNELS = { email: "E-mail", push: "Push no app" };
  const NOTE = "* Respostas por e-mail vão para o e-mail do seu cadastro.";

  /* Destinatários: "p:" profissional, "g:" grupo, "l:" local, "s:" setor. */
  const KIND = { p: "Profissional", g: "Grupo", l: "Local", s: "Setor" };
  const labelOf = (key) => key.slice(2);

  const SEED = [
    {
      id: "m-escala-janeiro",
      date: "2026-12-18T16:40",
      to: ["g:" + ALL],
      channels: ["email", "push"],
      title: "Escala de janeiro publicada",
      text: "A escala de janeiro já está disponível no aplicativo. Confira seus plantões e, se precisar de troca, peça até o dia 28/12.",
    },
    {
      id: "m-troca-hanna",
      date: "2026-12-15T09:10",
      to: ["p:Hanna Donin"],
      channels: ["push"],
      title: "Troca de plantão aprovada",
      text: "Sua troca do plantão de 19/12 (19:00 às 07:00) com Skylar Saris foi aprovada. O plantão já aparece na sua agenda.",
    },
    {
      id: "m-acls",
      date: "2026-12-10T14:05",
      to: ["s:Setor Omar Philips", "s:Setor Cardiologia"],
      channels: ["email"],
      title: "Treinamento de ACLS",
      text: "Teremos treinamento de ACLS no auditório do 2º andar em 14/01, das 8h às 12h. A presença conta como hora de capacitação.",
    },
    {
      id: "m-documentos",
      date: "2026-12-02T08:30",
      to: ["p:Alena Septimus", "p:Skylar Saris", "p:Chance Workman"],
      channels: ["email", "push"],
      title: "Documentos vencidos no cadastro",
      text: "Alguns documentos do seu cadastro venceram. Envie as versões atualizadas pelo aplicativo, em Meus documentos, para continuar pegando plantões.",
    },
    {
      id: "m-fim-de-semana",
      date: "2026-11-27T18:00",
      to: ["g:Coringas"],
      channels: ["push"],
      title: "Plantões em aberto no fim de semana",
      text: "Há 4 plantões sem profissional no sábado e no domingo. Quem puder cobrir, candidate-se pelo aplicativo.",
    },
    {
      id: "m-checkin",
      date: "2026-11-14T11:20",
      to: ["l:HMPP - Hospital e Maternidade Pega Plantão"],
      channels: ["email", "push"],
      title: "Novo procedimento de entrada e saída",
      text: "A partir de 01/12 a entrada e a saída serão registradas só pelo aplicativo, com reconhecimento facial. O ponto na recepção será desativado.",
    },
    {
      id: "m-reuniao-co",
      date: "2026-11-05T17:51",
      to: ["s:Centro Obstétrico", "p:Gretchen Dias"],
      channels: ["email"],
      title: "Reunião da equipe do Centro Obstétrico",
      text: "Reunião de alinhamento na quinta-feira, 12/11, às 13h, na sala de reuniões do 3º andar. Pauta: novos protocolos e escala de férias.",
    },
    {
      id: "m-confraternizacao",
      date: "2026-10-22T10:00",
      to: ["g:" + ALL],
      channels: ["email", "push"],
      title: "Confraternização de fim de ano",
      text: "Bom dia! A confraternização da equipe será no dia 12/12, às 20h. Confirme sua presença respondendo este e-mail.",
    },
  ];

  /* ----------------------------------------------------------- utilidades */
  const escape = (value) =>
    String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const normalize = (text) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const pad2 = (number) => String(number).padStart(2, "0");
  const nowIso = () => {
    const now = new Date();
    return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}T${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
  };
  function dateParts(iso) {
    const [day, time] = iso.split("T");
    const [y, m, d] = day.split("-");
    return { date: `${d}/${m}/${y}`, time };
  }
  const monthLabel = (iso) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} de ${iso.slice(0, 4)}`;
  const toast = (text, options) => (typeof showToast === "function" ? showToast(text, options) : null);

  /* --------------------------------------------------------------- dados */
  function loadStore() {
    try {
      const data = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
      return { added: Array.isArray(data.added) ? data.added : [], removed: Array.isArray(data.removed) ? data.removed : [] };
    } catch {
      return { added: [], removed: [] };
    }
  }
  let store = loadStore();
  function saveStore() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch {
      /* sem localStorage: vale só nesta página */
    }
  }
  const messages = () => [...store.added, ...SEED].filter((item) => !store.removed.includes(item.id)).sort((a, b) => b.date.localeCompare(a.date));
  const find = (id) => [...store.added, ...SEED].find((item) => item.id === id);

  const recipientsText = (to) => to.map(labelOf).join(", ");
  function recipientChips(to, max = 3) {
    const shown = to.slice(0, max).map((key) => `<span class="pp-msg-to" title="${KIND[key[0]]}">${escape(labelOf(key))}</span>`);
    if (to.length > max) shown.push(`<span class="pp-msg-to pp-msg-to--more" title="${escape(recipientsText(to.slice(max)))}">+${to.length - max}</span>`);
    return shown.join("");
  }
  const channelChips = (channels) => channels.map((channel) => `<span class="pp-msg-channel">${CHANNELS[channel]}</span>`).join("");

  /* -------------------------------------------------------------- lista */
  const form = document.querySelector("[data-msg-filters]");
  const professionalFilter = document.querySelector("[data-msg-filter-professional]");
  const list = document.querySelector("[data-msg-list]");
  const empty = document.querySelector("[data-msg-empty]");
  const summary = document.querySelector("[data-msg-summary]");

  professionalFilter.append(...ShiftData.professionalNames.map((name) => new Option(name, name)));
  professionalFilter.dispatchEvent(new Event("change"));

  let filters = { professional: "", title: "", from: "", to: "" };

  function matches(item) {
    const day = item.date.slice(0, 10);
    if (filters.professional && !item.to.includes(`p:${filters.professional}`) && !item.to.includes(`g:${ALL}`)) return false;
    if (filters.title && !normalize(`${item.title} ${item.text}`).includes(normalize(filters.title))) return false;
    if (filters.from && day < filters.from) return false;
    if (filters.to && day > filters.to) return false;
    return true;
  }

  function entry(item) {
    const { date, time } = dateParts(item.date);
    return `
      <li class="pp-timeline__item pp-timeline__item--assign pp-news-entry pp-msg-entry">
        <span class="pp-timeline__dot" aria-hidden="true"></span>
        <article class="pp-timeline__card pp-news-entry__card" aria-labelledby="msg-entry-${escape(item.id)}">
          <header class="pp-news-entry__header">
            <p class="pp-timeline__meta pp-msg-entry__meta">
              <time class="pp-news-entry__time" datetime="${item.date}"><strong>${date}</strong> às ${time}</time>
              ${channelChips(item.channels)}
            </p>
            <h2 id="msg-entry-${escape(item.id)}" class="pp-news-entry__title">${escape(item.title)}</h2>
          </header>
          <p class="pp-msg-entry__to"><span class="pp-msg-entry__to-label">Para</span>${recipientChips(item.to)}</p>
          <p class="pp-news-entry__text">${escape(item.text)}</p>
          <div class="pp-msg-entry__actions">
            <span class="pp-tooltip">
              <button type="button" class="pp-btn pp-btn--md pp-btn--outline pp-btn--red pp-btn--icon" aria-label="Excluir mensagem: ${escape(item.title)}" data-msg-delete="${escape(item.id)}">
                <pp-icon type="tools" name="delete" tone="solid" color="currentColor" class="size-4" aria-hidden="true"></pp-icon>
              </button>
              <span class="pp-tooltip__bubble" aria-hidden="true">Excluir</span>
            </span>
            <button type="button" class="pp-btn pp-btn--md pp-btn--outline" aria-label="Ver mensagem: ${escape(item.title)}" data-msg-open="${escape(item.id)}">
              <pp-icon type="tools" name="preview" tone="solid" color="currentColor" class="size-4" aria-hidden="true"></pp-icon>Ver
            </button>
          </div>
        </article>
      </li>`;
  }

  function render() {
    const all = messages();
    const items = all.filter(matches);
    let month = "";
    list.innerHTML = items
      .map((item) => {
        const key = item.date.slice(0, 7);
        const label = key !== month ? `<li class="pp-news-month" aria-hidden="true"><span>${monthLabel(item.date)}</span></li>` : "";
        month = key;
        return label + entry(item);
      })
      .join("");
    list.hidden = items.length === 0;
    empty.hidden = items.length > 0;
    const count = (n) => `<strong>${n}</strong> ${n === 1 ? "mensagem enviada" : "mensagens enviadas"}`;
    summary.innerHTML = items.length === all.length ? count(all.length) : `${count(items.length)} de ${all.length}`;
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(form);
    filters = {
      professional: String(data.get("profissional") || ""),
      title: String(data.get("titulo") || "").trim(),
      from: String(data.get("de") || ""),
      to: String(data.get("ate") || ""),
    };
    render();
  });
  /* Começa nos últimos 30 dias. */
  Object.assign(filters, setLastDays(form.elements.de, form.elements.ate));

  /* ------------------------------------------------------------ detalhes */
  const viewModal = document.getElementById("msg-view-modal");
  const vm = (name) => viewModal.querySelector(`[data-msg-view-${name}]`);
  let viewOpener = null;

  function openView(id, trigger) {
    const item = find(id);
    if (!item) return;
    viewOpener = trigger || null;
    const { date, time } = dateParts(item.date);
    vm("sender").textContent = item.sender || SENDER;
    vm("date").textContent = `${date} às ${time}`;
    vm("channels").textContent = item.channels.map((channel) => CHANNELS[channel]).join(" e ");
    vm("to").innerHTML = recipientChips(item.to, item.to.length);
    vm("subject").textContent = item.title;
    vm("text").textContent = item.text;
    vm("note").textContent = item.channels.includes("email") ? NOTE : "";
    vm("note").hidden = !item.channels.includes("email");
    viewModal.showModal();
  }
  viewModal.querySelectorAll("[data-msg-view-close]").forEach((button) => button.addEventListener("click", () => viewModal.close()));
  viewModal.addEventListener("click", (event) => {
    if (event.target === viewModal) viewModal.close();
  });
  viewModal.addEventListener("close", () => {
    viewOpener?.focus();
    viewOpener = null;
  });

  /* ------------------------------------------------------------- excluir */
  const deleteModal = document.getElementById("msg-delete-modal");
  let deleting = null;
  let deleteOpener = null;

  function askDelete(id, trigger) {
    const item = find(id);
    if (!item) return;
    deleting = item;
    deleteOpener = trigger || null;
    deleteModal.querySelector("[data-msg-delete-text]").innerHTML =
      `“<strong>${escape(item.title)}</strong>” sai da lista. Os profissionais que já receberam a mensagem continuam com ela.`;
    deleteModal.returnValue = "";
    deleteModal.showModal();
  }
  deleteModal.addEventListener("close", () => {
    const item = deleting;
    deleting = null;
    if (deleteModal.returnValue !== "ok" || !item) {
      deleteOpener?.focus();
      deleteOpener = null;
      return;
    }
    deleteOpener = null;
    store.removed.push(item.id);
    saveStore();
    render();
    toast("Mensagem excluída.", {
      action: {
        label: "Desfazer",
        onClick: () => {
          store.removed = store.removed.filter((id) => id !== item.id);
          saveStore();
          render();
        },
      },
    });
  });

  list.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const view = target?.closest("[data-msg-open]");
    const remove = target?.closest("[data-msg-delete]");
    if (view) openView(view.dataset.msgOpen, view);
    else if (remove) askDelete(remove.dataset.msgDelete, remove);
  });

  /* -------------------------------------------------------- nova mensagem */
  const newModal = document.getElementById("msg-new-modal");
  const newForm = newModal.querySelector("[data-msg-new-form]");
  const toProfessionals = newModal.querySelector("[data-msg-to-professionals]");
  const toGroups = newModal.querySelector("[data-msg-to-groups]");
  const errorBox = newModal.querySelector("[data-msg-new-error]");
  const counter = newModal.querySelector("[data-msg-count]");
  const newButton = document.querySelector("[data-msg-new]");

  toProfessionals.replaceChildren(...ShiftData.professionalNames.map((name) => new Option(name, `p:${name}`)));
  const optgroup = (label, options) => {
    const group = document.createElement("optgroup");
    group.label = label;
    group.append(...options);
    return group;
  };
  toGroups.replaceChildren(
    optgroup("Grupos", [ALL, ...GROUPS].map((name) => new Option(name, `g:${name}`))),
    optgroup("Locais", ShiftData.places.map(({ place }) => new Option(place, `l:${place}`))),
    ...ShiftData.places.map(({ place, sectors }) => optgroup(`Setores · ${place}`, sectors.map((sector) => new Option(sector, `s:${sector}`))))
  );
  [toProfessionals, toGroups].forEach((select) => select.dispatchEvent(new Event("change")));

  newModal.querySelector("[data-msg-new-note]").textContent = NOTE;

  function resetNew() {
    newForm.reset();
    [toProfessionals, toGroups].forEach((select) => {
      Array.from(select.options).forEach((option) => (option.selected = false));
      select.dispatchEvent(new Event("change"));
    });
    counter.textContent = "0";
    errorBox.hidden = true;
  }

  newButton.addEventListener("click", () => {
    resetNew();
    newModal.showModal();
    newModal.querySelector("[data-select-trigger], button, input")?.focus();
  });
  newModal.querySelectorAll("[data-msg-new-close]").forEach((button) => button.addEventListener("click", () => newModal.close()));
  newModal.addEventListener("close", () => newButton.focus());
  newForm.elements.mensagem.addEventListener("input", () => {
    counter.textContent = String(newForm.elements.mensagem.value.length);
    errorBox.hidden = true;
  });
  newForm.addEventListener("input", () => (errorBox.hidden = true));
  newForm.addEventListener("change", () => (errorBox.hidden = true));

  function showError(text, field) {
    errorBox.textContent = text;
    errorBox.hidden = false;
    field?.focus();
  }

  newForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const to = [...toProfessionals.selectedOptions, ...toGroups.selectedOptions].map((option) => option.value);
    const channels = ["email", "push"].filter((name) => newForm.elements[name].checked);
    const title = newForm.elements.titulo.value.trim();
    const text = newForm.elements.mensagem.value.trim();
    if (!to.length) return showError("Escolha ao menos um profissional, grupo, local ou setor.", newModal.querySelector(".pp-msg-recipients [data-select-trigger]"));
    if (!channels.length) return showError("Escolha por onde enviar: E-mail, Push no aplicativo ou os dois.", newForm.elements.email);
    if (!title) return showError("Informe o título da mensagem.", newForm.elements.titulo);
    if (!text) return showError("Escreva a mensagem.", newForm.elements.mensagem);

    store.added.unshift({ id: `m-${Date.now()}`, date: nowIso(), to, channels, title, text, sender: SENDER });
    saveStore();
    newModal.close();
    render();
    const people = to.length === 1 ? labelOf(to[0]) : `${to.length} destinatários`;
    toast(`Mensagem enviada para ${people}.`);
  });

  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) return;
    store = loadStore();
    render();
  });

  render();
})();
