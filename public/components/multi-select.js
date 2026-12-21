/* Seleção múltipla com checkboxes (padrão novo: o Lumen ainda não tem um
   componente para isso). Usa a aparência do pp-select (campo e lista aberta)
   com um pp-check em cada opção.

     <div class="relative">
       <label for="busca-setores" class="pp-select-label">Setor(es)</label>
       <select id="busca-setores" multiple data-multi-select data-placeholder="Todos">
         <optgroup label="HMPP - Hospital e Maternidade Pega Plantão">
           <option>Setor Omar Philips</option>…
         </optgroup>
       </select>
     </div>

   O <select multiple> continua guardando os valores (form, FormData,
   selectedOptions). O campo mostra o placeholder sem nada marcado, "Todos"
   com tudo marcado, o nome com um só ou "N selecionados". A lista tem busca,
   "Selecionar todos" (só as opções visíveis na busca) e cabeçalhos para os
   <optgroup>. Cada <optgroup> com mais de uma opção começa com "Todos os
   setores", que marca ou desmarca as opções daquele grupo (traço quando só
   parte está marcada); data-group-all-label="…" no select troca o texto e
   data-group-all="false" tira a linha (os dois também valem num <optgroup>,
   só para ele). data-color="…" na <option> mostra
   a bolinha de cor. O rodapé
   tem "Recolher", que fecha a lista.
   Altura automática: a lista abre para baixo ou, se couber mais, para
   cima, e cabe no espaço da janela; só as opções rolam, então a busca,
   "Selecionar todos" e "Recolher" ficam sempre à vista (telas baixas).
   Para mudar os valores por código, altere option.selected e dispare
   "change" no select: o campo se atualiza.
   Teclado: Enter/Espaço/↓ abre; ↑/↓ percorrem; Espaço/Enter marca; Esc fecha. */
