/* Configurações › Grupos (configuracoes/grupos.html).

   Como a tela atual (alpha.pegaplantao.com.br/Grupos): a lista dos grupos
   com busca pelo nome (sem diferenciar acentos), adicionar, editar e apagar
   (com confirmação). O nome é obrigatório. Diferenças desta versão:
   · adicionar e editar abrem num modal pequeno, como o setor (na tela atual
     a linha vira formulário);
   · a coluna Profissionais mostra quantos estão no grupo e abre
     Usuários › Profissionais já filtrada por ele;
   · não aceita dois grupos com o mesmo nome;
   · apagar pode ser desfeito no aviso.

   Os grupos ficam em ppGroups (app.js, localStorage "pp-grupos"), de onde
   as outras páginas leem. */

(() => {
  const { escape, normalize, number } = ProData;
  const $ = (selector, root = document) => root.querySelector(selector);

  const body = $("[data-groups-body]");
  const empty = $("[data-groups-empty]");
  const summary = $("[data-groups-summary]");
  const search = $("[data-groups-search]");

  const peopleIn = (key) => ProData.people.filter((person) => person.memberships.includes(`g:${key}`)).length;
  const peopleLabel = (count) => `${number(count)} ${count === 1 ? "profissional" : "profissionais"}`;
  const groupsLabel = (count) => (count === 1 ? "grupo" : "grupos");

  /* ------------------------------------------------------------- lista */
  function row({ key, name }) {
    const id = escape(key);
    const count = peopleIn(key);
    return `<tr class="pp-content-row">
      <td><button type="button" class="pp-pro-doc-link" data-groups-edit="${id}">${escape(name)}</button></td>
      <td>${count ? `<a class="pp-pro-doc-link" href="/usuarios/profissionais?grupo=${encodeURIComponent(key)}" aria-label="Ver ${peopleLabel(count)} de ${escape(name)}">${peopleLabel(count)}</a>` : '<span class="text-muted">Nenhum</span>'}</td>
      <td class="text-right"><span class="pp-pro-actions pp-pro-actions--icons">
        <button type="button" class="pp-pro-icon-btn" data-groups-delete="${id}" aria-label="Apagar: ${escape(name)}" title="Apagar"><pp-icon type="tools" name="delete" tone="solid" color="currentColor" class="size-4"></pp-icon></button>
        <button type="button" class="pp-pro-icon-btn pp-pro-icon-btn--edit" data-groups-edit="${id}" aria-label="Editar: ${escape(name)}" title="Editar"><pp-icon type="tools" name="edit" tone="solid" color="currentColor" class="size-4"></pp-icon></button>
      </span></td>
    </tr>`;
  }

  function render() {
    const query = normalize(search.value.trim());
    const all = ppGroups.list;
    const shown = all.filter(({ name }) => normalize(name).includes(query));
    body.innerHTML = shown.map(row).join("");
    empty.hidden = shown.length > 0;
    empty.textContent = all.length ? "Nenhum grupo encontrado." : "Nenhum grupo cadastrado.";
    summary.innerHTML = query
      ? `<strong>${number(shown.length)}</strong> de ${number(all.length)} ${groupsLabel(all.length)}`
      : `<strong>${number(all.length)}</strong> ${groupsLabel(all.length)}`;
  }
  search.addEventListener("input", render);

  body.addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest("button") : null;
    if (button?.dataset.groupsEdit) openGroup(button.dataset.groupsEdit);
    else if (button?.dataset.groupsDelete) askDelete(button.dataset.groupsDelete);
  });

  /* ------------------------------------------------ adicionar / editar */
  const modal = $("#groups-modal");
  const form = $("[data-groups-form]");
  const errorBox = $("[data-groups-error]");
  const nameInput = form.elements.name;
  let editing = null;
  let opener = null;

  function showError(text) {
    errorBox.textContent = text;
    errorBox.hidden = !text;
    if (text) nameInput.setAttribute("aria-invalid", "true");
    else nameInput.removeAttribute("aria-invalid");
  }
  function openGroup(key = null) {
    editing = key;
    opener = document.activeElement;
    $("[data-groups-modal-title]").textContent = key ? "Editar grupo" : "Adicionar grupo";
    $("[data-groups-submit-label]").textContent = key ? "Salvar alterações" : "Adicionar grupo";
    nameInput.value = key ? ppGroups.nameOf(key) : "";
    showError("");
    modal.showModal();
    nameInput.focus();
  }
  $("[data-groups-add]").addEventListener("click", () => openGroup());
  modal.querySelectorAll("[data-groups-close]").forEach((button) => button.addEventListener("click", () => modal.close()));
  modal.addEventListener("close", () => opener?.isConnected && opener.focus());

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = nameInput.value.trim();
    const repeated = ppGroups.list.some((group) => group.key !== editing && normalize(group.name) === normalize(name));
    showError(!name ? "Informe o nome do grupo." : repeated ? "Já existe um grupo com esse nome." : "");
    if (!errorBox.hidden) return nameInput.focus();
    const added = !editing;
    const key = editing || ppGroups.add(name);
    if (!added) ppGroups.update(key, { name });
    opener = null;
    modal.close();
    search.value = "";
    render();
    body.querySelector(`[data-groups-edit="${CSS.escape(key)}"]`)?.focus();
    showToast(added ? `Grupo adicionado: ${name}.` : `Grupo salvo: ${name}.`);
  });

  /* ------------------------------------------------------------ apagar */
  const deleteModal = $("#groups-delete-modal");
  function askDelete(key) {
    const name = ppGroups.nameOf(key);
    const count = peopleIn(key);
    const back = document.activeElement;
    $("[data-groups-delete-text]").innerHTML = `Tem certeza que deseja apagar <strong>${escape(name)}</strong>?`;
    $("[data-groups-delete-people]").textContent = count
      ? `${peopleLabel(count)} ${count === 1 ? "sai" : "saem"} deste grupo. ${count === 1 ? "O cadastro continua" : "Os cadastros continuam"}.`
      : "Nenhum profissional está neste grupo.";
    deleteModal.returnValue = "";
    deleteModal.showModal();
    deleteModal.addEventListener(
      "close",
      () => {
        if (deleteModal.returnValue !== "ok") return back?.isConnected && back.focus();
        ppGroups.update(key, { deleted: true });
        render();
        search.focus();
        showToast(`Grupo apagado: ${name}.`, {
          action: {
            label: "Desfazer",
            onClick: () => {
              ppGroups.update(key, { deleted: false });
              render();
              showToast(`${name} voltou.`);
            },
          },
        });
      },
      { once: true }
    );
  }

  /* Outra aba mudou os grupos ou os profissionais. */
  window.addEventListener("storage", (event) => {
    if (event.key !== ppGroups.STORAGE_KEY && event.key !== ProData.STORAGE_KEY) return;
    ppGroups.reload();
    ProData.reload();
    render();
  });

  render();
})();
