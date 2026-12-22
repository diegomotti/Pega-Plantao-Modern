/* Usuários › Coordenadores (usuarios/coordenadores.html).

   Como a tela atual (alpha.pegaplantao.com.br/Coordenadores), na estrutura
   da página Profissionais: filtros (nome/e-mail, locais e setores, grupos e área),
   lista com seleção e ações em massa "Adicionar a um grupo" / "Remover de um
   grupo"; na coluna da direita, os grupos, locais e setores de cada um.

   Clicar num coordenador abre o cadastro (endereço próprio:
   /usuarios/coordenadores/<id>), com as abas:
   - Informações: dados pessoais e endereço;
   - Permissões: o que pode fazer (plantões, valores, profissionais,
     coordenadores, visualizadores, reconhecimento facial e alertas que pode
     ignorar). Desmarcar um item desativa as opções dentro dele;
   - Áreas: as telas que vê (Painel, Escala, Usuários, Configurações e
     Fechamentos), com as mesmas regras;
   - Grupos: os locais, setores e grupos que gerencia (a mesma lista do
     cadastro do profissional).
   No cabeçalho: Recuperar senha, Remover coordenador e Salvar alterações.
   "Adicionar coordenador" abre o mesmo cadastro vazio.

   Dados de exemplo gerados aqui. O que muda fica no navegador
   (localStorage "pp-coordenadores": edits, added, removed). Precisa de
   shift-data.js e professionals-data.js (vínculos e utilidades). */

