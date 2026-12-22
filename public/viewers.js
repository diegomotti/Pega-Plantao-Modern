/* Usuários › Visualizadores (usuarios/visualizadores.html).

   Como a tela atual (alpha.pegaplantao.com.br/Visualizadores), na estrutura
   de Coordenadores: filtros (nome/usuário e local-setor), lista com seleção
   e ações em massa de local/setor; na coluna da direita, os locais (âmbar) e
   setores (azul) de cada um. Visualizadores não entram em grupos.

   O cadastro (/usuarios/visualizadores/<id>) tem as abas:
   - Informações: nome, nome de usuário (para entrar, sem e-mail) e senha.
     No cadastro novo a senha é obrigatória; ao alterar, só se preenchida;
   - Locais e setores: a lista do cadastro do profissional, sem grupos;
   - Permissões: Visualizar telefones (dos profissionais) e Exibir situação
     do plantão.
   No cabeçalho: Remover visualizador e Salvar alterações.

   Dados de exemplo gerados aqui. O que muda fica no navegador
   (localStorage "pp-visualizadores": edits, added, removed). A senha não
   é guardada. Precisa de shift-data.js e professionals-data.js. */

(() => {
  const STORAGE_KEY = "pp-visualizadores";
  const BASE = "/usuarios/visualizadores";
  const { escape, normalize, slug, initialsOf, number, hash, PLACES, membershipLabel, membershipKind, KIND_LABEL, ALL_MEMBERSHIPS, membershipOrder } = ProData;
  const $ = (selector, root = document) => root.querySelector(selector);
  /* Só locais e setores. */
  const MEMBERSHIPS = ALL_MEMBERSHIPS.filter((id) => !id.startsWith("g:"));

  const PERMISSIONS = [
    { title: "Profissionais", items: [{ key: "telefones", label: "Visualizar telefones", short: "Telefones", tip: "Ver o telefone dos profissionais na escala, para entrar em contato." }] },
    { title: "Plantão", items: [{ key: "situacao", label: "Exibir situação do plantão", short: "Situação do plantão", tip: "Ver se o plantão está confirmado, em andamento, com check-in feito ou em aberto." }] },
  ];
  const ALL_PERMS = PERMISSIONS.flatMap((section) => section.items);

  /* -------------------------------------------------------------- dados */
  const SEEDS = [
    ["Adriano Pacheco Leite", ["telefones", "situacao"], 0],
    ["Bruna Carvalho Sales", ["telefones"], 1],
    ["Diretoria Clínica HMPP", ["telefones", "situacao"], 0],
    ["Fernanda Lopes Matos", [], 2],
    ["Gustavo Henrique Brito", ["situacao"], 1],
    ["Recepção Maternidade", ["situacao"], 2],
    ["Sabrina Torres Vidal", ["telefones"], 0],
  ];
  function seedViewer([name, perms, placeIndex]) {
    const seed = hash(name);
    const { place, sectors } = PLACES[placeIndex % PLACES.length];
    const all = seed % 3 === 0;
    const picked = all ? sectors : sectors.slice(0, 1 + (seed % sectors.length));
    const memberships = [`l:${place}`, ...picked.map((sector) => `s:${sector}`)];
    if (seed % 4 === 1) {
      const other = PLACES[(placeIndex + 1) % PLACES.length];
      memberships.push(`l:${other.place}`, `s:${other.sectors[0]}`);
    }
    return {
      id: `v-${slug(name)}`,
      name,
      username: slug(name).replace(/-/g, ".").split(".").slice(0, 2).join("."),
      memberships: [...new Set(memberships)].sort((a, b) => membershipOrder(a) - membershipOrder(b)),
      perms,
    };
  }
  const seeds = SEEDS.map(seedViewer);

  function loadStore() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
      return { edits: saved.edits || {}, added: saved.added || [], removed: saved.removed || [] };
    } catch {
      return { edits: {}, added: [], removed: [] };
    }
  }
  let store = loadStore();
  let people = [];
  let peopleById = new Map();
  function loadPeople() {
    people = [...seeds.map((person) => store.edits[person.id] || person), ...store.added]
      .filter((person) => !store.removed.includes(person.id))
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    peopleById = new Map(people.map((person) => [person.id, person]));
  }
  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch {
      /* sem localStorage: vale só nesta visita */
    }
    loadPeople();
  }
  function savePerson(person) {
    if (seeds.some((seed) => seed.id === person.id)) store.edits[person.id] = person;
    else store.added = [...store.added.filter((item) => item.id !== person.id), person];
    persist();
  }
  function removePerson(id) {
    store.added = store.added.filter((item) => item.id !== id);
    delete store.edits[id];
    if (seeds.some((seed) => seed.id === id)) store.removed = [...new Set([...store.removed, id])];
    persist();
  }
  loadPeople();

  /* -------------------------------------------------------------- lista */
  const filtersForm = $("[data-viewer-filters]");
  const groupFilter = $("[data-viewer-filter-group]");
  const tableBody = $("[data-viewer-body]");
  const emptyMessage = $("[data-viewer-empty]");
  const summary = $("[data-viewer-summary]");
  const selectAll = $("[data-viewer-select-all]");
  const groupButtons = document.querySelectorAll("[data-viewer-group-action]");

  ProData.fillMembershipMulti(groupFilter, { groups: false });
  syncSelects(filtersForm);

  let results = [];
  const selection = new Set();
  const readFilters = () => ({ query: normalize(filtersForm.elements.busca.value.trim()), memberships: ProData.selectedValues(groupFilter) });
  let appliedFilters = readFilters();

  function applyFilters() {
    const { query, memberships } = appliedFilters;
    results = people.filter(
      (person) => (!query || normalize(`${person.name} ${person.username}`).includes(query)) && ProData.matchesMemberships(person, memberships)
    );
    render();
  }

  function tagsMarkup(person) {
    if (!person.memberships.length) return '<span class="pp-pro-tags"><span class="pp-pro-docs-ok">Nenhum local ou setor</span></span>';
    const VISIBLE = 4;
    const items = person.memberships.map((id) => ({ kind: membershipKind(id), label: membershipLabel(id) }));
    const hidden = items.slice(VISIBLE);
    return `<span class="pp-pro-tags">${items
      .slice(0, VISIBLE)
      .map((item) => `<span class="pp-pro-tag pp-pro-tag--${item.kind}" title="${KIND_LABEL[item.kind]}: ${escape(item.label)}">${escape(item.label)}</span>`)
      .join("")}${
      hidden.length
        ? `<span class="pp-pro-tag pp-pro-tag--more" title="${escape(hidden.map((item) => `${KIND_LABEL[item.kind]}: ${item.label}`).join("\n"))}">+${hidden.length}</span>`
        : ""
    }</span>`;
  }

  const permsMarkup = (person) => {
    const on = ALL_PERMS.filter((item) => person.perms.includes(item.key));
    return on.length
      ? `<span class="pp-viewer-perms">${on.map((item) => `<span class="pp-msg-channel">${escape(item.short)}</span>`).join("")}</span>`
      : '<span class="pp-pro-docs-ok">Só a escala</span>';
  };

  function rowMarkup(person) {
    const checked = selection.has(person.id);
    return `
      <tr class="pp-content-row" data-viewer-id="${person.id}" aria-selected="${checked}">
        <td class="pp-content-table__check">
          <label class="pp-check">
            <input type="checkbox" class="sr-only" data-viewer-select="${person.id}" aria-label="Selecionar ${escape(person.name)}" ${checked ? "checked" : ""} />
            <pp-icon type="ui" name="check" stroke-width="3"></pp-icon>
          </label>
        </td>
        <td>
          <span class="pp-content-pro">
            <span class="pp-content-avatar" aria-hidden="true">${initialsOf(person.name)}</span>
            <span class="min-w-0">
              <button type="button" class="pp-content-open pp-pro-open" data-viewer-open="${person.id}" title="${escape(person.name)}">${escape(person.name)}</button>
              <span class="pp-content-sub">Usuário: ${escape(person.username)}</span>
            </span>
          </span>
        </td>
        <td>${permsMarkup(person)}</td>
        <td>${tagsMarkup(person)}</td>
      </tr>`;
  }

  function render() {
    tableBody.innerHTML = results.map(rowMarkup).join("");
    emptyMessage.hidden = results.length > 0;
    renderSelection();
  }

  function renderSelection() {
    for (const id of selection) if (!peopleById.has(id)) selection.delete(id);
    const ids = results.map((person) => person.id);
    const checked = ids.filter((id) => selection.has(id)).length;
    selectAll.checked = ids.length > 0 && checked === ids.length;
    selectAll.indeterminate = checked > 0 && checked < ids.length;
    selectAll.disabled = ids.length === 0;
    tableBody.querySelectorAll("[data-viewer-id]").forEach((row) => {
      const on = selection.has(row.dataset.viewerId);
      row.setAttribute("aria-selected", String(on));
      row.querySelector("[data-viewer-select]").checked = on;
    });
    groupButtons.forEach((button) => (button.disabled = selection.size === 0));
    const range = results.length
      ? `<strong>${number(results.length)}</strong> ${results.length === 1 ? "visualizador" : "visualizadores"}${results.length !== people.length ? ` de ${number(people.length)}` : ""}`
      : "Nenhum visualizador encontrado";
    const selected = selection.size
      ? ` · <span class="pp-content-summary__selected">${number(selection.size)} ${selection.size === 1 ? "selecionado" : "selecionados"}</span> <button type="button" class="pp-content-summary__clear" data-viewer-clear-selection>Limpar seleção</button>`
      : "";
    summary.innerHTML = range + selected;
  }

  filtersForm.addEventListener("submit", (event) => {
    event.preventDefault();
    appliedFilters = readFilters();
    applyFilters();
  });
  tableBody.addEventListener("change", (event) => {
    const input = event.target.closest?.("[data-viewer-select]");
    if (!input) return;
    if (input.checked) selection.add(input.dataset.viewerSelect);
    else selection.delete(input.dataset.viewerSelect);
    renderSelection();
  });
  selectAll.addEventListener("change", () => {
    results.forEach((person) => (selectAll.checked ? selection.add(person.id) : selection.delete(person.id)));
    renderSelection();
  });
  summary.addEventListener("click", (event) => {
    if (!event.target.closest?.("[data-viewer-clear-selection]")) return;
    selection.clear();
    renderSelection();
    selectAll.focus();
  });
  tableBody.addEventListener("click", (event) => {
    if (!(event.target instanceof Element) || event.target.closest(".pp-check")) return;
    const row = event.target.closest("[data-viewer-id]");
    if (row) openPerson(row.dataset.viewerId);
  });
  $("[data-viewer-print]").addEventListener("click", () => window.print());

  /* -------------------------------------------------------- confirmação */
  const confirmModal = $("#viewer-confirm-modal");
  function askConfirm({ title, html, accept }) {
    $("[data-viewer-confirm-title]", confirmModal).textContent = title;
    $("[data-viewer-confirm-text]", confirmModal).innerHTML = html;
    $("[data-viewer-confirm-accept]", confirmModal).textContent = accept;
    confirmModal.returnValue = "";
    confirmModal.showModal();
    return new Promise((resolve) => confirmModal.addEventListener("close", () => resolve(confirmModal.returnValue === "ok"), { once: true }));
  }

  /* ------------------------------------- local/setor para os selecionados */
  const groupModal = $("#viewer-group-modal");
  const groupForm = $("[data-viewer-group-form]");
  const groupTarget = $("[data-viewer-group-target]");
  const sectorIdsOf = (place) => (PLACES.find((item) => item.place === place)?.sectors || []).map((sector) => `s:${sector}`);
  const placeOfSector = (sector) => PLACES.find(({ sectors }) => sectors.includes(sector));
  const sortMemberships = (list) => [...new Set(list)].sort((a, b) => membershipOrder(a) - membershipOrder(b));
  /* Mesma regra da aba: um local leva todos os setores; um setor leva o
     local junto; tirar o último setor tira o local. */
  function withMembership(list, id, on) {
    if (id.startsWith("l:")) {
      const ids = [id, ...sectorIdsOf(id.slice(2))];
      return on ? sortMemberships([...list, ...ids]) : list.filter((item) => !ids.includes(item));
    }
    let next = on ? sortMemberships([...list, id]) : list.filter((item) => item !== id);
    const place = placeOfSector(id.slice(2))?.place;
    if (place) {
      const any = sectorIdsOf(place).some((sector) => next.includes(sector));
      next = any ? sortMemberships([...next, `l:${place}`]) : next.filter((item) => item !== `l:${place}`);
    }
    return next;
  }

  let groupMode = "add";
  groupButtons.forEach((button) =>
    button.addEventListener("click", () => {
      groupMode = button.dataset.viewerGroupAction;
      const count = selection.size;
      const who = `${number(count)} ${count === 1 ? "visualizador selecionado" : "visualizadores selecionados"}`;
      $("[data-viewer-group-title]", groupModal).textContent = groupMode === "add" ? "Adicionar a locais e setores" : "Remover de locais e setores";
      $("[data-viewer-group-heading]", groupModal).textContent = groupMode === "add" ? `Escolha onde incluir ${count === 1 ? "o" : "os"} ${who}.` : `Escolha de onde tirar ${count === 1 ? "o" : "os"} ${who}.`;
      $("[data-viewer-group-submit-label]", groupModal).textContent = groupMode === "add" ? "Adicionar" : "Remover";
      $("[data-viewer-group-submit]", groupModal).classList.toggle("pp-btn--red", groupMode === "remove");
      ProData.fillMembershipMulti(groupTarget, { groups: false });
      syncGroupSubmit();
      groupModal.showModal();
    })
  );
  groupModal.querySelectorAll("[data-viewer-group-close]").forEach((button) => button.addEventListener("click", () => groupModal.close()));
  /* Sem nada escolhido, o botão fica desativado. */
  const groupSubmit = $("[data-viewer-group-submit]", groupModal);
  const syncGroupSubmit = () => (groupSubmit.disabled = ProData.selectedValues(groupTarget).length === 0);
  groupTarget.addEventListener("change", syncGroupSubmit);
  /* Vale para todos os escolhidos de uma vez: um local inteiro (todos os
     setores dele), setores soltos e grupos. O vínculo com o local segue os
     setores (ProData.withMemberships). */
  groupForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const targets = ProData.selectedValues(groupTarget);
    if (!targets.length) return;
    let changed = 0;
    for (const id of selection) {
      const person = peopleById.get(id);
      if (!person) continue;
      const next = ProData.withMemberships(person.memberships, targets, groupMode === "add");
      if (JSON.stringify(next) !== JSON.stringify(person.memberships)) {
        savePerson({ ...person, memberships: next });
        changed += 1;
      }
    }
    groupModal.close();
    const label = ProData.describeMemberships(targets);
    if (!changed) {
      showToast(groupMode === "add" ? `Os selecionados já estão em ${label}.` : `Nenhum dos selecionados está em ${label}.`, { tone: "warning" });
      return;
    }
    const who = `${number(changed)} ${changed === 1 ? "visualizador" : "visualizadores"}`;
    showToast(groupMode === "add" ? `${who} adicionado(s) a ${label}.` : `${who} removido(s) de ${label}.`);
    applyFilters();
  });

  /* ------------------------------------------------------------ cadastro */
  const modal = $("#viewer-modal");
  const form = $("[data-viewer-form]");
  const errorBox = $("[data-viewer-error]");
  const FIELDS = ["name", "username"];
  let work = null;
  let snapshot = "";
  let isNew = false;

  const blankPerson = () => ({ id: `vn-${Date.now().toString(36)}`, name: "", username: "", memberships: [], perms: ["situacao"] });
  function readForm() {
    work.name = form.elements.name.value.trim();
    work.username = form.elements.username.value.trim();
  }
  const currentState = () => {
    readForm();
    return JSON.stringify(work) + form.elements.password.value + form.elements.password2.value;
  };

  function syncHeader() {
    const name = form.elements.name.value.trim();
    $("[data-viewer-modal-avatar]").textContent = initialsOf(name || "?");
    $("[data-viewer-modal-name]").textContent = name || (isNew ? "Novo visualizador" : "Sem nome");
    const user = form.elements.username.value.trim();
    $("[data-viewer-modal-sub]").textContent = user ? `Usuário: ${user}` : isNew ? "Adicionar visualizador" : "Alterar visualizador";
  }
  function syncCounts() {
    if (!work) return;
    $('[data-viewer-count="grupos"]').textContent = String(work.memberships.filter((id) => !id.startsWith("l:") || placeState(id.slice(2)) === "all").length);
    $('[data-viewer-count="permissoes"]').textContent = `${work.perms.length}/${ALL_PERMS.length}`;
  }

  /* Nome de usuário: sugerido a partir do nome no cadastro novo, até ser
     editado; só minúsculas, números, ponto e traço. */
  let usernameTouched = false;
  const toUsername = (text) => normalize(text).replace(/[^a-z0-9.\-]+/g, ".").replace(/\.{2,}/g, ".").replace(/^\.|\.$/g, "");
  form.elements.name.addEventListener("input", () => {
    if (isNew && !usernameTouched) form.elements.username.value = toUsername(form.elements.name.value.split(" ").filter(Boolean).slice(0, 2).join("."));
  });
  form.elements.username.addEventListener("input", () => {
    usernameTouched = true;
    const field = form.elements.username;
    const clean = field.value.toLowerCase().replace(/[^a-z0-9.\-]/g, "");
    if (clean !== field.value) field.value = clean;
  });

  function selectTab(tab) {
    modal.querySelectorAll("[data-viewer-tab]").forEach((button) => {
      if (button.dataset.viewerTab === tab) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
    modal.querySelectorAll("[data-viewer-panel]").forEach((panel) => (panel.hidden = panel.dataset.viewerPanel !== tab));
  }
  modal.querySelectorAll("[data-viewer-tab]").forEach((button) => button.addEventListener("click", () => selectTab(button.dataset.viewerTab)));

  /* Permissões: as mesmas linhas da árvore dos coordenadores. */
  $("[data-viewer-tree]").innerHTML = PERMISSIONS.map(
    (section, index) => `<section class="pp-shift-section${index === PERMISSIONS.length - 1 ? " mb-0" : ""}">
      <h3>${escape(section.title)}</h3>
      <ul class="pp-coord-perms">${section.items
        .map(
          (item) => `<li class="pp-coord-perm pp-coord-perm--l0"><div class="pp-coord-perm__row">
            <label class="pp-check-field pp-coord-perm__label">
              <span class="pp-check"><input type="checkbox" class="sr-only" data-viewer-perm="${item.key}" /><pp-icon type="ui" name="check" stroke-width="3"></pp-icon></span>
              <span>${escape(item.label)}</span>
            </label>
            <span class="pp-tooltip pp-tooltip--end pp-coord-perm__tip">
              <button type="button" class="pp-tooltip__trigger" aria-label="Sobre: ${escape(item.label)}" aria-describedby="viewer-tip-${item.key}">
                <pp-icon type="tools" name="info" class="size-4" aria-hidden="true"></pp-icon>
              </button>
              <span role="tooltip" id="viewer-tip-${item.key}" class="pp-tooltip__bubble w-64 whitespace-normal">${escape(item.tip)}</span>
            </span>
          </div></li>`
        )
        .join("")}</ul>
    </section>`
  ).join("");
  modal.addEventListener("change", (event) => {
    const input = event.target.closest?.("[data-viewer-perm]");
    if (!input || !work) return;
    const key = input.dataset.viewerPerm;
    work.perms = input.checked ? ALL_PERMS.map((item) => item.key).filter((item) => item === key || work.perms.includes(item)) : work.perms.filter((item) => item !== key);
    syncCounts();
  });

  /* Locais e setores */
  const groupsList = $("[data-viewer-groups]");
  function placeState(place) {
    const sectors = sectorIdsOf(place);
    if (!sectors.length) return work.memberships.includes(`l:${place}`) ? "all" : "none";
    const checked = sectors.filter((id) => work.memberships.includes(id)).length;
    return checked === sectors.length ? "all" : checked ? "some" : "none";
  }
  function renderGroups() {
    const query = normalize($("[data-viewer-groups-filter]").value.trim());
    const only = $("[data-viewer-groups-only]").checked;
    const matches = (id) => !query || normalize(membershipLabel(id)).includes(query);
    const rows = MEMBERSHIPS.filter((id) => {
      if (only && !work.memberships.includes(id)) return false;
      if (matches(id)) return true;
      if (id.startsWith("l:")) return sectorIdsOf(id.slice(2)).some((sector) => matches(sector) && (!only || work.memberships.includes(sector)));
      return matches(`l:${placeOfSector(id.slice(2))?.place}`);
    });
    groupsList.innerHTML = rows
      .map((id) => {
        const kind = membershipKind(id);
        return `<li><label><span class="pp-check"><input type="checkbox" class="sr-only" data-viewer-membership="${escape(id)}" ${work.memberships.includes(id) ? "checked" : ""} /><pp-icon type="ui" name="check" stroke-width="3"></pp-icon></span>
            <span class="min-w-0 truncate">${escape(membershipLabel(id))}</span><span class="pp-shift-tag pp-shift-tag--${kind}">${KIND_LABEL[kind]}</span></label></li>`;
      })
      .join("");
    groupsList.hidden = !rows.length;
    $("[data-viewer-groups-empty]").hidden = rows.length > 0;
    groupsList.querySelectorAll('[data-viewer-membership^="l:"]').forEach((input) => {
      const state = placeState(input.dataset.viewerMembership.slice(2));
      input.checked = state === "all";
      input.indeterminate = state === "some";
      input.setAttribute("aria-checked", state === "some" ? "mixed" : String(state === "all"));
    });
    const count = work.memberships.filter((id) => !id.startsWith("l:") || placeState(id.slice(2)) === "all").length;
    $("[data-viewer-groups-count]").textContent = `${number(count)} ${count === 1 ? "marcado" : "marcados"}`;
    syncCounts();
  }
  $("[data-viewer-groups-filter]").addEventListener("input", renderGroups);
  $("[data-viewer-groups-only]").addEventListener("change", renderGroups);
  groupsList.addEventListener("change", (event) => {
    const input = event.target.closest?.("[data-viewer-membership]");
    if (!input) return;
    const id = input.dataset.viewerMembership;
    work.memberships = withMembership(work.memberships, id, input.checked);
    renderGroups();
    groupsList.querySelector(`[data-viewer-membership="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  });

  /* ---------------------------------------------------- abrir e fechar */
  function openPerson(id, { push = true } = {}) {
    const person = id ? peopleById.get(id) : null;
    if (id && !person) {
      showToast("Visualizador não encontrado.", { tone: "error" });
      history.replaceState(null, "", BASE);
      return;
    }
    isNew = !person;
    usernameTouched = false;
    work = structuredClone(person || blankPerson());
    FIELDS.forEach((name) => (form.elements[name].value = work[name] ?? ""));
    form.elements.password.value = "";
    form.elements.password2.value = "";
    $("[data-viewer-submit]").textContent = isNew ? "Adicionar visualizador" : "Salvar alterações";
    $("[data-viewer-remove]").hidden = isNew;
    $("[data-viewer-password-title]").textContent = isNew ? "Senha" : "Trocar senha";
    $("[data-viewer-password-label]").textContent = isNew ? "Senha *" : "Nova senha";
    $("[data-viewer-password2-label]").textContent = isNew ? "Repetir senha *" : "Repetir nova senha";
    $("[data-viewer-password-hint]").textContent = isNew
      ? "Mínimo de 6 caracteres. Passe a senha ao visualizador: ele não recebe e-mail."
      : "Deixe em branco para manter a senha atual. Para trocar, digite a nova senha e clique em Salvar alterações.";
    errorBox.hidden = true;
    form.querySelectorAll("[aria-invalid]").forEach((field) => field.removeAttribute("aria-invalid"));
    $("[data-viewer-groups-filter]").value = "";
    $("[data-viewer-groups-only]").checked = false;
    modal.querySelectorAll("[data-viewer-perm]").forEach((input) => (input.checked = work.perms.includes(input.dataset.viewerPerm)));
    renderGroups();
    syncHeader();
    selectTab("informacoes");
    snapshot = currentState();
    if (push) history.pushState(null, "", `${BASE}/${isNew ? "novo" : person.id}`);
    if (!modal.open) modal.showModal();
    form.elements.name.focus();
  }
  form.addEventListener("input", syncHeader);

  async function closePerson() {
    if (work && currentState() !== snapshot) {
      const ok = await askConfirm({
        title: "Descartar alterações?",
        html: `<p class="pp-confirm-modal__heading">O cadastro tem alterações não salvas.</p><p>Se fechar agora, elas serão perdidas.</p>`,
        accept: "Descartar e fechar",
      });
      if (!ok) return;
    }
    work = null;
    modal.close();
  }
  modal.addEventListener("cancel", (event) => {
    event.preventDefault();
    closePerson();
  });
  $("[data-viewer-close]").addEventListener("click", closePerson);
  modal.addEventListener("close", () => {
    work = null;
    form.elements.password.value = "";
    form.elements.password2.value = "";
    if (location.pathname !== BASE) history.pushState(null, "", BASE);
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    readForm();
    const password = form.elements.password.value;
    const password2 = form.elements.password2.value;
    const problems = [];
    if (!work.name) problems.push(["name", "Informe o nome completo."]);
    if (!work.username) problems.push(["username", "Informe o nome de usuário."]);
    else if (people.some((person) => person.id !== work.id && person.username === work.username)) problems.push(["username", `O usuário “${work.username}” já existe. Escolha outro.`]);
    if (isNew || password || password2) {
      if (password.length < 6) problems.push(["password", "A senha precisa ter ao menos 6 caracteres."]);
      else if (password !== password2) problems.push(["password2", "As senhas não são iguais."]);
    }
    form.querySelectorAll("[aria-invalid]").forEach((field) => field.removeAttribute("aria-invalid"));
    if (problems.length) {
      problems.forEach(([name]) => form.elements[name].setAttribute("aria-invalid", "true"));
      errorBox.textContent = problems.map(([, text]) => text).join(" ");
      errorBox.hidden = false;
      selectTab("informacoes");
      form.elements[problems[0][0]].focus();
      return;
    }
    if (!work.memberships.length) {
      selectTab("grupos");
      showToast("Marque ao menos um local ou setor para o visualizador ver a escala.", { tone: "warning" });
      return;
    }
    const wasNew = isNew;
    const savedName = work.name;
    const changedPassword = !wasNew && Boolean(password);
    savePerson(structuredClone(work));
    work = null;
    modal.close();
    applyFilters();
    showToast(wasNew ? `${savedName} foi adicionado(a) aos visualizadores.` : changedPassword ? `Cadastro e senha de ${savedName} salvos.` : `Cadastro de ${savedName} salvo.`);
  });

  $("[data-viewer-remove]").addEventListener("click", async () => {
    if (!work) return;
    const { name, id } = work;
    const ok = await askConfirm({
      title: "Remover visualizador",
      html: `<p class="pp-confirm-modal__heading">Remover ${escape(name)}?</p><p>O visualizador perde o acesso à escala.</p>`,
      accept: "Remover visualizador",
    });
    if (!ok) return;
    removePerson(id);
    selection.delete(id);
    work = null;
    modal.close();
    applyFilters();
    showToast(`${name} foi removido(a).`);
  });

  /* ------------------------------------------------- endereço do modal */
  $("[data-viewer-add]").addEventListener("click", () => openPerson(null));
  function applyRoute() {
    const id = location.pathname.startsWith(`${BASE}/`) ? decodeURIComponent(location.pathname.slice(BASE.length + 1)) : "";
    if (!id) {
      if (modal.open) {
        work = null;
        modal.close();
      }
      return;
    }
    openPerson(id === "novo" ? null : id, { push: false });
  }
  window.addEventListener("popstate", applyRoute);
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) return;
    store = loadStore();
    loadPeople();
    applyFilters();
  });

  applyFilters();
  applyRoute();
})();
