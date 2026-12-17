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
  /* Ícone (família "documents") e explicação de cada situação: usados na
     tabela da aba Documentos e na legenda do ícone de informação. */
  const DOC_STATUS_INFO = {
    aprovado: ["fileApproved", "Conferido e aceito. Nada a fazer."],
    aguardando: ["fileSended", "Enviado pelo profissional. Aprove ou recuse."],
    vencido: ["fileExpired", "Passou da validade. Peça um novo envio."],
    pendente: ["fileNotSended", "O profissional ainda não enviou."],
    recusado: ["fileRecused", "Recusado na análise. O profissional precisa enviar de novo."],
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
  /* Bancos mais usados (código com 3 dígitos + nome, como na tela atual). */
  const BANKS = [
    "001 - BCO DO BRASIL S.A.", "033 - BCO SANTANDER (BRASIL) S.A.", "077 - BANCO INTER", "104 - CAIXA ECONOMICA FEDERAL",
    "197 - STONE IP S.A.", "212 - BANCO ORIGINAL", "237 - BCO BRADESCO S.A.", "260 - NU PAGAMENTOS - IP",
    "290 - PAGSEGURO INTERNET IP S.A.", "323 - MERCADO PAGO IP LTDA.", "336 - BCO C6 S.A.", "341 - ITAÚ UNIBANCO S.A.",
    "380 - PICPAY", "422 - BCO SAFRA S.A.", "512 - FINVEST DTVM", "748 - BCO COOPERATIVO SICREDI S.A.", "756 - BANCO SICOOB S.A.",
  ];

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
              { id: "a1", main: true, type: "PIX", keyType: "cpf", doc: cpf, holder: name, holderDoc: "", note: "", bank: "", branch: "", number: "", operation: "" },
              ...(roll(27, 2)
                ? [{ id: "a2", main: false, type: "TED", keyType: "cpf", doc: cpf, holder: name, holderDoc: "", note: "", bank: BANKS[roll(29, BANKS.length)], branch: `${1000 + roll(3, 8999)}`, number: `${10000 + roll(5, 89999)}-${roll(7, 9)}`, operation: roll(9, 4) ? "corrente" : "poupanca" }]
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
  const documentsFilter = $("[data-pro-filter-documents]");
  const tableBody = $("[data-pro-body]");
  const emptyMessage = $("[data-pro-empty]");
  const summary = $("[data-pro-summary]");
  const pagination = $("[data-pro-pagination]");
  const selectPage = $("[data-pro-select-page]");
  const groupButtons = document.querySelectorAll("[data-pro-group-action]");
  const scrollArea = $("[data-pro-scroll]");

  /* Opções de vínculo: cabeçalhos desabilitados (como na Sincronização). */
  /* Mesma lista da aba Grupos do cadastro: grupos, depois cada local seguido
     dos setores dele (recuados), com as etiquetas Grupo / Local / Setor. */
  function fillMembershipSelect(select, firstLabel) {
    select.replaceChildren();
    if (firstLabel) select.append(new Option(firstLabel, ""));
    select.append(
      ...ALL_MEMBERSHIPS.map((id) => {
        const kind = membershipKind(id);
        const option = new Option(membershipLabel(id), id);
        option.dataset.tag = KIND_LABEL[kind];
        if (kind !== "grupo") option.dataset.tagTone = kind;
        if (kind === "setor") option.dataset.indent = "";
        return option;
      })
    );
  }
  fillMembershipSelect(groupFilter, "Todos os locais, setores e grupos");
  PROFESSIONS.forEach((profession) => professionFilter.append(new Option(profession, profession)));
  syncSelects(filtersForm);

  let results = [];
  let page = 1;
  const selection = new Set();

  /* Filtro Documentos: as mesmas situações dos ícones da coluna. "Com alguma
     pendência" junta as quatro; "Em dia" é quem não tem nenhuma. */
  const DOC_ALERT_STATUSES = ["aguardando", "vencido", "pendente", "recusado"];
  function matchesDocuments(person, filter) {
    if (!filter) return true;
    const statuses = new Set((person.documents || []).map((doc) => doc.status));
    const pending = DOC_ALERT_STATUSES.some((status) => statuses.has(status));
    if (filter === "pendencias") return pending;
    if (filter === "em-dia") return !pending;
    return statuses.has(filter);
  }

  /* Os filtros valem ao clicar em Filtrar (ou Enter na busca), como na
     Busca de plantões. Salvar um cadastro ou mudar grupos refaz a lista com
     os filtros já aplicados, não com o que está no formulário sem filtrar. */
  const readFilters = () => ({
    query: normalize(filtersForm.elements.busca.value.trim()),
    membership: groupFilter.value,
    profession: professionFilter.value,
    documents: documentsFilter.value,
  });
  let appliedFilters = readFilters();

  function applyFilters() {
    const { query, membership, profession, documents } = appliedFilters;
    results = people.filter(
      (person) =>
        (!query || normalize(`${person.name} ${person.email} ${registerText(person)}`).includes(query)) &&
        (!membership || person.memberships.includes(membership)) &&
        (!profession || person.profession === profession) &&
        matchesDocuments(person, documents)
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

  filtersForm.addEventListener("submit", (event) => {
    event.preventDefault();
    appliedFilters = readFilters();
    applyFilters();
  });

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
    if (docLegend?.matches(":popover-open")) docLegend.hidePopover();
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
    if (accountFormBusy()) {
      selectTab("bancarios");
      showToast("Adicione ou cancele a conta bancária em edição antes de salvar o cadastro.", { tone: "warning" });
      accountForm.querySelector("[data-pro-account-save]")?.focus();
      return;
    }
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
    closeAccountForm({ focus: false });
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

  /* ------------------------------------------------- Dados bancários */
  /* Como a tela atual: cada conta é PIX ou TED.
     PIX: tipo de chave (CPF, CNPJ, Telefone, E-mail, Chave aleatória) e a
     chave; nome/razão social; para chaves que não são CPF/CNPJ, o CPF ou
     CNPJ do titular. TED: pessoa física (CPF) ou jurídica (CNPJ), nome ou
     razão social, banco, agência, conta com dígito e operação.
     O formulário segue as etapas 1 a 4 da tela atual, com as mesmas
     validações e mensagens; a conta entra no cadastro e vale ao salvar. */
  const KEY_TYPES = {
    cpf: { label: "CPF", field: "Nº CPF *", mask: "999.999.999-99" },
    cnpj: { label: "CNPJ", field: "Nº CNPJ *", mask: "99.999.999/9999-99" },
    telefone: { label: "Telefone", field: "Nº telefone *", mask: "phone" },
    email: { label: "E-mail", field: "E-mail *", max: 77 },
    aleatoria: { label: "Chave aleatória", field: "Chave aleatória *", max: 77 },
  };
  const OPERATIONS = { corrente: "Conta corrente", poupanca: "Conta poupança" };
  const digitsOf = (value) => String(value || "").replace(/\D/g, "");
  function applyMask(value, mask) {
    const digits = digitsOf(value);
    if (mask === "phone") {
      const local = digits.slice(0, 11);
      if (local.length <= 2) return local ? `(${local}` : "";
      const head = local.length > 10 ? 5 : 4;
      const rest = local.slice(2);
      return `(${local.slice(0, 2)}) ${rest.slice(0, head)}${rest.length > head ? `-${rest.slice(head)}` : ""}`;
    }
    let out = "";
    let index = 0;
    for (const char of mask) {
      if (index >= digits.length) break;
      out += char === "9" ? digits[index++] : char;
    }
    return out;
  }
  /* CPF/CNPJ com dígito verificador. Titular PIX: até 14 caracteres é CPF. */
  function validCpf(value) {
    const d = digitsOf(value);
    if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
    const check = (length) => {
      const sum = [...d.slice(0, length)].reduce((total, digit, index) => total + Number(digit) * (length + 1 - index), 0);
      return ((sum * 10) % 11) % 10;
    };
    return check(9) === Number(d[9]) && check(10) === Number(d[10]);
  }
  function validCnpj(value) {
    const d = digitsOf(value);
    if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false;
    const check = (length) => {
      const weights = length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
      const sum = weights.reduce((total, weight, index) => total + Number(d[index]) * weight, 0);
      const rest = sum % 11;
      return rest < 2 ? 0 : 11 - rest;
    };
    return check(12) === Number(d[12]) && check(13) === Number(d[13]);
  }

  /* Cadastros salvos antes desta versão: tipo "Conta corrente"/"Poupança" e
     documento "CPF …" num campo só. Converte para o formato novo. */
  function normalizeAccount(account) {
    if (account.keyType) return account;
    const legacyDoc = String(account.doc || "");
    const prefixed = legacyDoc.match(/^(CPF|CNPJ)\s+(.*)$/i);
    const keyType = prefixed ? prefixed[1].toLowerCase() : legacyDoc.includes("@") ? "email" : "aleatoria";
    const base = { id: account.id, main: Boolean(account.main), keyType, doc: prefixed ? prefixed[2] : legacyDoc, holder: account.holder || "", holderDoc: "", note: "" };
    if (account.type === "PIX") return { ...base, type: "PIX", bank: "", branch: "", number: "", operation: "" };
    const [bank = "", branch = "", number = ""] = String(account.bank || "").split("·").map((part) => part.replace(/^\s*(Ag\.|Cc\.)\s*/, "").trim());
    return { ...base, type: "TED", keyType: keyType === "cnpj" ? "cnpj" : "cpf", bank, branch, number, operation: account.type === "Poupança" ? "poupanca" : "corrente" };
  }

  const accountTransaction = (account) => (account.type === "PIX" ? "PIX" : OPERATIONS[account.operation] || "TED");
  const accountKey = (account) => `${KEY_TYPES[account.keyType]?.label || ""} ${account.doc}`.trim();
  const accountLabel = (account) => `${accountTransaction(account)} · ${accountKey(account)}`;
  const STAR_SVG = '<svg viewBox="0 0 20 20" class="pp-pro-star" aria-hidden="true"><path d="M10 1.9l2.45 4.97 5.48.8-3.97 3.87.94 5.46L10 14.42l-4.9 2.58.94-5.46-3.97-3.87 5.48-.8z" /></svg>';
  const editButton = (id) =>
    `<button type="button" class="pp-pro-icon-btn pp-pro-icon-btn--edit" data-pro-account-edit="${id}" aria-label="Editar conta" title="Editar conta"><pp-icon type="tools" name="edit" tone="solid" color="currentColor" class="size-4"></pp-icon></button>`;

  /* Conta principal ("favorita"): estrela em cada conta; a cheia é a
     principal. A primeira conta já nasce principal; ao remover a principal,
     a primeira que sobrar assume. A estrela é um desenho novo: o Lumen
     ainda não tem ícone de estrela. */
  function renderAccounts() {
    work.accounts = work.accounts.map(normalizeAccount);
    const body = $("[data-pro-accounts]");
    body.innerHTML = work.accounts
      .map((account) => {
        const ted = account.type === "TED";
        const holderDoc = account.holderDoc || (account.keyType === "cpf" || account.keyType === "cnpj" ? account.doc : "");
        return `<tr class="${account.main ? "pp-pro-account--main" : ""}${editingAccountId === account.id ? " pp-pro-account--editing" : ""}">
          <td><span class="pp-pro-account-type">${escape(accountTransaction(account))}${account.main ? '<span class="pp-pro-account-main">Principal</span>' : ""}</span></td>
          <td><span class="pp-pro-account-key">${escape(accountKey(account))}</span></td>
          <td>${escape(account.holder || "—")}${holderDoc ? `<span class="pp-pro-account-sub">${escape(holderDoc)}</span>` : ""}${account.note ? `<span class="pp-pro-account-sub" title="${escape(account.note)}">${escape(account.note)}</span>` : ""}</td>
          <td>${ted ? `${escape(account.bank)}<span class="pp-pro-account-sub">Ag. ${escape(account.branch)} · Cc. ${escape(account.number)}</span>` : "—"}</td>
          <td class="text-right"><span class="pp-pro-actions pp-pro-actions--icons">
            ${editButton(account.id)}
            ${removeButton("data-pro-account-remove", account.id, "Remover conta")}
            <button type="button" class="pp-pro-icon-btn pp-pro-favorite" data-pro-account-favorite-set="${account.id}" aria-pressed="${account.main}"
              aria-label="${escape(account.main ? `Conta principal: ${accountLabel(account)}` : `Definir como conta principal: ${accountLabel(account)}`)}"
              title="${account.main ? "Conta principal" : "Definir como conta principal"}">${STAR_SVG}</button>
          </span></td>
        </tr>`;
      })
      .join("");
    $("[data-pro-accounts-empty]").hidden = work.accounts.length > 0;
  }
  function setMainAccount(id) {
    const target = work.accounts.find((account) => account.id === id);
    if (!target || target.main) return;
    work.accounts.forEach((account) => (account.main = account === target));
    renderAccounts();
    $(`[data-pro-account-favorite-set="${CSS.escape(id)}"]`)?.focus();
    showToast(`Conta principal: ${accountLabel(target)}. Salve para manter.`, { tone: "info" });
  }

  /* Formulário em etapas */
  const accountForm = $("[data-pro-account-form]");
  const accountNew = $("[data-pro-account-new]");
  const af = {
    payment: $("[data-pro-account-payment]"),
    main: $("[data-pro-account-main]"),
    keyType: $("[data-pro-account-key-type]"),
    doc: $("[data-pro-account-doc]"),
    holder: $("[data-pro-account-holder]"),
    note: $("[data-pro-account-note]"),
    bank: $("[data-pro-account-bank]"),
    branch: $("[data-pro-account-branch]"),
    number: $("[data-pro-account-number]"),
    operation: $("[data-pro-account-operation]"),
    holderDoc: $("[data-pro-account-holder-doc]"),
  };
  af.bank.append(new Option("Selecione um banco", ""), ...BANKS.map((bank) => new Option(bank, bank)));
  let editingAccountId = null;
  let accountTried = false;

  function fillKeyTypes() {
    const ted = af.payment.value === "TED";
    const current = af.keyType.value;
    const types = ted ? ["cpf", "cnpj"] : Object.keys(KEY_TYPES);
    af.keyType.replaceChildren(new Option("Selecione", ""), ...types.map((key) => new Option(KEY_TYPES[key].label, key)));
    af.keyType.value = types.includes(current) ? current : "";
  }

  /* Mostra só as etapas e campos que valem para o tipo escolhido, com os
     rótulos da tela atual. */
  function syncAccountSteps() {
    const payment = af.payment.value;
    const ted = payment === "TED";
    const key = af.keyType.value;
    const personKey = key === "cpf" || key === "cnpj";
    accountForm.querySelector('[data-pro-account-step="2"]').hidden = !payment;
    accountForm.querySelector('[data-pro-account-step="3"]').hidden = !payment;
    $("[data-pro-account-step2-title]").textContent = ted ? "2. Nº documento" : "2. Código PIX";
    $("[data-pro-account-key-type-label]").textContent = ted ? "Pessoa física ou jurídica? *" : "Tipo de chave PIX *";
    $("[data-pro-account-doc-field]").hidden = !key;
    if (key) {
      $("[data-pro-account-doc-label]").textContent = KEY_TYPES[key].field;
      af.doc.maxLength = KEY_TYPES[key].mask === "phone" ? 15 : KEY_TYPES[key].mask?.length || KEY_TYPES[key].max;
      af.doc.inputMode = KEY_TYPES[key].mask ? "numeric" : key === "email" ? "email" : "text";
      af.doc.type = key === "email" ? "email" : "text";
    }
    const step4 = ted || (payment === "PIX" && key && !personKey);
    accountForm.querySelector('[data-pro-account-step="4"]').hidden = !step4;
    $("[data-pro-account-step4-title]").textContent = ted ? "4. Dados bancários" : "4. Nº documento";
    $("[data-pro-account-bank-fields]").hidden = !ted;
    $("[data-pro-account-holder-doc-fields]").hidden = ted;
    const holderDocLength = af.holderDoc.value.length;
    $("[data-pro-account-holder-doc-label]").textContent = holderDocLength > 14 ? "Nº CNPJ *" : "Nº CPF *";
    /* Nome ou razão social: rótulo e obrigatoriedade como na tela atual. */
    const companyHolder = key === "cnpj" || (payment === "PIX" && !personKey && holderDocLength >= 15);
    const holderRequired = ted || companyHolder;
    $("[data-pro-account-holder-label]").textContent = `${companyHolder ? "Razão social" : "Nome completo"}${holderRequired ? " *" : ""}`;
    syncSelects(accountForm);
    if (accountTried) renderAccountErrors(accountErrors());
  }

  function accountErrors() {
    const errors = [];
    const payment = af.payment.value;
    const key = af.keyType.value;
    const doc = af.doc.value.trim();
    const holder = af.holder.value.trim();
    const personKey = key === "cpf" || key === "cnpj";
    if (!payment) errors.push("Selecione o tipo da transação.");
    if (!key) errors.push("Selecione o tipo do documento ou chave pix.");
    else {
      if (key === "cpf" && !validCpf(doc)) errors.push("CPF inválido.");
      if (key === "cnpj" && !validCnpj(doc)) errors.push("CNPJ inválido.");
      if (key === "telefone" && !/^\(\d{2}\) \d{4,5}-\d{4}$/.test(doc)) errors.push("Telefone inválido.");
      if (key === "email" && !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(doc)) errors.push("E-mail inválido.");
      if (key === "aleatoria" && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(doc)) errors.push("Chave aleatória inválida.");
      if (payment === "PIX" && !personKey) {
        const holderDoc = af.holderDoc.value;
        if (holderDoc.length <= 14 && !validCpf(holderDoc)) errors.push("Documento CPF inválido.");
        else if (holderDoc.length > 14 && !validCnpj(holderDoc)) errors.push("Documento CNPJ inválido.");
      }
    }
    if (payment === "TED") {
      if (key === "cpf" && holder.split(/\s+/).filter(Boolean).length < 2) errors.push("Nome e sobrenome são obrigatórios.");
      if (key === "cnpj" && !holder) errors.push("Razão social é obrigatória.");
      if (!af.bank.value) errors.push("Selecione um banco.");
      const branch = af.branch.value.trim();
      if (!branch) errors.push("Agência é obrigatória.");
      else if (branch.length < 4) errors.push("Agência deve conter ao menos 4 dígitos.");
      const number = af.number.value.trim();
      if (!number) errors.push("Número da conta bancária é obrigatório.");
      else if (digitsOf(number).length < 4) errors.push("Número da conta bancária deve conter ao menos 4 dígitos.");
      else if (!/^\d{3,12}-\d$/.test(number)) errors.push("Informe o dígito verificador da conta.");
      if (!af.operation.value) errors.push("Selecione a operação (conta corrente ou poupança).");
    } else if (payment === "PIX") {
      if (key === "cnpj" && !holder) errors.push("Razão social é obrigatória.");
      else if (key && !personKey && af.holderDoc.value.length >= 15 && !holder) errors.push("Razão social é obrigatória.");
    }
    return errors;
  }
  function renderAccountErrors(errors) {
    const list = $("[data-pro-account-errors]");
    list.innerHTML = errors.map((error) => `<li>${escape(error)}</li>`).join("");
    list.hidden = errors.length === 0;
  }

  function openAccountForm(account = null) {
    editingAccountId = account?.id || null;
    accountTried = false;
    renderAccountErrors([]);
    $("[data-pro-account-form-title]").textContent = account ? "Editar conta bancária" : "Nova conta bancária";
    $("[data-pro-account-save-label]").textContent = account ? "Salvar conta" : "Adicionar conta";
    af.payment.value = account?.type || "";
    af.main.value = account ? (account.main ? "sim" : "nao") : work.accounts.length ? "nao" : "sim";
    fillKeyTypes();
    af.keyType.value = account?.keyType || "";
    af.doc.value = account?.doc || "";
    af.holder.value = account?.holder ?? form.elements.name.value.trim();
    af.note.value = account?.note || "";
    af.bank.value = account?.bank || "";
    af.branch.value = account?.branch || "";
    af.number.value = account?.number || "";
    af.operation.value = account?.operation || "";
    af.holderDoc.value = account?.holderDoc || "";
    accountForm.hidden = false;
    accountNew.hidden = true;
    syncAccountSteps();
    renderAccounts();
    accountForm.scrollIntoView({ block: "nearest", behavior: "smooth" });
    accountForm.querySelector("[data-select-trigger]")?.focus({ preventScroll: true });
  }
  function closeAccountForm({ focus = true } = {}) {
    const wasEditing = editingAccountId;
    editingAccountId = null;
    accountForm.hidden = true;
    accountNew.hidden = false;
    if (work) renderAccounts();
    if (focus) (wasEditing ? $(`[data-pro-account-edit="${CSS.escape(wasEditing)}"]`) : accountNew)?.focus();
  }
  /* Há uma conta sendo digitada (para avisar antes de salvar o cadastro). */
  const accountFormBusy = () => !accountForm.hidden && Boolean(af.payment.value || af.doc.value.trim());

  function saveAccount() {
    accountTried = true;
    const errors = accountErrors();
    renderAccountErrors(errors);
    if (errors.length) {
      $("[data-pro-account-errors]").scrollIntoView({ block: "nearest", behavior: "smooth" });
      return;
    }
    const ted = af.payment.value === "TED";
    const key = af.keyType.value;
    const personKey = key === "cpf" || key === "cnpj";
    const account = {
      id: editingAccountId || localId("a"),
      main: false,
      type: af.payment.value,
      keyType: key,
      doc: af.doc.value.trim(),
      holder: af.holder.value.trim(),
      holderDoc: !ted && !personKey ? af.holderDoc.value.trim() : "",
      note: af.note.value.trim(),
      bank: ted ? af.bank.value : "",
      branch: ted ? af.branch.value.trim() : "",
      number: ted ? af.number.value.trim() : "",
      operation: ted ? af.operation.value : "",
    };
    const index = work.accounts.findIndex((item) => item.id === account.id);
    const wasMain = index >= 0 && work.accounts[index].main;
    if (index >= 0) work.accounts[index] = account;
    else work.accounts.push(account);
    const makeMain = af.main.value === "sim" || work.accounts.length === 1 || (wasMain && af.main.value !== "nao");
    if (makeMain) work.accounts.forEach((item) => (item.main = item === account));
    else if (wasMain) {
      /* Tirou a principal desta conta: a primeira outra assume. */
      account.main = false;
      const next = work.accounts.find((item) => item !== account);
      (next || account).main = true;
    }
    const editing = Boolean(editingAccountId);
    closeAccountForm({ focus: false });
    $(`[data-pro-account-edit="${CSS.escape(account.id)}"]`)?.focus();
    showToast(`${editing ? "Conta alterada" : "Conta adicionada"}: ${accountLabel(account)}. Salve o cadastro para manter.`, { tone: "info" });
  }

  accountNew.addEventListener("click", () => openAccountForm());
  $("[data-pro-account-cancel]").addEventListener("click", () => closeAccountForm());
  $("[data-pro-account-save]").addEventListener("click", saveAccount);
  af.payment.addEventListener("change", () => {
    fillKeyTypes();
    syncAccountSteps();
  });
  [af.keyType, af.bank, af.operation, af.main].forEach((select) => select.addEventListener("change", syncAccountSteps));
  af.keyType.addEventListener("change", () => {
    af.doc.value = "";
    af.holderDoc.value = "";
  });
  /* Máscaras: CPF, CNPJ, telefone, CPF/CNPJ do titular, agência e conta. */
  af.doc.addEventListener("input", () => {
    const mask = KEY_TYPES[af.keyType.value]?.mask;
    if (mask) af.doc.value = applyMask(af.doc.value, mask);
    if (accountTried) renderAccountErrors(accountErrors());
  });
  af.holderDoc.addEventListener("input", () => {
    const digits = digitsOf(af.holderDoc.value);
    af.holderDoc.value = applyMask(digits, digits.length > 11 ? "99.999.999/9999-99" : "999.999.999-99");
    syncAccountSteps();
  });
  af.branch.addEventListener("input", () => (af.branch.value = digitsOf(af.branch.value).slice(0, 6)));
  af.number.addEventListener("input", () => {
    const clean = af.number.value.replace(/[^\d-]/g, "");
    const [head, ...rest] = clean.split("-");
    af.number.value = rest.length ? `${head.slice(0, 12)}-${rest.join("").slice(0, 1)}` : head.slice(0, 12);
  });
  [af.holder, af.note, af.branch, af.number].forEach((input) => input.addEventListener("input", () => accountTried && renderAccountErrors(accountErrors())));
  /* Enter dentro da conta salva a conta, não o cadastro inteiro. */
  accountForm.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || !(event.target instanceof HTMLInputElement)) return;
    event.preventDefault();
    saveAccount();
  });

  $("[data-pro-accounts]").addEventListener("click", (event) => {
    const star = event.target.closest?.("[data-pro-account-favorite-set]");
    if (star) {
      setMainAccount(star.dataset.proAccountFavoriteSet);
      return;
    }
    const edit = event.target.closest?.("[data-pro-account-edit]");
    if (edit) {
      openAccountForm(work.accounts.find((account) => account.id === edit.dataset.proAccountEdit));
      return;
    }
    const button = event.target.closest?.("[data-pro-account-remove]");
    if (!button) return;
    const removed = work.accounts.find((account) => account.id === button.dataset.proAccountRemove);
    if (removed?.id === editingAccountId) closeAccountForm({ focus: false });
    work.accounts = work.accounts.filter((account) => account !== removed);
    if (removed?.main && work.accounts[0]) {
      work.accounts[0].main = true;
      showToast(`A conta principal foi removida. Agora a principal é ${accountLabel(work.accounts[0])}.`, { tone: "warning" });
    }
    renderAccounts();
  });

  /* ------------------------------------------------------- Documentos */
  /* Como a tela atual: a coluna Ações tem Enviar (não enviado) ou Reenviar,
     Ver e Baixar. Aprovar e Recusar ficam no modal do documento (Ver ou o
     nome do documento). Enviar/Reenviar abre o mesmo modal no modo de envio.
     Tudo muda o cadastro em edição e vale ao salvar o profissional. */
  const DOC_VALIDITY = new Set(["Certificado ACLS", "Documento de identidade"]);
  const DOC_STATUS_LINE = {
    aguardando: "Aguardando aprovação",
    aprovado: "Documento aprovado",
    recusado: "Documento recusado",
    vencido: "Documento vencido",
    pendente: "Não enviado",
  };
  const REJECTION_REASONS = ["Arquivo ilegível. Envie uma foto mais nítida.", "Documento de outra pessoa.", "Falta o verso do documento."];
  const ME = "você";
  const pad = (number) => String(number).padStart(2, "0");
  const isoNow = () => {
    const now = new Date();
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
  };
  const brDateTime = (iso) => (iso ? `${brDate(iso.slice(0, 10))}, às ${iso.slice(11, 16)} (GMT -4)` : "");
  const fileNameFor = (title) => `${slug(title)}${title === "Foto 3x4" ? ".jpg" : ".pdf"}`;

  /* Documentos de cadastros antigos (só situação): completa arquivo, envio,
     validade, aprovação e histórico, sempre do mesmo jeito para a mesma
     pessoa. */
  function normalizeDocument(doc, personName) {
    if (doc.v === 2) return doc;
    const seed = hash(`${personName}|${doc.id}|doc`);
    const sent = doc.status !== "pendente";
    const year = new Date().getFullYear();
    let sentAt = sent ? `${year - (seed % 2)}-${pad(1 + (seed % 12))}-${pad(1 + ((seed >>> 4) % 28))}T${pad(8 + ((seed >>> 8) % 10))}:${pad(((seed >>> 12) % 4) * 15)}` : "";
    /* Nunca no futuro. */
    if (sentAt && sentAt.slice(0, 10) >= isoNow().slice(0, 10)) sentAt = `${year - 1}${sentAt.slice(4)}`;
    const hasValidity = DOC_VALIDITY.has(doc.title);
    const validity = !sent || !hasValidity ? "" : doc.status === "vencido" ? `${year - 1}-${pad(1 + ((seed >>> 6) % 12))}-15` : `${year + 1 + ((seed >>> 3) % 2)}-${pad(1 + ((seed >>> 6) % 12))}-15`;
    const moderated = ["aprovado", "vencido", "recusado"].includes(doc.status);
    return {
      ...doc,
      v: 2,
      fileName: sent ? fileNameFor(doc.title) : "",
      sentAt,
      sentBy: sent ? personName : "",
      validity,
      hasValidity,
      note: sent && seed % 5 === 0 ? "Enviado pelo aplicativo." : "",
      moderatedBy: moderated ? "Pega Plantão" : "",
      moderatedAt: moderated ? sentAt.replace(/T(\d\d)/, (_, hour) => `T${pad(Math.min(23, Number(hour) + 2))}`) : "",
      rejectionReason: doc.status === "recusado" ? REJECTION_REASONS[seed % REJECTION_REASONS.length] : "",
      history:
        moderated && doc.status !== "recusado" && seed % 3 === 0
          ? [{ date: `${year - 2}-${pad(1 + (seed % 12))}-10T09:00`, fileName: fileNameFor(doc.title).replace(/(\.\w+)$/, "-antigo$1"), validity: hasValidity ? `${year - 1}-${pad(1 + (seed % 12))}-10` : "", note: "" }]
          : [],
    };
  }

  /* Ações da linha: botões só de ícone, com o nome no balão (hover/foco) e
     no aria-label. O último usa o balão alinhado à direita para não sair da
     tabela. */
  const docButton = (attr, id, label, icon, doc, { end = false } = {}) => `<span class="pp-tooltip${end ? " pp-tooltip--end" : ""}">
      <button type="button" class="pp-pro-info-btn" ${attr}="${id}" aria-label="${escape(`${label} ${doc.title}`)}">
        <pp-icon type="tools" name="${icon}" tone="solid" color="currentColor" class="size-4.5" aria-hidden="true"></pp-icon>
      </button>
      <span class="pp-tooltip__bubble" aria-hidden="true">${label}</span>
    </span>`;
  function renderDocuments() {
    const personName = form.elements.name.value.trim() || work.name || "Profissional";
    work.documents = work.documents.map((doc) => normalizeDocument(doc, personName));
    $("[data-pro-documents]").innerHTML = work.documents
      .map((doc) => {
        const [label, tone] = DOC_STATUS[doc.status];
        const sent = Boolean(doc.fileName);
        const actions = sent
          ? `${docButton("data-pro-doc-send", doc.id, "Reenviar", "upload", doc)}${docButton("data-pro-doc-download-row", doc.id, "Baixar", "download", doc)}${docButton("data-pro-doc-open", doc.id, "Ver", "eyeOpen", doc, { end: true })}`
          : docButton("data-pro-doc-send", doc.id, "Enviar", "upload", doc, { end: true });
        return `<tr><td class="text-muted">${escape(doc.category)}</td>
          <td><button type="button" class="pp-pro-doc-link" data-pro-doc-open="${doc.id}">${escape(doc.title)}</button></td>
          <td><span class="pp-pro-doc-status"><pp-icon type="documents" name="${DOC_STATUS_INFO[doc.status][0]}" aria-hidden="true"></pp-icon><span class="pp-search-tag pp-search-tag--${tone}">${label}</span></span></td>
          <td class="text-right"><span class="pp-pro-actions pp-pro-doc-actions">${actions}</span></td></tr>`;
      })
      .join("");
  }
  const downloadToast = (fileName) => showToast(`Download de “${fileName}” iniciado.`, { tone: "info" });
  $("[data-pro-documents]").addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const open = target?.closest("[data-pro-doc-open]");
    if (open) return openDocument(open.dataset.proDocOpen);
    const send = target?.closest("[data-pro-doc-send]");
    if (send) return openDocument(send.dataset.proDocSend, { mode: "send" });
    const download = target?.closest("[data-pro-doc-download-row]");
    if (download) downloadToast(work.documents.find((doc) => doc.id === download.dataset.proDocDownloadRow)?.fileName);
  });

  /* Modal do documento */
  const docModal = $("#pro-doc-modal");
  const dm = (name) => docModal.querySelector(`[data-pro-doc-${name}]`);
  let currentDoc = null;
  let docOpener = null;

  function renderDocumentModal(mode) {
    const doc = currentDoc;
    const sent = Boolean(doc.fileName);
    const [, tone] = DOC_STATUS[doc.status];
    dm("person").textContent = `Documentos de ${form.elements.name.value.trim() || "Profissional"}`;
    dm("title").textContent = doc.title;
    const status = dm("status");
    status.textContent = DOC_STATUS_LINE[doc.status];
    status.className = `pp-pro-doc-modal__status pp-pro-doc-modal__status--${tone}`;
    dm("category").textContent = doc.category;
    dm("file").textContent = doc.fileName || "—";
    dm("validity").textContent = doc.validity ? brDate(doc.validity) : "Não";
    const note = dm("note");
    note.textContent = doc.note || "Não há observação.";
    note.classList.toggle("pp-pro-doc-modal__empty", !doc.note);
    const sending = mode === "send";
    /* No envio fica só o título e o cartão de envio: os dados do arquivo
       atual (classificação, arquivo, validade, observação) somem. */
    dm("info").hidden = sending;
    dm("attach").hidden = !sent || sending;
    dm("reason").hidden = !(doc.status === "recusado" && doc.rejectionReason) || sending;
    dm("reason-text").textContent = doc.rejectionReason || "";
    dm("reject-box").hidden = true;
    dm("send").hidden = !sending;
    /* Aprovar/Recusar no cabeçalho, conforme a situação. */
    dm("approve").hidden = sending || !["aguardando", "recusado"].includes(doc.status);
    dm("reject").hidden = sending || !["aguardando", "aprovado", "vencido"].includes(doc.status);
    /* Rodapé: quem na 1ª linha, quando na 2ª (cabe em modal estreito). */
    const footerLines = (who, when) => `<span class="block">${escape(who)}</span><span class="block">em ${escape(when)}</span>`;
    dm("sent").innerHTML = doc.sentAt ? footerLines(`Enviado por ${doc.sentBy}`, brDateTime(doc.sentAt)) : "Ainda não enviado";
    dm("moderated").innerHTML = doc.moderatedAt ? footerLines(`${doc.status === "recusado" ? "Recusado" : "Aprovado"} por ${doc.moderatedBy}`, brDateTime(doc.moderatedAt)) : "";
    const history = doc.history || [];
    dm("history-list").innerHTML = history.length
      ? history
          .map(
            (item, index) => `<li class="pp-pro-doc-history__item">
              <a class="pp-pro-doc-history__file" href="#" target="_blank" rel="noopener" data-pro-doc-history-view="${index}">${escape(item.fileName)}<span class="sr-only"> (abre em nova aba)</span></a>
              <span class="pp-pro-account-sub">${brDateTime(item.date)}</span>${item.validity ? `<span class="pp-pro-account-sub">Validade ${brDate(item.validity)}</span>` : ""}
            </li>`
          )
          .join("")
      : '<li class="pp-pro-empty px-0">Nenhum arquivo aprovado anteriormente.</li>';
    if (sending) {
      dm("pick-name").textContent = "Nenhum arquivo selecionado";
      dm("file-input").value = "";
      dm("send-validity-field").hidden = !doc.hasValidity;
      dm("send-validity").value = "";
      dm("send-note").value = "";
      dm("send-error").hidden = true;
    }
  }

  /* Ilustração animada à esquerda: a animação de entrada completa toca só na
     primeira abertura do modal nesta visita à página. O SVG fica no <dialog>
     depois disso, já montado (os documentos seguem flutuando), para quem
     revisa vários documentos seguidos não ver a entrada toda vez. */
  const DOC_ART_URL = "/assets/illustrations/pp-documents-guy-animated.svg";
  let docArtRequested = false;
  function playDocumentArt() {
    if (docArtRequested) return;
    docArtRequested = true;
    fetch(DOC_ART_URL)
      .then((response) => (response.ok ? response.text() : ""))
      .then((svg) => {
        if (svg) dm("art").innerHTML = svg.replace(/\s(role|aria-label)="[^"]*"/g, "");
      })
      .catch(() => {});
  }

  function openDocument(id, { mode = "view" } = {}) {
    currentDoc = work.documents.find((doc) => doc.id === id);
    if (!currentDoc) return;
    docOpener = document.activeElement;
    dm("history").dispatchEvent(new CustomEvent("dialog-menu-close"));
    renderDocumentModal(mode);
    docModal.showModal();
    playDocumentArt();
    (mode === "send" ? dm("pick") : dm("approve").hidden ? dm("close") : dm("approve")).focus();
  }
  function closeDocument(message) {
    docModal.close();
    renderDocuments();
    if (message) showToast(message, { tone: "info" });
  }
  docModal.addEventListener("close", () => {
    currentDoc = null;
    /* O <dialog> fechado tem display:none, e o navegador reinicia as
       animações CSS ao reabrir: ppi-static desliga a entrada (fica só a
       flutuação dos documentos). */
    dm("art").querySelector("svg")?.classList.add("ppi-static");
    if (docOpener?.isConnected) docOpener.focus({ preventScroll: true });
  });
  dm("close").addEventListener("click", () => docModal.close());

  dm("approve").addEventListener("click", () => {
    const title = currentDoc.title;
    Object.assign(currentDoc, { status: currentDoc.validity && currentDoc.validity < isoNow().slice(0, 10) ? "vencido" : "aprovado", moderatedBy: ME, moderatedAt: isoNow(), rejectionReason: "" });
    closeDocument(`Documento aprovado: ${title}. Salve o cadastro para manter.`);
  });
  dm("reject").addEventListener("click", () => {
    dm("reject-box").hidden = false;
    dm("reject-reason").value = "";
    dm("reject-error").hidden = true;
    dm("reject-reason").focus();
  });
  dm("reject-cancel").addEventListener("click", () => {
    dm("reject-box").hidden = true;
    dm("reject").focus();
  });
  dm("reject-confirm").addEventListener("click", () => {
    const reason = dm("reject-reason").value.trim();
    if (!reason) {
      dm("reject-error").hidden = false;
      dm("reject-reason").focus();
      return;
    }
    const title = currentDoc.title;
    Object.assign(currentDoc, { status: "recusado", moderatedBy: ME, moderatedAt: isoNow(), rejectionReason: reason });
    closeDocument(`Documento recusado: ${title}. Salve o cadastro para manter.`);
  });

  /* Anexo e histórico: no protótipo não há arquivo de verdade. */
  dm("view").addEventListener("click", () => showToast(`Abrindo “${currentDoc.fileName}” em outra aba.`, { tone: "info" }));
  dm("download").addEventListener("click", () => downloadToast(currentDoc.fileName));
  /* O histórico abre num pp-dialog-menu (app.js), ligado ao ícone do cabeçalho;
     o X fecha o painel e devolve o foco ao ícone. */
  dm("history-close").addEventListener("click", () => dm("history").dispatchEvent(new CustomEvent("dialog-menu-close")));
  dm("history-list").addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    /* O nome do arquivo é um link para ele em outra aba; no protótipo não há
       arquivo de verdade, então só avisa. */
    const link = target?.closest("[data-pro-doc-history-view]");
    const item = link && currentDoc.history[Number(link.dataset.proDocHistoryView)];
    if (!item) return;
    event.preventDefault();
    /* Fecha o painel para o aviso do modal ficar à vista. */
    dm("history").dispatchEvent(new CustomEvent("dialog-menu-close"));
    showToast(`Abrindo “${item.fileName}” em outra aba.`, { tone: "info" });
  });

  /* Envio pela coordenação: arquivo (PDF ou imagem), validade quando o
     documento tem, observação. Enviado pela coordenação já entra aprovado;
     o arquivo aprovado anterior vai para o histórico. */
  let pickedFile = "";
  dm("pick").addEventListener("click", () => dm("file-input").click());
  dm("send-validity").addEventListener("input", () => (dm("send-error").hidden = true));
  dm("file-input").addEventListener("change", () => {
    dm("send-error").hidden = true;
    pickedFile = dm("file-input").files[0]?.name || "";
    dm("pick-name").textContent = pickedFile || "Nenhum arquivo selecionado";
    dm("pick-name").classList.toggle("pp-pro-doc-send__name--set", Boolean(pickedFile));
  });
  dm("send-cancel").addEventListener("click", () => docModal.close());
  dm("send-confirm").addEventListener("click", () => {
    const errors = [];
    if (!pickedFile) errors.push("Selecione um arquivo.");
    const validity = dm("send-validity").value;
    if (currentDoc.hasValidity && !validity) errors.push("Informe a validade.");
    else if (currentDoc.hasValidity && validity < isoNow().slice(0, 10)) errors.push("A validade não pode ser uma data passada.");
    dm("send-error").textContent = errors.join(" ");
    dm("send-error").hidden = !errors.length;
    if (errors.length) return;
    const doc = currentDoc;
    if (doc.fileName && ["aprovado", "vencido"].includes(doc.status)) {
      doc.history = [{ date: doc.moderatedAt || doc.sentAt, fileName: doc.fileName, validity: doc.validity, note: doc.note }, ...(doc.history || [])];
    }
    const resend = Boolean(doc.fileName);
    Object.assign(doc, {
      fileName: pickedFile,
      sentAt: isoNow(),
      sentBy: ME,
      validity: doc.hasValidity ? validity : "",
      note: dm("send-note").value.trim(),
      status: "aprovado",
      moderatedBy: ME,
      moderatedAt: isoNow(),
      rejectionReason: "",
    });
    pickedFile = "";
    closeDocument(`${resend ? "Documento reenviado" : "Documento enviado"}: ${doc.title}. Salve o cadastro para manter.`);
  });

  /* Legenda "Situação dos documentos" (ícone de informação no título da aba):
     popover preso ao ícone, por cima do modal; fecha com Esc, clique fora ou
     no X. */
  const docLegend = $("[data-pro-doc-legend]");
  const docLegendToggle = $("[data-pro-doc-legend-toggle]");
  $("[data-pro-doc-legend-list]").innerHTML = ["aprovado", "aguardando", "vencido", "pendente", "recusado"]
    .map((status) => {
      const [label, tone] = DOC_STATUS[status];
      const [icon, text] = DOC_STATUS_INFO[status];
      return `<li class="pp-pro-legend-pop__item"><pp-icon type="documents" name="${icon}" aria-hidden="true"></pp-icon>
        <span class="min-w-0"><span class="pp-search-tag pp-search-tag--${tone}">${label}</span><span class="pp-pro-legend-pop__text">${text}</span></span></li>`;
    })
    .join("");
  function placeDocLegend() {
    if (!docLegend.matches(":popover-open")) return;
    const margin = 8;
    const rect = docLegendToggle.getBoundingClientRect();
    const scale = docLegend.getBoundingClientRect().width / docLegend.offsetWidth || 1;
    const width = docLegend.offsetWidth * scale;
    const height = docLegend.offsetHeight * scale;
    const left = Math.min(Math.max(rect.right - width, margin), window.innerWidth - width - margin);
    const below = rect.bottom + 6 + height <= window.innerHeight - margin;
    const top = below ? rect.bottom + 6 : Math.max(rect.top - 6 - height, margin);
    docLegend.style.left = `${left / scale}px`;
    docLegend.style.top = `${top / scale}px`;
  }
  docLegend.addEventListener("toggle", (event) => {
    docLegendToggle.setAttribute("aria-expanded", String(event.newState === "open"));
    if (event.newState === "open") {
      placeDocLegend();
      docLegend.querySelector(".pp-pro-legend-pop__close")?.focus();
    } else if (modal.open && !docLegendToggle.closest("[hidden]")) docLegendToggle.focus({ preventScroll: true });
  });
  window.addEventListener("resize", placeDocLegend);
  document.addEventListener("scroll", placeDocLegend, true);
  /* Esc fecha só a legenda, não o cadastro. */
  docLegend.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    docLegend.hidePopover();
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