(() => {
  const STORAGE_KEY = "pp-coordenadores";
  const BASE = "/usuarios/coordenadores";
  const {
    UFS, escape, normalize, slug, initialsOf, number, hash,
    PLACES, membershipLabel, withLiveGroups, membershipKind, KIND_LABEL, ALL_MEMBERSHIPS, membershipOrder,
  } = ProData;
  const $ = (selector, root = document) => root.querySelector(selector);

  /* ------------------------------------------------- permissões e áreas */
  /* Árvores: seções com itens; cada item pode ter filhos (ficam desativados
     com o pai desmarcado) e um campo numérico (input). tip: texto do "i". */
  const PERMISSIONS = [
    {
      title: "Plantões",
      items: [
        { key: "plantao.adicionar", label: "Adicionar", tip: "Criar plantões na escala." },
        {
          key: "plantao.alterar", label: "Alterar", tip: "Editar plantões já criados.",
          children: [
            { key: "plantao.alterar.fixos", label: "Alterar profissionais fixos", tip: "Trocar o profissional fixo de um plantão recorrente." },
            { key: "plantao.alterar.antigos", label: "Alterar antigos", tip: "Editar plantões que já passaram, até o limite de dias informado.", input: { key: "plantao.alterar.antigos.dias", label: "dias atrás", hint: "0 = sem limite", min: 0, max: 365 } },
            { key: "plantao.alterar.limite", label: "Alterar data limite de visualização", tip: "Mudar até quando os profissionais veem a escala." },
            { key: "plantao.alterar.horario", label: "Alterar o horário de entrada e saída do plantão", tip: "Corrigir a entrada e a saída registradas." },
            { key: "plantao.alterar.justificativa", label: "Aceitar ou recusar uma justificativa de ajuste do horário de entrada/saída", tip: "Responder as justificativas enviadas pelos profissionais." },
            { key: "plantao.alterar.tipo", label: "Alterar o tipo de um plantão", tip: "Trocar o tipo (ex.: Diurno, Noturno) de um plantão." },
            { key: "plantao.alterar.setor", label: "Alterar o setor do plantão", tip: "Mover o plantão para outro setor." },
            { key: "plantao.alterar.cancelamento", label: "Responder solicitações de cancelamento de agenda", tip: "Aprovar ou recusar os pedidos de cancelamento." },
          ],
        },
        { key: "plantao.apagar", label: "Apagar", tip: "Excluir plantões da escala." },
        {
          key: "plantao.anunciar", label: "Anunciar", tip: "Anunciar plantões vagos para os grupos que gerencia.",
          children: [{ key: "plantao.anunciar.todos", label: "Anunciar para todos os profissionais", tip: "Anunciar também para quem não está nos seus grupos." }],
        },
      ],
    },
    {
      title: "Valor do plantão",
      items: [
        {
          key: "valor.visualizar", label: "Visualizar", tip: "Ver o valor dos plantões na escala e nos relatórios.",
          children: [{ key: "valor.recalcular", label: "Recalcular mesmo sem permissão", tip: "Recalcular o valor ao alterar um plantão, mesmo sem poder alterar valores." }],
        },
        {
          key: "valor.alterar", label: "Alterar", tip: "Mudar o valor de um plantão.",
          children: [{ key: "valor.alterar.antigos", label: "Alterar antigos", tip: "Mudar o valor de plantões que já passaram." }],
        },
      ],
    },
    {
      title: "Configuração de valores",
      items: [
        {
          key: "config.valores", label: "Adicionar, alterar e apagar configurações de valores", tip: "Gerenciar as tabelas de valores por setor e tipo de plantão.",
          children: [
            { key: "config.valores.aplicar", label: "Aplicar valores", tip: "Aplicar uma configuração aos plantões da escala." },
            { key: "config.valores.periodos", label: "Adicionar, alterar e apagar períodos nas configurações de valores", tip: "Gerenciar os períodos de vigência de cada configuração." },
          ],
        },
      ],
    },
    {
      title: "Profissionais",
      items: [
        { key: "pro.alterar", label: "Alterar tudo", tip: "Editar todos os dados do cadastro dos profissionais." },
        { key: "pro.grupos", label: "Alterar somente grupos", tip: "Só incluir ou tirar profissionais dos locais, setores e grupos." },
        { key: "pro.visualizar", label: "Visualizar todos", tip: "Ver todos os profissionais, não só os dos seus grupos." },
        { key: "pro.documentos", label: "Documentos", tip: "Aprovar, recusar e enviar documentos dos profissionais." },
      ],
    },
    {
      title: "Coordenadores e visualizadores",
      items: [
        { key: "coord.gerenciar", label: "Gerenciar coordenadores", tip: "Adicionar, alterar e remover coordenadores." },
        { key: "visual.gerenciar", label: "Gerenciar visualizadores", tip: "Adicionar, alterar e remover visualizadores." },
      ],
    },
    {
      title: "Reconhecimento facial",
      items: [
        {
          key: "facial.liveness", label: "Aplicar prova de vida (Liveness Detection)", tip: "Pedir a prova de vida no check-in com reconhecimento facial.",
          input: { key: "facial.liveness.taxa", label: "% de verificação", hint: "dos check-ins", min: 1, max: 100 },
        },
      ],
    },
    {
      title: "Alertas",
      items: [
        {
          key: "alerta.ignorar", label: "Ignorar alertas", tip: "Permitir adicionar ou alterar plantões mesmo com os alertas marcados abaixo.",
          childrenTitle: "Permitir adicionar/alterar plantões mesmo com alerta(s) de:",
          children: [
            ["documento", "Documento obrigatório ou vencido"],
            ["horario", "Plantões no mesmo horário"],
            ["semanal", "Limite de carga horária semanal"],
            ["mensal", "Limite de carga horária mensal"],
            ["plantoes-mes", "Limite de plantões por mês"],
            ["afastamentos", "Afastamentos"],
            ["interjornada", "Intervalo interjornada"],
            ["consecutivos", "Plantões consecutivos"],
            ["horas", "Limite de horas consecutivas"],
            ["horas-setor", "Limite de horas consecutivas por setor"],
          ].map(([key, label]) => ({ key: `alerta.${key}`, label })),
        },
      ],
    },
  ];

  const AREAS = [
    {
      title: "Telas do sistema",
      items: [
        {
          key: "area.painel", label: "Painel de controle", tip: "Resumo e relatórios da operação.",
          children: [
            { key: "area.painel.resumo", label: "Resumo" },
            { key: "area.painel.relatorios", label: "Relatórios" },
            { key: "area.painel.balanco", label: "Balanço" },
            { key: "area.painel.carga", label: "Carga horária" },
          ],
        },
        {
          key: "area.escala", label: "Escala", tip: "As telas da escala dos locais e setores que gerencia.",
          children: [
            { key: "area.escala.semanal", label: "Semanal" },
            { key: "area.escala.mensal", label: "Mensal" },
            { key: "area.escala.profissional", label: "Profissional" },
            { key: "area.escala.busca", label: "Busca" },
            { key: "area.escala.modelo", label: "Modelo" },
            { key: "area.escala.justificativas", label: "Justificativas de horário" },
            { key: "area.escala.cancelamentos", label: "Cancelamentos de agenda" },
          ],
        },
        {
          key: "area.usuarios", label: "Usuários", tip: "Cadastros de profissionais, coordenadores e visualizadores.",
          children: [
            { key: "area.usuarios.profissionais", label: "Profissionais" },
            { key: "area.usuarios.coordenadores", label: "Coordenadores" },
            { key: "area.usuarios.visualizadores", label: "Visualizadores" },
            { key: "area.usuarios.documentos", label: "Documentos" },
          ],
        },
        { key: "area.configuracoes", label: "Configurações", tip: "Locais e setores, tipos de plantão e preferências." },
        { key: "area.fechamentos", label: "Fechamentos", tip: "Fechamento e pagamentos dos plantões." },
      ],
    },
  ];
  const AREA_SHORT = { "area.painel": "Painel", "area.escala": "Escala", "area.usuarios": "Usuários", "area.configuracoes": "Configurações", "area.fechamentos": "Fechamentos" };

  const TREES = { permissoes: PERMISSIONS, areas: AREAS };
  /* Todas as chaves de cada árvore, com o pai de cada uma. */
  const keysOf = (tree) => {
    const out = [];
    const walk = (items, parent) => items.forEach((item) => {
      out.push({ key: item.key, parent, input: item.input });
      if (item.children) walk(item.children, item.key);
    });
    tree.forEach((section) => walk(section.items, null));
    return out;
  };
  const TREE_KEYS = { permissoes: keysOf(PERMISSIONS), areas: keysOf(AREAS) };
  const parentOf = Object.fromEntries([...TREE_KEYS.permissoes, ...TREE_KEYS.areas].map(({ key, parent }) => [key, parent]));
  /* Conta só o que vale: um item marcado cujo pai (e avós) também está. */
  const effective = (person, key) => person.perms.includes(key) && (!parentOf[key] || effective(person, parentOf[key]));
  const countOf = (person, tree) => TREE_KEYS[tree].filter(({ key }) => effective(person, key)).length;

  /* -------------------------------------------------------------- dados */
  const ALL_PERMS = TREE_KEYS.permissoes.map(({ key }) => key);
  const ALL_AREAS = TREE_KEYS.areas.map(({ key }) => key);
  const BASIC_PERMS = ["plantao.adicionar", "plantao.alterar", "plantao.alterar.horario", "plantao.alterar.justificativa", "plantao.anunciar", "valor.visualizar", "pro.grupos", "pro.documentos", "alerta.ignorar", "alerta.documento"];
  const BASIC_AREAS = ["area.painel", "area.painel.resumo", "area.escala", "area.escala.semanal", "area.escala.mensal", "area.escala.busca", "area.escala.justificativas", "area.usuarios", "area.usuarios.profissionais"];

  const SEEDS = [
    ["Beatriz Moraes Lacerda", "full", "(67) 99812-4410", "Campo Grande", "MS"],
    ["Rafael Antunes Prado", "full", "(67) 99640-2271", "Campo Grande", "MS"],
    ["Juliana Fontes Ribeiro", "escala", "(67) 98123-7719", "Dourados", "MS"],
    ["Marcelo Siqueira Tavares", "escala", "(11) 97455-0182", "São Paulo", "SP"],
    ["Patrícia Nogueira Alves", "basic", "(67) 99278-3364", "Campo Grande", "MS"],
    ["Thiago Bernardes Lima", "basic", "(41) 99611-8840", "Curitiba", "PR"],
    ["Camila Rezende Duarte", "financeiro", "(67) 99902-1157", "Campo Grande", "MS"],
    ["Eduardo Paiva Correia", "basic", "(67) 98455-6023", "Três Lagoas", "MS"],
    ["Larissa Monteiro Viana", "escala", "(65) 99318-4472", "Cuiabá", "MT"],
  ];
  const PROFILE = {
    full: { perms: ALL_PERMS, areas: ALL_AREAS },
    escala: {
      perms: [...BASIC_PERMS, "plantao.alterar.fixos", "plantao.alterar.antigos", "plantao.alterar.limite", "plantao.alterar.tipo", "plantao.alterar.setor", "plantao.alterar.cancelamento", "plantao.apagar", "alerta.horario", "alerta.semanal", "alerta.mensal"],
      areas: [...BASIC_AREAS, "area.escala.profissional", "area.escala.modelo", "area.escala.cancelamentos", "area.painel.relatorios", "area.painel.carga"],
    },
    basic: { perms: BASIC_PERMS, areas: BASIC_AREAS },
    financeiro: {
      perms: ["valor.visualizar", "valor.recalcular", "valor.alterar", "valor.alterar.antigos", "config.valores", "config.valores.aplicar", "config.valores.periodos", "pro.visualizar"],
      areas: ["area.painel", "area.painel.resumo", "area.painel.relatorios", "area.painel.balanco", "area.fechamentos", "area.usuarios", "area.usuarios.profissionais"],
    },
  };

  function seedCoordinator([name, profile, phone, city, uf]) {
    const seed = hash(name);
    const roll = (shift, mod) => (seed >>> shift) % mod;
    const parts = name.split(" ");
    const memberships = new Set();
    const places = profile === "full" ? PLACES : [PLACES[roll(2, PLACES.length)], ...(roll(5, 2) ? [PLACES[(roll(2, PLACES.length) + 1) % PLACES.length]] : [])];
    places.forEach(({ place, sectors }) => {
      memberships.add(`l:${place}`);
      const all = profile === "full" || roll(7, 3) === 0;
      (all ? sectors : sectors.slice(0, 1 + roll(9, sectors.length))).forEach((sector) => memberships.add(`s:${sector}`));
    });
    if (profile !== "financeiro") memberships.add("g:Coringas");
    if (roll(11, 3) === 0) memberships.add("g:Web Check-In");
    return {
      id: `c-${slug(name)}`,
      name,
      email: `${slug(parts[0])}.${slug(parts[parts.length - 1])}@hospital.com.br`,
      phone1: phone,
      phone2: "",
      cep: `79${String(100 + roll(3, 899)).padStart(3, "0")}-${String(roll(13, 999)).padStart(3, "0")}`,
      street: ["Rua 14 de Julho", "Av. Afonso Pena", "Rua Rui Barbosa", "Av. Mato Grosso"][roll(4, 4)],
      number: String(100 + roll(6, 1900)),
      district: ["Centro", "Jardim dos Estados", "Vila Planalto", "Santa Fé"][roll(8, 4)],
      complement: "",
      addressUf: uf,
      city,
      memberships: [...memberships].sort((a, b) => membershipOrder(a) - membershipOrder(b)),
      perms: [...PROFILE[profile].perms, ...PROFILE[profile].areas],
      values: { "plantao.alterar.antigos.dias": profile === "full" ? 0 : 30, "facial.liveness.taxa": 20 },
    };
  }
  const seeds = SEEDS.map(seedCoordinator);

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
      .map(withLiveGroups)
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
  const filtersForm = $("[data-coord-filters]");
  const placeFilter = $("[data-coord-filter-place]");
  const groupFilter = $("[data-coord-filter-group]");
  const areaFilter = $("[data-coord-filter-area]");
  const tableBody = $("[data-coord-body]");
  const emptyMessage = $("[data-coord-empty]");
  const summary = $("[data-coord-summary]");
  const selectAll = $("[data-coord-select-all]");
  const groupButtons = document.querySelectorAll("[data-coord-group-action]");

  ProData.fillMembershipMulti(placeFilter, { groups: false });
  ProData.fillGroupsMulti(groupFilter);
  AREAS[0].items.forEach((item) => areaFilter.append(new Option(item.label, item.key)));
  syncSelects(filtersForm);

  let results = [];
  const selection = new Set();
  const readFilters = () => ({
    query: normalize(filtersForm.elements.busca.value.trim()),
    places: ProData.selectedValues(placeFilter),
    groups: ProData.selectedValues(groupFilter),
    area: areaFilter.value,
  });
  let appliedFilters = readFilters();

  function applyFilters() {
    const { query, places, groups, area } = appliedFilters;
    results = people.filter(
      (person) =>
        (!query || normalize(`${person.name} ${person.email}`).includes(query)) &&
        ProData.matchesMemberships(person, places) &&
        ProData.matchesMemberships(person, groups) &&
        (!area || effective(person, area))
    );
    render();
  }

  function tagsMarkup(person) {
    const VISIBLE = 4;
    const items = person.memberships.map((id) => ({ id, kind: membershipKind(id), label: membershipLabel(id) }));
    const visible = items.slice(0, VISIBLE);
    const hidden = items.slice(VISIBLE);
    return `<span class="pp-pro-tags">${visible
      .map((item) => `<span class="pp-pro-tag pp-pro-tag--${item.kind}" title="${KIND_LABEL[item.kind]}: ${escape(item.label)}">${escape(item.label)}</span>`)
      .join("")}${
      hidden.length
        ? `<span class="pp-pro-tag pp-pro-tag--more" title="${escape(hidden.map((item) => `${KIND_LABEL[item.kind]}: ${item.label}`).join("\n"))}">+${hidden.length}</span>`
        : ""
    }</span>`;
  }

  /* Permissões: barra com quantas de quantas; "Acesso total" com todas. */
  function permsMarkup(person) {
    const total = TREE_KEYS.permissoes.length;
    const count = countOf(person, "permissoes");
    const full = count === total;
    return `<span class="pp-coord-meter${full ? " pp-coord-meter--full" : ""}" title="${count} de ${total} permissões">
        <span class="pp-coord-meter__bar" aria-hidden="true"><span style="width:${Math.round((count / total) * 100)}%"></span></span>
        <span class="pp-coord-meter__text">${full ? "Acesso total" : `${count} de ${total}`}</span>
      </span>`;
  }

  function areasMarkup(person) {
    const on = AREAS[0].items.filter((item) => effective(person, item.key)).map((item) => AREA_SHORT[item.key]);
    return on.length ? `<span class="pp-coord-areas" title="${escape(on.join(", "))}">${escape(on.join(", "))}</span>` : '<span class="pp-pro-docs-ok">Nenhuma</span>';
  }

  function rowMarkup(person) {
    const checked = selection.has(person.id);
    return `
      <tr class="pp-content-row" data-coord-id="${person.id}" aria-selected="${checked}">
        <td class="pp-content-table__check">
          <label class="pp-check">
            <input type="checkbox" class="sr-only" data-coord-select="${person.id}" aria-label="Selecionar ${escape(person.name)}" ${checked ? "checked" : ""} />
            <pp-icon type="ui" name="check" stroke-width="3"></pp-icon>
          </label>
        </td>
        <td>
          <span class="pp-content-pro">
            <span class="pp-content-avatar" aria-hidden="true">${initialsOf(person.name)}</span>
            <span class="min-w-0">
              <button type="button" class="pp-content-open pp-pro-open" data-coord-open="${person.id}" title="${escape(person.name)}">${escape(person.name)}</button>
              <span class="pp-content-sub" title="${escape(person.email)}">${escape(person.email)}</span>
            </span>
          </span>
        </td>
        <td><span class="pp-content-strong">${escape(person.phone1 || "—")}</span></td>
        <td>${permsMarkup(person)}</td>
        <td>${areasMarkup(person)}</td>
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
    tableBody.querySelectorAll("[data-coord-id]").forEach((row) => {
      const on = selection.has(row.dataset.coordId);
      row.setAttribute("aria-selected", String(on));
      row.querySelector("[data-coord-select]").checked = on;
    });
    groupButtons.forEach((button) => (button.disabled = selection.size === 0));
    const range = results.length
      ? `<strong>${number(results.length)}</strong> ${results.length === 1 ? "coordenador" : "coordenadores"}${results.length !== people.length ? ` de ${number(people.length)}` : ""}`
      : "Nenhum coordenador encontrado";
    const selected = selection.size
      ? ` · <span class="pp-content-summary__selected">${number(selection.size)} ${selection.size === 1 ? "selecionado" : "selecionados"}</span> <button type="button" class="pp-content-summary__clear" data-coord-clear-selection>Limpar seleção</button>`
      : "";
    summary.innerHTML = range + selected;
  }

  filtersForm.addEventListener("submit", (event) => {
    event.preventDefault();
    appliedFilters = readFilters();
    applyFilters();
  });
  tableBody.addEventListener("change", (event) => {
    const input = event.target.closest?.("[data-coord-select]");
    if (!input) return;
    if (input.checked) selection.add(input.dataset.coordSelect);
    else selection.delete(input.dataset.coordSelect);
    renderSelection();
  });
  selectAll.addEventListener("change", () => {
    results.forEach((person) => (selectAll.checked ? selection.add(person.id) : selection.delete(person.id)));
    renderSelection();
  });
  summary.addEventListener("click", (event) => {
    if (!event.target.closest?.("[data-coord-clear-selection]")) return;
    selection.clear();
    renderSelection();
    selectAll.focus();
  });
  tableBody.addEventListener("click", (event) => {
    if (!(event.target instanceof Element) || event.target.closest(".pp-check")) return;
    const row = event.target.closest("[data-coord-id]");
    if (row) openPerson(row.dataset.coordId);
  });
  $("[data-coord-print]").addEventListener("click", () => window.print());

  /* -------------------------------------------------------- confirmação */
  const confirmModal = $("#coord-confirm-modal");
  function askConfirm({ title, html, accept }) {
    $("[data-coord-confirm-title]", confirmModal).textContent = title;
    $("[data-coord-confirm-text]", confirmModal).innerHTML = html;
    $("[data-coord-confirm-accept]", confirmModal).textContent = accept;
    confirmModal.returnValue = "";
    confirmModal.showModal();
    return new Promise((resolve) => confirmModal.addEventListener("close", () => resolve(confirmModal.returnValue === "ok"), { once: true }));
  }

  /* --------------------------------------------- grupo para os selecionados */
  const groupModal = $("#coord-group-modal");
  const groupForm = $("[data-coord-group-form]");
  const groupTarget = $("[data-coord-group-target]");
  let groupMode = "add";
  groupButtons.forEach((button) =>
    button.addEventListener("click", () => {
      groupMode = button.dataset.coordGroupAction;
      const count = selection.size;
      const who = `${number(count)} ${count === 1 ? "coordenador selecionado" : "coordenadores selecionados"}`;
      $("[data-coord-group-title]", groupModal).textContent = groupMode === "add" ? "Adicionar a locais, setores ou grupos" : "Remover de locais, setores ou grupos";
      $("[data-coord-group-heading]", groupModal).textContent = groupMode === "add" ? `Escolha onde incluir ${count === 1 ? "o" : "os"} ${who}.` : `Escolha de onde tirar ${count === 1 ? "o" : "os"} ${who}.`;
      $("[data-coord-group-submit-label]", groupModal).textContent = groupMode === "add" ? "Adicionar" : "Remover";
      $("[data-coord-group-submit]", groupModal).classList.toggle("pp-btn--red", groupMode === "remove");
      ProData.fillMembershipMulti(groupTarget);
      syncGroupSubmit();
      groupModal.showModal();
    })
  );
  groupModal.querySelectorAll("[data-coord-group-close]").forEach((button) => button.addEventListener("click", () => groupModal.close()));
  /* Sem nada escolhido, o botão fica desativado. */
  const groupSubmit = $("[data-coord-group-submit]", groupModal);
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
    const who = `${number(changed)} ${changed === 1 ? "coordenador" : "coordenadores"}`;
    showToast(groupMode === "add" ? `${who} adicionado(s) a ${label}.` : `${who} removido(s) de ${label}.`);
    applyFilters();
  });

  /* ------------------------------------------------------------ cadastro */
  const modal = $("#coord-modal");
  const form = $("[data-coord-form]");
  const errorBox = $("[data-coord-error]");
  const addressUf = $("[data-coord-address-uf]");
  addressUf.append(new Option("UF", ""), ...UFS.map((uf) => new Option(uf, uf)));

  const FIELDS = ["name", "email", "phone1", "phone2", "cep", "street", "number", "district", "complement", "addressUf", "city"];
  let work = null;
  let snapshot = "";
  let isNew = false;

  function blankPerson() {
    return {
      id: `cn-${Date.now().toString(36)}`, name: "", email: "", phone1: "", phone2: "", cep: "", street: "", number: "",
      district: "", complement: "", addressUf: "MS", city: "Campo Grande", memberships: [],
      perms: [...PROFILE.basic.perms, ...PROFILE.basic.areas],
      values: { "plantao.alterar.antigos.dias": 30, "facial.liveness.taxa": 20 },
    };
  }

  function readForm() {
    FIELDS.forEach((name) => {
      const field = form.elements[name];
      if (field) work[name] = field.value.trim();
    });
  }
  const currentState = () => {
    readForm();
    return JSON.stringify(work);
  };

  function syncHeader() {
    const name = form.elements.name.value.trim();
    $("[data-coord-modal-avatar]").textContent = initialsOf(name || "?");
    $("[data-coord-modal-name]").textContent = name || (isNew ? "Novo coordenador" : "Sem nome");
    $("[data-coord-modal-sub]").textContent = isNew ? "Adicionar coordenador" : form.elements.email.value.trim() || "Alterar coordenador";
  }

  /* Contadores nas abas: permissões e áreas valendo, vínculos marcados. */
  function syncCounts() {
    if (!work) return;
    $('[data-coord-count="permissoes"]').textContent = `${countOf(work, "permissoes")}/${TREE_KEYS.permissoes.length}`;
    $('[data-coord-count="areas"]').textContent = `${countOf(work, "areas")}/${TREE_KEYS.areas.length}`;
    $('[data-coord-count="grupos"]').textContent = String(work.memberships.filter((id) => !id.startsWith("l:") || placeState(id.slice(2)) === "all").length);
  }

  function selectTab(tab) {
    modal.querySelectorAll("[data-coord-tab]").forEach((button) => {
      if (button.dataset.coordTab === tab) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
    modal.querySelectorAll("[data-coord-panel]").forEach((panel) => (panel.hidden = panel.dataset.coordPanel !== tab));
  }
  modal.querySelectorAll("[data-coord-tab]").forEach((button) => button.addEventListener("click", () => selectTab(button.dataset.coordTab)));

  /* ------------------------------------------- árvores (Permissões, Áreas) */
  let tipId = 0;
  const tipMarkup = (item) =>
    item.tip
      ? `<span class="pp-tooltip pp-tooltip--end pp-coord-perm__tip">
          <button type="button" class="pp-tooltip__trigger" aria-label="Sobre: ${escape(item.label)}" aria-describedby="coord-tip-${++tipId}">
            <pp-icon type="tools" name="info" class="size-4" aria-hidden="true"></pp-icon>
          </button>
          <span role="tooltip" id="coord-tip-${tipId}" class="pp-tooltip__bubble w-64 whitespace-normal">${escape(item.tip)}</span>
        </span>`
      : "";
  const inputMarkup = (input) =>
    input
      ? `<label class="pp-coord-perm__number">
          <input type="number" class="pp-input" min="${input.min}" max="${input.max}" inputmode="numeric" data-coord-value="${input.key}" />
          <span>${escape(input.label)}</span><small>${escape(input.hint)}</small>
        </label>`
      : "";
  function itemMarkup(item, level) {
    const children = item.children
      ? `<div class="pp-coord-perm__children" data-coord-children="${item.key}">
          ${item.childrenTitle ? `<p class="pp-coord-perm__children-title">${escape(item.childrenTitle)}</p>` : ""}
          <ul>${item.children.map((child) => itemMarkup(child, level + 1)).join("")}</ul>
        </div>`
      : "";
    return `<li class="pp-coord-perm pp-coord-perm--l${level}">
        <div class="pp-coord-perm__row">
          <label class="pp-check-field pp-coord-perm__label">
            <span class="pp-check"><input type="checkbox" class="sr-only" data-coord-perm="${item.key}" /><pp-icon type="ui" name="check" stroke-width="3"></pp-icon></span>
            <span>${escape(item.label)}</span>
          </label>
          ${inputMarkup(item.input)}
          ${tipMarkup(item)}
        </div>
        ${children}
      </li>`;
  }
  Object.entries(TREES).forEach(([name, tree]) => {
    $(`[data-coord-tree="${name}"]`).innerHTML = tree
      .map(
        (section, index) => `<section class="pp-shift-section${index === tree.length - 1 ? " mb-0" : ""}">
          ${tree.length > 1 ? `<h3>${escape(section.title)}</h3>` : ""}
          <ul class="pp-coord-perms">${section.items.map((item) => itemMarkup(item, 0)).join("")}</ul>
        </section>`
      )
      .join("");
  });

  /* Marca os checkboxes pelo cadastro e desativa os filhos de um item
     desmarcado (e o campo numérico de um item desmarcado). */
  function renderTrees() {
    modal.querySelectorAll("[data-coord-perm]").forEach((input) => (input.checked = work.perms.includes(input.dataset.coordPerm)));
    modal.querySelectorAll("[data-coord-value]").forEach((input) => (input.value = work.values?.[input.dataset.coordValue] ?? ""));
    syncTreeState();
  }
  function syncTreeState() {
    modal.querySelectorAll("[data-coord-perm]").forEach((input) => {
      const key = input.dataset.coordPerm;
      const parent = parentOf[key];
      input.disabled = Boolean(parent) && !effective(work, parent);
      const number = input.closest(".pp-coord-perm__row").querySelector("[data-coord-value]");
      if (number) number.disabled = !effective(work, key);
    });
    modal.querySelectorAll("[data-coord-children]").forEach((box) => box.toggleAttribute("data-off", !effective(work, box.dataset.coordChildren)));
    syncCounts();
  }
  modal.addEventListener("change", (event) => {
    const input = event.target.closest?.("[data-coord-perm]");
    if (!input || !work) return;
    const key = input.dataset.coordPerm;
    work.perms = input.checked ? [...new Set([...work.perms, key])] : work.perms.filter((item) => item !== key);
    syncTreeState();
  });
  modal.addEventListener("input", (event) => {
    const input = event.target.closest?.("[data-coord-value]");
    if (!input || !work) return;
    work.values = { ...work.values, [input.dataset.coordValue]: input.value === "" ? "" : Number(input.value) };
  });
  modal.querySelectorAll("[data-coord-all]").forEach((button) =>
    button.addEventListener("click", () => {
      const keys = TREE_KEYS[button.dataset.coordAll].map(({ key }) => key);
      work.perms = button.dataset.value === "on" ? [...new Set([...work.perms, ...keys])] : work.perms.filter((key) => !keys.includes(key));
      renderTrees();
    })
  );

  /* --------------------------------------------------------------- Grupos */
  const groupsList = $("[data-coord-groups]");
  const sortMemberships = (list) => [...new Set(list)].sort((a, b) => membershipOrder(a) - membershipOrder(b));
  const placeOfSector = (sector) => PLACES.find(({ sectors }) => sectors.includes(sector));
  const sectorIdsOf = (place) => (PLACES.find((item) => item.place === place)?.sectors || []).map((sector) => `s:${sector}`);
  function placeState(place) {
    const sectors = sectorIdsOf(place);
    if (!sectors.length) return work.memberships.includes(`l:${place}`) ? "all" : "none";
    const checked = sectors.filter((id) => work.memberships.includes(id)).length;
    return checked === sectors.length ? "all" : checked ? "some" : "none";
  }
  function renderGroups() {
    const query = normalize($("[data-coord-groups-filter]").value.trim());
    const only = $("[data-coord-groups-only]").checked;
    const matches = (id) => !query || normalize(membershipLabel(id)).includes(query);
    const rows = ALL_MEMBERSHIPS.filter((id) => {
      if (only && !work.memberships.includes(id)) return false;
      if (matches(id)) return true;
      if (id.startsWith("l:")) return sectorIdsOf(id.slice(2)).some((sector) => matches(sector) && (!only || work.memberships.includes(sector)));
      if (id.startsWith("s:")) return matches(`l:${placeOfSector(id.slice(2))?.place}`);
      return false;
    });
    const TAG = { grupo: "", local: " pp-shift-tag--local", setor: " pp-shift-tag--setor" };
    groupsList.innerHTML = rows
      .map((id) => {
        const kind = membershipKind(id);
        return `<li><label><span class="pp-check"><input type="checkbox" class="sr-only" data-coord-membership="${escape(id)}" ${work.memberships.includes(id) ? "checked" : ""} /><pp-icon type="ui" name="check" stroke-width="3"></pp-icon></span>
            <span class="min-w-0 truncate">${escape(membershipLabel(id))}</span><span class="pp-shift-tag${TAG[kind]}">${KIND_LABEL[kind]}</span></label></li>`;
      })
      .join("");
    groupsList.hidden = !rows.length;
    $("[data-coord-groups-empty]").hidden = rows.length > 0;
    groupsList.querySelectorAll('[data-coord-membership^="l:"]').forEach((input) => {
      const state = placeState(input.dataset.coordMembership.slice(2));
      input.checked = state === "all";
      input.indeterminate = state === "some";
      input.setAttribute("aria-checked", state === "some" ? "mixed" : String(state === "all"));
    });
    const count = work.memberships.filter((id) => !id.startsWith("l:") || placeState(id.slice(2)) === "all").length;
    $("[data-coord-groups-count]").textContent = `${number(count)} ${count === 1 ? "marcado" : "marcados"}`;
    syncCounts();
  }
  $("[data-coord-groups-filter]").addEventListener("input", renderGroups);
  $("[data-coord-groups-only]").addEventListener("change", renderGroups);
  groupsList.addEventListener("change", (event) => {
    const input = event.target.closest?.("[data-coord-membership]");
    if (!input) return;
    const id = input.dataset.coordMembership;
    if (id.startsWith("l:")) {
      const ids = [id, ...sectorIdsOf(id.slice(2))];
      work.memberships = input.checked ? sortMemberships([...work.memberships, ...ids]) : work.memberships.filter((item) => !ids.includes(item));
    } else {
      work.memberships = input.checked ? sortMemberships([...work.memberships, id]) : work.memberships.filter((item) => item !== id);
      const place = id.startsWith("s:") ? placeOfSector(id.slice(2))?.place : null;
      if (place) {
        const placeId = `l:${place}`;
        const any = sectorIdsOf(place).some((sector) => work.memberships.includes(sector));
        work.memberships = any ? sortMemberships([...work.memberships, placeId]) : work.memberships.filter((item) => item !== placeId);
      }
    }
    renderGroups();
    groupsList.querySelector(`[data-coord-membership="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  });

  /* ---------------------------------------------------- abrir e fechar */
  function openPerson(id, { push = true } = {}) {
    const person = id ? peopleById.get(id) : null;
    if (id && !person) {
      showToast("Coordenador não encontrado.", { tone: "error" });
      history.replaceState(null, "", BASE);
      return;
    }
    isNew = !person;
    work = structuredClone(person || blankPerson());
    FIELDS.forEach((name) => {
      const field = form.elements[name];
      if (field) field.value = work[name] ?? "";
    });
    $("[data-coord-submit]").textContent = isNew ? "Adicionar coordenador" : "Salvar alterações";
    $("[data-coord-remove]").hidden = isNew;
    $("[data-coord-password]").hidden = isNew;
    errorBox.hidden = true;
    form.querySelectorAll("[aria-invalid]").forEach((field) => field.removeAttribute("aria-invalid"));
    $("[data-coord-groups-filter]").value = "";
    $("[data-coord-groups-only]").checked = false;
    renderTrees();
    renderGroups();
    syncSelects(form);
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
  $("[data-coord-close]").addEventListener("click", closePerson);
  modal.addEventListener("close", () => {
    work = null;
    if (location.pathname !== BASE) history.pushState(null, "", BASE);
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    readForm();
    const missing = [];
    if (!work.name) missing.push("name");
    if (!/^\S+@\S+\.\S+$/.test(work.email)) missing.push("email");
    if (!work.addressUf) missing.push("addressUf");
    if (!work.city) missing.push("city");
    form.querySelectorAll("[aria-invalid]").forEach((field) => field.removeAttribute("aria-invalid"));
    if (missing.length) {
      missing.forEach((name) => form.elements[name].setAttribute("aria-invalid", "true"));
      errorBox.textContent = `Preencha ${missing.length === 1 ? "o campo obrigatório" : "os campos obrigatórios"}: ${missing
        .map((name) => ({ name: "nome", email: "e-mail válido", addressUf: "UF", city: "cidade" })[name])
        .join(", ")}.`;
      errorBox.hidden = false;
      selectTab("informacoes");
      (missing[0] === "addressUf" ? addressUf.closest(".pp-field").querySelector("button, select") : form.elements[missing[0]])?.focus();
      return;
    }
    if (!work.memberships.length) {
      selectTab("grupos");
      showToast("Marque ao menos um local, setor ou grupo para o coordenador gerenciar.", { tone: "warning" });
      return;
    }
    const days = work.values?.["plantao.alterar.antigos.dias"];
    if (effective(work, "plantao.alterar.antigos") && (days === "" || days < 0)) {
      selectTab("permissoes");
      showToast("Informe quantos dias atrás o coordenador pode alterar (0 = sem limite).", { tone: "warning" });
      modal.querySelector('[data-coord-value="plantao.alterar.antigos.dias"]')?.focus();
      return;
    }
    const wasNew = isNew;
    const savedName = work.name;
    savePerson(structuredClone(work));
    snapshot = currentState();
    isNew = false;
    work = null;
    modal.close();
    applyFilters();
    showToast(wasNew ? `${savedName} foi adicionado(a) aos coordenadores.` : `Cadastro de ${savedName} salvo.`);
  });

  $("[data-coord-password]").addEventListener("click", () => {
    const email = form.elements.email.value.trim();
    showToast(email ? `Enviamos o link para criar uma nova senha a ${email}.` : "Informe um e-mail para enviar a recuperação de senha.", { tone: email ? "success" : "error" });
  });
  $("[data-coord-remove]").addEventListener("click", async () => {
    if (!work) return;
    const { name, id } = work;
    const ok = await askConfirm({
      title: "Remover coordenador",
      html: `<p class="pp-confirm-modal__heading">Remover ${escape(name)}?</p><p>O coordenador perde o acesso ao Pega Plantão. As alterações que fez na escala continuam no histórico.</p>`,
      accept: "Remover coordenador",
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
  $("[data-coord-add]").addEventListener("click", () => openPerson(null));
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
