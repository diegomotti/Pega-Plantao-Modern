/* Usuários › Profissionais (usuarios/profissionais.html).

   Como a tela atual (alpha.pegaplantao.com.br/Profissionais): lista
   paginada (30 por página) com filtros (nome/e-mail/registro, local-setor-
   grupo e profissão), seleção e ações em massa "Adicionar a um grupo" /
   "Remover de um grupo"; na coluna da direita, os grupos (cinza), locais
   (âmbar) e setores (azul) de cada um.

   Clicar num profissional abre o cadastro (endereço próprio:
   /usuarios/profissionais/<id>), com abas: Informações, Outros detalhes,
   Endereço, Grupos, Dados bancários, Documentos, Contratação, Afastamentos,
   Habilidades e Anexos. No cabeçalho: Recuperar senha, Remover profissional
   e Salvar alterações. "Adicionar profissional" abre o mesmo cadastro vazio.

   Dados de exemplo: os profissionais da escala (shift-data.js) e outros
   gerados aqui, determinísticos. O que muda fica no navegador
   (localStorage "pp-profissionais": edits, added, removed). */

(() => {
  const PAGE_SIZE = 30;
  const STORAGE_KEY = "pp-profissionais";
  const BASE = "/usuarios/profissionais";

  const PROFESSIONS = [
    "Médico(a)", "Enfermeiro(a)", "Téc/Aux. de Enfermagem", "Fisioterapeuta", "Psicólogo(a)", "Nutricionista",
    "Farmacêutico(a)", "Fonoaudiólogo(a)", "Biomédico(a)", "Dentista", "Assistente social", "Técnico de radiologia",
    "Terapeuta ocupacional", "Veterinário(a)", "Acadêmico(a)", "Condutor(a)", "Outros",
  ];
  const COUNCIL = {
    "Médico(a)": "CRM", "Enfermeiro(a)": "COREN", "Téc/Aux. de Enfermagem": "COREN", Fisioterapeuta: "CREFITO",
    "Psicólogo(a)": "CRP", Nutricionista: "CRN", "Farmacêutico(a)": "CRF", "Fonoaudiólogo(a)": "CRFa",
    "Biomédico(a)": "CRBM", Dentista: "CRO", "Assistente social": "CRESS", "Técnico de radiologia": "CRTR",
    "Terapeuta ocupacional": "CREFITO", "Veterinário(a)": "CRMV",
  };
  const councilOf = (profession) => COUNCIL[profession] || "Registro";
  const UFS = ["AC", "AL", "AM", "AP", "BA", "CE", "DF", "ES", "GO", "MA", "MG", "MS", "MT", "PA", "PB", "PE", "PI", "PR", "RJ", "RN", "RO", "RR", "RS", "SC", "SE", "SP", "TO"];
  const GROUPS = ["Bloqueio - Pagamentos", "Bloqueio - Plantões", "Coringas", "Inativos", "Intervalo Interjornada", "Web Check-In"];
  const SKILLS = [
    "ACLS", "ATLS", "PALS", "Ultrassonografia", "Intubação orotraqueal", "Sedação", "Ventilação mecânica",
    "Neonatologia", "Transporte inter-hospitalar", "Faz plantões consecutivos", "Trabalha com sono",
  ];
  const DOCUMENTS = [
    ["Certificação", "Certificado ACLS"],
    ["Contrato", "Contrato de prestação de serviço"],
    ["Documento pessoal", "Foto 3x4"],
    ["Documento pessoal", "Documento de identidade"],
    ["Documento pessoal", "Comprovante de residência"],
  ];
  const DOC_STATUS = {
    aprovado: ["Aprovado", "green"],
    aguardando: ["Aguardando análise", "yellow"],
    vencido: ["Vencido", "red"],
    recusado: ["Recusado", "red"],
    pendente: ["Não enviado", "gray"],
  };
  const EXTRA_NAMES = [
    "Adriana Larissa", "Alessandro Mamede", "Ana Malheiros", "Antony Viana", "Beatriz Caroline", "Beatriz Veron",
    "Christian Bakargy", "Cycero Adame", "Daniela Prado", "Eduardo Tavares", "Elisa Montenegro", "Fábio Queiroz",
    "Fernanda Lacerda", "Gabriel Antunes", "Helena Bastos", "Igor Sampaio", "Isadora Lins", "Júlia Castanho",
    "Leonardo Brito", "Luana Medeiros", "Marcela Vilela", "Marcos Paiva", "Mirela Torres", "Nathan Coelho",
    "Olívia Pacheco", "Patrícia Moura", "Pedro Henrique Lobo", "Rafaela Damasceno", "Renan Guedes", "Sabrina Dantas",
    "Samuel Fontes", "Tatiane Rezende", "Thiago Assunção", "Valéria Nogueira", "Vanessa Olivio", "Vinícius Amaral",
    "Yasmin Falcão",
  ];
  const BANKS = ["001 - Banco do Brasil", "237 - Bradesco", "341 - Itaú", "104 - Caixa", "260 - Nu Pagamentos", "756 - Sicoob"];

  const $ = (selector, root = document) => root.querySelector(selector);
  const escape = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const normalize = (text) => String(text || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const slug = (text) => normalize(text).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const initialsOf = (name) =>
    String(name || "?").split(" ").filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  const pad2 = (number) => String(number).padStart(2, "0");
  const brDate = (iso) => (iso ? iso.split("-").reverse().join("/") : "");
  const number = (value) => value.toLocaleString("pt-BR");
  function hash(text) {
    let value = 2166136261;
    for (let index = 0; index < text.length; index += 1) {
      value ^= text.charCodeAt(index);
      value = Math.imul(value, 16777619);
    }
    return value >>> 0;
  }

  /* Vínculos: "g:<grupo>", "l:<local>", "s:<setor>". */
  const PLACES = ShiftData.places;
  const membershipLabel = (id) => id.slice(2);
  const membershipKind = (id) => ({ g: "grupo", l: "local", s: "setor" })[id[0]];
  const KIND_LABEL = { grupo: "Grupo", local: "Local", setor: "Setor" };
  const ALL_MEMBERSHIPS = [
    ...GROUPS.map((group) => `g:${group}`),
    ...PLACES.flatMap(({ place, sectors }) => [`l:${place}`, ...sectors.map((sector) => `s:${sector}`)]),
  ];
  const membershipOrder = (id) => ALL_MEMBERSHIPS.indexOf(id);

  /* ------------------------------------------------------------- dados */
  function seedProfessional(name, register) {
    const seed = hash(name);
    const roll = (shift, mod) => (seed >>> shift) % mod;
    const fromSchedule = Boolean(register);
    const profession = fromSchedule || roll(3, 10) < 7 ? "Médico(a)" : PROFESSIONS[1 + roll(7, 12)];
    const [registerNumber, uf] = (register || `${10000 + roll(4, 89999)}/${UFS[roll(9, UFS.length)]}`).split("/");
    const first = slug(name.split(" ")[0]);
    const places = [PLACES[roll(2, PLACES.length)]];
    if (roll(6, 3) === 0) places.push(PLACES[(PLACES.indexOf(places[0]) + 1) % PLACES.length]);
    const memberships = new Set();
    places.forEach(({ place, sectors }) => {
      memberships.add(`l:${place}`);
      const count = 1 + roll(11, Math.min(3, sectors.length));
      for (let index = 0; index < count; index += 1) memberships.add(`s:${sectors[(roll(13, sectors.length) + index) % sectors.length]}`);
    });
    if (roll(15, 3) === 0) memberships.add(`g:${GROUPS[roll(17, GROUPS.length)]}`);
    if (roll(19, 5) === 0) memberships.add("g:Web Check-In");
    const cpf = `${pad2(roll(3, 99))}${roll(5, 9)}.${100 + roll(7, 899)}.${100 + roll(9, 899)}-${pad2(roll(11, 99))}`;
    const year = 1960 + roll(5, 38);
    /* Documentos: a maioria aprovada; alguns aguardando, vencidos, recusados
       ou não enviados (esses três aparecem como ícones na lista). */
    const docStatus = (index) => {
      const roll = hash(`${name}|doc|${index}`) % 40;
      return roll < 30 ? "aprovado" : roll < 33 ? "aguardando" : roll < 35 ? "vencido" : roll < 37 ? "recusado" : "pendente";
    };
    return {
      id: `p-${slug(name)}`,
      name,
      email: `${first}.${slug(name.split(" ").slice(-1)[0])}@email.com`,
      phone1: `(${pad2(11 + roll(3, 80))}) 9${1000 + roll(5, 8999)}-${1000 + roll(9, 8999)}`,
      phone2: "",
      birth: `${year}-${pad2(1 + roll(7, 12))}-${pad2(1 + roll(11, 28))}`,
      profession,
      register: registerNumber,
      uf,
      rqe: profession === "Médico(a)" && roll(13, 2) ? `${1000 + roll(15, 8999)}` : "",
      cns: roll(17, 2) ? `${700000000000000 + (seed % 99999999)}` : "",
      admission: `${2015 + roll(3, 11)}-${pad2(1 + roll(5, 12))}-${pad2(1 + roll(7, 28))}`,
      code: `${first.slice(0, 5).toUpperCase()}${roll(9, 99999)}`,
      details: "",
      gender: "",
      race: "",
      turn: ["", "Diurno", "Noturno"][roll(21, 3)],
      weeklyHours: [24, 36, 40, 44, 60][roll(23, 5)],
      cep: `${pad2(roll(3, 99))}${100 + roll(5, 899)}-${100 + roll(7, 899)}`,
      street: ["Rua das Flores", "Avenida Afonso Pena", "Rua 14 de Julho", "Avenida Mato Grosso", "Rua Maracaju"][roll(9, 5)],
      number: `${10 + roll(11, 2000)}`,
      district: ["Centro", "Jardim dos Estados", "Vila Planalto", "Santa Fé", "Monte Castelo"][roll(13, 5)],
      complement: roll(15, 3) === 0 ? `Apto ${10 + roll(17, 300)}` : "",
      addressUf: uf,
      city: { MS: "Campo Grande", MT: "Cuiabá", SP: "São Paulo", RJ: "Rio de Janeiro", PR: "Curitiba", GO: "Goiânia", BA: "Salvador" }[uf] || "",
      memberships: [...memberships].sort((a, b) => membershipOrder(a) - membershipOrder(b)),
      accounts:
        roll(25, 6) === 0
          ? []
          : [
              { id: "a1", main: true, type: "PIX", doc: `CPF ${cpf}`, holder: name, bank: "" },
              ...(roll(27, 2)
                ? [{ id: "a2", main: false, type: "Conta corrente", doc: `CPF ${cpf}`, holder: name, bank: `${BANKS[roll(29, BANKS.length)]} · Ag. ${1000 + roll(3, 8999)} · Cc. ${10000 + roll(5, 89999)}-${roll(7, 9)}` }]
                : []),
            ],
      documents: DOCUMENTS.map(([category, title], index) => ({
        id: `d${index}`,
        category,
        title,
        status: docStatus(index),
      })),
      contracts: [{ id: "c1", type: ["CLT", "PJ", "Cooperado"][roll(31 % 29, 3)], from: `${2015 + roll(3, 11)}-01-01`, to: "" }],
      leaves:
        roll(8, 4) === 0
          ? [{ id: "f1", from: `${new Date().getFullYear()}-${pad2(1 + roll(10, 12))}-01`, to: `${new Date().getFullYear()}-${pad2(1 + roll(10, 12))}-15`, type: "Férias", place: "" }]
          : [],
      skills: SKILLS.filter((_, index) => hash(`${name}|skill|${index}`) % 4 === 0),
      attachments: [],
    };
  }

  function loadStore() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
      return { edits: saved.edits || {}, added: saved.added || [], removed: saved.removed || [] };
    } catch {
      return { edits: {}, added: [], removed: [] };
    }
  }
  let store = loadStore();
  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch {
      /* sem localStorage: vale até recarregar */
    }
  }

  let people = [];
  let peopleById = new Map();
  function loadPeople() {
    const seeds = [...ShiftData.professionals.map(([name, crm]) => seedProfessional(name, crm)), ...EXTRA_NAMES.map((name) => seedProfessional(name))];
    const removed = new Set(store.removed);
    people = [...seeds.map((person) => store.edits[person.id] || person), ...store.added]
      .filter((person) => !removed.has(person.id))
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    peopleById = new Map(people.map((person) => [person.id, person]));
  }
  function savePerson(person) {
    if (person.id.startsWith("n-")) {
      const index = store.added.findIndex((item) => item.id === person.id);
      if (index >= 0) store.added[index] = person;
      else store.added.push(person);
    } else store.edits[person.id] = person;
    persist();
    loadPeople();
  }
  function removePerson(id) {
    if (id.startsWith("n-")) store.added = store.added.filter((item) => item.id !== id);
    else {
      delete store.edits[id];
      store.removed.push(id);
    }
    persist();
    loadPeople();
  }
  const registerText = (person) => (person.register ? `${councilOf(person.profession)} ${person.register}${person.uf ? `/${person.uf}` : ""}` : "—");
  loadPeople();

  /* ------------------------------------------------------------- lista */
  const filtersForm = $("[data-pro-filters]");
  const groupFilter = $("[data-pro-filter-group]");
  const professionFilter = $("[data-pro-filter-profession]");
  const tableBody = $("[data-pro-body]");
  const emptyMessage = $("[data-pro-empty]");
  const summary = $("[data-pro-summary]");
  const pagination = $("[data-pro-pagination]");
  const selectPage = $("[data-pro-select-page]");
  const groupButtons = document.querySelectorAll("[data-pro-group-action]");
  const scrollArea = $("[data-pro-scroll]");

  /* Opções de vínculo: cabeçalhos desabilitados (como na Sincronização). */
  function fillMembershipSelect(select, firstLabel) {
    select.replaceChildren();
    if (firstLabel) select.append(new Option(firstLabel, ""));
    const header = (label) => {
      const option = new Option(label, "", false, false);
      option.disabled = true;
      option.dataset.selectGroup = "";
      return option;
    };
    select.append(header("Grupos"), ...GROUPS.map((group) => new Option(group, `g:${group}`)));
    PLACES.forEach(({ place, sectors }) => {
      select.append(header(place), new Option(`${place} (local inteiro)`, `l:${place}`), ...sectors.map((sector) => new Option(sector, `s:${sector}`)));
    });
  }
  fillMembershipSelect(groupFilter, "Todos os locais, setores e grupos");
  PROFESSIONS.forEach((profession) => professionFilter.append(new Option(profession, profession)));
  syncSelects(filtersForm);

  let results = [];
  let page = 1;
  const selection = new Set();

  function applyFilters() {
    const query = normalize(filtersForm.elements.busca.value.trim());
    const membership = groupFilter.value;
    const profession = professionFilter.value;
    results = people.filter(
      (person) =>
        (!query || normalize(`${person.name} ${person.email} ${registerText(person)}`).includes(query)) &&
        (!membership || person.memberships.includes(membership)) &&
        (!profession || person.profession === profession)
    );
    page = 1;
    render();
  }

  const pageCount = () => Math.max(1, Math.ceil(results.length / PAGE_SIZE));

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
    }${items.length ? "" : '<span class="pp-search-sub">Sem vínculos</span>'}</span>`;
  }

  /* Coluna Documentos: um ícone por situação ativa
     (aguardando análise, vencido, não enviado, recusado), com a lista dos documentos no balão.
     Clicar abre o cadastro na aba Documentos. */
  const DOC_ALERTS = [
    ["aguardando", "fileSended", "Documento aguardando análise", "Documentos aguardando análise"],
    ["vencido", "fileExpired", "Documento vencido", "Documentos vencidos"],
    ["pendente", "fileNotSended", "Documento não enviado", "Documentos não enviados"],
    ["recusado", "fileRecused", "Documento recusado", "Documentos recusados"],
  ];
  function docAlertsMarkup(person) {
    const alerts = DOC_ALERTS.map(([status, icon, one, many]) => {
      const docs = (person.documents || []).filter((doc) => doc.status === status);
      if (!docs.length) return "";
      const title = docs.length === 1 ? one : `${many} (${docs.length})`;
      const tipId = `pro-doc-${person.id}-${status}`;
      return `<span class="pp-tooltip pp-tooltip--start pp-pro-doc">
          <button type="button" class="pp-pro-doc__btn" data-pro-docs="${person.id}" aria-label="${escape(`${title}: ${docs.map((doc) => doc.title).join(", ")}. Abrir documentos`)}" aria-describedby="${tipId}">
            <pp-icon type="documents" name="${icon}" aria-hidden="true"></pp-icon>
          </button>
          <span role="tooltip" id="${tipId}" class="pp-tooltip__bubble pp-pro-doc__tip"><strong>${title}</strong>${docs.map((doc) => `<span>${escape(doc.title)}</span>`).join("")}</span>
        </span>`;
    }).join("");
    return alerts ? `<span class="pp-pro-docs">${alerts}</span>` : '<span class="pp-pro-docs-ok">Em dia</span>';
  }

  function rowMarkup(person) {
    const checked = selection.has(person.id);
    return `
      <tr class="pp-search-row" data-pro-id="${person.id}" aria-selected="${checked}">
        <td class="pp-search-table__check">
          <label class="pp-check">
            <input type="checkbox" class="sr-only" data-pro-select="${person.id}" aria-label="Selecionar ${escape(person.name)}" ${checked ? "checked" : ""} />
            <pp-icon type="ui" name="check" stroke-width="3"></pp-icon>
          </label>
        </td>
        <td>
          <span class="pp-search-pro">
            <span class="pp-search-avatar" aria-hidden="true">${initialsOf(person.name)}</span>
            <span class="min-w-0">
              <button type="button" class="pp-search-open pp-pro-open" data-pro-open="${person.id}" title="${escape(person.name)}">${escape(person.name)}</button>
              <span class="pp-search-sub" title="${escape(person.email)}">${escape(person.email)}</span>
            </span>
          </span>
        </td>
        <td><span class="pp-search-strong">${escape(person.profession)}</span></td>
        <td><span class="pp-search-strong">${escape(registerText(person))}</span></td>
        <td>${docAlertsMarkup(person)}</td>
        <td>${tagsMarkup(person)}</td>
      </tr>`;
  }

  function paginationMarkup() {
    const total = pageCount();
    if (!results.length) return "";
    const pages = new Set([1, total, page - 1, page, page + 1].filter((value) => value >= 1 && value <= total));
    const ordered = [...pages].sort((a, b) => a - b);
    const items = [];
    ordered.forEach((value, index) => {
      if (index && value - ordered[index - 1] > 1) items.push('<span class="pp-pagination__gap" aria-hidden="true">…</span>');
      items.push(`<button type="button" class="pp-pagination__page" data-page="${value}" ${value === page ? 'aria-current="page"' : ""} aria-label="Página ${value}">${value}</button>`);
    });
    return `
      <button type="button" class="pp-pagination__nav" data-page="${page - 1}" aria-label="Página anterior" title="Página anterior" ${page === 1 ? "disabled" : ""}>
        <pp-icon type="ui" name="chevronRight" class="size-4 rotate-180" aria-hidden="true"></pp-icon>Anterior
      </button>
      <span class="pp-pagination__pages">${items.join("")}</span>
      <button type="button" class="pp-pagination__nav" data-page="${page + 1}" aria-label="Próxima página" title="Próxima página" ${page === total ? "disabled" : ""}>
        Próximo<pp-icon type="ui" name="chevronRight" class="size-4" aria-hidden="true"></pp-icon>
      </button>
      <label class="pp-pagination__jump"${total === 1 ? " hidden" : ""}>Ir para
        <input type="number" min="1" max="${total}" inputmode="numeric" class="pp-input" data-page-jump aria-label="Ir para a página (1 a ${total})" />
      </label>`;
  }

  function render() {
    page = Math.min(page, pageCount());
    const start = (page - 1) * PAGE_SIZE;
    tableBody.innerHTML = results.slice(start, start + PAGE_SIZE).map(rowMarkup).join("");
    emptyMessage.hidden = results.length > 0;
    pagination.innerHTML = paginationMarkup();
    renderSelection();
  }

  function renderSelection() {
    const visibleIds = new Set(people.map((person) => person.id));
    for (const id of selection) if (!visibleIds.has(id)) selection.delete(id);
    const start = (page - 1) * PAGE_SIZE;
    const pageIds = results.slice(start, start + PAGE_SIZE).map((person) => person.id);
    const checkedOnPage = pageIds.filter((id) => selection.has(id)).length;
    selectPage.checked = pageIds.length > 0 && checkedOnPage === pageIds.length;
    selectPage.indeterminate = checkedOnPage > 0 && checkedOnPage < pageIds.length;
    selectPage.disabled = pageIds.length === 0;
    tableBody.querySelectorAll("[data-pro-id]").forEach((row) => {
      const on = selection.has(row.dataset.proId);
      row.setAttribute("aria-selected", String(on));
      row.querySelector("[data-pro-select]").checked = on;
    });
    groupButtons.forEach((button) => (button.disabled = selection.size === 0));
    const range = results.length
      ? `Exibindo <strong>${number(start + 1)}–${number(Math.min(start + PAGE_SIZE, results.length))}</strong> de <strong>${number(results.length)}</strong> ${results.length === 1 ? "profissional" : "profissionais"}`
      : "Nenhum profissional encontrado";
    const selected = selection.size
      ? ` · <span class="pp-search-summary__selected">${number(selection.size)} ${selection.size === 1 ? "selecionado" : "selecionados"}</span> <button type="button" class="pp-search-summary__clear" data-pro-clear-selection>Limpar seleção</button>`
      : "";
    summary.innerHTML = range + selected;
  }

  filtersForm.addEventListener("input", (event) => {
    if (event.target.name === "busca") applyFilters();
  });
  filtersForm.addEventListener("change", (event) => {
    if (event.target.name !== "busca") applyFilters();
  });
  filtersForm.addEventListener("submit", (event) => event.preventDefault());

  tableBody.addEventListener("change", (event) => {
    const input = event.target.closest?.("[data-pro-select]");
    if (!input) return;
    if (input.checked) selection.add(input.dataset.proSelect);
    else selection.delete(input.dataset.proSelect);
    renderSelection();
  });
  selectPage.addEventListener("change", () => {
    const start = (page - 1) * PAGE_SIZE;
    results.slice(start, start + PAGE_SIZE).forEach((person) => (selectPage.checked ? selection.add(person.id) : selection.delete(person.id)));
    renderSelection();
  });
  summary.addEventListener("click", (event) => {
    if (!event.target.closest?.("[data-pro-clear-selection]")) return;
    selection.clear();
    renderSelection();
    selectPage.focus();
  });
  /* Clicar na linha (fora do checkbox) abre o cadastro. */
  tableBody.addEventListener("click", (event) => {
    if (!(event.target instanceof Element) || event.target.closest(".pp-check")) return;
    const docs = event.target.closest("[data-pro-docs]");
    if (docs) {
      openPerson(docs.dataset.proDocs);
      if (modal.open) selectTab("documentos");
      return;
    }
    const row = event.target.closest("[data-pro-id]");
    if (row) openPerson(row.dataset.proId);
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
    const value = Number(input.value);
    if (Number.isInteger(value) && value >= 1 && value <= pageCount()) goToPage(value);
    else showToast(`Digite uma página de 1 a ${pageCount()}.`, { tone: "error" });
  });
  function goToPage(value) {
    page = Math.min(Math.max(value, 1), pageCount());
    render();
    scrollArea.scrollTo({ top: 0, behavior: "smooth" });
    pagination.querySelector('[aria-current="page"]')?.focus({ preventScroll: true });
  }
  $("[data-pro-print]").addEventListener("click", () => window.print());

  /* ------------------------------------------------------ confirmação */
  const confirmModal = $("#pro-confirm-modal");
  function askConfirm({ title, html, accept }) {
    $("[data-pro-confirm-title]", confirmModal).textContent = title;
    $("[data-pro-confirm-text]", confirmModal).innerHTML = html;
    $("[data-pro-confirm-accept]", confirmModal).textContent = accept;
    confirmModal.returnValue = "";
    confirmModal.showModal();
    return new Promise((resolve) => confirmModal.addEventListener("close", () => resolve(confirmModal.returnValue === "ok"), { once: true }));
  }

  /* ------------------------------------------- grupo para os selecionados */
  const groupModal = $("#pro-group-modal");
  const groupForm = $("[data-pro-group-form]");
  const groupTarget = $("[data-pro-group-target]");
  let groupMode = "add";
  groupButtons.forEach((button) =>
    button.addEventListener("click", () => {
      groupMode = button.dataset.proGroupAction;
      const count = selection.size;
      const who = `${number(count)} ${count === 1 ? "profissional selecionado" : "profissionais selecionados"}`;
      $("[data-pro-group-title]", groupModal).textContent = groupMode === "add" ? "Adicionar a um grupo" : "Remover de um grupo";
      $("[data-pro-group-heading]", groupModal).textContent =
        groupMode === "add" ? `Escolha onde incluir os ${who}.` : `Escolha de onde tirar os ${who}.`;
      $("[data-pro-group-submit-label]", groupModal).textContent = groupMode === "add" ? "Adicionar" : "Remover";
      $("[data-pro-group-submit]", groupModal).classList.toggle("pp-btn--red", groupMode === "remove");
      fillMembershipSelect(groupTarget);
      groupTarget.value = `g:${GROUPS[2]}`;
      syncSelects(groupForm);
      groupModal.showModal();
    })
  );
  groupModal.querySelectorAll("[data-pro-group-close]").forEach((button) => button.addEventListener("click", () => groupModal.close()));
  groupForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const target = groupTarget.value;
    if (!target) return;
    let changed = 0;
    for (const id of selection) {
      const person = peopleById.get(id);
      if (!person) continue;
      const has = person.memberships.includes(target);
      if (groupMode === "add" && !has) {
        savePerson({ ...person, memberships: [...person.memberships, target].sort((a, b) => membershipOrder(a) - membershipOrder(b)) });
        changed += 1;
      } else if (groupMode === "remove" && has) {
        savePerson({ ...person, memberships: person.memberships.filter((item) => item !== target) });
        changed += 1;
      }
    }
    groupModal.close();
    const label = `${KIND_LABEL[membershipKind(target)].toLowerCase()} ${membershipLabel(target)}`;
    if (!changed) {
      showToast(groupMode === "add" ? `Os selecionados já estão no ${label}.` : `Nenhum dos selecionados está no ${label}.`, { tone: "warning" });
      return;
    }
    const who = `${number(changed)} ${changed === 1 ? "profissional" : "profissionais"}`;
    showToast(groupMode === "add" ? `${who} adicionado(s) ao ${label}.` : `${who} removido(s) do ${label}.`);
    applyFilters();
  });

  /* ------------------------------------------------------------ cadastro */
  const modal = $("#pro-modal");
  const form = $("[data-pro-form]");
  const errorBox = $("[data-pro-error]");
  const professionSelect = $("[data-pro-profession]");
  const ufSelect = $("[data-pro-uf]");
  const addressUf = $("[data-pro-address-uf]");
  const leavePlace = $("[data-pro-leave-place]");
  PROFESSIONS.forEach((profession) => professionSelect.append(new Option(profession, profession)));
  ufSelect.append(new Option("UF", ""), ...UFS.map((uf) => new Option(uf, uf)));
  addressUf.append(new Option("UF", ""), ...UFS.map((uf) => new Option(uf, uf)));
  leavePlace.append(new Option("Todos os locais", ""), ...PLACES.map(({ place }) => new Option(place, place)));

  const FIELDS = ["name", "email", "phone1", "phone2", "birth", "profession", "register", "uf", "rqe", "cns", "admission", "code", "details", "gender", "race", "turn", "weeklyHours", "cep", "street", "number", "district", "complement", "addressUf", "city"];
  let work = null;
  let snapshot = "";
  let isNew = false;
  let nextLocalId = 1;
  const localId = (prefix) => `${prefix}${Date.now().toString(36)}${(nextLocalId++).toString(36)}`;

  function blankPerson() {
    return {
      id: `n-${Date.now().toString(36)}`, name: "", email: "", phone1: "", phone2: "", birth: "", profession: "Médico(a)",
      register: "", uf: "", rqe: "", cns: "", admission: new Date().toISOString().slice(0, 10), code: "", details: "",
      gender: "", race: "", turn: "", weeklyHours: "", cep: "", street: "", number: "", district: "", complement: "",
      addressUf: "", city: "", memberships: [], accounts: [], documents: DOCUMENTS.map(([category, title], index) => ({ id: `d${index}`, category, title, status: "pendente" })),
      contracts: [], leaves: [], skills: [], attachments: [],
    };
  }

  function readForm() {
    FIELDS.forEach((name) => {
      const field = form.elements[name];
      if (field) work[name] = name === "weeklyHours" ? (field.value === "" ? "" : Number(field.value)) : field.value.trim();
    });
  }
  const currentState = () => {
    readForm();
    return JSON.stringify(work);
  };

  function syncHeader() {
    const name = form.elements.name.value.trim();
    $("[data-pro-modal-avatar]").textContent = initialsOf(name || "?");
    $("[data-pro-modal-name]").textContent = name || (isNew ? "Novo profissional" : "Sem nome");
    const register = form.elements.register.value.trim();
    $("[data-pro-modal-sub]").textContent = [professionSelect.value, register ? `${councilOf(professionSelect.value)} ${register}${ufSelect.value ? `/${ufSelect.value}` : ""}` : ""].filter(Boolean).join(" · ");
    $("[data-pro-register-label]").textContent = `Nº ${councilOf(professionSelect.value)} *`;
    $("[data-pro-uf-label]").textContent = `UF ${councilOf(professionSelect.value)} *`;
  }

  function selectTab(tab) {
    modal.querySelectorAll("[data-pro-tab]").forEach((button) => {
      if (button.dataset.proTab === tab) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
    modal.querySelectorAll("[data-pro-panel]").forEach((panel) => (panel.hidden = panel.dataset.proPanel !== tab));
  }
  modal.querySelectorAll("[data-pro-tab]").forEach((button) => button.addEventListener("click", () => selectTab(button.dataset.proTab)));

  function openPerson(id, { push = true } = {}) {
    const person = id ? peopleById.get(id) : null;
    if (id && !person) {
      showToast("Profissional não encontrado.", { tone: "error" });
      history.replaceState(null, "", BASE);
      return;
    }
    isNew = !person;
    work = structuredClone(person || blankPerson());
    FIELDS.forEach((name) => {
      const field = form.elements[name];
      if (field) field.value = work[name] ?? "";
    });
    $("[data-pro-submit]").textContent = isNew ? "Adicionar profissional" : "Salvar alterações";
    $("[data-pro-remove]").hidden = isNew;
    $("[data-pro-password]").hidden = isNew;
    errorBox.hidden = true;
    form.querySelectorAll("[aria-invalid]").forEach((field) => field.removeAttribute("aria-invalid"));
    $("[data-pro-groups-filter]").value = "";
    $("[data-pro-groups-only]").checked = false;
    renderSubLists();
    syncSelects(form);
    syncHeader();
    resetCfm();
    selectTab("informacoes");
    snapshot = currentState();
    if (push) history.pushState(null, "", `${BASE}/${isNew ? "novo" : person.id}`);
    if (!modal.open) modal.showModal();
    form.elements.name.focus();
  }

  form.addEventListener("input", syncHeader);
  form.addEventListener("change", syncHeader);

  /* ---------------------------------------------------- Dados do CFM */
  /* Como a tela atual: só para Médico(a). "Buscar no CFM" consulta o CRM
     (número + UF) e mostra a situação, o nome registrado no CFM (verde se
     igual ao do cadastro; vermelho, com copiar, se diferente) e as
     especialidades. Com um resultado na tela, mudar o número ou a UF busca
     de novo; num cadastro novo, a busca roda ao preencher os dois.
     No protótipo a resposta é simulada (determinística por CRM/UF) e fica
     guardada durante a visita à página. */
  const CFM_STATUS = {
    0: ["Outros", "yellow"],
    1: ["Ativo", "green"],
    2: ["Cancelado", "red"],
    3: ["Transferido", "yellow"],
    4: ["Suspenso", "red"],
    5: ["Cassado", "red"],
    6: ["Aposentado", "red"],
    7: ["Falecido", "gray"],
    8: ["Afastado", "red"],
    9: ["Não informado", "red"],
    10: ["Não encontrado", "red"],
  };
  const CFM_SPECIALTIES = [
    "Clínica médica", "Pediatria", "Medicina intensiva", "Cardiologia", "Anestesiologia",
    "Ginecologia e obstetrícia", "Medicina de emergência", "Neonatologia", "Cirurgia geral", "Ortopedia e traumatologia",
  ];
  const CFM_NAMES = ["Marina Albuquerque Costa", "Rodrigo Teles Monteiro", "Camila Duarte Fontana", "Henrique Bastos Lima", "Larissa Prado Moreira"];
  /* Casos fixos para demonstrar cada resposta. */
  const CFM_CASES = { "Tiana Herwitz": { status: 10 }, "Alfonso Calzoni": { suffix: " Ribeiro" }, "Aspen Korsgaard": { status: 4 } };
  const cfmCache = new Map();
  const cfmSection = $("[data-pro-cfm]");
  const cfmButton = $("[data-pro-cfm-search]");
  const cfmResultBox = $("[data-pro-cfm-result]");
  const cfmHint = $("[data-pro-cfm-hint]");
  let cfmResult = null;
  let cfmTimer = 0;
  let cfmRequest = 0;
  const cfmKey = () => `${form.elements.register.value.trim()}/${ufSelect.value}`;
  const isDoctor = () => councilOf(professionSelect.value) === "CRM";

  function cfmLookup(register, uf) {
    const owner = people.find((person) => councilOf(person.profession) === "CRM" && person.register === register && person.uf === uf);
    const seed = hash(`${register}/${uf}`);
    const fixed = owner ? CFM_CASES[owner.name] : null;
    if (fixed?.status === 10 || (!owner && seed % 4 === 0)) return { status: 10, name: "", specialties: [] };
    let name = owner ? owner.name : CFM_NAMES[seed % CFM_NAMES.length];
    if (fixed?.suffix) name += fixed.suffix;
    else if (owner && seed % 7 === 0) name += " Silva";
    const status = fixed?.status ?? [1, 1, 1, 1, 1, 1, 1, 3, 6, 0][seed % 10];
    const count = seed % 3;
    const specialties = Array.from({ length: count }, (_, index) => CFM_SPECIALTIES[(seed >>> (4 + index * 3)) % CFM_SPECIALTIES.length]);
    return { status, name, specialties: [...new Set(specialties)] };
  }

  function syncCfmVisibility() {
    const doctor = isDoctor();
    cfmSection.hidden = !doctor;
    const register = form.elements.register.value.trim();
    cfmHint.textContent = register && ufSelect.value
      ? `Confere a situação do CRM ${register}/${ufSelect.value} e o nome registrado no Conselho Federal de Medicina.`
      : "Informe o número e a UF do CRM para consultar o Conselho Federal de Medicina.";
  }

  function renderCfm() {
    syncCfmVisibility();
    cfmResultBox.hidden = !cfmResult;
    if (!cfmResult) return;
    const [label, tone] = CFM_STATUS[cfmResult.status] || CFM_STATUS[10];
    const status = $("[data-pro-cfm-status]");
    status.textContent = label;
    status.className = `pp-pro-cfm__badge pp-pro-cfm__badge--${tone}`;
    const found = Boolean(cfmResult.name);
    $("[data-pro-cfm-name-item]").hidden = !found;
    const specialties = cfmResult.specialties || [];
    $("[data-pro-cfm-specialties-item]").hidden = !found || !specialties.length;
    $("[data-pro-cfm-specialties]").innerHTML = specialties.map((item) => `<span class="pp-pro-cfm__chip">${escape(item)}</span>`).join("");
    if (!found) return;
    const matches = normalize(cfmResult.name).trim() === normalize(form.elements.name.value).trim();
    $("[data-pro-cfm-name-text]").textContent = cfmResult.name;
    $("[data-pro-cfm-name]").className = `pp-pro-cfm__badge pp-pro-cfm__badge--${matches ? "green" : "red"}`;
    $("[data-pro-cfm-copy]").hidden = matches;
    $("[data-pro-cfm-mismatch]").hidden = matches;
  }

  function setCfmLoading(loading) {
    cfmButton.disabled = loading;
    cfmButton.setAttribute("aria-busy", String(loading));
    $("[data-pro-cfm-search-label]").textContent = loading ? "Buscando no CFM…" : "Buscar no CFM";
  }

  function searchCfm({ quiet = false } = {}) {
    if (!isDoctor()) return;
    const register = form.elements.register.value.trim();
    if (!register || !ufSelect.value) {
      if (!quiet) showToast(register ? "Informe a UF do CRM." : "Informe o número do CRM.", { tone: "error" });
      return;
    }
    const key = cfmKey();
    const request = ++cfmRequest;
    cfmResult = null;
    renderCfm();
    setCfmLoading(true);
    setTimeout(() => {
      if (request !== cfmRequest || !work) return;
      setCfmLoading(false);
      cfmResult = lookupCached(key, register, ufSelect.value);
      renderCfm();
    }, 700);
  }
  function lookupCached(key, register, uf) {
    if (!cfmCache.has(key)) cfmCache.set(key, cfmLookup(register, uf));
    return cfmCache.get(key);
  }

  function resetCfm() {
    clearTimeout(cfmTimer);
    cfmRequest += 1;
    setCfmLoading(false);
    /* Já consultado nesta visita: mostra o último resultado. */
    cfmResult = !isNew && cfmCache.has(cfmKey()) ? cfmCache.get(cfmKey()) : null;
    renderCfm();
  }

  cfmButton.addEventListener("click", () => searchCfm());
  /* Novo número ou UF: busca de novo se já havia resultado (ou se é um
     cadastro novo); senão só limpa o que ficou velho. */
  const onCfmFieldChange = () => {
    clearTimeout(cfmTimer);
    syncCfmVisibility();
    if (!isDoctor()) return;
    const shouldSearch = Boolean(cfmResult) || isNew || cfmButton.disabled;
    if (cfmResult && cfmCache.get(cfmKey()) !== cfmResult) {
      cfmResult = null;
      renderCfm();
    }
    const register = form.elements.register.value.trim();
    if (shouldSearch && register.length >= 4 && ufSelect.value) cfmTimer = setTimeout(() => searchCfm({ quiet: true }), 600);
  };
  form.elements.register.addEventListener("input", onCfmFieldChange);
  ufSelect.addEventListener("change", onCfmFieldChange);
  professionSelect.addEventListener("change", renderCfm);
  form.elements.name.addEventListener("input", () => cfmResult && renderCfm());

  $("[data-pro-cfm-copy]").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(cfmResult?.name || "");
      showToast("Nome do CFM copiado.");
    } catch {
      showToast("Não foi possível copiar. Selecione o nome e copie com Ctrl+C.", { tone: "error" });
    }
  });
  $("[data-pro-cfm-use]").addEventListener("click", () => {
    if (!cfmResult?.name) return;
    form.elements.name.value = cfmResult.name;
    form.elements.name.dispatchEvent(new Event("input", { bubbles: true }));
    showToast("Nome atualizado com o do CFM. Salve para manter.", { tone: "info" });
  });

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
  $("[data-pro-close]").addEventListener("click", closePerson);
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
    if (!work.register) missing.push("register");
    if (!work.uf) missing.push("uf");
    form.querySelectorAll("[aria-invalid]").forEach((field) => field.removeAttribute("aria-invalid"));
    if (missing.length) {
      missing.forEach((name) => form.elements[name].setAttribute("aria-invalid", "true"));
      errorBox.textContent = `Preencha ${missing.length === 1 ? "o campo obrigatório" : "os campos obrigatórios"}: ${missing
        .map((name) => ({ name: "nome", email: "e-mail válido", register: `nº ${councilOf(work.profession)}`, uf: "UF" })[name])
        .join(", ")}.`;
      errorBox.hidden = false;
      selectTab("informacoes");
      (missing[0] === "uf" ? ufSelect.closest(".pp-field").querySelector("button, select") : form.elements[missing[0]])?.focus();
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
    showToast(wasNew ? `${savedName} foi adicionado(a) aos profissionais.` : `Cadastro de ${savedName} salvo.`);
  });

  $("[data-pro-password]").addEventListener("click", () => {
    const email = form.elements.email.value.trim();
    showToast(email ? `Enviamos o link para criar uma nova senha a ${email}.` : "Informe um e-mail para enviar a recuperação de senha.", { tone: email ? "success" : "error" });
  });
  $("[data-pro-remove]").addEventListener("click", async () => {
    if (!work) return;
    const name = work.name;
    const id = work.id;
    const ok = await askConfirm({
      title: "Remover profissional",
      html: `<p class="pp-confirm-modal__heading">Remover ${escape(name)}?</p><p>O profissional sai da lista e dos locais, setores e grupos. Plantões já realizados continuam no histórico.</p>`,
      accept: "Remover profissional",
    });
    if (!ok) return;
    removePerson(id);
    selection.delete(id);
    work = null;
    modal.close();
    applyFilters();
    showToast(`${name} foi removido(a).`);
  });

  /* ------------------------------------------------------- sub-listas */
  const removeButton = (attr, id, label) =>
    `<button type="button" class="pp-pro-icon-btn" ${attr}="${id}" aria-label="${escape(label)}" title="${escape(label)}"><pp-icon type="tools" name="delete" tone="solid" color="currentColor" class="size-4"></pp-icon></button>`;

  function renderSubLists() {
    renderGroups();
    renderAccounts();
    renderDocuments();
    renderContracts();
    renderLeaves();
    renderSkills();
    renderAttachments();
  }

  /* Grupos: lista com filtro e "só os marcados". */
  const groupsList = $("[data-pro-groups]");
  /* Local e setores como na aba Anunciar do plantão: marcar (ou desmarcar) um
     local vale para todos os setores dele; o local fica marcado com todos os
     setores e pela metade com alguns. O vínculo com o local ("l:") existe
     enquanto houver ao menos um setor dele marcado. */
  const sortMemberships = (list) => [...new Set(list)].sort((a, b) => membershipOrder(a) - membershipOrder(b));
  const placeOfSector = (sector) => PLACES.find(({ sectors }) => sectors.includes(sector));
  const placeEntry = (place) => PLACES.find((item) => item.place === place);
  const sectorIdsOf = (place) => (placeEntry(place)?.sectors || []).map((sector) => `s:${sector}`);
  function placeState(place) {
    const sectors = sectorIdsOf(place);
    if (!sectors.length) return work.memberships.includes(`l:${place}`) ? "all" : "none";
    const checked = sectors.filter((id) => work.memberships.includes(id)).length;
    return checked === sectors.length ? "all" : checked ? "some" : "none";
  }

  function renderGroups() {
    const query = normalize($("[data-pro-groups-filter]").value.trim());
    const only = $("[data-pro-groups-only]").checked;
    const matches = (id) => !query || normalize(membershipLabel(id)).includes(query);
    /* Na busca, um setor encontrado traz o local junto, e um local
       encontrado traz os setores dele. */
    const rows = ALL_MEMBERSHIPS.filter((id) => {
      if (only && !work.memberships.includes(id)) return false;
      if (matches(id)) return true;
      if (id.startsWith("l:")) return sectorIdsOf(id.slice(2)).some((sector) => matches(sector) && (!only || work.memberships.includes(sector)));
      if (id.startsWith("s:")) return matches(`l:${placeOfSector(id.slice(2))?.place}`);
      return false;
    });
    /* Mesmo markup da lista da aba Anunciar do plantão (pp-shift-announce-list). */
    const TAG = { grupo: "", local: " pp-shift-tag--local", setor: " pp-shift-tag--setor" };
    groupsList.innerHTML = rows
      .map((id) => {
        const kind = membershipKind(id);
        return `<li><label><span class="pp-check"><input type="checkbox" class="sr-only" data-pro-membership="${escape(id)}" ${work.memberships.includes(id) ? "checked" : ""} /><pp-icon type="ui" name="check" stroke-width="3"></pp-icon></span>
            <span class="min-w-0 truncate">${escape(membershipLabel(id))}</span><span class="pp-shift-tag${TAG[kind]}">${KIND_LABEL[kind]}</span></label></li>`;
      })
      .join("");
    groupsList.hidden = !rows.length;
    $("[data-pro-groups-empty]").hidden = rows.length > 0;
    groupsList.querySelectorAll('[data-pro-membership^="l:"]').forEach((input) => {
      const state = placeState(input.dataset.proMembership.slice(2));
      input.checked = state === "all";
      input.indeterminate = state === "some";
      input.setAttribute("aria-checked", state === "some" ? "mixed" : String(state === "all"));
    });
    /* Como no "Anunciado (x)": locais pela metade não contam. */
    const count = work.memberships.filter((id) => !id.startsWith("l:") || placeState(id.slice(2)) === "all").length;
    $("[data-pro-groups-count]").textContent = `${number(count)} ${count === 1 ? "marcado" : "marcados"}`;
  }
  $("[data-pro-groups-filter]").addEventListener("input", renderGroups);
  $("[data-pro-groups-only]").addEventListener("change", renderGroups);
  groupsList.addEventListener("change", (event) => {
    const input = event.target.closest?.("[data-pro-membership]");
    if (!input) return;
    const id = input.dataset.proMembership;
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
    groupsList.querySelector(`[data-pro-membership="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  });

  /* Contas */
  const accountType = $("[data-pro-account-type]");
  function syncAccountForm() {
    const pix = accountType.value === "PIX";
    $("[data-pro-account-doc-label]").textContent = pix ? "Chave PIX" : "CPF ou CNPJ do titular";
    $("[data-pro-account-bank-field]").hidden = pix;
  }
  accountType.addEventListener("change", syncAccountForm);
  function renderAccounts() {
    const body = $("[data-pro-accounts]");
    body.innerHTML = work.accounts
      .map(
        (account) => `<tr>
          <td><label class="pp-check pp-check--radio" title="Conta principal"><input type="radio" class="sr-only" name="pro-main-account" data-pro-account-main="${account.id}" ${account.main ? "checked" : ""} aria-label="Conta principal: ${escape(account.type)} ${escape(account.doc)}" /></label></td>
          <td>${escape(account.type)}</td>
          <td>${escape(account.doc)}</td>
          <td>${escape(account.holder)}</td>
          <td>${escape(account.bank || "—")}</td>
          <td class="text-right">${removeButton("data-pro-account-remove", account.id, "Remover conta")}</td>
        </tr>`
      )
      .join("");
    $("[data-pro-accounts-empty]").hidden = work.accounts.length > 0;
    syncAccountForm();
  }
  $("[data-pro-accounts]").addEventListener("change", (event) => {
    const input = event.target.closest?.("[data-pro-account-main]");
    if (!input) return;
    work.accounts.forEach((account) => (account.main = account.id === input.dataset.proAccountMain));
  });
  $("[data-pro-accounts]").addEventListener("click", (event) => {
    const button = event.target.closest?.("[data-pro-account-remove]");
    if (!button) return;
    const removed = work.accounts.find((account) => account.id === button.dataset.proAccountRemove);
    work.accounts = work.accounts.filter((account) => account !== removed);
    if (removed?.main && work.accounts[0]) work.accounts[0].main = true;
    renderAccounts();
  });
  $("[data-pro-account-add]").addEventListener("click", () => {
    const doc = $("[data-pro-account-doc]").value.trim();
    const holder = $("[data-pro-account-holder]").value.trim() || form.elements.name.value.trim();
    const bank = $("[data-pro-account-bank]").value.trim();
    const pix = accountType.value === "PIX";
    if (!doc || (!pix && !bank)) {
      showToast(pix ? "Informe a chave PIX." : "Informe o documento do titular e o banco, a agência e a conta.", { tone: "error" });
      return;
    }
    work.accounts.push({ id: localId("a"), main: work.accounts.length === 0, type: accountType.value, doc, holder, bank: pix ? "" : bank });
    ["[data-pro-account-doc]", "[data-pro-account-holder]", "[data-pro-account-bank]"].forEach((selector) => ($(selector).value = ""));
    renderAccounts();
  });

  /* Documentos */
  function renderDocuments() {
    $("[data-pro-documents]").innerHTML = work.documents
      .map((doc) => {
        const [label, tone] = DOC_STATUS[doc.status];
        const actions =
          doc.status === "aguardando"
            ? `<button type="button" class="pp-btn pp-btn--md pp-btn--outline" data-pro-doc="${doc.id}" data-pro-doc-status="aprovado">Aprovar</button>
               <button type="button" class="pp-btn pp-btn--md pp-btn--outline pp-btn--red" data-pro-doc="${doc.id}" data-pro-doc-status="recusado">Recusar</button>`
            : "";
        return `<tr><td class="text-muted">${escape(doc.category)}</td><td>${escape(doc.title)}</td><td><span class="pp-search-tag pp-search-tag--${tone}">${label}</span></td><td class="text-right"><span class="pp-pro-actions">${actions}</span></td></tr>`;
      })
      .join("");
  }
  $("[data-pro-documents]").addEventListener("click", (event) => {
    const button = event.target.closest?.("[data-pro-doc]");
    if (!button) return;
    const doc = work.documents.find((item) => item.id === button.dataset.proDoc);
    if (doc) doc.status = button.dataset.proDocStatus;
    renderDocuments();
  });

  /* Contratação */
  const period = (from, to) => (to ? `${brDate(from)} a ${brDate(to)}` : `Desde ${brDate(from)}`);
  function renderContracts() {
    $("[data-pro-contracts]").innerHTML = work.contracts
      .map((item) => `<tr><td>${escape(item.type)}</td><td>${period(item.from, item.to)}</td><td class="text-right">${removeButton("data-pro-contract-remove", item.id, "Remover período")}</td></tr>`)
      .join("");
    $("[data-pro-contracts-empty]").hidden = work.contracts.length > 0;
  }
  $("[data-pro-contracts]").addEventListener("click", (event) => {
    const button = event.target.closest?.("[data-pro-contract-remove]");
    if (!button) return;
    work.contracts = work.contracts.filter((item) => item.id !== button.dataset.proContractRemove);
    renderContracts();
  });
  $("[data-pro-contract-add]").addEventListener("click", () => {
    const from = $("[data-pro-contract-from]").value;
    const to = $("[data-pro-contract-to]").value;
    if (!from || (to && to < from)) {
      showToast(!from ? "Informe o início do período." : "O fim não pode ser antes do início.", { tone: "error" });
      return;
    }
    work.contracts.push({ id: localId("c"), type: $("[data-pro-contract-type]").value, from, to });
    $("[data-pro-contract-from]").value = "";
    $("[data-pro-contract-to]").value = "";
    renderContracts();
  });

  /* Afastamentos */
  function renderLeaves() {
    $("[data-pro-leaves]").innerHTML = work.leaves
      .map((item) => {
        const days = Math.round((new Date(`${item.to}T00:00`) - new Date(`${item.from}T00:00`)) / 86400000) + 1;
        return `<tr><td>${period(item.from, item.to)} <span class="text-muted">(${days} ${days === 1 ? "dia" : "dias"})</span></td><td>${escape(item.type)}</td><td>${escape(item.place || "Todos os locais")}</td><td class="text-right">${removeButton("data-pro-leave-remove", item.id, "Remover afastamento")}</td></tr>`;
      })
      .join("");
    $("[data-pro-leaves-empty]").hidden = work.leaves.length > 0;
  }
  $("[data-pro-leaves]").addEventListener("click", (event) => {
    const button = event.target.closest?.("[data-pro-leave-remove]");
    if (!button) return;
    work.leaves = work.leaves.filter((item) => item.id !== button.dataset.proLeaveRemove);
    renderLeaves();
  });
  $("[data-pro-leave-add]").addEventListener("click", () => {
    const from = $("[data-pro-leave-from]").value;
    const to = $("[data-pro-leave-to]").value;
    if (!from || !to || to < from) {
      showToast(!from || !to ? "Informe o início e o fim do afastamento." : "O fim não pode ser antes do início.", { tone: "error" });
      return;
    }
    work.leaves.push({ id: localId("f"), from, to, type: $("[data-pro-leave-type]").value, place: leavePlace.value });
    $("[data-pro-leave-from]").value = "";
    $("[data-pro-leave-to]").value = "";
    renderLeaves();
  });

  /* Habilidades */
  function renderSkills() {
    $("[data-pro-skills]").innerHTML = SKILLS.map(
      (skill) => `<label class="pp-pro-skill"><input type="checkbox" data-pro-skill="${escape(skill)}" ${work.skills.includes(skill) ? "checked" : ""} /><span>${escape(skill)}</span></label>`
    ).join("");
  }
  $("[data-pro-skills]").addEventListener("change", (event) => {
    const input = event.target.closest?.("[data-pro-skill]");
    if (!input) return;
    work.skills = SKILLS.filter((skill) => (skill === input.dataset.proSkill ? input.checked : work.skills.includes(skill)));
  });

  /* Anexos (só o nome do arquivo) */
  function renderAttachments() {
    $("[data-pro-attachments]").innerHTML = work.attachments
      .map((item) => `<tr><td>${escape(item.name)}</td><td>${brDate(item.date)}</td><td class="text-right">${removeButton("data-pro-attachment-remove", item.id, "Remover anexo")}</td></tr>`)
      .join("");
    $("[data-pro-attachments-empty]").hidden = work.attachments.length > 0;
  }
  const attachInput = $("[data-pro-attach-file]");
  $("[data-pro-attach]").addEventListener("click", () => attachInput.click());
  attachInput.addEventListener("change", () => {
    const today = new Date().toISOString().slice(0, 10);
    [...attachInput.files].forEach((file) => work.attachments.push({ id: localId("x"), name: file.name, date: today }));
    attachInput.value = "";
    renderAttachments();
  });
  $("[data-pro-attachments]").addEventListener("click", (event) => {
    const button = event.target.closest?.("[data-pro-attachment-remove]");
    if (!button) return;
    work.attachments = work.attachments.filter((item) => item.id !== button.dataset.proAttachmentRemove);
    renderAttachments();
  });

  /* ------------------------------------------------- endereço do modal */
  $("[data-pro-add]").addEventListener("click", () => openPerson(null));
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
