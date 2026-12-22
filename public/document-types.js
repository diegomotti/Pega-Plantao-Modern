/* Credenciamento › Tipos de documentos (credenciamento/tipos-de-documentos.html).

   Como a tela atual (alpha.pegaplantao.com.br/TiposDeDocumentos): a lista
   dos tipos de documento que os profissionais enviam, com "Ativado" (liga
   e desliga na hora), título, validade, obrigatório, envio pelo
   profissional, classificação, modelo, descrição (ícone com balão) e
   opções (editar e apagar). "Adicionar tipo" e o lápis abrem o mesmo modal:
   nome, modelo (arquivo), locais e setores, classificação (ou uma nova),
   "Modelo possui variáveis?", "Profissional pode enviar?", "Possui
   validade?", "É obrigatório?" e descrição. Apagar pede confirmação e
   sugere desativar.

   Os tipos ficam em professionals-data.js (ProData.docTypes, localStorage
   "pp-tipos-documentos"). "Obrigatório" vale na página Documentos. */

(() => {
  const { DOC_CATEGORIES, PLACES, escape, normalize, number } = ProData;
  const $ = (selector, root = document) => root.querySelector(selector);

  const tableBody = $("[data-dt-body]");
  const emptyMessage = $("[data-dt-empty]");
  const summary = $("[data-dt-summary]");
  const search = $("[data-dt-search]");

  /* Classificações: as fixas e as criadas nos tipos. */
  const categories = () => [...new Set([...DOC_CATEGORIES, ...ProData.docTypes.map((type) => type.category).filter(Boolean)])];
  const yesNo = (value) => (value ? '<span class="pp-docs-required">Sim</span>' : '<span class="text-muted">Não</span>');

  /* ------------------------------------------------------------- lista */
  function rowMarkup(type) {
    const tipId = `dt-desc-${type.id}`;
    return `<tr class="pp-content-row${type.active ? "" : " pp-document--type-row--off"}" data-dt-row="${escape(type.id)}">
      <td>
        <label class="pp-document--type-switch" title="${type.active ? "Desativar" : "Ativar"}">
          <input type="checkbox" role="switch" class="sr-only" data-dt-active="${escape(type.id)}" ${type.active ? "checked" : ""} aria-label="Ativado: ${escape(type.title)}" />
          <span class="pp-document--type-switch__track" aria-hidden="true"><span class="pp-document--type-switch__thumb"></span></span>
        </label>
      </td>
      <td><button type="button" class="pp-pro-doc-link" data-dt-edit="${escape(type.id)}">${escape(type.title)}</button></td>
      <td>${yesNo(type.validity)}</td>
      <td>${yesNo(type.required)}</td>
      <td>${yesNo(type.professionalCanSend)}</td>
      <td class="text-muted">${escape(type.category || "—")}</td>
      <td>${type.template ? `<span class="pp-docs-required" title="${escape(type.template)}">Sim</span>` : '<span class="text-muted">Não</span>'}</td>
      <td class="text-center">
        <span class="pp-tooltip pp-tooltip--end">
          <button type="button" class="pp-document--type-help${type.description ? "" : " pp-document--type-help--empty"}" aria-label="Descrição de ${escape(type.title)}" aria-describedby="${tipId}">
            <pp-icon type="tools" name="info" class="size-5" aria-hidden="true"></pp-icon>
          </button>
          <span role="tooltip" id="${tipId}" class="pp-tooltip__bubble w-64 whitespace-normal">${escape(type.description || "Sem descrição.")}</span>
        </span>
      </td>
      <td class="text-right"><span class="pp-pro-actions pp-pro-actions--icons">
        <button type="button" class="pp-pro-icon-btn" data-dt-delete="${escape(type.id)}" aria-label="Apagar ${escape(type.title)}" title="Apagar"><pp-icon type="tools" name="delete" tone="solid" color="currentColor" class="size-4"></pp-icon></button>
        <button type="button" class="pp-pro-icon-btn pp-pro-icon-btn--edit" data-dt-edit="${escape(type.id)}" aria-label="Editar ${escape(type.title)}" title="Editar"><pp-icon type="tools" name="edit" tone="solid" color="currentColor" class="size-4"></pp-icon></button>
      </span></td>
    </tr>`;
  }

  function render() {
    const query = normalize(search.value.trim());
    const list = ProData.docTypes.filter((type) => !query || normalize(`${type.title} ${type.category}`).includes(query));
    tableBody.innerHTML = list.map(rowMarkup).join("");
    emptyMessage.hidden = list.length > 0;
    const active = ProData.docTypes.filter((type) => type.active).length;
    summary.innerHTML = `<strong>${number(list.length)}</strong> ${list.length === 1 ? "tipo" : "tipos"}${query ? " encontrados" : ""} · ${number(active)} ${active === 1 ? "ativado" : "ativados"}`;
  }
  search.addEventListener("input", render);

  const updateType = (id, changes) => ProData.saveDocTypes(ProData.docTypes.map((type) => (type.id === id ? { ...type, ...changes } : type)));

  /* Ativado: vale na hora (como na tela atual). */
  tableBody.addEventListener("change", (event) => {
    const input = event.target.closest?.("[data-dt-active]");
    if (!input) return;
    const type = ProData.docTypes.find((item) => item.id === input.dataset.dtActive);
    updateType(type.id, { active: input.checked });
    render();
    tableBody.querySelector(`[data-dt-active="${CSS.escape(type.id)}"]`)?.focus();
    showToast(`${type.title} ${input.checked ? "ativado" : "desativado"}.`);
  });
  tableBody.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const edit = target?.closest("[data-dt-edit]");
    if (edit) return openType(edit.dataset.dtEdit);
    const remove = target?.closest("[data-dt-delete]");
    if (remove) askDelete(remove.dataset.dtDelete);
  });

  /* ------------------------------------------------------------ apagar */
  const deleteModal = $("#dt-delete-modal");
  let deleteOpener = null;
  function askDelete(id) {
    const type = ProData.docTypes.find((item) => item.id === id);
    if (!type) return;
    deleteOpener = document.activeElement;
    $("[data-dt-delete-name]", deleteModal).textContent = `“${type.title}”`;
    $("[data-dt-delete-disable]", deleteModal).hidden = !type.active;
    deleteModal.returnValue = "";
    deleteModal.showModal();
    deleteModal.addEventListener(
      "close",
      () => {
        if (deleteModal.returnValue === "ok") {
          ProData.saveDocTypes(ProData.docTypes.filter((item) => item.id !== id));
          render();
          showToast(`Tipo apagado: ${type.title}.`);
          search.focus();
          return;
        }
        if (deleteModal.returnValue === "disable") {
          updateType(id, { active: false });
          render();
          showToast(`${type.title} desativado.`);
        }
        deleteOpener?.isConnected ? deleteOpener.focus() : tableBody.querySelector(`[data-dt-delete="${CSS.escape(id)}"]`)?.focus();
      },
      { once: true }
    );
  }

  /* ------------------------------------------------- adicionar / editar */
  const modal = $("#dt-modal");
  const form = $("[data-dt-form]");
  const categorySelect = $("[data-dt-category]");
  const newCategory = $("[data-dt-new-category]");
  const placesSelect = $("[data-dt-places]");
  const errorBox = $("[data-dt-error]");
  let editingId = null;
  let template = "";
  let opener = null;

  /* Locais e setores: setores agrupados por local (vazio = todos). */
  placesSelect.replaceChildren(
    ...PLACES.map(({ place, sectors }) => {
      const group = document.createElement("optgroup");
      group.label = place;
      group.append(...sectors.map((sector) => new Option(sector, `s:${sector}`)));
      return group;
    })
  );
  /* Liga o multi-select só agora, com as opções já na lista (ele monta a
     lista uma vez, ao ligar). */
  placesSelect.setAttribute("data-multi-select", "");
  window.ppMultiSelect?.enhance(placesSelect);

  const setRadio = (name, value) => {
    form.querySelectorAll(`input[name="${name}"]`).forEach((input) => (input.checked = input.value === (value ? "sim" : "nao")));
  };
  const radio = (name) => form.querySelector(`input[name="${name}"]:checked`)?.value === "sim";

  /* Sem modelo, "Modelo possui variáveis?" fica em Não e desabilitado. */
  function syncTemplate() {
    $("[data-dt-template-name]").textContent = template || "Nenhum modelo";
    $("[data-dt-template-name]").classList.toggle("pp-document--type-template__name--set", Boolean(template));
    $("[data-dt-template-pick-label]").textContent = template ? "Substituir" : "Enviar";
    $("[data-dt-template-remove]").hidden = !template;
    form.querySelectorAll('input[name="templateHasVariables"]').forEach((input) => (input.disabled = !template));
    if (!template) setRadio("templateHasVariables", false);
  }

  function openType(id = null) {
    const type = id ? ProData.docTypes.find((item) => item.id === id) : null;
    editingId = type?.id || null;
    opener = document.activeElement;
    $("[data-dt-modal-title]").textContent = type ? "Editar tipo de documento" : "Adicionar tipo de documento";
    $("[data-dt-submit-label]").textContent = type ? "Salvar alterações" : "Adicionar novo tipo";
    form.elements.title.value = type?.title || "";
    form.elements.description.value = type?.description || "";
    categorySelect.replaceChildren(new Option("Selecione", ""), ...categories().map((category) => new Option(category, category)));
    categorySelect.value = type?.category || "";
    newCategory.value = "";
    [...placesSelect.options].forEach((option) => (option.selected = Boolean(type?.places?.includes(option.value))));
    placesSelect.dispatchEvent(new Event("change", { bubbles: true }));
    template = type?.template || "";
    setRadio("professionalCanSend", type ? type.professionalCanSend : true);
    setRadio("validity", type?.validity);
    setRadio("required", type?.required);
    setRadio("templateHasVariables", type?.templateHasVariables);
    syncTemplate();
    errorBox.hidden = true;
    form.querySelectorAll("[aria-invalid]").forEach((field) => field.removeAttribute("aria-invalid"));
    syncSelects(form);
    modal.showModal();
    form.elements.title.focus();
  }

  $("[data-dt-add]").addEventListener("click", () => openType());
  $("[data-dt-close]").addEventListener("click", () => modal.close());
  $("[data-dt-cancel]").addEventListener("click", () => modal.close());
  modal.addEventListener("close", () => {
    if (opener?.isConnected) opener.focus();
  });
  $("[data-dt-template-pick]").addEventListener("click", () => $("[data-dt-template-input]").click());
  $("[data-dt-template-input]").addEventListener("change", (event) => {
    const name = event.target.files[0]?.name;
    event.target.value = "";
    if (!name) return;
    template = name;
    syncTemplate();
  });
  $("[data-dt-template-remove]").addEventListener("click", () => {
    template = "";
    syncTemplate();
    $("[data-dt-template-pick]").focus();
  });
  /* Escrever uma classificação nova limpa a escolhida, e vice-versa. */
  newCategory.addEventListener("input", () => {
    if (newCategory.value.trim() && categorySelect.value) {
      categorySelect.value = "";
      syncSelects(form);
    }
  });
  categorySelect.addEventListener("change", () => {
    if (categorySelect.value) newCategory.value = "";
  });

  const slugId = (title) => `${ProData.slug(title)}-${Date.now().toString(36)}`;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const title = form.elements.title.value.trim();
    const category = newCategory.value.trim() || categorySelect.value;
    const errors = [];
    const invalid = [];
    if (!title) {
      errors.push("Informe o nome do documento.");
      invalid.push(form.elements.title);
    } else if (ProData.docTypes.some((type) => type.id !== editingId && normalize(type.title) === normalize(title))) {
      errors.push("Já existe um tipo com esse nome.");
      invalid.push(form.elements.title);
    }
    if (!category) {
      errors.push("Escolha uma classificação ou crie uma nova.");
      invalid.push(newCategory);
    }
    form.querySelectorAll("[aria-invalid]").forEach((field) => field.removeAttribute("aria-invalid"));
    invalid.forEach((field) => field.setAttribute("aria-invalid", "true"));
    errorBox.textContent = errors.join(" ");
    errorBox.hidden = !errors.length;
    if (errors.length) {
      invalid[0]?.focus();
      return;
    }
    const data = {
      title,
      category,
      template,
      templateHasVariables: Boolean(template) && radio("templateHasVariables"),
      professionalCanSend: radio("professionalCanSend"),
      validity: radio("validity"),
      required: radio("required"),
      places: [...placesSelect.selectedOptions].map((option) => option.value),
      description: form.elements.description.value.trim(),
    };
    if (editingId) updateType(editingId, data);
    else ProData.saveDocTypes([{ id: slugId(title), active: true, ...data }, ...ProData.docTypes]);
    const id = editingId || ProData.docTypes[0].id;
    const added = !editingId;
    opener = null;
    modal.close();
    search.value = "";
    render();
    tableBody.querySelector(`[data-dt-edit="${CSS.escape(id)}"]`)?.focus();
    showToast(added ? `Tipo adicionado: ${title}.` : `Tipo salvo: ${title}.`);
  });

  window.addEventListener("storage", (event) => {
    if (event.key !== ProData.TYPES_KEY) return;
    ProData.reloadDocTypes();
    render();
  });

  render();
})();
