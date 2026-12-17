/* Credenciamento › Documentos (credenciamento/documentos.html).

   Como a tela atual (alpha.pegaplantao.com.br/Documentos): todos os
   documentos de todos os profissionais numa lista paginada (30 por página),
   com filtros de vencimento (de/até), profissional, classificação, situação
   (por padrão "Aguardando análise"), local-setor, nome do documento e
   obrigatório. Os filtros valem ao clicar em Filtrar.

   Cada linha abre o mesmo modal do documento da aba Documentos do
   profissional (document-modal.js). Aqui aprovar, recusar ou enviar já fica
   salvo no profissional (professionals-data.js), sem precisar abrir o
   cadastro. O nome do profissional leva ao cadastro dele. */

(() => {
  const PAGE_SIZE = 30;
  const {
    DOC_STATUS, DOC_STATUS_INFO, DOC_REQUIRED, ALL_MEMBERSHIPS, KIND_LABEL,
    membershipKind, membershipLabel, normalizeDocument, initialsOf, escape, normalize, brDate, number,
  } = ProData;
  const $ = (selector, root = document) => root.querySelector(selector);

  const filtersForm = $("[data-docs-filters]");
  const fields = {
    from: $("[data-docs-from]"),
    to: $("[data-docs-to]"),
    person: $("[data-docs-person]"),
    category: $("[data-docs-category]"),
    status: $("[data-docs-status]"),
    group: $("[data-docs-group]"),
    name: $("[data-docs-name]"),
    required: $("[data-docs-required]"),
  };
  const tableBody = $("[data-docs-body]");
  const emptyMessage = $("[data-docs-empty]");
  const summary = $("[data-docs-summary]");
  const pagination = $("[data-docs-pagination]");
  const scrollArea = $("[data-docs-scroll]");

  /* ------------------------------------------------------------ linhas */
  /* Uma linha por documento de cada profissional, já normalizado (arquivo,
     envio, validade). Mais recentes primeiro; não enviados no fim. */
  let rows = [];
  function buildRows() {
    rows = ProData.people.flatMap((person) =>
      (person.documents || []).map((raw) => {
        const doc = normalizeDocument(raw, person.name);
        return { key: `${person.id}|${doc.id}`, person, doc, required: DOC_REQUIRED.has(doc.title) };
      })
    );
    rows.sort((a, b) => (b.doc.sentAt || "").localeCompare(a.doc.sentAt || "") || a.person.name.localeCompare(b.person.name, "pt-BR"));
  }

  /* ----------------------------------------------------------- filtros */
  function fillFilters() {
    fields.person.replaceChildren(new Option("Todos os profissionais", ""), ...ProData.people.map((person) => new Option(person.name, person.id)));
    const categories = [...new Set(rows.map((row) => row.doc.category))].sort((a, b) => a.localeCompare(b, "pt-BR"));
    fields.category.replaceChildren(new Option("Todas", ""), ...categories.map((category) => new Option(category, category)));
    /* Mesma lista da aba Grupos e do filtro de Profissionais. */
    fields.group.replaceChildren(
      new Option("Todos os locais, setores e grupos", ""),
      ...ALL_MEMBERSHIPS.map((id) => {
        const kind = membershipKind(id);
        const option = new Option(membershipLabel(id), id);
        option.dataset.tag = KIND_LABEL[kind];
        if (kind !== "grupo") option.dataset.tagTone = kind;
        if (kind === "setor") option.dataset.indent = "";
        return option;
      })
    );
    syncSelects(filtersForm);
  }

  const readFilters = () => ({
    from: fields.from.value,
    to: fields.to.value,
    person: fields.person.value,
    category: fields.category.value,
    status: fields.status.value,
    group: fields.group.value,
    name: normalize(fields.name.value.trim()),
    required: fields.required.value,
  });
  let applied = null;
  let results = [];
  let page = 1;

  function matches(row, filter) {
    const { doc, person } = row;
    if (filter.from || filter.to) {
      /* Com período, só documentos que vencem dentro dele. */
      if (!doc.validity) return false;
      if (filter.from && doc.validity < filter.from) return false;
      if (filter.to && doc.validity > filter.to) return false;
    }
    if (filter.person && person.id !== filter.person) return false;
    if (filter.category && doc.category !== filter.category) return false;
    if (filter.status && doc.status !== filter.status) return false;
    if (filter.group && !(person.memberships || []).includes(filter.group)) return false;
    if (filter.name && !normalize(doc.title).includes(filter.name)) return false;
    if (filter.required && row.required !== (filter.required === "sim")) return false;
    return true;
  }

  function applyFilters({ keepPage = false } = {}) {
    results = rows.filter((row) => matches(row, applied));
    if (!keepPage) page = 1;
    render();
  }

  filtersForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (fields.from.value && fields.to.value && fields.to.value < fields.from.value) {
      showToast("O fim do período não pode ser antes do início.", { tone: "error" });
      fields.to.focus();
      return;
    }
    applied = readFilters();
    applyFilters();
  });
  $("[data-docs-types]").addEventListener("click", () =>
    showToast("A página Tipos de documentos ainda não existe no protótipo.", { tone: "info" })
  );
  $("[data-docs-print]").addEventListener("click", () => window.print());

  /* Linha de filtros rolável (como em Relatórios): a rolagem cortaria as
     listas dos selects, que abrem abaixo do campo. Enquanto uma lista está
     aberta nessa linha, ela fica fixa na tela, presa ao campo, e acompanha a
     rolagem da linha e da página. */
  const filterRow = $("[data-docs-filter-row]");
  function placeFilterMenu(menu) {
    const anchor = menu.parentElement.getBoundingClientRect();
    menu.style.position = "fixed";
    menu.style.width = `${anchor.width}px`;
    if (menu.classList.contains("pp-select-menu--above")) {
      menu.style.top = "auto";
      menu.style.bottom = `${window.innerHeight - anchor.top + 1}px`;
    } else {
      menu.style.bottom = "auto";
      menu.style.top = `${anchor.bottom + 1}px`;
    }
    if (menu.classList.contains("pp-select-menu--right")) {
      menu.style.left = "auto";
      menu.style.right = `${window.innerWidth - anchor.right}px`;
    } else {
      menu.style.right = "auto";
      menu.style.left = `${anchor.left}px`;
      /* Não deixa a lista (que pode ser mais larga que o campo) passar da
         borda direita da janela. */
      const overflow = menu.getBoundingClientRect().right - (window.innerWidth - 8);
      if (overflow > 0) menu.style.left = `${Math.max(8, anchor.left - overflow)}px`;
    }
  }
  function syncFilterMenus() {
    filterRow.querySelectorAll(".pp-select-menu").forEach((menu) => {
      if (menu.hidden) ["position", "width", "top", "bottom", "left", "right"].forEach((prop) => menu.style.removeProperty(prop));
      else placeFilterMenu(menu);
    });
  }
  new MutationObserver(syncFilterMenus).observe(filterRow, { subtree: true, attributes: true, attributeFilter: ["hidden", "class"] });
  filterRow.addEventListener("scroll", syncFilterMenus, { passive: true });
  document.addEventListener("scroll", syncFilterMenus, { passive: true, capture: true });
  window.addEventListener("resize", syncFilterMenus);

  /* ------------------------------------------------------------- lista */
  const pageCount = () => Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const sentAtText = (iso) => (iso ? `${brDate(iso.slice(0, 10))} · ${iso.slice(11, 16)}` : "—");

  function rowMarkup({ key, person, doc, required }) {
    const [label, tone] = DOC_STATUS[doc.status];
    const sent = Boolean(doc.fileName);
    return `<tr class="pp-search-row" data-docs-row="${escape(key)}">
      <td>
        <span class="pp-search-pro">
          <span class="pp-search-avatar" aria-hidden="true">${initialsOf(person.name)}</span>
          <a class="pp-search-open pp-docs-person" href="/usuarios/profissionais/${encodeURIComponent(person.id)}" title="Abrir o cadastro de ${escape(person.name)}">${escape(person.name)}</a>
        </span>
      </td>
      <td><button type="button" class="pp-pro-doc-link" data-docs-open="${escape(key)}">${escape(doc.title)}</button></td>
      <td class="text-muted">${escape(doc.category)}</td>
      <td>${doc.validity ? brDate(doc.validity) : '<span class="text-muted">Não</span>'}</td>
      <td>${required ? '<span class="pp-docs-required">Sim</span>' : '<span class="text-muted">Não</span>'}</td>
      <td><span class="pp-pro-doc-status"><pp-icon type="documents" name="${DOC_STATUS_INFO[doc.status][0]}" aria-hidden="true"></pp-icon><span class="pp-search-tag pp-search-tag--${tone}">${label}</span></span></td>
      <td class="text-muted">${sentAtText(doc.sentAt)}</td>
      <td class="text-right"><span class="pp-pro-actions pp-pro-doc-actions">
        <button type="button" class="pp-btn pp-btn--md pp-btn--outline" ${sent ? `data-docs-open="${escape(key)}"` : `data-docs-send="${escape(key)}"`}>${sent ? "Ver" : "Enviar"}</button>
      </span></td>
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
    summary.innerHTML = results.length
      ? `Exibindo <strong>${number(start + 1)}–${number(Math.min(start + PAGE_SIZE, results.length))}</strong> de <strong>${number(results.length)}</strong> ${results.length === 1 ? "documento" : "documentos"}`
      : "Nenhum documento encontrado";
  }

  function goToPage(value) {
    page = Math.min(Math.max(value, 1), pageCount());
    render();
    scrollArea.scrollTo({ top: 0, behavior: "smooth" });
    pagination.querySelector('[aria-current="page"]')?.focus({ preventScroll: true });
  }
  pagination.addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest("[data-page]") : null;
    if (button && !button.disabled) goToPage(Number(button.dataset.page));
  });
  pagination.addEventListener("keydown", (event) => {
    const input = event.target instanceof HTMLInputElement && event.target.matches("[data-page-jump]") ? event.target : null;
    if (!input || event.key !== "Enter") return;
    event.preventDefault();
    const value = Number(input.value);
    if (Number.isInteger(value) && value >= 1 && value <= pageCount()) goToPage(value);
    else showToast(`Digite uma página de 1 a ${pageCount()}.`, { tone: "error" });
  });

  /* ------------------------------------------------------------ modal */
  /* O modal altera uma cópia do documento; ao confirmar, a cópia entra no
     profissional e fica salva na hora. */
  function openRow(key, mode) {
    const row = rows.find((item) => item.key === key);
    if (!row) return;
    const copy = structuredClone(row.doc);
    DocumentModal.open(copy, {
      mode,
      personName: row.person.name,
      onCommit: ({ doc, message }) => {
        const person = ProData.peopleById.get(row.person.id);
        if (!person) return;
        const documents = (person.documents || []).map((item) => (item.id === doc.id ? doc : normalizeDocument(item, person.name)));
        ProData.savePerson({ ...person, documents });
        refresh({ keepPage: true });
        showToast(message);
        tableBody.querySelector(`[data-docs-row="${CSS.escape(key)}"] [data-docs-open], [data-docs-row="${CSS.escape(key)}"] .pp-pro-doc-link`)?.focus({ preventScroll: true });
      },
    });
  }
  tableBody.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target || target.closest("a")) return;
    const send = target.closest("[data-docs-send]");
    if (send) return openRow(send.dataset.docsSend, "send");
    const open = target.closest("[data-docs-open]");
    if (open) return openRow(open.dataset.docsOpen, "view");
    /* Clicar na linha também abre o documento (ou o envio, se não enviado). */
    const row = target.closest("[data-docs-row]");
    if (!row) return;
    const item = rows.find((candidate) => candidate.key === row.dataset.docsRow);
    if (item) openRow(item.key, item.doc.fileName ? "view" : "send");
  });

  /* Recarrega as linhas (após salvar ou mudança em outra aba). */
  function refresh({ keepPage = false } = {}) {
    buildRows();
    applyFilters({ keepPage });
  }
  window.addEventListener("storage", (event) => {
    if (event.key !== ProData.STORAGE_KEY) return;
    ProData.reload();
    refresh({ keepPage: true });
  });

  buildRows();
  fillFilters();
  applied = readFilters();
  applyFilters();
})();
