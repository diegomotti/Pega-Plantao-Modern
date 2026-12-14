/* Modal "Alterar selecionados" (edição em massa) compartilhado entre as
   escalas. Carregue depois do shift-modal.js (usa as abas e o "Anunciar"
   dele) e antes do script da página:

     <script src="/shift-modal.js"></script>
     <script src="/mass-shift-modal.js"></script>
     <script src="/weekly-schedule.js"></script>  (ou monthly-schedule.js)

   O HTML do modal fica aqui e é inserido no fim do <body>. A página abre com
   openMassEdit(items) e informa, por massShiftHooks, as opções das listas,
   onde estão e onde salvar as alterações de cada plantão, e o que fazer ao
   terminar (sair do modo de edição em massa). */
const MASS_SHIFT_MODAL_HTML = String.raw`<!-- Edição em massa: "Alterar selecionados" na barra do local -->
<dialog id="mass-shift-modal" class="pp-modal pp-shift-modal pp-mass-modal" aria-labelledby="mass-shift-title" aria-describedby="mass-shift-count">
  <form id="mass-shift-form" class="pp-modal__layout">
    <div class="pp-modal__header pp-shift-header">
      <div class="pp-shift-title-group">
        <pp-icon type="services" name="duty" class="size-8"></pp-icon>
        <div>
          <h2 id="mass-shift-title" class="pp-shift-title font-red-hat-display">Alterar plantões em massa</h2>
          <div class="flex items-center gap-1">
            <p id="mass-shift-count" class="text-sm font-medium text-muted" data-mass-modal-count></p>
          </div>
        </div>
      </div>
      <div class="pp-shift-header-actions">
        <button type="submit" class="pp-btn">
          <pp-icon type="ui" name="circleCheck" class="size-5"></pp-icon>Atualizar plantões
        </button>
      </div>
      <button type="button" class="pp-modal__close" aria-label="Fechar" data-mass-modal-close>
        <pp-icon type="appbar" name="modalClose" class="size-6"></pp-icon>
      </button>
    </div>
    <div class="pp-shift-content scrollbar-slim">
      <nav class="pp-shift-nav" aria-label="Seções da edição em massa">
        <button type="button" class="pp-nav-item pp-shift-nav-item" aria-current="page" data-shift-section="informacoes">
          <pp-icon type="modalProfessionals" name="info" class="size-5"></pp-icon><span>Informações</span>
        </button>
        <button type="button" class="pp-nav-item pp-shift-nav-item" data-shift-section="detalhes">
          <pp-icon type="modalProfessionals" name="medic" class="size-5"></pp-icon><span>Detalhes</span>
        </button>
        <button type="button" class="pp-nav-item pp-shift-nav-item" data-shift-section="produtividade">
          <pp-icon type="services" name="productivity" class="size-5"></pp-icon><span>Produtividade</span>
        </button>
        <button type="button" class="pp-nav-item pp-shift-nav-item" data-shift-section="habilidades">
          <pp-icon type="modalProfessionals" name="ability" class="size-5"></pp-icon><span>Habilidades</span>
        </button>
        <button type="button" class="pp-nav-item pp-shift-nav-item" data-shift-section="anunciar">
          <pp-icon type="sidebar" name="announce" class="size-5"></pp-icon><span>Anunciar</span>
        </button>
      </nav>
      <div class="pp-shift-panel">
        <div data-shift-panel="informacoes">
          <!-- Aviso de como funciona a edição em massa: fecha no X e volta a
               aparecer na próxima abertura do modal. -->
          <div class="pp-shift-notice" data-mass-notice>
            <p>
              Cada campo mostra o valor comum dos plantões selecionados.<br>
              Campos com "Diferentes…" (ou caixas marcadas pela metade) mantêm o valor de cada plantão;<br>
              Altere-os para aplicar o mesmo valor a todos.
            </p>
            <button type="button" class="pp-shift-notice__close" title="Fechar aviso" aria-label="Fechar aviso" data-mass-notice-close>
              <pp-icon type="appbar" name="modalClose" class="size-4"></pp-icon>
            </button>
          </div>
          <section class="pp-shift-section">
            <h3>Configure o Setor, Tipo e Valor:</h3>
            <div class="pp-shift-box pp-shift-settings">
              <div class="pp-mass-field" data-mass-field="sector">
                    <div class="pp-field">
                      <label for="mass-sector" class="pp-select-label">Setor</label>
                      <select id="mass-sector" name="sector" class="pp-select" disabled title="Mover plantões entre setores ainda não está disponível."></select>
                    </div>
                    <button type="button" class="pp-mass-reset" title="Manter os valores atuais" aria-label="Manter os valores atuais de Setor" data-mass-reset hidden>
                      <pp-icon type="tools" name="clear" class="size-5" color="red" tone="solid"></pp-icon>
                    </button>
                  </div>
              <div class="pp-mass-field" data-mass-field="type">
                    <div class="pp-field">
                      <label for="mass-type" class="pp-select-label">Tipo</label>
                      <select id="mass-type" name="type" class="pp-select" data-color-select></select>
                    </div>
                    <button type="button" class="pp-mass-reset" title="Manter os valores atuais" aria-label="Manter os valores atuais de Tipo" data-mass-reset hidden>
                      <pp-icon type="tools" name="clear" class="size-5" color="red" tone="solid"></pp-icon>
                    </button>
                  </div>
            </div>
          </section>
          <section class="pp-shift-section">
            <h3>Informe a duração em dias e horas:</h3>
            <div class="pp-shift-box pp-mass-duration">
              <div class="pp-mass-field" data-mass-field="start">
                    <label class="pp-field w-24"><span>Início</span><input id="mass-start" name="start" type="text" autocomplete="off" inputmode="numeric" maxlength="5" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" title="Use o formato 19:00" /></label>
                    <button type="button" class="pp-mass-reset" title="Manter os valores atuais" aria-label="Manter os valores atuais de Início" data-mass-reset hidden>
                      <pp-icon type="tools" name="clear" class="size-5" color="red" tone="solid"></pp-icon>
                    </button>
                  </div>
              <div class="pp-mass-field" data-mass-field="end">
                    <label class="pp-field w-24"><span>Fim</span><input id="mass-end" name="end" type="text" autocomplete="off" inputmode="numeric" maxlength="5" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" title="Use o formato 19:00" /></label>
                    <button type="button" class="pp-mass-reset" title="Manter os valores atuais" aria-label="Manter os valores atuais de Fim" data-mass-reset hidden>
                      <pp-icon type="tools" name="clear" class="size-5" color="red" tone="solid"></pp-icon>
                    </button>
                  </div>
              <label class="pp-field w-24"><span>Duração</span><input id="mass-duration" type="text" readonly tabindex="-1" /></label>
              <div class="pp-mass-field" data-mass-field="value">
                    <label class="pp-field w-28"><span>Valor (R$)</span><input id="mass-value" name="value" type="text" autocomplete="off" inputmode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" title="Use um número, ex.: 1250,00" /></label>
                    <button type="button" class="pp-mass-reset" title="Manter os valores atuais" aria-label="Manter os valores atuais de Valor" data-mass-reset hidden>
                      <pp-icon type="tools" name="clear" class="size-5" color="red" tone="solid"></pp-icon>
                    </button>
                  </div>
              <label class="pp-field w-40"><span>Data</span><input id="mass-date" type="text" readonly tabindex="-1" title="A data de cada plantão não muda na edição em massa." /></label>
            </div>
          </section>
          <section class="pp-shift-section">
            <h3>Selecione o(s) profissional(is) para estes plantões:</h3>
            <div class="pp-shift-box pp-shift-professionals">
              <div class="pp-shift-professional-row">
                <div class="pp-mass-field flex-1" data-mass-field="fixedName">
                    <div class="pp-professional-actions" data-professional-for="mass-fixed-professional">
                  <button type="button" class="pp-btn pp-btn--outline pp-btn--icon" title="Habilidades do profissional fixo: abre a aba Habilidades" aria-label="Habilidades do profissional fixo (abre a aba Habilidades)" data-professional-skills-tab>
                      <pp-icon type="modalProfessionals" name="ability" class="size-5"></pp-icon>
                  </button>
                </div>
                <div class="pp-field">
                      <label for="mass-fixed-professional" class="pp-select-label">Profissional fixo</label>
                      <select id="mass-fixed-professional" name="fixed-professional" class="pp-select"></select>
                    </div>
                    <span class="pp-tooltip">
                      <button type="button" class="pp-tooltip__trigger" aria-label="Informações do profissional fixo" aria-describedby="mass-fixed-professional-tip">
                        <pp-icon type="tools" name="info" class="size-5" aria-hidden="true"></pp-icon>
                      </button>
                      <span role="tooltip" id="mass-fixed-professional-tip" class="pp-tooltip__bubble">Se houver, coloque o profissional fixo dessa escala. Vale para todos os plantões selecionados.</span>
                    </span>
                    <button type="button" class="pp-mass-reset" title="Manter os valores atuais" aria-label="Manter os valores atuais de Profissional fixo" data-mass-reset hidden>
                      <pp-icon type="tools" name="clear" class="size-5" color="red" tone="solid"></pp-icon>
                    </button>
                  </div>
                <div class="pp-mass-field w-60" data-mass-field="situation">
                    <div class="pp-field">
                      <label for="mass-situation" class="pp-select-label">Situação</label>
                      <select id="mass-situation" name="situation" class="pp-select"></select>
                    </div>
                    <button type="button" class="pp-mass-reset" title="Manter os valores atuais" aria-label="Manter os valores atuais de Situação" data-mass-reset hidden>
                      <pp-icon type="tools" name="clear" class="size-5" color="red" tone="solid"></pp-icon>
                    </button>
                  </div>
              </div>
              <div class="pp-shift-professional-row">
                <div class="pp-mass-field flex-1" data-mass-field="name">
                    <div class="pp-professional-actions" data-professional-for="mass-professional">
                  <button type="button" class="pp-btn pp-btn--outline pp-btn--icon" title="Habilidades do profissional de plantão: abre a aba Habilidades" aria-label="Habilidades do profissional de plantão (abre a aba Habilidades)" data-professional-skills-tab>
                      <pp-icon type="modalProfessionals" name="ability" class="size-5"></pp-icon>
                  </button>
                </div>
                <div class="pp-field">
                      <label for="mass-professional" class="pp-select-label">Profissional de plantão</label>
                      <select id="mass-professional" name="shift-professional" class="pp-select"></select>
                    </div>
                    <!-- --end: o campo ocupa a linha toda, o ícone fica na borda direita. -->
                    <span class="pp-tooltip pp-tooltip--end">
                      <button type="button" class="pp-tooltip__trigger" aria-label="Informações do profissional de plantão" aria-describedby="mass-professional-tip">
                        <pp-icon type="tools" name="info" class="size-5" aria-hidden="true"></pp-icon>
                      </button>
                      <span role="tooltip" id="mass-professional-tip" class="pp-tooltip__bubble">Profissional que fará os plantões selecionados.</span>
                    </span>
                    <button type="button" class="pp-mass-reset" title="Manter os valores atuais" aria-label="Manter os valores atuais de Profissional de plantão" data-mass-reset hidden>
                      <pp-icon type="tools" name="clear" class="size-5" color="red" tone="solid"></pp-icon>
                    </button>
                  </div>
              </div>
            </div>
          </section>
        </div>

        <div data-shift-panel="detalhes" hidden>
          <p class="pp-mass-hint">Os registros de entrada e saída são de cada plantão e não mudam na edição em massa.</p>
          <div class="pp-shift-details">
            <section class="pp-shift-section">
              <h3><label for="mass-other-info">Outras informações:</label></h3>
              <div class="pp-shift-box">
                <div class="pp-mass-field pp-mass-field--top" data-mass-field="otherInfo">
                  <textarea id="mass-other-info" name="other-info" rows="5" class="pp-textarea" aria-describedby="mass-other-info-hint"></textarea>
                  <button type="button" class="pp-mass-reset" title="Manter os valores atuais" aria-label="Manter os valores atuais de Outras informações" data-mass-reset hidden>
                    <pp-icon type="tools" name="clear" class="size-5" color="red" tone="solid"></pp-icon>
                  </button>
                </div>
                <p id="mass-other-info-hint" class="pp-shift-hint">
                  <pp-icon type="tools" name="eyeOpen" aria-hidden="true"></pp-icon>
                  Os profissionais também visualizam o conteúdo deste campo.
                </p>
              </div>
            </section>
            <section class="pp-shift-section">
              <h3><label for="mass-internal-note">Observação interna:</label></h3>
              <div class="pp-shift-box">
                <div class="pp-mass-field pp-mass-field--top" data-mass-field="internalNote">
                  <textarea id="mass-internal-note" name="internal-note" rows="5" class="pp-textarea" aria-describedby="mass-internal-note-hint"></textarea>
                  <button type="button" class="pp-mass-reset" title="Manter os valores atuais" aria-label="Manter os valores atuais de Observação interna" data-mass-reset hidden>
                    <pp-icon type="tools" name="clear" class="size-5" color="red" tone="solid"></pp-icon>
                  </button>
                </div>
                <p id="mass-internal-note-hint" class="pp-shift-hint">
                  <pp-icon type="tools" name="lock" aria-hidden="true"></pp-icon>
                  Apenas empresas e coordenadores visualizam o conteúdo deste campo.
                </p>
              </div>
            </section>
          </div>
        </div>

        <div data-shift-panel="produtividade" hidden>
          <section class="pp-shift-section">
            <h3>Opções de produtividade para o(s) profissional(is):</h3>
            <div class="pp-shift-box pp-shift-list">
              <div class="pp-shift-list-row" data-mass-field="displacement">
                <label class="flex items-center gap-3">
                  <span class="pp-check"><input type="checkbox" name="productivity-displacement" class="sr-only" /><pp-icon type="ui" name="check" stroke-width="3"></pp-icon></span>
                  <span>01 - Deslocamento</span>
                </label>
                <span class="ml-auto"><button type="button" class="pp-mass-reset" title="Manter os valores atuais" aria-label="Manter os valores atuais de 01 - Deslocamento" data-mass-reset hidden>
                    <pp-icon type="tools" name="clear" class="size-5" color="red" tone="solid"></pp-icon>
                  </button></span>
              </div>
              <div class="pp-shift-list-row" data-mass-field="exams">
                <label for="mass-productivity-exams">02 - Exames laudados</label>
                <label class="pp-field pp-shift-qty">
                  <span>Quantidade</span>
                  <input id="mass-productivity-exams" type="number" name="productivity-exams" min="0" step="1" inputmode="numeric" />
                </label>
                <button type="button" class="pp-mass-reset" title="Manter os valores atuais" aria-label="Manter os valores atuais de 02 - Exames laudados" data-mass-reset hidden>
                    <pp-icon type="tools" name="clear" class="size-5" color="red" tone="solid"></pp-icon>
                  </button>
              </div>
            </div>
          </section>
        </div>

        <div data-shift-panel="habilidades" hidden>
          <section class="pp-shift-section">
            <h3>Compare as habilidades dos profissionais:</h3>
            <div class="pp-shift-box pp-shift-list overflow-x-auto">
              <table class="pp-shift-table pp-shift-skills">
                <thead><tr data-skills-head></tr></thead>
                <tbody data-skills-body></tbody>
              </table>
              <p class="pp-shift-empty" data-skills-empty></p>
            </div>
          </section>
        </div>

        <div data-shift-panel="anunciar" hidden>
          <section class="pp-shift-section">
            <div class="mb-3 flex items-center gap-2" data-mass-field="announce">
              <label class="pp-shift-announce-toggle">
                <span class="pp-check"><input id="mass-announce" type="checkbox" name="announce" class="sr-only" /><pp-icon type="ui" name="check" stroke-width="3"></pp-icon></span>
                Permitir candidatura dos seguintes grupos de profissionais:
              </label>
              <button type="button" class="pp-mass-reset" title="Manter os valores atuais" aria-label="Manter os valores atuais de Permitir candidatura" data-mass-reset hidden>
                    <pp-icon type="tools" name="clear" class="size-5" color="red" tone="solid"></pp-icon>
                  </button>
            </div>
            <fieldset id="mass-announce-fields" class="p-0 pp-shift-announce" data-mass-field="groups" disabled>
              <legend class="sr-only">Grupos, locais e setores que podem se candidatar</legend>
              <div class="flex items-center gap-1.5">
                <div class="pp-field flex-1">
                  <label for="mass-announce-search" class="pp-select-label">Buscar</label>
                  <input id="mass-announce-search" type="search" placeholder="Digite o nome do grupo, local ou setor" />
                </div>
                <button type="button" class="pp-mass-reset" title="Manter os valores atuais" aria-label="Manter os valores atuais de Grupos que podem se candidatar" data-mass-reset hidden>
                    <pp-icon type="tools" name="clear" class="size-5" color="red" tone="solid"></pp-icon>
                  </button>
              </div>
              <!-- Mesmos itens do "Anunciar" do plantão (copiados pelo weekly-schedule.js). -->
              <ul class="pp-shift-announce-list scrollbar-slim" id="mass-announce-list"></ul>
              <p id="mass-announce-empty" class="pp-shift-empty" hidden>Nenhum grupo, local ou setor encontrado.</p>
            </fieldset>
          </section>
        </div>
      </div>
    </div>
  </form>
</dialog>`;

