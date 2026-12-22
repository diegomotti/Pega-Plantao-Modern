/* Configurações › Locais e Setores (configuracoes/locais-e-setores.html).

   Como a tela atual (alpha.pegaplantao.com.br/Locais): a lista dos locais
   (unidades) com "Ativado" (liga e desliga na hora), nome, endereço e
   opções (editar, adicionar setor, apagar). A seta abre os setores do
   local, cada um com "Ativado", nome, código (integração), regra de
   pagamento e regra de GFA. Diferenças desta versão:
   · a busca acha locais, setores, códigos e cidades (e abre o local do
     setor encontrado); "Abrir todos" / "Recolher todos";
   · o setor abre num modal pequeno (na tela atual a linha vira formulário);
   · colar "lat, long" do Google Maps na Latitude separa os dois campos;
   · um setor só pode ser apagado desativado (como na tela atual); apagar
     um local ativo sugere desativar; os dois podem ser desfeitos no aviso;
   · com o local desativado, os setores dele ficam apagados e travados.

   Os locais ficam no localStorage "pp-locais" (a primeira vez, os locais e
   setores de exemplo de shift-data.js). As outras páginas leem esse
   cadastro por ShiftData.places: só os locais e setores ativados. */

(() => {
  const { UFS, PLACES, escape, normalize, number } = ProData;
  const $ = (selector, root = document) => root.querySelector(selector);
  const STORAGE_KEY = "pp-locais";

  const TIMEZONES = [
    ["America/Noronha", "(UTC-02:00) Fernando de Noronha"],
    ["America/Sao_Paulo", "(UTC-03:00) Brasília"],
    ["America/Bahia", "(UTC-03:00) Salvador"],
    ["America/Fortaleza", "(UTC-03:00) Fortaleza"],
    ["America/Belem", "(UTC-03:00) Belém"],
    ["America/Cuiaba", "(UTC-04:00) Cuiabá"],
    ["America/Campo_Grande", "(UTC-04:00) Campo Grande"],
    ["America/Manaus", "(UTC-04:00) Manaus"],
    ["America/Porto_Velho", "(UTC-04:00) Porto Velho"],
    ["America/Rio_Branco", "(UTC-05:00) Rio Branco"],
  ];
  const PAYMENT_RULES = ["Padrão", "Por hora trabalhada", "Valor fixo por plantão", "Produtividade", "Sobreaviso"];

  /* ------------------------------------------------------------- dados */
  const SEED_INFO = {
    "HMPP - Hospital e Maternidade Pega Plantão": {
      code: "HMPP", cep: "79003-241", street: "Rua Chaadi Scaff", number: "560", district: "Vila Rosa Pires", city: "Campo Grande",
      timezone: "America/Campo_Grande", lat: "-20.4569", lng: "-54.5925", codes: ["1155|103107262#t52348#", "", "1155|103105462#t12444#"],
    },
    "Hospital Volatile Informática": {
      code: "", cep: "79002-000", street: "Rua dos Plantões", number: "1250", district: "Centro", city: "Campo Grande",
      timezone: "America/Campo_Grande", lat: "", lng: "", codes: ["2255|103105454#t12444#"],
    },
    "Maternidade Sanga Puitã": {
      code: "MSP", cep: "79904-000", street: "Av. Dourados", number: "182", district: "Centro", city: "Ponta Porã",
      timezone: "America/Campo_Grande", lat: "-22.5361", lng: "-55.7258", codes: [],
    },
  };
  const newId = (prefix) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

  function seed() {
    return (ShiftData.basePlaces || PLACES).map(({ place, sectors }, placeIndex) => {
      const info = SEED_INFO[place] || {};
      return {
        id: `pl-${ProData.slug(place)}`,
        name: place,
        code: info.code || "",
        cep: info.cep || "",
        street: info.street || "",
        number: info.number || "",
        complement: "",
        district: info.district || "",
        uf: "MS",
        city: info.city || "",
        timezone: info.timezone || "America/Sao_Paulo",
        notes: "",
        lat: info.lat || "",
        lng: info.lng || "",
        active: true,
        sectors: sectors.map((name, index) => ({
          id: `se-${ProData.slug(name)}`,
          name,
          code: info.codes?.[index] || "",
          paymentRule: PAYMENT_RULES[(placeIndex + index) % 3],
          gfa: index % 2 === 0,
          /* Um setor desativado no exemplo, para mostrar o estado. */
          active: !(placeIndex === 1 && index === sectors.length - 1),
        })),
      };
    });
  }

  let places = (() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (Array.isArray(saved)) return saved;
    } catch {}
    return seed();
  })();
  const save = () => localStorage.setItem(STORAGE_KEY, JSON.stringify(places));
  const placeById = (id) => places.find((place) => place.id === id);
  const sectorById = (id) => {
    for (const place of places) {
      const sector = place.sectors.find((item) => item.id === id);
      if (sector) return { place, sector };
    }
    return {};
  };
  const addressOf = (place) =>
    [[place.street, place.number].filter(Boolean).join(", "), place.district].filter(Boolean).join(" · ") +
    (place.city ? ` - ${place.city}/${place.uf}` : "");
  const sectorsLabel = (count) => `${number(count)} ${count === 1 ? "setor" : "setores"}`;

  /* ------------------------------------------------------------- lista */
  const body = $("[data-places-body]");
  const empty = $("[data-places-empty]");
  const summary = $("[data-places-summary]");
  const search = $("[data-places-search]");
  const expandAllButton = $("[data-places-expand-all]");
  const expanded = new Set();

  const switchMarkup = (kind, item, label, disabled = false) => `
    <label class="pp-document--type-switch${disabled ? " pp-places-switch--locked" : ""}" title="${disabled ? "Ative o local para mudar o setor" : item.active ? "Desativar" : "Ativar"}">
      <input type="checkbox" role="switch" class="sr-only" data-places-active="${kind}:${escape(item.id)}" ${item.active ? "checked" : ""} ${disabled ? "disabled" : ""} aria-label="Ativado: ${escape(label)}" />
      <span class="pp-document--type-switch__track" aria-hidden="true"><span class="pp-document--type-switch__thumb"></span></span>
    </label>`;
  const iconButton = (attrs, label, type, name, extra = "") =>
    `<button type="button" class="pp-pro-icon-btn${extra}" ${attrs} aria-label="${escape(label)}" title="${escape(label.split(":")[0])}"><pp-icon type="${type}" name="${name}" tone="solid" color="currentColor" class="size-4"></pp-icon></button>`;

  function placeRow(place, sectors, open) {
    const id = escape(place.id);
    const inactive = place.sectors.filter((sector) => !sector.active).length;
    return `<tr class="pp-content-row pp-places-local${place.active ? "" : " pp-places-row--off"}" data-places-row="${id}">
      <td>${switchMarkup("l", place, place.name)}</td>
      <td>
        <button type="button" class="pp-places-expand" aria-expanded="${open}" aria-controls="places-sectors-${id}" data-places-toggle="${id}">
          <pp-icon type="ui" name="chevronRight" class="pp-places-expand__chevron size-4" aria-hidden="true"></pp-icon>
          <span class="min-w-0">
            <span class="pp-places-expand__name">${escape(place.name)}</span>
            <span class="pp-places-expand__meta">${sectorsLabel(place.sectors.length)}${inactive ? ` · ${number(inactive)} ${inactive === 1 ? "desativado" : "desativados"}` : ""}${place.code ? ` · Código ${escape(place.code)}` : ""}</span>
          </span>
        </button>
      </td>
      <td class="pp-places-address">${escape(addressOf(place) || "Sem endereço")}${place.lat && place.lng ? `<span class="pp-places-pin" title="Com coordenadas: ${escape(place.lat)}, ${escape(place.lng)}"><pp-icon type="services" name="location" tone="solid" color="currentColor" class="size-3.5"></pp-icon>Coordenadas</span>` : ""}</td>
      <td class="text-right"><span class="pp-pro-actions pp-pro-actions--icons">
        ${iconButton(`data-places-delete="l:${id}"`, `Apagar: ${place.name}`, "tools", "delete")}
        ${iconButton(`data-places-edit="${id}"`, `Editar: ${place.name}`, "tools", "edit", " pp-pro-icon-btn--edit")}
        ${iconButton(`data-places-add-sector="${id}" ${place.active ? "" : "disabled"}`, `Adicionar setor: ${place.name}`, "tools", "plus", " pp-pro-icon-btn--edit")}
      </span></td>
    </tr>
    ${open ? sectorGroup(place, sectors) : ""}`;
  }

  // Setores num cartão branco recuado logo abaixo do local: uma tabela
  // própria, com cabeçalho (código e regras são só do setor). A primeira e a
  // última coluna descontam o recuo para alinhar com a tabela de locais.
  function sectorGroup(place, sectors) {
    const rows = sectors.map((sector) => sectorRow(place, sector)).join("") + addRow(place);
    return `<tr class="pp-places-group" id="places-sectors-${escape(place.id)}">
      <td colspan="4"><div class="pp-places-card">
        <table class="pp-places-subtable">
          <caption class="sr-only">Setores de ${escape(place.name)}</caption>
          <colgroup><col class="w-19" /><col /><col /><col class="w-60" /><col class="w-40" /><col class="w-29" /></colgroup>
          ${
            sectors.length
              ? `<thead><tr>
            <th scope="col">Ativado</th>
            <th scope="col" class="pp-places-subtable__name">Setor</th>
            <th scope="col" class="w-60">Código</th>
            <th scope="col">Regra de pagamento</th>
            <th scope="col">Regra de GFA</th>
            <th scope="col" class="text-right">Opções</th>
          </tr></thead>`
              : ""
          }
          <tbody>${rows || '<tr><td></td><td colspan="5" class="text-muted">Nenhum setor.</td></tr>'}</tbody>
        </table>
      </div></td>
    </tr>`;
  }

  function sectorRow(place, sector) {
    const id = escape(sector.id);
    const off = !place.active || !sector.active;
    const tipId = `places-del-tip-${id}`;
    return `<tr class="pp-content-row pp-places-sector${off ? " pp-places-row--off" : ""}" data-places-sector-row="${id}">
      <td>${switchMarkup("s", sector, `${sector.name} (${place.name})`, !place.active)}</td>
      <td><button type="button" class="pp-pro-doc-link pp-places-sector__name" data-places-edit-sector="${id}">${escape(sector.name)}</button></td>
      <td>${sector.code ? `<span class="pp-places-code" title="Código de integração">${escape(sector.code)}</span>` : '<span class="text-muted">—</span>'}</td>
      <td>${escape(sector.paymentRule || "Padrão")}</td>
      <td>${sector.gfa ? '<span class="pp-docs-required">Sim</span>' : '<span class="text-muted">Não</span>'}</td>
      <td class="text-right"><span class="pp-pro-actions pp-pro-actions--icons">
        ${
          sector.active
            ? `<span class="pp-tooltip pp-tooltip--end"><button type="button" class="pp-pro-icon-btn" aria-disabled="true" aria-label="Apagar: ${escape(sector.name)}" aria-describedby="${tipId}" data-places-delete-blocked><pp-icon type="tools" name="delete" tone="solid" color="currentColor" class="size-4"></pp-icon></button><span role="tooltip" id="${tipId}" class="pp-tooltip__bubble">Só é possível apagar um setor desativado</span></span>`
            : iconButton(`data-places-delete="s:${id}"`, `Apagar: ${sector.name}`, "tools", "delete")
        }
        ${iconButton(`data-places-edit-sector="${id}"`, `Editar: ${sector.name}`, "tools", "edit", " pp-pro-icon-btn--edit")}
      </span></td>
    </tr>`;
  }

  const addRow = (place) =>
    place.active
      ? `<tr class="pp-places-add-row"><td></td><td colspan="5"><button type="button" class="pp-places-add-sector" data-places-add-sector="${escape(place.id)}"><pp-icon type="tools" name="plus" class="size-4"></pp-icon>Adicionar setor em ${escape(place.name)}</button></td></tr>`
      : "";

  function render() {
    const query = normalize(search.value.trim());
    let shownPlaces = 0;
    const html = places
      .map((place) => {
        const placeMatch = !query || normalize(`${place.name} ${place.code} ${place.city} ${place.street} ${place.district}`).includes(query);
        const sectorMatches = query ? place.sectors.filter((sector) => normalize(`${sector.name} ${sector.code}`).includes(query)) : [];
        if (!placeMatch && !sectorMatches.length) return "";
        shownPlaces += 1;
        /* Achou só pelos setores: abre o local com os setores encontrados. */
        const onlySectors = !placeMatch;
        const open = onlySectors || expanded.has(place.id);
        return placeRow(place, onlySectors ? sectorMatches : place.sectors, open);
      })
      .join("");
    body.innerHTML = html;
    empty.hidden = shownPlaces > 0;
    const sectorCount = places.reduce((total, place) => total + place.sectors.length, 0);
    const off = places.filter((place) => !place.active).length;
    summary.innerHTML = query
      ? `<strong>${number(shownPlaces)}</strong> de ${number(places.length)} ${places.length === 1 ? "local" : "locais"}`
      : `<strong>${number(places.length)}</strong> ${places.length === 1 ? "local" : "locais"} · ${sectorsLabel(sectorCount)}${off ? ` · ${number(off)} ${off === 1 ? "local desativado" : "locais desativados"}` : ""}`;
    const allOpen = places.length > 0 && places.every((place) => expanded.has(place.id));
    $("[data-places-expand-all-label]").textContent = allOpen ? "Recolher todos" : "Abrir todos";
    $("[data-places-expand-all-icon]").setAttribute("name", allOpen ? "chevronRight" : "chevronDown");
    expandAllButton.dataset.open = String(allOpen);
  }
  search.addEventListener("input", render);
  expandAllButton.addEventListener("click", () => {
    const open = expandAllButton.dataset.open !== "true";
    places.forEach((place) => (open ? expanded.add(place.id) : expanded.delete(place.id)));
    render();
  });

  const refocus = (selector) => body.querySelector(selector)?.focus();

  /* Ativado: vale na hora. */
  body.addEventListener("change", (event) => {
    const input = event.target.closest?.("[data-places-active]");
    if (!input) return;
    const [kind, id] = input.dataset.placesActive.split(/:(.*)/s);
    if (kind === "l") {
      const place = placeById(id);
      place.active = input.checked;
      save();
      render();
      showToast(`${place.name} ${place.active ? "ativado" : "desativado"}.${place.active ? "" : " Os setores dele ficam travados."}`);
    } else {
      const { sector } = sectorById(id);
      sector.active = input.checked;
      save();
      render();
      showToast(`Setor ${sector.name} ${sector.active ? "ativado" : "desativado"}.`);
    }
    refocus(`[data-places-active="${CSS.escape(input.dataset.placesActive)}"]`);
  });

  body.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const toggle = target.closest("[data-places-toggle]");
    if (toggle) {
      const id = toggle.dataset.placesToggle;
      expanded.has(id) ? expanded.delete(id) : expanded.add(id);
      render();
      return refocus(`[data-places-toggle="${CSS.escape(id)}"]`);
    }
    const edit = target.closest("[data-places-edit]");
    if (edit) return openPlace(edit.dataset.placesEdit);
    const addSector = target.closest("[data-places-add-sector]");
    if (addSector) return openSector({ placeId: addSector.dataset.placesAddSector });
    const editSector = target.closest("[data-places-edit-sector]");
    if (editSector) return openSector({ sectorId: editSector.dataset.placesEditSector });
    const remove = target.closest("[data-places-delete]");
    if (remove) return askDelete(remove.dataset.placesDelete);
  });

  /* ------------------------------------------------------------ apagar */
  const deleteModal = $("#places-delete-modal");
  function askDelete(key) {
    const [kind, id] = key.split(/:(.*)/s);
    const isPlace = kind === "l";
    const { place, sector } = isPlace ? { place: placeById(id) } : sectorById(id);
    if (!place) return;
    const opener = document.activeElement;
    $("[data-places-delete-title]", deleteModal).textContent = isPlace ? "Apagar local" : "Apagar setor";
    $("[data-places-delete-text]", deleteModal).innerHTML = isPlace
      ? `Tem certeza que deseja apagar <strong>${escape(place.name)}</strong>${place.sectors.length ? ` e ${place.sectors.length === 1 ? "o setor dele" : `os ${place.sectors.length} setores dele`}` : ""}?`
      : `Tem certeza que deseja apagar o setor <strong>${escape(sector.name)}</strong> de ${escape(place.name)}?`;
    $("[data-places-delete-scope]", deleteModal).textContent = isPlace ? "deste local" : "deste setor";
    $("[data-places-delete-hint]", deleteModal).hidden = !isPlace || !place.active;
    $("[data-places-delete-disable]", deleteModal).hidden = !isPlace || !place.active;
    deleteModal.returnValue = "";
    deleteModal.showModal();
    deleteModal.addEventListener(
      "close",
      () => {
        const value = deleteModal.returnValue;
        if (value === "disable") {
          place.active = false;
          save();
          render();
          showToast(`${place.name} desativado.`);
          return refocus(`[data-places-active="l:${CSS.escape(place.id)}"]`);
        }
        if (value !== "ok") return opener?.isConnected && opener.focus();
        const before = JSON.stringify(places);
        if (isPlace) places = places.filter((item) => item.id !== place.id);
        else place.sectors = place.sectors.filter((item) => item.id !== sector.id);
        save();
        render();
        search.focus();
        showToast(isPlace ? `Local apagado: ${place.name}.` : `Setor apagado: ${sector.name}.`, {
          action: {
            label: "Desfazer",
            onClick: () => {
              places = JSON.parse(before);
              save();
              render();
              showToast(isPlace ? `${place.name} voltou.` : `Setor ${sector.name} voltou.`);
            },
          },
        });
      },
      { once: true }
    );
  }

  /* ---------------------------------------------------- local: modal */
  const modal = $("#places-modal");
  const form = $("[data-places-form]");
  const errorBox = $("[data-places-error]");
  const mapLink = $("[data-places-map]");
  const FIELDS = ["code", "name", "cep", "street", "number", "complement", "district", "uf", "city", "timezone", "notes", "lat", "lng"];
  const REQUIRED = { name: "o nome", street: "a rua", number: "o número", district: "o bairro", uf: "a UF", city: "a cidade" };
  $("[data-places-uf]").append(new Option("UF", ""), ...UFS.map((uf) => new Option(uf, uf)));
  $("[data-places-timezone]").append(...TIMEZONES.map(([value, label]) => new Option(label, value)));
  let editingPlace = null;
  let placeOpener = null;

  const coord = (value) => String(value || "").trim().replace(",", ".");
  const validCoord = (value, limit) => value === "" || (/^-?\d{1,3}(\.\d+)?$/.test(value) && Math.abs(Number(value)) <= limit);
  function syncMap() {
    const lat = coord(form.elements.lat.value);
    const lng = coord(form.elements.lng.value);
    const ok = lat && lng && validCoord(lat, 90) && validCoord(lng, 180);
    if (ok) mapLink.href = `https://www.google.com/maps?q=${lat},${lng}`;
    else mapLink.removeAttribute("href");
    mapLink.setAttribute("aria-disabled", String(!ok));
  }
  form.querySelectorAll("[data-places-coord]").forEach((input) => input.addEventListener("input", syncMap));
  /* Colar "lat, long" (como o Google Maps copia) em qualquer um dos dois. */
  form.querySelectorAll("[data-places-coord]").forEach((input) =>
    input.addEventListener("paste", (event) => {
      const text = event.clipboardData?.getData("text") || "";
      const match = text.match(/(-?\d{1,3}(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:[.,]\d+)?)/);
      if (!match) return;
      event.preventDefault();
      form.elements.lat.value = match[1].replace(",", ".");
      form.elements.lng.value = match[2].replace(",", ".");
      syncMap();
      showToast("Coordenadas coladas: latitude e longitude preenchidas.");
    })
  );
  $("[data-places-cep]").addEventListener("input", (event) => {
    const digits = event.target.value.replace(/\D/g, "").slice(0, 8);
    event.target.value = digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
  });

  function openPlace(id = null) {
    const place = id ? placeById(id) : null;
    editingPlace = place;
    placeOpener = document.activeElement;
    $("[data-places-modal-title]").textContent = place ? place.name : "Adicionar local";
    $("[data-places-modal-sub]").textContent = place ? `Alterar local · ${sectorsLabel(place.sectors.length)}` : "Novo local";
    $("[data-places-submit-label]").textContent = place ? "Salvar alterações" : "Adicionar local";
    const values = place || { uf: "MS", timezone: "America/Campo_Grande" };
    FIELDS.forEach((field) => (form.elements[field].value = values[field] || ""));
    errorBox.hidden = true;
    form.querySelectorAll("[aria-invalid]").forEach((field) => field.removeAttribute("aria-invalid"));
    syncMap();
    syncSelects(form);
    modal.showModal();
    $(".pp-modal__body", modal).scrollTop = 0;
    form.elements.name.focus();
  }
  $("[data-places-add]").addEventListener("click", () => openPlace());
  $("[data-places-close]").addEventListener("click", () => modal.close());
  $("[data-places-cancel]").addEventListener("click", () => modal.close());
  modal.addEventListener("close", () => placeOpener?.isConnected && placeOpener.focus());

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = Object.fromEntries(FIELDS.map((field) => [field, String(form.elements[field].value || "").trim()]));
    data.lat = coord(data.lat);
    data.lng = coord(data.lng);
    const errors = [];
    const invalid = [];
    const missing = Object.keys(REQUIRED).filter((field) => !data[field]);
    if (missing.length) {
      errors.push(`Preencha ${missing.map((field) => REQUIRED[field]).join(", ").replace(/, ([^,]*)$/, " e $1")}.`);
      invalid.push(...missing.map((field) => form.elements[field]));
    }
    if (data.name && places.some((place) => place !== editingPlace && normalize(place.name) === normalize(data.name))) {
      errors.push("Já existe um local com esse nome.");
      invalid.push(form.elements.name);
    }
    if (data.cep && !/^\d{5}-\d{3}$/.test(data.cep)) {
      errors.push("O CEP precisa ter 8 números.");
      invalid.push(form.elements.cep);
    }
    if (!validCoord(data.lat, 90) || !validCoord(data.lng, 180) || Boolean(data.lat) !== Boolean(data.lng)) {
      errors.push("Informe latitude (-90 a 90) e longitude (-180 a 180), os dois juntos, com ponto decimal.");
      invalid.push(form.elements.lat, form.elements.lng);
    }
    form.querySelectorAll("[aria-invalid]").forEach((field) => field.removeAttribute("aria-invalid"));
    invalid.forEach((field) => field.setAttribute("aria-invalid", "true"));
    errorBox.textContent = errors.join(" ");
    errorBox.hidden = !errors.length;
    if (errors.length) return invalid[0]?.focus();

    let id;
    if (editingPlace) {
      Object.assign(editingPlace, data);
      id = editingPlace.id;
    } else {
      id = newId("pl");
      places.push({ id, ...data, active: true, sectors: [] });
      expanded.add(id);
    }
    const added = !editingPlace;
    save();
    placeOpener = null;
    modal.close();
    search.value = "";
    render();
    refocus(added ? `[data-places-add-sector="${CSS.escape(id)}"]` : `[data-places-edit="${CSS.escape(id)}"]`);
    showToast(added ? `Local adicionado: ${data.name}. Agora adicione os setores dele.` : `Local salvo: ${data.name}.`);
  });

  /* ---------------------------------------------------- setor: modal */
  const sectorModal = $("#places-sector-modal");
  const sectorForm = $("[data-places-sector-form]");
  const sectorError = $("[data-places-sector-error]");
  $("[data-places-sector-rule]").append(...PAYMENT_RULES.map((rule) => new Option(rule, rule)));
  let sectorTarget = null;
  let sectorOpener = null;

  function openSector({ placeId, sectorId }) {
    const found = sectorId ? sectorById(sectorId) : { place: placeById(placeId) };
    if (!found.place) return;
    sectorTarget = found;
    sectorOpener = document.activeElement;
    const sector = found.sector;
    $("[data-places-sector-title]").textContent = sector ? "Editar setor" : "Adicionar setor";
    $("[data-places-sector-place]").textContent = found.place.name;
    $("[data-places-sector-submit-label]").textContent = sector ? "Salvar alterações" : "Adicionar setor";
    sectorForm.elements.name.value = sector?.name || "";
    sectorForm.elements.code.value = sector?.code || "";
    sectorForm.elements.paymentRule.value = sector?.paymentRule || PAYMENT_RULES[0];
    sectorForm.querySelectorAll('input[name="gfa"]').forEach((input) => (input.checked = input.value === (sector?.gfa ? "sim" : "nao")));
    sectorError.hidden = true;
    sectorForm.querySelectorAll("[aria-invalid]").forEach((field) => field.removeAttribute("aria-invalid"));
    syncSelects(sectorForm);
    sectorModal.showModal();
    sectorForm.elements.name.focus();
  }
  $("[data-places-sector-close]").addEventListener("click", () => sectorModal.close());
  $("[data-places-sector-cancel]").addEventListener("click", () => sectorModal.close());
  sectorModal.addEventListener("close", () => sectorOpener?.isConnected && sectorOpener.focus());

  sectorForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const { place, sector } = sectorTarget;
    const name = sectorForm.elements.name.value.trim();
    let error = "";
    if (!name) error = "Informe o nome do setor.";
    else if (place.sectors.some((item) => item !== sector && normalize(item.name) === normalize(name))) error = `Já existe um setor com esse nome em ${place.name}.`;
    sectorForm.elements.name.toggleAttribute("aria-invalid", Boolean(error));
    sectorError.textContent = error;
    sectorError.hidden = !error;
    if (error) return sectorForm.elements.name.focus();
    const data = {
      name,
      code: sectorForm.elements.code.value.trim(),
      paymentRule: sectorForm.elements.paymentRule.value,
      gfa: sectorForm.querySelector('input[name="gfa"]:checked')?.value === "sim",
    };
    let id;
    if (sector) {
      Object.assign(sector, data);
      id = sector.id;
    } else {
      id = newId("se");
      place.sectors.push({ id, ...data, active: true });
    }
    expanded.add(place.id);
    save();
    sectorOpener = null;
    sectorModal.close();
    search.value = "";
    render();
    refocus(`[data-places-edit-sector="${CSS.escape(id)}"]`);
    showToast(sector ? `Setor salvo: ${name}.` : `Setor adicionado em ${place.name}: ${name}.`);
  });

  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) return;
    try {
      places = JSON.parse(event.newValue) || seed();
    } catch {
      places = seed();
    }
    render();
  });

  render();
})();
