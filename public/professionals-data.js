/* Profissionais: dados de exemplo e o que muda no navegador, compartilhados
   pelas páginas Usuários › Profissionais (professionals.js) e
   Credenciamento › Documentos (documents.js).

   Os profissionais da escala (shift-data.js) e outros gerados aqui, sempre
   iguais. O que muda fica em localStorage "pp-profissionais" (edits, added,
   removed). Também ficam aqui as situações dos documentos e o
   normalizeDocument, que completa arquivo, envio, validade e histórico.
   Precisa de shift-data.js antes. Expõe window.ProData. */

(() => {
  const STORAGE_KEY = "pp-profissionais";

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
  /* Chaves dos grupos em uso (Configurações › Grupos; ppGroups em app.js). */
  const GROUPS = ppGroups.list.map(({ key }) => key);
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

  /* Vínculos: "g:<chave do grupo>", "l:<local>", "s:<setor>". */
  const PLACES = ShiftData.places;
  const membershipLabel = (id) => (id[0] === "g" ? ppGroups.nameOf(id.slice(2)) : id.slice(2));
  /* Tira os vínculos com grupos apagados. */
  const withLiveGroups = (person) => ({ ...person, memberships: (person.memberships || []).filter((id) => id[0] !== "g" || ppGroups.has(id.slice(2))) });
  const membershipKind = (id) => ({ g: "grupo", l: "local", s: "setor" })[id[0]];
  const KIND_LABEL = { grupo: "Grupo", local: "Local", setor: "Setor" };
  const ALL_MEMBERSHIPS = [
    ...GROUPS.map((group) => `g:${group}`),
    ...PLACES.flatMap(({ place, sectors }) => [`l:${place}`, ...sectors.map((sector) => `s:${sector}`)]),
  ];
  const membershipOrder = (id) => ALL_MEMBERSHIPS.indexOf(id);

  /* Seleção múltipla de locais e setores (multi-select.js, como Setor(es)
     dos Relatórios): "Grupos" (opcional) e um grupo por local com os setores
     dele; o "Todos os setores" de cada local escolhe o local inteiro. Os
     valores são os vínculos dos setores ("s:") e dos grupos ("g:"). */
  function fillMembershipMulti(select, { groups = true } = {}) {
    const optgroup = (label, options, allLabel) => {
      const group = document.createElement("optgroup");
      group.label = label;
      if (allLabel) group.dataset.groupAllLabel = allLabel;
      group.append(...options);
      return group;
    };
    select.replaceChildren(
      ...(groups ? [optgroup("Grupos", GROUPS.map((group) => new Option(ppGroups.nameOf(group), `g:${group}`)), "Todos os grupos")] : []),
      ...PLACES.map(({ place, sectors }) => optgroup(place, sectors.map((sector) => new Option(sector, `s:${sector}`))))
    );
    select.dispatchEvent(new Event("change"));
  }
  /* Seleção múltipla só com os grupos (valores "g:<chave>"). */
  function fillGroupsMulti(select) {
    select.replaceChildren(...ppGroups.list.map(({ key, name }) => new Option(name, `g:${key}`)));
    select.dispatchEvent(new Event("change"));
  }
  const selectedValues = (select) => Array.from(select.selectedOptions, (option) => option.value);
  /* Filtro: quem tem ao menos um dos vínculos escolhidos (nada = todos). */
  const matchesMemberships = (person, ids) => !ids.length || ids.some((id) => (person.memberships || []).includes(id));

  /* Inclui ou tira vínculos mantendo o do local: ele existe enquanto houver
     ao menos um setor dele (como na aba Grupos do cadastro). */
  const sortMemberships = (list) => [...new Set(list)].sort((a, b) => membershipOrder(a) - membershipOrder(b));
  function withMemberships(list, ids, on) {
    let next = on ? [...list, ...ids] : list.filter((id) => !ids.includes(id));
    PLACES.forEach(({ place, sectors }) => {
      const any = sectors.some((sector) => next.includes(`s:${sector}`));
      next = any ? [...next, `l:${place}`] : next.filter((id) => id !== `l:${place}`);
    });
    return sortMemberships(next);
  }

  /* Texto curto para os avisos: locais inteiros pelo nome, depois os
     setores soltos e os grupos ("HMPP e 2 setores", "Coringas"). */
  function describeMemberships(ids) {
    const parts = [];
    let loose = 0;
    PLACES.forEach(({ place, sectors }) => {
      const picked = sectors.filter((sector) => ids.includes(`s:${sector}`));
      if (picked.length === sectors.length) parts.push(place);
      else if (picked.length === 1 && ids.length === 1) parts.push(picked[0]);
      else loose += picked.length;
    });
    if (loose) parts.push(`${loose} ${loose === 1 ? "setor" : "setores"}`);
    ids.filter((id) => id.startsWith("g:")).forEach((id) => parts.push(membershipLabel(id)));
    return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} e ${parts[parts.length - 1]}` : parts[0] || "";
  }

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
    if (roll(15, 3) === 0) memberships.add(`g:${ppGroups.BASE_KEYS[roll(17, ppGroups.BASE_KEYS.length)]}`);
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
      .map(withLiveGroups)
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

  /* ------------------------------------------------------- documentos */
  const DOC_VALIDITY = new Set(["Certificado ACLS", "Documento de identidade"]);
  const DOC_STATUS_LINE = {
    aguardando: "Aguardando análise",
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


  /* Obrigatórios (coluna e filtro da página Documentos): vêm dos tipos de
     documentos abaixo. O Set fica para quem ainda o usa. */
  const DOC_REQUIRED = new Set(["Contrato de prestação de serviço", "Foto 3x4", "Documento de identidade"]);

  /* ------------------------------------------------ tipos de documentos */
  /* Credenciamento › Tipos de documentos (document-types.js). Os tipos da
     tela atual (sem os de teste), guardados em localStorage
     "pp-tipos-documentos". Cada tipo: ativo, título, validade, obrigatório,
     envio pelo profissional, classificação, modelo (arquivo), se o modelo
     tem variáveis, locais/setores (vazio = todos) e descrição. */
  const TYPES_KEY = "pp-tipos-documentos";
  const DOC_CATEGORIES = ["Certificação", "Contrato", "Declaração", "Documento pessoal", "Documento profissional", "Geração"];
  const docType = (id, title, category, validity, required, professionalCanSend, template, extra = {}) => ({
    id, active: true, title, category, validity, required, professionalCanSend,
    template, templateHasVariables: Boolean(template) && /contrato|rqe/i.test(title), places: [], description: "", ...extra,
  });
  const DEFAULT_DOC_TYPES = [
    docType("acls", "ACLS (Advanced Cardiovascular Life Support)", "Certificação", true, false, true, "modelo-acls.pdf", { description: "Certificado válido do curso de suporte avançado de vida em cardiologia." }),
    docType("atls", "ATLS (Advanced Trauma Life Support)", "Certificação", true, false, true, "modelo-atls.pdf"),
    docType("bls", "BLS (Basic Life Support)", "Certificação", true, false, true, ""),
    docType("pals", "PALS (Pediatric Advanced Life Support)", "Certificação", true, false, true, ""),
    docType("contrato-2023", "Contrato de prestação de serviços 2023", "Contrato", true, true, true, "", { active: false }),
    docType("contrato-2024", "Contrato de prestação de serviços 2024", "Contrato", true, true, true, "", { active: false }),
    docType("contrato-2025", "Contrato de prestação de serviços 2025", "Contrato", false, true, true, "contrato-2025.docx", { active: false }),
    docType("contrato-2026", "Contrato de prestação de serviços 2026", "Contrato", false, true, true, "contrato-2026.docx", { description: "Assinado digitalmente pelo profissional." }),
    docType("nao-vinculo", "Declaração de não vínculo empregatício", "Declaração", false, true, true, ""),
    docType("vacinacao", "Carteira de vacinação", "Documento pessoal", false, true, true, ""),
    docType("casamento", "Certidão de casamento / união estável", "Documento pessoal", true, false, true, ""),
    docType("alistamento", "Certificado de alistamento militar", "Documento pessoal", true, true, true, ""),
    docType("comprovante-residencia", "Comprovante de residência", "Documento pessoal", false, true, true, "", { description: "Conta de água, luz ou telefone dos últimos 3 meses." }),
    docType("identidade", "Documento de identidade", "Documento pessoal", false, true, true, ""),
    docType("foto-3x4", "Foto 3x4", "Documento pessoal", false, true, true, ""),
    docType("crm", "CRM (registro profissional)", "Documento profissional", false, true, true, ""),
    docType("diploma", "Diploma de graduação em Medicina", "Documento profissional", false, false, true, ""),
    docType("nada-consta", "Nada consta CRM", "Documento profissional", false, true, true, ""),
    docType("rqe", "RQE (registro de qualificação de especialidade)", "Documento profissional", false, true, true, "modelo-rqe.pdf"),
  ];
  function loadDocTypes() {
    try {
      const saved = JSON.parse(localStorage.getItem(TYPES_KEY));
      if (Array.isArray(saved)) return saved;
    } catch {
      /* sem localStorage: usa os de exemplo */
    }
    return structuredClone(DEFAULT_DOC_TYPES);
  }
  let docTypes = loadDocTypes();
  function saveDocTypes(list) {
    docTypes = list;
    try {
      localStorage.setItem(TYPES_KEY, JSON.stringify(list));
    } catch {
      /* vale até recarregar */
    }
  }
  /* Os 5 documentos de exemplo de cada profissional (DOCUMENTS, ids d0 a d4)
     e o tipo de cada um: "Obrigatório" na página Documentos vem daqui. */
  const SAMPLE_DOC_TYPE = { d0: "acls", d1: "contrato-2026", d2: "foto-3x4", d3: "identidade", d4: "comprovante-residencia" };
  const docTypeOf = (doc) => docTypes.find((type) => type.id === SAMPLE_DOC_TYPE[doc.id]);
  const isRequired = (doc) => Boolean(docTypeOf(doc)?.required);

  loadPeople();

  window.ProData = {
    STORAGE_KEY, PROFESSIONS, COUNCIL, councilOf, UFS, GROUPS, SKILLS, DOCUMENTS, DOC_STATUS, DOC_STATUS_INFO, BANKS,
    escape, normalize, slug, initialsOf, pad2, brDate, number, hash,
    PLACES, membershipLabel, withLiveGroups, membershipKind, KIND_LABEL, ALL_MEMBERSHIPS, membershipOrder, registerText,
    fillMembershipMulti, fillGroupsMulti, selectedValues, matchesMemberships, withMemberships, describeMemberships,
    DOC_VALIDITY, DOC_STATUS_LINE, DOC_REQUIRED, REJECTION_REASONS, ME, pad, isoNow, brDateTime, fileNameFor, normalizeDocument,
    seedProfessional,
    /* Tipos de documentos */
    TYPES_KEY, DOC_CATEGORIES,
    get docTypes() {
      return docTypes;
    },
    saveDocTypes,
    reloadDocTypes() {
      docTypes = loadDocTypes();
    },
    docTypeOf,
    isRequired,
    /* Lista atual (já com o que mudou no navegador). */
    get people() {
      return people;
    },
    get peopleById() {
      return peopleById;
    },
    loadPeople,
    savePerson,
    removePerson,
    /* Outra aba mudou o localStorage: relê tudo. */
    reload() {
      store = loadStore();
      loadPeople();
    },
  };
})();