(() => {
  let openRoot = null;
  let nextId = 0;
  const normalize = (text) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

  function checkMarkup() {
    return '<span class="pp-check" aria-hidden="true"><pp-icon type="ui" name="check" stroke-width="3"></pp-icon></span>';
  }

  function enhance(select) {
    if (!(select instanceof HTMLSelectElement) || !select.multiple || select.dataset.multiSelectReady) return;
    select.dataset.multiSelectReady = "";
    if (!select.id) select.id = `pp-multi-select-${(nextId += 1)}`;
    const root = select.parentElement;
    root.classList.add("pp-multi-select");
    const label = select.labels[0];
    const placeholder = select.dataset.placeholder || "Todos";
    const groupAll = select.dataset.groupAll !== "false";
    const groupAllLabel = select.dataset.groupAllLabel || "Todos os setores";

    select.classList.add("sr-only");
    select.tabIndex = -1;
    select.setAttribute("aria-hidden", "true");

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.id = `${select.id}-trigger`;
    trigger.className = "pp-select pp-multi-select__trigger";
    trigger.setAttribute("aria-haspopup", "listbox");
    trigger.setAttribute("aria-expanded", "false");
    trigger.setAttribute("aria-controls", `${select.id}-menu`);
    const value = document.createElement("span");
    trigger.append(value);
    if (label) {
      label.htmlFor = trigger.id;
      if (!label.id) label.id = `${select.id}-label`;
      trigger.setAttribute("aria-labelledby", `${label.id} ${trigger.id}`);
    }

    const chevron = document.createElement("pp-icon");
    chevron.setAttribute("type", "ui");
    chevron.setAttribute("name", "chevronDown");
    chevron.setAttribute("stroke-width", "2.4");
    chevron.className = "pointer-events-none absolute top-1/2 right-2 size-4 -translate-y-1/2 text-gray-500 transition-transform duration-200";

    const menu = document.createElement("div");
    menu.id = `${select.id}-menu`;
    menu.className = "pp-select-menu pp-multi-select__menu";
    menu.hidden = true;
    const search = document.createElement("input");
    search.type = "search";
    search.className = "pp-select-search";
    search.placeholder = "Buscar";
    search.autocomplete = "off";
    search.setAttribute("aria-label", "Filtrar opções");
    const all = document.createElement("button");
    all.type = "button";
    all.className = "pp-multi-select__all";
    all.innerHTML = `${checkMarkup()}<span>Selecionar todos</span>`;
    const list = document.createElement("ul");
    list.className = "pp-select-list";
    list.setAttribute("role", "listbox");
    list.setAttribute("aria-multiselectable", "true");
    if (label) list.setAttribute("aria-labelledby", label.id);
    const empty = document.createElement("p");
    empty.className = "pp-select-empty";
    empty.textContent = "Nenhum resultado encontrado.";
    empty.hidden = true;
    /* Rodapé: "Recolher" fecha a lista (as escolhas já ficam guardadas). */
    const footer = document.createElement("div");
    footer.className = "pp-multi-select__footer";
    const collapse = document.createElement("button");
    collapse.type = "button";
    collapse.className = "pp-multi-select__collapse";
    collapse.innerHTML =
      '<pp-icon type="ui" name="chevronDown" stroke-width="2.4" class="size-3.5 rotate-180" aria-hidden="true"></pp-icon>Recolher';
    footer.append(collapse);
    menu.append(search, all, list, empty, footer);
    root.append(trigger, chevron, menu);

    /* items: as opções de verdade; groupRows: os "Todos os setores" de cada
       grupo; rows: tudo o que o teclado percorre. */
    const items = () => Array.from(list.querySelectorAll('[role="option"][data-index]'));
    const visibleItems = () => items().filter((item) => !item.hidden);
    const groupRows = () => Array.from(list.querySelectorAll('[role="option"][data-group]'));
    const visibleRows = () => Array.from(list.querySelectorAll('[role="option"]')).filter((item) => !item.hidden);
    const groupItems = (row) => items().filter((item) => item.dataset.inGroup === row.dataset.group);

    function build() {
      const rows = [];
      Array.from(select.children).forEach((child, groupIndex) => {
        const isGroup = child instanceof HTMLOptGroupElement;
        const options = isGroup ? Array.from(child.children) : [child];
        if (isGroup) {
          const header = document.createElement("li");
          header.className = "pp-select-group";
          header.setAttribute("role", "presentation");
          header.textContent = child.label;
          rows.push(header);
          /* O <optgroup> pode trocar o texto (data-group-all-label) ou tirar
             a linha (data-group-all="false") só para ele. */
          const rowLabel = child.dataset.groupAllLabel || groupAllLabel;
          if (groupAll && child.dataset.groupAll !== "false" && options.filter((option) => option instanceof HTMLOptionElement).length > 1) {
            const row = document.createElement("li");
            row.className = "pp-select-option pp-multi-select__option pp-multi-select__group-all";
            row.id = `${select.id}-group-${groupIndex}`;
            row.dataset.group = String(groupIndex);
            row.tabIndex = -1;
            row.setAttribute("role", "option");
            row.setAttribute("aria-label", `${rowLabel}: ${child.label}`);
            row.innerHTML = `${checkMarkup()}<span class="truncate">${rowLabel}</span>`;
            rows.push(row);
          }
        }
        options.forEach((option) => {
          if (!(option instanceof HTMLOptionElement)) return;
          const item = document.createElement("li");
          item.className = "pp-select-option pp-multi-select__option";
          item.id = `${select.id}-option-${option.index}`;
          item.dataset.index = String(option.index);
          if (isGroup) item.dataset.inGroup = String(groupIndex);
          item.tabIndex = -1;
          item.setAttribute("role", "option");
          item.innerHTML = checkMarkup();
          if (option.dataset.color) {
            const dot = document.createElement("span");
            dot.className = "pp-select-dot";
            dot.style.backgroundColor = option.dataset.color;
            dot.setAttribute("aria-hidden", "true");
            item.append(dot);
          }
          const text = document.createElement("span");
          text.className = "truncate";
          text.textContent = option.textContent.trim();
          item.append(text);
          rows.push(item);
        });
      });
      list.replaceChildren(...rows);
    }

    function sync() {
      const selected = Array.from(select.selectedOptions);
      const total = select.options.length;
      value.textContent =
        selected.length === 0 ? placeholder : selected.length === total ? "Todos" : selected.length === 1 ? selected[0].textContent.trim() : `${selected.length} selecionados`;
      trigger.classList.toggle("pp-multi-select__trigger--empty", selected.length === 0);
      trigger.title = selected.length > 1 && selected.length < total ? selected.map((option) => option.textContent.trim()).join(", ") : "";
      items().forEach((item) => item.setAttribute("aria-selected", String(select.options[Number(item.dataset.index)].selected)));
      groupRows().forEach((row) => {
        const members = groupItems(row);
        const checked = members.filter((item) => item.getAttribute("aria-selected") === "true").length;
        row.setAttribute("aria-selected", String(checked === members.length));
        row.toggleAttribute("data-mixed", checked > 0 && checked < members.length);
      });
      const visible = visibleItems();
      const checked = visible.filter((item) => item.getAttribute("aria-selected") === "true").length;
      all.setAttribute("aria-pressed", checked === 0 ? "false" : checked === visible.length ? "true" : "mixed");
      all.lastElementChild.textContent = search.value.trim() ? "Selecionar resultados" : "Selecionar todos";
      all.hidden = visible.length === 0;
      trigger.disabled = select.disabled;
    }

    function changed() {
      select.dispatchEvent(new Event("change", { bubbles: true }));
    }

    function filter() {
      const term = normalize(search.value.trim());
      let count = 0;
      items().forEach((item) => {
        item.hidden = Boolean(term) && !normalize(item.textContent).includes(term);
        if (!item.hidden) count += 1;
      });
      list.querySelectorAll(".pp-select-group").forEach((header) => (header.hidden = Boolean(term)));
      groupRows().forEach((row) => (row.hidden = Boolean(term)));
      empty.hidden = count > 0;
      sync();
    }

    function open() {
      if (!menu.hidden || select.disabled) return;
      if (openRoot && openRoot !== root) openRoot.ppMultiSelectClose();
      build();
      search.value = "";
      filter();
      menu.hidden = false;
      trigger.setAttribute("aria-expanded", "true");
      chevron.classList.add("rotate-180");
      place();
      openRoot = root;
      search.focus();
    }

    /* Lado e altura máxima a partir do espaço livre na janela (8px de folga).
       Dentro de um modal, o espaço conta só até as bordas do corpo do modal
       (que corta o que passa dele), para a lista não abrir para cima e
       sumir atrás do cabeçalho. */
    const GAP = 8;
    const MIN_HEIGHT = 180;
    function place() {
      menu.classList.remove("pp-select-menu--above", "pp-select-menu--right");
      menu.style.maxHeight = "";
      const natural = menu.getBoundingClientRect();
      const field = trigger.getBoundingClientRect();
      const clip = trigger.closest("dialog")?.querySelector(".pp-modal__body")?.getBoundingClientRect();
      const top = clip ? Math.max(clip.top, 0) : 0;
      const bottom = clip ? Math.min(clip.bottom, window.innerHeight) : window.innerHeight;
      const below = bottom - field.bottom - GAP;
      const above = field.top - top - GAP;
      const up = natural.height > below && above > below;
      if (up) menu.classList.add("pp-select-menu--above");
      menu.style.maxHeight = `${Math.max(MIN_HEIGHT, Math.floor(up ? above : below))}px`;
      if (natural.right > window.innerWidth - GAP) menu.classList.add("pp-select-menu--right");
    }
    window.addEventListener("resize", () => {
      if (!menu.hidden) place();
    });

    function close(focusTrigger = false) {
      if (menu.hidden) return;
      menu.hidden = true;
      trigger.setAttribute("aria-expanded", "false");
      chevron.classList.remove("rotate-180");
      if (openRoot === root) openRoot = null;
      if (focusTrigger) trigger.focus();
    }
    root.ppMultiSelectClose = () => close();

    function toggleItem(item) {
      if (item.dataset.group !== undefined) {
        const members = groupItems(item);
        const value = members.some((member) => member.getAttribute("aria-selected") !== "true");
        members.forEach((member) => (select.options[Number(member.dataset.index)].selected = value));
        sync();
        changed();
        return;
      }
      const option = select.options[Number(item.dataset.index)];
      option.selected = !option.selected;
      sync();
      changed();
    }

    trigger.addEventListener("click", () => (menu.hidden ? open() : close()));
    collapse.addEventListener("click", () => close(true));
    trigger.addEventListener("keydown", (event) => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        open();
      }
    });
    search.addEventListener("input", filter);
    all.addEventListener("click", () => {
      const visible = visibleItems();
      const select_ = visible.some((item) => item.getAttribute("aria-selected") !== "true");
      visible.forEach((item) => (select.options[Number(item.dataset.index)].selected = select_));
      sync();
      changed();
    });
    list.addEventListener("click", (event) => {
      const item = event.target instanceof Element ? event.target.closest('[role="option"]') : null;
      if (item) toggleItem(item);
    });
    menu.addEventListener("keydown", (event) => {
      const visible = visibleRows();
      const index = visible.indexOf(document.activeElement);
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        close(true);
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        visible[Math.min(index + 1, visible.length - 1)]?.focus();
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        if (index <= 0) search.focus();
        else visible[index - 1].focus();
      } else if ((event.key === " " || event.key === "Enter") && index >= 0) {
        event.preventDefault();
        toggleItem(visible[index]);
      } else if (event.key === "Enter" && document.activeElement === search) {
        event.preventDefault();
      }
    });
    root.addEventListener("focusout", (event) => {
      if (event.relatedTarget instanceof Node && root.contains(event.relatedTarget)) return;
      if (event.relatedTarget) close();
    });
    select.addEventListener("change", sync);
    build();
    sync();
  }

  document.addEventListener("pointerdown", (event) => {
    if (openRoot && event.target instanceof Node && !openRoot.contains(event.target)) openRoot.ppMultiSelectClose();
  });

  window.ppMultiSelect = { enhance };
  document.querySelectorAll("select[multiple][data-multi-select]").forEach(enhance);
})();