if (!document.querySelector("#mass-shift-modal")) {
  document.body.insertAdjacentHTML("beforeend", MASS_SHIFT_MODAL_HTML);
}

/* A página substitui. item = { sector, date, ref, shift }. */
const massShiftHooks = {
  sectors: () => [],
  professionals: () => [],
  /* Alterações já salvas do plantão (o mesmo objeto que save recebe). */
  previous: () => undefined,
  save() {},
  /* Depois de aplicar: a página sai do modo e redesenha. */
  done() {},
};

/* ----------------------------------- "Alterar selecionados" (modal em massa) */
/* Cada campo começa com o valor comum dos plantões selecionados ou, quando
   eles diferem, com "Diferentes … selecionados" (= manter o valor de cada um).
   As listas mostram primeiro os valores presentes na seleção e depois as
   demais opções. Só os campos alterados são aplicados; a vassoura ao lado do
   campo volta ao valor inicial. Setor e Data só informam (mover plantões de
   setor ou de dia não faz parte da edição em massa). */
const massModal = document.querySelector("#mass-shift-modal");
const massForm = document.querySelector("#mass-shift-form");

/** Campos aplicáveis: chave no plantão, valor atual e opções da lista. */
const MASS_FIELDS = {
  sector: { mixed: "Diferentes setores selecionados", get: (item) => item.sector, options: () => massShiftHooks.sectors() },
  type: {
    mixed: "Diferentes tipos selecionados",
    get: (item) => item.shift.type || "Plantão",
    options: () => Array.from(document.querySelector("#shift-type").options, (option) => option.value),
    color: (value) => Array.from(document.querySelector("#shift-type").options).find((option) => option.value === value)?.dataset.color,
    form: "type",
  },
  fixedName: {
    mixed: "Diferentes profissionais selecionados",
    get: (item) => item.shift.fixedName || item.shift.name,
    options: () => massShiftHooks.professionals(),
    form: "fixed-professional",
  },
  situation: {
    mixed: "Diferentes situações selecionadas",
    get: (item) => item.shift.situation,
    options: () => Array.from(document.querySelector("#shift-situation").options, (option) => option.value),
    form: "situation",
  },
  name: {
    mixed: "Diferentes profissionais selecionados",
    get: (item) => item.shift.name,
    options: () => massShiftHooks.professionals(),
    form: "shift-professional",
  },
  start: { get: (item) => item.shift.start, form: "start-time" },
  end: { get: (item) => item.shift.end, form: "end-time" },
  value: { get: (item) => String(item.shift.value ?? 1250), form: "value" },
};
let massItems = [];

