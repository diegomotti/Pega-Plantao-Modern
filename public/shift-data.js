/* Dados de exemplo compartilhados das escalas (semanal, mensal e busca).

   As três páginas leem daqui os mesmos locais, setores, profissionais e
   plantões: o mesmo setor no mesmo dia tem os mesmos plantões em qualquer
   página. Os plantões de exemplo são gerados de forma determinística (setor
   + data = mesmo resultado), e as alterações feitas nos modais (editar,
   mover de setor/data, marcar como pago, apagar) ficam salvas no navegador
   (localStorage "pp-escala-dados"), então aparecem nas outras páginas e
   continuam depois de recarregar. Para voltar aos dados originais:
   ShiftData.reset() no console.

   Carregar depois de shift-modal.js e mass-shift-modal.js (preenche as
   listas de "Anunciar" dos dois modais) e antes do script da página. */

const ShiftData = (() => {
  const BASE_PLACES = [
    {
      place: "HMPP - Hospital e Maternidade Pega Plantão",
      sectors: ["Setor Omar Philips", "Setor Pediatria Delicada II", "Setor UTI Neonatal", "Setor Cardiologia"],
      perDay: [1, 3],
    },
    {
      place: "Hospital Volatile Informática",
      sectors: ["Ambulatório de Especialidades", "Laboratório de Análises Clínicas", "UTI Cardiológica", "Gastroenterologia", "Unidade de Dor"],
      perDay: [0, 2],
    },
    { place: "Maternidade Sanga Puitã", sectors: ["Centro Obstétrico", "Alojamento Conjunto", "Berçário"], perDay: [0, 2] },
  ];
  /* Os locais e setores cadastrados em Configurações › Locais e Setores
     (localStorage "pp-locais", places.js) valem em todas as páginas: só os
     locais ativados, com os setores ativados. Sem cadastro salvo (ou sem
     nenhum setor ativo), ficam os locais de exemplo acima. */
  const PLACES = (() => {
    try {
      const saved = JSON.parse(localStorage.getItem("pp-locais"));
      if (!Array.isArray(saved)) return BASE_PLACES;
      const list = saved
        .filter((place) => place.active !== false && place.name)
        .map((place) => ({
          place: place.name,
          sectors: (place.sectors || []).filter((sector) => sector.active !== false && sector.name).map((sector) => sector.name),
          perDay: BASE_PLACES.find((base) => base.place === place.name)?.perDay || [0, 2],
        }))
        .filter((place) => place.sectors.length);
      return list.length ? list : BASE_PLACES;
    } catch {
      return BASE_PLACES;
    }
  })();
  const SECTORS = PLACES.flatMap(({ sectors }) => sectors);
  const PROFESSIONALS = [
    ["Alfonso Calzoni", "78901/BA"],
    ["Alena Septimus", "33445/MT"],
    ["Aspen Korsgaard", "23456/RJ"],
    ["Chance Workman", "73849/MS"],
    ["Gretchen Dias", "53900/MS"],
    ["Gretchen George", "89387/MS"],
    ["Gretchen Vaccaro", "91891/MS"],
    ["Hanna Donin", "90630/MS"],
    ["Jaxson Rosser", "44120/SP"],
    ["Kaylynn Vetrovs", "61732/PR"],
    ["Nolan Lubin", "28455/MS"],
    ["Skylar Saris", "70218/GO"],
    ["Tiana Herwitz", "35570/MS"],
  ];
  const PROFESSIONAL_NAMES = PROFESSIONALS.map(([name]) => name);
  /* Horários: o noturno 19h → 7h é o mais comum, como na escala atual. */
  const SHIFT_TIMES = [
    ["19:00", "07:00"],
    ["19:00", "07:00"],
    ["07:00", "19:00"],
    ["07:00", "13:00"],
    ["13:00", "19:00"],
  ];
  const COMMENTS = [
    "Cheguei alguns minutos depois por causa do trânsito.",
    "Passagem de plantão feita com a equipe da manhã.",
    "Paciente do leito 4 precisa de reavaliação às 6h.",
  ];
  const STORAGE_KEY = "pp-escala-dados";

  const pad2 = (number) => String(number).padStart(2, "0");
  const dateKey = (date) => `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  const dateFromKey = (key) => {
    const [year, month, day] = key.split("-").map(Number);
    return new Date(year, month - 1, day);
  };
  const minutesOf = (time) => {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
  };
  const timeOf = (minutes) => `${pad2(Math.floor(((minutes + 1440) % 1440) / 60))}:${pad2((minutes + 1440) % 60)}`;
  const slugOf = (text) =>
    text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

  const placeOf = (sector) => PLACES.find(({ sectors }) => sectors.includes(sector))?.place || "";
  const crmOf = (name) => PROFESSIONALS.find(([professional]) => professional === name)?.[1] || "";

  function hash(text) {
    let value = 2166136261;
    for (let index = 0; index < text.length; index += 1) {
      value ^= text.charCodeAt(index);
      value = Math.imul(value, 16777619);
    }
    return value >>> 0;
  }

  function seededRandom(seed) {
    return () => {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ----------------------------------------------- lista do "Anunciar"
     Os modais trazem só alguns locais e setores; aqui entram todos, e os
     grupos (Configurações › Grupos) logo depois de "Todos", nos dois modais, agrupados como no app atual (cada local seguido dos seus setores).
     announceValue(label) dá o value do item, usado nos anúncios de exemplo. */
  const announceValues = new Map();
  const announceLabelOf = (item) => item.querySelector("label > span:not(.pp-check):not(.pp-shift-tag)");

  function announceItem(list, label, kind) {
    const items = [...list.querySelectorAll("li")];
    const existing = items.find((item) => announceLabelOf(item)?.textContent.trim() === label);
    if (existing) return existing;
    const template = items.find((item) => item.querySelector(`.pp-shift-tag--${kind}`));
    if (!template) return null;
    const item = template.cloneNode(true);
    const input = item.querySelector("input");
    input.value = announceValues.get(label) || slugOf(label);
    input.checked = false;
    announceLabelOf(item).textContent = label;
    return item;
  }

  ["#shift-announce-list", "#mass-announce-list"]
    .map((selector) => document.querySelector(selector))
    .filter(Boolean)
    .forEach((list) => {
      const everyone = list.querySelector("[data-announce-all]").closest("li");
      everyone.after(
        ...ppGroups.list.map(({ key, name }) => {
          const item = everyone.cloneNode(true);
          const input = item.querySelector("input");
          input.removeAttribute("data-announce-all");
          input.value = slugOf(key);
          announceLabelOf(item).textContent = name;
          const tag = document.createElement("span");
          tag.className = "pp-shift-tag";
          tag.textContent = "Grupo";
          item.querySelector("label").append(tag);
          return item;
        })
      );
      PLACES.forEach(({ place, sectors }) => {
        [[place, "local"], ...sectors.map((sector) => [sector, "setor"])].forEach(([label, kind]) => {
          const item = announceItem(list, label, kind);
          if (!item) return;
          list.append(item);
          if (!announceValues.has(label)) announceValues.set(label, item.querySelector("input").value);
        });
      });
    });
  const announceValue = (label) => announceValues.get(label) || slugOf(label);

  /* ------------------------------------------------ plantões de exemplo
     Por setor + data: quantidade, horário, tipo, profissional fixo e de
     plantão, condição (preenchido, furo, cobertura), anúncio, pagamento e
     check-in (dias passados e hoje), sempre os mesmos. */
  const generated = new Map();
  const today = dateKey(new Date());

  function generate(sector, key) {
    const cacheKey = `${sector}|${key}`;
    if (generated.has(cacheKey)) return generated.get(cacheKey);
    const random = seededRandom(hash(cacheKey));
    const pick = (list) => list[Math.floor(random() * list.length)];
    const { place, sectors, perDay: [min, max] = [0, 2] } = PLACES.find(({ sectors: list }) => list.includes(sector)) || {};
    const date = dateFromKey(key);
    const weekend = date.getDay() === 0 || date.getDay() === 6;
    const count = min + Math.floor(random() * (max - min + 1));
    const used = new Set();
    const shifts = Array.from({ length: count }, () => {
      const [start, end] = pick(SHIFT_TIMES);
      let fixedName = pick(PROFESSIONAL_NAMES);
      while (used.has(fixedName) && used.size < PROFESSIONAL_NAMES.length) fixedName = pick(PROFESSIONAL_NAMES);
      used.add(fixedName);
      const roll = random();
      const condition = roll < 0.74 ? "preenchido" : roll < 0.88 ? "furo" : "cobertura";
      const hours = ((minutesOf(end) - minutesOf(start) + 1440) % 1440 || 1440) / 60;
      const shift = {
        start,
        end,
        type: start === "19:00" ? "Noturno" : weekend ? "Fim de semana" : random() < 0.5 ? "CH Clínico" : "Plantão",
        value: Math.round(hours * (100 + Math.floor(random() * 10) * 2.5) * 100) / 100,
        fixedName,
        name: fixedName,
        situation: "Designado",
      };
      const form = {};
      if (condition === "furo") {
        /* Metade sem fixo (vaga aberta); metade com falta do fixo. */
        shift.name = "";
        if (random() < 0.5) shift.fixedName = "";
        else {
          shift.situation = "Falta não justificada";
          form.coverage = ["on"];
        }
      } else if (condition === "cobertura") {
        let substitute = pick(PROFESSIONAL_NAMES);
        while (substitute === fixedName) substitute = pick(PROFESSIONAL_NAMES);
        shift.name = substitute;
        shift.situation = "Trocado";
        form.coverage = ["on"];
      }
      /* Anúncio: a maioria dos furos; o local inteiro ou só o setor. */
      if (random() < (condition === "furo" ? 0.6 : 0.05)) {
        const labels = random() < 0.5 ? [place, ...sectors] : [sector];
        form.announce = ["on"];
        form["announce-groups"] = labels.map(announceValue);
      }
      if (Object.keys(form).length) shift.form = form;
      /* Check-in: dias passados (feito, atrasado ou não feito) e hoje
         (aguardando). O fundo do cartão segue o check-in. */
      if (shift.name && key < today) {
        const status = random();
        if (status < 0.7) {
          Object.assign(shift, {
            status: "done",
            tone: "green",
            checkin: timeOf(minutesOf(start) - 6 + Math.floor(random() * 10)),
            checkout: timeOf(minutesOf(end) + Math.floor(random() * 8)),
          });
          if (random() < 0.2) shift.comment = pick(COMMENTS);
        } else if (status < 0.85) {
          Object.assign(shift, { status: "alert", tone: "red", checkin: timeOf(minutesOf(start) + 30 + Math.floor(random() * 20)) });
        } else {
          Object.assign(shift, { status: "undone", tone: "yellow" });
        }
        shift.paid = random() < 0.5;
      } else if (shift.name && key === today) {
        Object.assign(shift, { status: "waiting", tone: "blue" });
      }
      return shift;
    }).sort((a, b) => a.start.localeCompare(b.start));
    generated.set(cacheKey, shifts);
    return shifts;
  }

  /* ---------------------------------------------- alterações (salvas)
     overrides: id → dados salvos por cima do exemplo;
     removed: ids de exemplo apagados ou movidos;
     moved: setor|data → [{ ref "m<n>", data }] plantões que vieram de outro
     lugar, com os dados completos (histórico incluído). */
  const id = (sector, key, ref) => `${sector}|${key}|${ref}`;
  let store = load();

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (saved) return { overrides: new Map(saved.overrides), removed: new Set(saved.removed), moved: new Map(saved.moved), count: saved.count || 0 };
    } catch {
      /* Sem localStorage (ou dados inválidos): começa do zero. */
    }
    return { overrides: new Map(), removed: new Set(), moved: new Map(), count: 0 };
  }

  function persist() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ overrides: [...store.overrides], removed: [...store.removed], moved: [...store.moved], count: store.count })
      );
    } catch {
      /* Sem espaço ou bloqueado: as alterações valem só nesta página. */
    }
  }

  function withPlace(shift, sector, key, ref) {
    const name = shift.name || "";
    return { ...shift, name, crm: crmOf(name), sector, key, date: key, ref, place: placeOf(sector) };
  }

  /* Plantões de um setor num dia (exemplo que ficou + movidos para cá). */
  function shiftsFor(sector, key) {
    const base = generate(sector, key)
      .map((shift, index) => ({ shift, ref: String(index) }))
      .filter(({ ref }) => !store.removed.has(id(sector, key, ref)));
    const moved = (store.moved.get(`${sector}|${key}`) || []).map(({ ref, data }) => ({ shift: data, ref }));
    return [...base, ...moved].map(({ shift, ref }) =>
      withPlace({ ...shift, ...store.overrides.get(id(sector, key, ref)) }, sector, key, ref)
    );
  }

  const shiftAt = (sector, key, ref) => shiftsFor(sector, key).find((shift) => shift.ref === ref);

  /* Todos os plantões entre duas datas (inclusive), nos setores pedidos. */
  function range(from, to, sectors = SECTORS) {
    const list = [];
    for (let date = dateFromKey(from), last = dateFromKey(to); date <= last; date.setDate(date.getDate() + 1)) {
      const key = dateKey(date);
      sectors.forEach((sector) => list.push(...shiftsFor(sector, key)));
    }
    return list.sort((a, b) => (a.key + a.start).localeCompare(b.key + b.start));
  }

  /* Salva por cima do plantão; se o setor ou a data mudaram, move o plantão
     e devolve o novo lugar ({ sector, key, ref }). */
  function save({ sector, key, ref }, data) {
    const target = { sector: data.sector || sector, key: data.date || key };
    const valid = SECTORS.includes(target.sector) && /^\d{4}-\d{2}-\d{2}$/.test(target.key);
    const shiftId = id(sector, key, ref);
    if (!valid || (target.sector === sector && target.key === key)) {
      store.overrides.set(shiftId, { ...store.overrides.get(shiftId), ...data });
      persist();
      return { sector, key, ref };
    }
    const { sector: _sector, key: _key, date: _date, ref: _ref, place: _place, crm: _crm, ...current } = shiftAt(sector, key, ref) || {};
    store.overrides.delete(shiftId);
    detach(sector, key, ref);
    const newRef = `m${++store.count}`;
    const destination = `${target.sector}|${target.key}`;
    store.moved.set(destination, [...(store.moved.get(destination) || []), { ref: newRef, data: { ...current, ...data } }]);
    persist();
    return { ...target, ref: newRef };
  }

  function detach(sector, key, ref) {
    if (ref.startsWith("m")) {
      const origin = `${sector}|${key}`;
      store.moved.set(origin, (store.moved.get(origin) || []).filter((entry) => entry.ref !== ref));
    } else {
      store.removed.add(id(sector, key, ref));
    }
  }

  function remove({ sector, key, ref }) {
    store.overrides.delete(id(sector, key, ref));
    detach(sector, key, ref);
    persist();
  }

  const override = ({ sector, key, ref }) => store.overrides.get(id(sector, key, ref));

  /* Outra aba salvou: recarrega e avisa a página para redesenhar. */
  const listeners = new Set();
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    store = load();
    listeners.forEach((listener) => listener());
  });

  function reset() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* nada a limpar */
    }
    store = load();
    listeners.forEach((listener) => listener());
  }

  return {
    places: PLACES.map(({ place, sectors }) => ({ place, sectors: [...sectors] })),
    /* Os locais de exemplo, sem o cadastro (base da página Locais e Setores). */
    basePlaces: BASE_PLACES.map(({ place, sectors }) => ({ place, sectors: [...sectors] })),
    sectors: SECTORS,
    professionals: PROFESSIONALS,
    professionalNames: PROFESSIONAL_NAMES,
    placeOf,
    sectorsOf: (place) => PLACES.find((entry) => entry.place === place)?.sectors || [],
    crmOf,
    dateKey,
    dateFromKey,
    shiftsFor,
    shiftAt,
    range,
    save,
    remove,
    override,
    onChange: (listener) => listeners.add(listener),
    reset,
  };
})();