const massControl = (name) => massForm.querySelector(`[data-mass-field="${name}"] :is(select, input)`);
const uniqueValues = (name) => [...new Set(massItems.map(MASS_FIELDS[name].get))];

function fillMassSelect(name) {
  const field = MASS_FIELDS[name];
  const select = massControl(name);
  const present = uniqueValues(name);
  const others = [...new Set(field.options())].filter((value) => !present.includes(value));
  const option = (value, text = value) => {
    const element = new Option(text, value);
    const color = field.color?.(value);
    if (color) element.dataset.color = color;
    return element;
  };
  const group = (text) => {
    const element = new Option(text, "");
    element.disabled = true;
    element.dataset.selectGroup = "";
    return element;
  };
  select.replaceChildren(
    ...(present.length > 1 ? [option("", field.mixed)] : []),
    group("Nos plantões selecionados"),
    ...present.map((value) => option(value)),
    ...(others.length ? [group("Outras opções"), ...others.map((value) => option(value))] : [])
  );
  select.value = present.length > 1 ? "" : present[0];
  select.dataset.initial = select.value;
}

function fillMassInput(name) {
  const input = massControl(name);
  const present = uniqueValues(name);
  input.value = present.length > 1 ? "" : present[0].replace(".", ",");
  input.placeholder = present.length > 1 ? "Diferentes" : "";
  input.dataset.initial = input.value;
}

function minutesOf(time) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

function updateMassDuration() {
  const start = minutesOf(massControl("start").value);
  const end = minutesOf(massControl("end").value);
  const output = massForm.querySelector("#mass-duration");
  if (start === null || end === null) {
    output.value = "";
    output.placeholder = "Diferentes";
    return;
  }
  const total = (end - start + 24 * 60) % (24 * 60) || 24 * 60;
  output.value = `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/* Abas Detalhes, Produtividade e Anunciar: os valores vêm do formulário
   salvo de cada plantão (shift.form, o mesmo do "Alterar Plantão"). */
const MASS_FORM_FIELDS = {
  otherInfo: "other-info",
  internalNote: "internal-note",
  exams: "productivity-exams",
  displacement: "productivity-displacement",
  announce: "announce",
};
const massAnnounceToggle = massForm.querySelector("#mass-announce");
const massAnnounceFields = massForm.querySelector("#mass-announce-fields");
const massAnnounceSearch = massForm.querySelector("#mass-announce-search");
const massAnnounceList = massForm.querySelector("#mass-announce-list");
/* Mesmos itens do "Anunciar" do plantão (shift-modal.js). */
massAnnounceList.innerHTML = document.querySelector("#shift-announce-list").innerHTML;

const formOf = (item) => item.shift.form || {};
const massGroupInputs = () => [...massAnnounceList.querySelectorAll("input:not([data-announce-all])")];

/* Controles de um campo (o "Todos" e a busca são derivados, ficam de fora). */
function massFieldControls(wrapper) {
  return [...wrapper.querySelectorAll("select[name], textarea[name], input[name]:not([type='search']):not([readonly]):not([data-announce-all])")];
}

/* Checkbox: "true", "false" ou "mixed" (marcado pela metade = diferentes). */
const controlState = (control) =>
  control.type === "checkbox" ? (control.indeterminate ? "mixed" : String(control.checked)) : control.value;

function setControlState(control, state) {
  if (control.type === "checkbox") {
    control.checked = state === "true";
    control.indeterminate = state === "mixed";
  } else {
    control.value = state;
  }
}

function fillMassText(control, values, mixedPlaceholder) {
  const present = [...new Set(values)];
  control.value = present.length > 1 ? "" : present[0];
  control.placeholder = present.length > 1 ? mixedPlaceholder : "";
  control.dataset.initial = control.value;
}

function fillMassCheck(input, values) {
  const all = values.every(Boolean);
  input.checked = all;
  input.indeterminate = !all && values.some(Boolean);
  input.dataset.initial = controlState(input);
}

function syncMassAnnounce() {
  massAnnounceFields.disabled = !(massAnnounceToggle.checked || massAnnounceToggle.indeterminate);
}

function syncMassResets() {
  massForm.querySelectorAll("[data-mass-field]").forEach((wrapper) => {
    wrapper.querySelector("[data-mass-reset]").hidden = massFieldControls(wrapper).every(
      (control) => controlState(control) === control.dataset.initial
    );
  });
}

function renderMassSkills() {
  const names = (name) => {
    const value = massControl(name).value;
    return value ? [value] : uniqueValues(name).filter(Boolean);
  };
  renderSkillsTable(
    massModal,
    [
      { role: "Profissional fixo", names: names("fixedName") },
      { role: "Profissional de plantão", names: names("name") },
    ],
    "Os plantões selecionados não têm profissionais para comparar."
  );
}

function selectMassSection(section) {
  massModal.querySelectorAll("[data-shift-section]").forEach((button) => {
    if (button.dataset.shiftSection === section) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  massModal.querySelectorAll("[data-shift-panel]").forEach((panel) => {
    panel.hidden = panel.dataset.shiftPanel !== section;
  });
  if (section === "habilidades") renderMassSkills();
}

massModal.querySelectorAll("[data-shift-section]").forEach((button) => {
  button.addEventListener("click", () => selectMassSection(button.dataset.shiftSection));
});
massAnnounceToggle.addEventListener("change", syncMassAnnounce);
massAnnounceList.addEventListener("change", (event) => onAnnounceListChange(massAnnounceList, event));
massAnnounceSearch.addEventListener("input", () =>
  filterAnnounceList(massAnnounceList, massAnnounceSearch, massForm.querySelector("#mass-announce-empty"))
);

/* Abre o modal para os plantões selecionados na página: items =
   [{ sector, date (AAAA-MM-DD), ref, shift }]. */
function openMassEdit(items) {
  massItems = items.filter((item) => item.shift);
  if (!massItems.length) return;
  massModal.querySelector("[data-mass-notice]").hidden = false;

  ["sector", "type", "fixedName", "situation", "name"].forEach(fillMassSelect);
  ["start", "end", "value"].forEach(fillMassInput);
  const dates = [...new Set(massItems.map((item) => item.date))];
  const dateInput = massForm.querySelector("#mass-date");
  dateInput.value = dates.length > 1 ? "" : new Date(`${dates[0]}T00:00`).toLocaleDateString("pt-BR");
  dateInput.placeholder = "Diferentes datas";
  massModal.querySelector("[data-mass-modal-count]").textContent =
    `${massItems.length} ${massItems.length === 1 ? "plantão selecionado" : "plantões selecionados"}`;

  const differentTexts = "Diferentes textos nos plantões selecionados. O que você escrever aqui substitui o de todos.";
  fillMassText(massForm.querySelector("#mass-other-info"), massItems.map((item) => formOf(item)["other-info"] ?? ""), differentTexts);
  fillMassText(massForm.querySelector("#mass-internal-note"), massItems.map((item) => formOf(item)["internal-note"] ?? ""), differentTexts);
  fillMassText(massForm.querySelector("#mass-productivity-exams"), massItems.map((item) => formOf(item)["productivity-exams"] ?? ""), "Diferentes");
  const checked = (name, value) => (item) => (formOf(item)[name] ?? []).some((saved) => value === undefined || saved === value);
  fillMassCheck(massForm.querySelector('[name="productivity-displacement"]'), massItems.map(checked("productivity-displacement")));
  fillMassCheck(massAnnounceToggle, massItems.map(checked("announce")));
  massGroupInputs().forEach((input) => fillMassCheck(input, massItems.map(checked("announce-groups", input.value))));
  syncAnnounceAll(massAnnounceList);
  syncMassAnnounce();
  massAnnounceSearch.value = "";
  filterAnnounceList(massAnnounceList, massAnnounceSearch, massForm.querySelector("#mass-announce-empty"));
  selectMassSection("informacoes");
  updateMassDuration();
  syncMassResets();
  syncSelects(massForm);
  massModal.showModal();
}

massModal.querySelector("[data-mass-notice-close]").addEventListener("click", () => {
  massModal.querySelector("[data-mass-notice]").hidden = true;
  massModal.querySelector('[data-shift-section="informacoes"]')?.focus();
});
massModal.querySelector("[data-mass-modal-close]").addEventListener("click", () => massModal.close());

massForm.addEventListener("input", () => {
  updateMassDuration();
  syncMassResets();
});
massForm.addEventListener("change", syncMassResets);

massForm.addEventListener("click", (event) => {
  const reset = event.target instanceof Element ? event.target.closest("[data-mass-reset]") : null;
  if (!reset) return;
  const wrapper = reset.closest("[data-mass-field]");
  const controls = massFieldControls(wrapper);
  controls.forEach((control) => setControlState(control, control.dataset.initial));
  if (controls.some((control) => control instanceof HTMLSelectElement)) syncSelects(wrapper);
  syncAnnounceAll(massAnnounceList);
  syncMassAnnounce();
  updateMassDuration();
  syncMassResets();
  const [control] = controls;
  (control instanceof HTMLSelectElement ? control.closest("[data-select]")?.querySelector("[data-select-trigger]") : control)?.focus();
});

massForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const changes = {};
  /* Setor diferente move os plantões para ele (a página decide como). */
  for (const name of ["sector", "type", "fixedName", "situation", "name", "start", "end", "value"]) {
    const control = massControl(name);
    if (control.value === control.dataset.initial || control.value === "") continue;
    changes[name] = name === "value" ? Number(control.value.replace(",", ".")) : control.value;
  }
  /* Detalhes, Produtividade e Anunciar: entram no formulário salvo. */
  const formChanges = {};
  for (const [name, formName] of Object.entries(MASS_FORM_FIELDS)) {
    const [control] = massFieldControls(massForm.querySelector(`[data-mass-field="${name}"]`));
    if (controlState(control) === control.dataset.initial) continue;
    formChanges[formName] = control.type === "checkbox" ? (control.checked ? [control.value] : []) : control.value;
  }
  /* Grupos do anúncio: só os itens alterados; os "Diferentes" ficam como estão. */
  const groupChanges = massGroupInputs()
    .filter((input) => controlState(input) !== input.dataset.initial)
    .map((input) => [input.value, input.checked]);
  if (!Object.keys(changes).length && !Object.keys(formChanges).length && !groupChanges.length) {
    showToast("Nenhum campo foi alterado.", { tone: "warning" });
    return;
  }
  const groupValues = massGroupInputs().map((input) => input.value);
  /* Registro no histórico de cada plantão (shift-modal.js): aba, rótulo e
     antes → depois de cada campo alterado aqui. */
  const infoTab = plainText(document.querySelector('#create-shift-modal [data-shift-section="informacoes"]')) || "Informações";
  const massLabel = (name) => plainText(massForm.querySelector(`[data-mass-field="${name}"] label`)) || name;
  const shown = (name, value) =>
    value === undefined || value === null || value === "" ? "—" : name === "value" ? currency.format(Number(value)) : String(value);
  const formShown = (value) => (Array.isArray(value) ? (value.length ? (value.length === 1 && value[0] === "on" ? "Sim" : value.join(", ")) : "Não") : value || "—");
  const formTab = (formName) => {
    const control = document.querySelector(`#create-shift-modal [name="${formName}"]`);
    return (control && historyTabName(control)) || infoTab;
  };
  const groupLabel = (value) => {
    const input = massGroupInputs().find((candidate) => candidate.value === value);
    return plainText(input?.closest("label")) || value;
  };
  for (const item of massItems) {
    const previous = massShiftHooks.previous(item) || {};
    const next = { ...previous, ...changes };
    const before = item.shift || {};
    const history = [
      ...Object.entries(changes).map(([name, value]) => ({
        tab: infoTab,
        label: massLabel(name),
        before: shown(name, MASS_FIELDS[name].get(item)),
        after: shown(name, value),
      })),
      ...Object.entries(formChanges).map(([formName, value]) => ({
        tab: formTab(formName),
        label: shiftFieldLabel(formName),
        before: formShown(before.form?.[formName]),
        after: formShown(value),
      })),
      ...groupChanges.map(([value, on]) => ({
        tab: formTab("announce-groups"),
        label: `Anúncio: ${groupLabel(value)}`,
        before: on ? "Não" : "Sim",
        after: on ? "Sim" : "Não",
      })),
    ].filter((change) => change.before !== change.after);
    next.history = recordShiftHistory(before.history, { title: "Alterado em massa", kind: "mass", changes: history });
    /* O "Alterar Plantão" individual restaura o formulário salvo (form): os
       campos alterados aqui também são atualizados nele. */
    if (previous.form || Object.keys(formChanges).length || groupChanges.length) {
      next.form = { ...previous.form, ...formChanges };
      for (const [name, value] of Object.entries(changes)) next.form[MASS_FIELDS[name].form] = String(value);
      if (groupChanges.length) {
        const groups = new Set(next.form["announce-groups"] ?? []);
        for (const [value, on] of groupChanges) on ? groups.add(value) : groups.delete(value);
        const ordered = groupValues.filter((value) => groups.has(value));
        next.form["announce-groups"] = ordered.length === groupValues.length ? ["todos", ...ordered] : ordered;
      }
    }
    massShiftHooks.save(item, next);
  }
  const count = massItems.length;
  massModal.close();
  massShiftHooks.done();
  showToast(
    changes.sector
      ? `${count} ${count === 1 ? "plantão movido" : "plantões movidos"} para ${changes.sector}.`
      : `${count} ${count === 1 ? "plantão atualizado" : "plantões atualizados"} com sucesso!`
  );
});
