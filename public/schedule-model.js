/* Escala › Modelo (Figma "Gestor e Coordenador" › Escala Modelo, nó 151:46384).

   Um modelo é a escala de N semanas de um setor, sem datas: cada plantão tem
   semana (1ª…Nª), dia (Seg → Dom), tipo, início, fim e profissional fixo.
   "Aplicar na escala" copia o modelo para a escala do setor a partir da
   segunda-feira escolhida, repetindo as semanas em sequência até a data final.

   Edição: as mudanças (nome, semanas e plantões) ficam num rascunho até
   "Salvar alterações". Trocar de setor ou de modelo, criar, duplicar ou
   apagar com alterações pendentes pede confirmação antes de descartá-las.
   Os modelos ficam no localStorage deste navegador (pp-escala-modelos).

   Reaproveita da escala semanal o "+" (.pp-weekly-add) e o cartão de plantão
   (.pp-weekly-shift / .pp-weekly-time); o sublinhado do horário usa a cor do
   tipo (--pp-model-type). */

const MODEL_STORAGE_KEY = "pp-escala-modelos";
const MODEL_MIN_WEEKS = 1;
const MODEL_MAX_WEEKS = 12;

const modelSectors = ["Clínica médica", "Pediatria", "UTI Neonatal", "Cardiologia", "Pronto-socorro"];
const modelProfessionals = [
  "Ana Beatriz Souza", "Bruno Carvalho", "Camila Rocha", "Daniel Ferreira", "Eduarda Lima",
  "Felipe Martins", "Gabriela Nunes", "Henrique Alves", "Isabela Costa", "João Pedro Ramos",
  "Larissa Mendes", "Lucas Oliveira", "Mariana Teixeira", "Mateus Barbosa", "Natália Duarte",
  "Otávio Pires", "Paula Moreira", "Rafael Cunha", "Renata Azevedo", "Sofia Ribeiro",
];

/* Mesmas cores do select "Tipo" do modal de plantão. */
const modelShiftTypes = {
  "CH Clínico": "var(--pp-palette-primary-500)",
  Plantão: "var(--pp-palette-tertiary-500)",
  Noturno: "var(--pp-palette-secondary-500)",
  "Fim de semana": "var(--pp-palette-green-500)",
};

const MODEL_DAYS = ["Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado", "Domingo"];

/* ------------------------------------------------------------------ dados */
let modelNextId = 1;
const newModelId = () => `m${Date.now().toString(36)}${(modelNextId++).toString(36)}`;

function modelHash(text) {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/* Exemplo como no Figma: 1ª e 2ª semanas preenchidas (2-1-2-1-2-1-0 plantões
   de Seg a Dom), as demais vazias. Determinístico por setor. */
function seedModels(sector) {
  const team = sectorProfessionals(sector);
  const pick = (offset) => team[offset % team.length];
  const perDay = [2, 1, 2, 1, 2, 1, 0];
  const shifts = [];
  let offset = 0;
  for (const week of [1, 2]) {
    perDay.forEach((count, day) => {
      for (let index = 0; index < count; index += 1) {
        const night = index === 0;
        shifts.push({
          id: newModelId(),
          week,
          day,
          type: night ? "Plantão" : "CH Clínico",
          start: night ? "19:00" : "07:00",
          end: night ? "07:00" : "19:00",
          professional: pick((offset += 1)),
        });
      }
    });
  }
  const weekend = [];
  for (let week = 1; week <= 4; week += 1) {
    [5, 6].forEach((day) => {
      weekend.push({ id: newModelId(), week, day, type: "Fim de semana", start: "07:00", end: "19:00", professional: pick((offset += 1)) });
      weekend.push({ id: newModelId(), week, day, type: "Noturno", start: "19:00", end: "07:00", professional: pick((offset += 1)) });
    });
  }
  return [
    { id: newModelId(), name: "Escala 12x36", weeks: 5, shifts },
    { id: newModelId(), name: "Cobertura de fim de semana", weeks: 4, shifts: weekend },
  ];
}

function loadModels() {
  try {
    const saved = JSON.parse(localStorage.getItem(MODEL_STORAGE_KEY));
    if (saved && typeof saved === "object") return saved;
  } catch {
    /* sem localStorage ou JSON inválido: usa os exemplos */
  }
  return Object.fromEntries(modelSectors.map((sector) => [sector, seedModels(sector)]));
}

const modelStore = loadModels();
for (const sector of modelSectors) modelStore[sector] ??= [];

function persistModels() {
  try {
    localStorage.setItem(MODEL_STORAGE_KEY, JSON.stringify(modelStore));
  } catch {
    /* sem localStorage: vale só até recarregar a página */
  }
}

const cloneModel = (model) => JSON.parse(JSON.stringify(model));

/* --------------------------------------------------------------- elementos */
const modelSector = document.querySelector("#model-sector");
const modelSelect = document.querySelector("#model-select");
const modelWeeks = document.querySelector("#model-weeks");
const modelName = document.querySelector("#model-name");
const modelPanel = document.querySelector("[data-model-panel]");
const modelEmpty = document.querySelector("[data-model-empty]");
const modelWeeksBody = document.querySelector("[data-model-weeks-body]");
const modelSave = document.querySelector("[data-model-save]");
const modelDirtyHint = document.querySelector("[data-model-dirty]");
const modelSelectFields = [modelSelect, modelWeeks, ...document.querySelectorAll("[data-model-weeks-step]")];

let currentSector = modelSectors[0];
let currentModelId = modelStore[currentSector][0]?.id ?? null;
/* Rascunho do modelo aberto; null quando o setor não tem modelos. */
let draft = null;
let dirty = false;

const savedModel = () => modelStore[currentSector].find((model) => model.id === currentModelId) ?? null;

function openModel(id) {
  currentModelId = id;
  const model = savedModel();
  draft = model ? cloneModel(model) : null;
  setDirty(false);
  render();
}

function setDirty(value) {
  dirty = value;
  modelSave.disabled = !value;
  modelDirtyHint.hidden = !value;
}

function touch() {
  setDirty(true);
}

/* ------------------------------------------------------------- confirmação */
const confirmModal = document.querySelector("#model-confirm-modal");
/* { onAccept, onCancel } da confirmação aberta; accepted marca o "sim". */
let confirmState = null;

function askConfirm({ title, text, accept, onAccept, onCancel }) {
  confirmModal.querySelector("[data-model-confirm-title]").textContent = title;
  confirmModal.querySelector("[data-model-confirm-text]").innerHTML = text;
  confirmModal.querySelector("[data-model-confirm-accept-label]").textContent = accept;
  confirmState = { onAccept, onCancel, accepted: false, trigger: document.activeElement };
  confirmModal.showModal();
  confirmModal.querySelector("[data-model-confirm-cancel]:not(.pp-modal__close)").focus();
}

confirmModal.addEventListener("click", (event) => {
  if (!(event.target instanceof Element) || !confirmState) return;
  if (event.target.closest("[data-model-confirm-accept]")) confirmState.accepted = true;
  if (event.target.closest("[data-model-confirm-cancel], [data-model-confirm-accept]")) confirmModal.close();
});

/* Esc, Cancelar e o X contam como "não". */
confirmModal.addEventListener("close", () => {
  const state = confirmState;
  confirmState = null;
  if (!state) return;
  if (state.accepted) state.onAccept?.();
  else {
    state.onCancel?.();
    if (state.trigger instanceof HTMLElement && state.trigger.isConnected) state.trigger.focus();
  }
});

const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);

/** Roda `action` direto ou, com alterações pendentes, depois de confirmar o descarte. */
function guardDirty(action, onCancel) {
  if (!dirty) {
    action();
    return;
  }
  askConfirm({
    title: "Descartar alterações?",
    text: `<p class="pp-confirm-modal__heading">O modelo tem alterações não salvas.</p><p>Se continuar, as mudanças em <strong>${escapeHtml(draft.name)}</strong> serão perdidas.</p>`,
    accept: "Descartar e continuar",
    onAccept: action,
    onCancel,
  });
}

/* ----------------------------------------------------------------- render */
function fillSectorSelect() {
  modelSector.replaceChildren(...modelSectors.map((sector) => new Option(sector, sector)));
  modelSector.value = currentSector;
}

function fillModelSelect() {
  const models = modelStore[currentSector];
  modelSelect.replaceChildren(...models.map((model) => new Option(model.id === currentModelId && draft ? draft.name || "Sem nome" : model.name, model.id)));
  modelSelect.value = currentModelId ?? "";
}

function weekLabel(week) {
  return `${week}ª`;
}

function durationOf(start, end) {
  const toMinutes = (time) => {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
  };
  let minutes = toMinutes(end) - toMinutes(start);
  if (minutes <= 0) minutes += 24 * 60;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

function renderWeeks() {
  const byCell = new Map();
  for (const shift of draft.shifts) {
    const key = `${shift.week}|${shift.day}`;
    if (!byCell.has(key)) byCell.set(key, []);
    byCell.get(key).push(shift);
  }

  const rows = [];
  for (let week = 1; week <= draft.weeks; week += 1) {
    const row = document.createElement("div");
    row.className = "pp-model-row pp-model-week";
    row.setAttribute("role", "row");
    const label = document.createElement("span");
    label.className = "pp-model-week__label";
    label.setAttribute("role", "rowheader");
    label.setAttribute("aria-label", `${week}ª semana`);
    label.textContent = weekLabel(week);
    row.append(label);

    MODEL_DAYS.forEach((dayName, day) => {
      const cell = document.createElement("div");
      cell.className = "pp-model-cell";
      cell.setAttribute("role", "cell");
      const add = document.createElement("button");
      add.type = "button";
      add.className = "pp-weekly-add";
      add.dataset.modelAdd = `${week}|${day}`;
      add.title = "Adicionar plantão";
      add.setAttribute("aria-label", `Adicionar plantão na ${week}ª semana, ${dayName}`);
      add.innerHTML = '<pp-icon type="services" name="add" class="size-5"></pp-icon>';
      cell.append(add);

      const shifts = (byCell.get(`${week}|${day}`) || []).sort((a, b) => a.start.localeCompare(b.start));
      for (const shift of shifts) {
        const card = document.createElement("button");
        card.type = "button";
        card.className = "pp-weekly-shift pp-model-shift";
        card.dataset.modelShift = shift.id;
        card.style.setProperty("--pp-model-type", modelShiftTypes[shift.type] ?? modelShiftTypes.Plantão);
        const person = document.createElement("span");
        person.textContent = shift.professional || "Sem profissional";
        person.title = [shift.professional || "Sem profissional", shift.type, shift.notes].filter(Boolean).join(" · ");
        if (!shift.professional) person.classList.add("pp-model-shift__empty");
        const time = document.createElement("span");
        time.className = "pp-weekly-time";
        time.innerHTML = `${shift.start}<br>${shift.end}`;
        card.setAttribute(
          "aria-label",
          `Alterar plantão de ${shift.professional || "sem profissional"}, ${shift.type}, ${week}ª semana, ${dayName}, ${shift.start} às ${shift.end}`
        );
        card.append(person, time);
        cell.append(card);
      }
      row.append(cell);
    });

    const hasShifts = draft.shifts.some((shift) => shift.week === week);
    row.classList.toggle("pp-model-week--empty", !hasShifts);
    rows.push(row);
  }
  modelWeeksBody.replaceChildren(...rows);
}

function render() {
  const hasModel = Boolean(draft);
  modelPanel.hidden = !hasModel;
  modelEmpty.hidden = hasModel;
  modelSelectFields.forEach((field) => {
    field.disabled = !hasModel;
  });
  fillModelSelect();
  syncSelects(modelSelect.closest(".pp-field"));
  if (!hasModel) {
    modelWeeks.value = "";
    return;
  }
  modelName.value = draft.name;
  modelWeeks.value = draft.weeks;
  document.querySelector('[data-model-weeks-step="-1"]').disabled = draft.weeks <= MODEL_MIN_WEEKS;
  document.querySelector('[data-model-weeks-step="1"]').disabled = draft.weeks >= MODEL_MAX_WEEKS;
  renderWeeks();
}

/* --------------------------------------------------- setor, modelo, semanas */
modelSector.addEventListener("change", () => {
  const next = modelSector.value;
  if (next === currentSector) return;
  guardDirty(
    () => {
      currentSector = next;
      openModel(modelStore[currentSector][0]?.id ?? null);
    },
    () => {
      modelSector.value = currentSector;
      syncSelects(modelSector.closest(".pp-field"));
    }
  );
});

modelSelect.addEventListener("change", () => {
  const next = modelSelect.value;
  if (next === currentModelId) return;
  guardDirty(
    () => openModel(next),
    () => {
      modelSelect.value = currentModelId;
      syncSelects(modelSelect.closest(".pp-field"));
    }
  );
});

modelName.addEventListener("input", () => {
  if (!draft) return;
  draft.name = modelName.value;
  touch();
  fillModelSelect();
  syncSelects(modelSelect.closest(".pp-field"));
});

/** Muda o número de semanas; não remove semanas que ainda têm plantões. */
function setWeeks(value) {
  if (!draft) return;
  const next = Math.min(MODEL_MAX_WEEKS, Math.max(MODEL_MIN_WEEKS, Math.round(Number(value)) || draft.weeks));
  const blocked = draft.shifts.filter((shift) => shift.week > next);
  if (blocked.length) {
    const week = Math.max(...blocked.map((shift) => shift.week));
    showToast(`Remova os plantões da ${week}ª semana antes de diminuir o modelo.`, { tone: "warning" });
    modelWeeks.value = draft.weeks;
    return;
  }
  if (next !== draft.weeks) {
    draft.weeks = next;
    touch();
  }
  render();
}

document.querySelector("[data-model-weeks]").addEventListener("click", (event) => {
  const step = event.target instanceof Element ? event.target.closest("[data-model-weeks-step]") : null;
  if (step && draft) setWeeks(draft.weeks + Number(step.dataset.modelWeeksStep));
});
modelWeeks.addEventListener("change", () => setWeeks(modelWeeks.value));

/* ------------------------------------------------------ opções do modelo */
function uniqueName(base) {
  const names = new Set(modelStore[currentSector].map((model) => model.name));
  if (!names.has(base)) return base;
  let index = 2;
  while (names.has(`${base} ${index}`)) index += 1;
  return `${base} ${index}`;
}

function addModel(model, message) {
  modelStore[currentSector].push(model);
  persistModels();
  openModel(model.id);
  showToast(message);
  modelName.focus();
  modelName.select();
}

document.querySelectorAll("[data-model-create]").forEach((button) =>
  button.addEventListener("click", () =>
    guardDirty(() =>
      addModel(
        { id: newModelId(), name: uniqueName(`Modelo ${modelStore[currentSector].length + 1}`), weeks: 4, shifts: [] },
        "Modelo criado. Dê um nome e adicione os plantões."
      )
    )
  )
);

document.querySelector("[data-model-duplicate]").addEventListener("click", () => {
  const source = draft;
  if (!source) return;
  const copy = cloneModel(source);
  copy.id = newModelId();
  copy.name = uniqueName(`${source.name || "Modelo"} (cópia)`);
  copy.shifts.forEach((shift) => {
    shift.id = newModelId();
  });
  /* Duplicar leva o rascunho junto: as alterações pendentes vão para a cópia
     e o original fica como estava salvo. */
  addModel(copy, `Modelo duplicado como “${copy.name}”.`);
});

modelSave.addEventListener("click", () => {
  if (!draft) return;
  if (!draft.name.trim()) {
    showToast("Dê um nome ao modelo antes de salvar.", { tone: "error" });
    modelName.focus();
    return;
  }
  draft.name = draft.name.trim();
  const models = modelStore[currentSector];
  models[models.findIndex((model) => model.id === currentModelId)] = cloneModel(draft);
  persistModels();
  setDirty(false);
  render();
  showToast("Modelo salvo com sucesso.");
});

document.querySelector("[data-model-clear]").addEventListener("click", () => {
  if (!draft?.shifts.length) {
    showToast("O modelo já está sem plantões.", { tone: "warning" });
    return;
  }
  askConfirm({
    title: "Limpar e refazer",
    text: `<p class="pp-confirm-modal__heading">Remover todos os plantões do modelo?</p><p>Os ${draft.shifts.length} plantões de <strong>${escapeHtml(draft.name)}</strong> saem da grade; o nome e as semanas continuam. Nada muda até você salvar.</p>`,
    accept: "Limpar plantões",
    onAccept: () => {
      draft.shifts = [];
      touch();
      render();
    },
  });
});

document.querySelector("[data-model-delete]").addEventListener("click", () => {
  const model = savedModel();
  if (!model) return;
  askConfirm({
    title: "Apagar modelo",
    text: `<p class="pp-confirm-modal__heading">Apagar “${escapeHtml(model.name)}”?</p><p>O modelo e seus plantões serão removidos. Plantões já aplicados na escala não mudam.</p>`,
    accept: "Apagar modelo",
    onAccept: () => {
      const models = modelStore[currentSector];
      models.splice(models.indexOf(model), 1);
      persistModels();
      openModel(models[0]?.id ?? null);
      showToast(`Modelo “${model.name}” apagado.`);
    },
  });
});

document.querySelector("[data-model-export]").addEventListener("click", () => {
  if (!draft) return;
  const quote = (value) => `"${String(value).replace(/"/g, '""')}"`;
  const lines = [["Semana", "Dia", "Tipo", "Início", "Fim", "Profissional", "Deslocamento", "Exames laudados", "Outras informações"].map(quote).join(";")];
  [...draft.shifts]
    .sort((a, b) => a.week - b.week || a.day - b.day || a.start.localeCompare(b.start))
    .forEach((shift) => {
      lines.push([
        weekLabel(shift.week), MODEL_DAYS[shift.day], shift.type, shift.start, shift.end, shift.professional,
        shift.productivity?.displacement ? "Sim" : "Não", shift.productivity?.exams ?? "", shift.notes ?? "",
      ].map(quote).join(";"));
    });
  /* BOM + ";" para o Excel em português abrir com acentos e colunas certas. */
  const blob = new Blob([`﻿${lines.join("\r\n")}`], { type: "text/csv;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `${(draft.name || "modelo").replace(/[^\p{L}\p{N} _-]+/gu, "").trim() || "modelo"}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
});

document.querySelector("[data-model-print]").addEventListener("click", () => window.print());

/* --------------------------------------------------- plantão do modelo */
/* Mesmo quadro do "Criar Plantão" (abas à esquerda), com as abas do sistema
   atual: Detalhes (horário, tipo e profissional), Produtividade e Outros
   detalhes. "Listar todos" mostra também os profissionais fora do setor. */
const MODEL_PLACE = "HMPP - Hospital e Maternidade Pega Plantão";
const shiftModal = document.querySelector("#model-shift-modal");
const shiftForm = shiftModal.querySelector("[data-model-shift-form]");
const shiftType = shiftModal.querySelector("#model-shift-type");
const shiftStart = shiftModal.querySelector("#model-shift-start");
const shiftEnd = shiftModal.querySelector("#model-shift-end");
const shiftDuration = shiftModal.querySelector("#model-shift-duration");
const shiftProfessional = shiftModal.querySelector("#model-shift-professional");
const shiftListAll = shiftModal.querySelector("[data-model-list-all]");
const shiftDisplacement = shiftForm.elements["productivity-displacement"];
const shiftExams = shiftModal.querySelector("#model-productivity-exams");
const shiftNotes = shiftModal.querySelector("#model-shift-notes");
const shiftError = shiftModal.querySelector("[data-model-shift-error]");
const shiftDelete = shiftModal.querySelector("[data-model-shift-delete]");
const shiftDaysSection = shiftModal.querySelector("[data-model-shift-days-section]");
const shiftDays = shiftModal.querySelector("[data-model-shift-days]");
const shiftDaysCount = shiftModal.querySelector("[data-model-shift-days-count]");
const shiftDaysError = shiftModal.querySelector("[data-model-shift-days-error]");
const MODEL_DAY_SHORT = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const TIME_24H = /^([01]\d|2[0-3]):[0-5]\d$/;

/* Profissionais do setor (exemplo determinístico: 8 por setor). */
function sectorProfessionals(sector) {
  const seed = modelHash(sector);
  const picked = new Set();
  for (let index = 0; picked.size < 8; index += 1) picked.add(modelProfessionals[(seed + index * 7) % modelProfessionals.length]);
  return [...picked].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

/** Preenche o select de profissionais (do setor ou todos), mantendo `keep` na lista. */
function fillProfessionals(keep) {
  const names = shiftListAll.checked ? [...modelProfessionals].sort((a, b) => a.localeCompare(b, "pt-BR")) : sectorProfessionals(currentSector);
  if (keep && !names.includes(keep)) names.unshift(keep);
  shiftProfessional.replaceChildren(new Option("Sem profissional", ""), ...names.map((name) => new Option(name, name)));
  shiftProfessional.value = keep ?? "";
  syncSelects(shiftProfessional.closest(".pp-field"));
}

shiftListAll.addEventListener("change", () => fillProfessionals(shiftProfessional.value));

/* Semanas × dias (só ao adicionar): uma linha por semana do modelo, com o
   dia clicado já marcado. Cada dia marcado vira um plantão. */
function renderShiftDays(week, day) {
  const rows = [];
  for (let index = 1; index <= draft.weeks; index += 1) {
    const row = document.createElement("div");
    row.className = "pp-model-days__row";
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", `${index}ª semana`);
    const label = document.createElement("span");
    label.className = "pp-model-days__week";
    label.setAttribute("aria-hidden", "true");
    label.textContent = `${index}ª semana`;
    const days = document.createElement("div");
    days.className = "pp-shift-weekdays";
    days.innerHTML = MODEL_DAY_SHORT.map((short, dayIndex) => {
      const checked = index === week && dayIndex === day ? " checked" : "";
      return `<label title="${index}ª semana, ${MODEL_DAYS[dayIndex]}"><input type="checkbox" name="model-days" value="${index}|${dayIndex}" aria-label="${index}ª semana, ${MODEL_DAYS[dayIndex]}"${checked} /><span>${short}</span></label>`;
    }).join("");
    row.append(label, days);
    rows.push(row);
  }
  shiftDays.replaceChildren(...rows);
  syncShiftDaysCount();
}

function selectedShiftDays() {
  return [...shiftDays.querySelectorAll('input[name="model-days"]:checked')].map((input) => input.value.split("|").map(Number));
}

function syncShiftDaysCount() {
  const count = selectedShiftDays().length;
  shiftDaysCount.innerHTML = count
    ? `<strong>${count}</strong> ${count === 1 ? "plantão selecionado" : "plantões selecionados"}`
    : "Nenhum dia marcado";
  if (count) shiftDaysError.hidden = true;
  if (!editing?.id) {
    shiftModal.querySelector("[data-model-shift-submit]").textContent =
      count > 1 ? `Adicionar ${count} plantões` : "Adicionar plantão";
  }
}

shiftDays.addEventListener("change", syncShiftDaysCount);

function selectShiftTab(tab) {
  shiftModal.querySelectorAll("[data-model-shift-tab]").forEach((button) => {
    if (button.dataset.modelShiftTab === tab) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  shiftModal.querySelectorAll("[data-model-shift-panel]").forEach((panel) => {
    panel.hidden = panel.dataset.modelShiftPanel !== tab;
  });
}

shiftModal.querySelectorAll("[data-model-shift-tab]").forEach((button) =>
  button.addEventListener("click", () => selectShiftTab(button.dataset.modelShiftTab))
);

/* { week, day, id? } do plantão aberto e o elemento que recebe o foco depois. */
let editing = null;
let focusAfterShift = null;

function syncDuration() {
  shiftDuration.value = TIME_24H.test(shiftStart.value) && TIME_24H.test(shiftEnd.value) ? durationOf(shiftStart.value, shiftEnd.value) : "";
}

function openShiftModal({ week, day, shift }, trigger) {
  editing = { week, day, id: shift?.id };
  focusAfterShift = trigger;
  const isEdit = Boolean(shift);
  shiftModal.querySelector("[data-model-shift-title]").textContent = isEdit ? "Alterar plantão no modelo" : "Adicionar plantões no modelo";
  shiftModal.querySelector("[data-model-shift-submit]").textContent = isEdit ? "Salvar alterações" : "Adicionar plantão";
  shiftModal.querySelector("[data-model-shift-when]").textContent = isEdit
    ? `${draft.name || "Sem nome"} · ${week}ª semana · ${MODEL_DAYS[day]}`
    : `${draft.name || "Sem nome"} · marque as semanas e os dias`;
  shiftDaysSection.hidden = isEdit;
  shiftDaysError.hidden = true;
  if (!isEdit) renderShiftDays(week, day);
  shiftModal.querySelector("[data-model-shift-place]").innerHTML = `${escapeHtml(MODEL_PLACE)} <span aria-hidden="true">·</span> <strong>${escapeHtml(currentSector)}</strong>`;
  shiftDelete.hidden = !isEdit;
  shiftType.value = shift?.type ?? "Plantão";
  shiftStart.value = shift?.start ?? "19:00";
  shiftEnd.value = shift?.end ?? "07:00";
  shiftListAll.checked = false;
  fillProfessionals(shift?.professional ?? "");
  shiftDisplacement.checked = Boolean(shift?.productivity?.displacement);
  shiftExams.value = shift?.productivity?.exams ?? "";
  shiftNotes.value = shift?.notes ?? "";
  shiftError.hidden = true;
  [shiftStart, shiftEnd].forEach((input) => input.removeAttribute("aria-invalid"));
  syncDuration();
  syncSelects(shiftForm);
  selectShiftTab("detalhes");
  shiftModal.showModal();
  shiftStart.focus();
}

function closeShiftModal() {
  shiftModal.close();
}

shiftModal.addEventListener("close", () => {
  editing = null;
  const target = focusAfterShift;
  focusAfterShift = null;
  if (target?.isConnected) target.focus();
});

shiftForm.addEventListener("input", (event) => {
  if (event.target === shiftStart || event.target === shiftEnd) syncDuration();
});

shiftModal.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  if (event.target.closest("[data-model-shift-close]")) closeShiftModal();
});

shiftForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const invalid = [shiftStart, shiftEnd].filter((input) => !TIME_24H.test(input.value));
  [shiftStart, shiftEnd].forEach((input) => input.toggleAttribute("aria-invalid", invalid.includes(input)));
  shiftError.hidden = invalid.length === 0;
  const cells = editing.id ? [] : selectedShiftDays();
  if (!editing.id) shiftDaysError.hidden = cells.length > 0;
  if (invalid.length || (!editing.id && !cells.length)) {
    /* Os erros ficam na aba Detalhes: volta para ela antes de focar o campo. */
    selectShiftTab("detalhes");
    (invalid[0] ?? shiftDays.querySelector("input"))?.focus();
    return;
  }
  const exams = shiftExams.value === "" ? "" : Math.max(0, Math.round(Number(shiftExams.value)) || 0);
  const data = {
    type: shiftType.value,
    start: shiftStart.value,
    end: shiftEnd.value,
    professional: shiftProfessional.value,
    productivity: { displacement: shiftDisplacement.checked, exams },
    notes: shiftNotes.value.trim(),
  };
  let id = editing.id;
  if (id) {
    Object.assign(draft.shifts.find((shift) => shift.id === id), data);
  } else {
    /* Um plantão por dia marcado; o foco volta para o do dia clicado (ou o primeiro). */
    const created = cells.map(([week, day]) => {
      const shift = { id: newModelId(), week, day, ...structuredClone(data) };
      draft.shifts.push(shift);
      return shift;
    });
    id = (created.find((shift) => shift.week === editing.week && shift.day === editing.day) ?? created[0]).id;
    if (created.length > 1) showToast(`${created.length} plantões adicionados ao modelo.`);
  }
  touch();
  renderWeeks();
  focusAfterShift = modelWeeksBody.querySelector(`[data-model-shift="${id}"]`);
  closeShiftModal();
});

shiftDelete.addEventListener("click", () => {
  if (!editing?.id) return;
  const { week, day } = editing;
  draft.shifts = draft.shifts.filter((shift) => shift.id !== editing.id);
  touch();
  renderWeeks();
  focusAfterShift = modelWeeksBody.querySelector(`[data-model-add="${week}|${day}"]`);
  closeShiftModal();
});

modelWeeksBody.addEventListener("click", (event) => {
  if (!(event.target instanceof Element) || !draft) return;
  const card = event.target.closest("[data-model-shift]");
  if (card instanceof HTMLElement) {
    const shift = draft.shifts.find((item) => item.id === card.dataset.modelShift);
    if (shift) openShiftModal({ week: shift.week, day: shift.day, shift }, card);
    return;
  }
  const add = event.target.closest("[data-model-add]");
  if (add instanceof HTMLElement) {
    const [week, day] = add.dataset.modelAdd.split("|").map(Number);
    openShiftModal({ week, day }, add);
  }
});

/* ---------------------------------------------------- aplicar na escala */
const applyModal = document.querySelector("#model-apply-modal");
const applyForm = applyModal.querySelector("[data-model-apply-form]");
const applyStart = applyModal.querySelector("#model-apply-start");
const applyUntil = applyModal.querySelector("#model-apply-until");
const applyHint = applyModal.querySelector("[data-model-apply-hint]");
const applyError = applyModal.querySelector("[data-model-apply-error]");
const shortDate = new Intl.DateTimeFormat("pt-BR");
let applyTrigger = null;

const toKey = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const fromKey = (key) => {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
};
const mondayOf = (date) => {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return monday;
};
const addDays = (date, days) => {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
};

/** Resumo do período: segunda-feira em que a 1ª semana começa e quantos ciclos cabem. */
function syncApplyHint() {
  applyError.hidden = true;
  if (!applyStart.value || !applyUntil.value) {
    applyHint.textContent = "";
    return;
  }
  const start = mondayOf(fromKey(applyStart.value));
  const until = fromKey(applyUntil.value);
  const days = Math.round((until - start) / 86400000) + 1;
  const weeks = Math.ceil(days / 7);
  const cycles = weeks / draft.weeks;
  const cycleText = Number.isInteger(cycles)
    ? `${cycles} ${cycles === 1 ? "ciclo completo" : "ciclos completos"}`
    : `${Math.floor(cycles)} ${Math.floor(cycles) === 1 ? "ciclo completo" : "ciclos completos"} e parte do seguinte`;
  const startText = start.getTime() === fromKey(applyStart.value).getTime() ? "" : ` (segunda-feira da data escolhida)`;
  applyHint.textContent = `A 1ª semana começa em ${shortDate.format(start)}${startText}. Período de ${weeks} ${weeks === 1 ? "semana" : "semanas"}: ${cycleText} do modelo.`;
}

applyForm.addEventListener("input", syncApplyHint);
applyForm.addEventListener("change", syncApplyHint);

document.querySelector("[data-model-apply]").addEventListener("click", (event) => {
  if (!draft) return;
  const weeksText = `${draft.weeks} ${draft.weeks === 1 ? "semana" : "semanas"}`;
  applyModal.querySelector("[data-model-apply-name]").textContent = draft.name || "Sem nome";
  applyModal.querySelector("[data-model-apply-sector]").textContent = currentSector;
  applyModal.querySelector("[data-model-apply-weeks]").textContent = weeksText;
  applyModal.querySelector("[data-model-apply-submit]").textContent = dirty ? "Salvar e aplicar" : "Aplicar na escala";
  const nextMonday = addDays(mondayOf(new Date()), 7);
  applyStart.value = toKey(nextMonday);
  applyStart.min = toKey(new Date());
  applyUntil.value = toKey(addDays(nextMonday, draft.weeks * 7 - 1));
  applyForm.elements.replace.checked = false;
  syncApplyHint();
  applyTrigger = event.currentTarget;
  applyModal.showModal();
  applyStart.focus();
});

applyModal.addEventListener("click", (event) => {
  if (event.target instanceof Element && event.target.closest("[data-model-apply-close]")) applyModal.close();
});
applyModal.addEventListener("close", () => applyTrigger?.focus());

applyForm.addEventListener("submit", (event) => {
  event.preventDefault();
  let message = "";
  if (!applyStart.value || !applyUntil.value) message = "Informe o início e o fim do período.";
  else if (applyUntil.value < applyStart.value) message = "A data final deve ser igual ou posterior ao início.";
  else if (!draft.shifts.length) message = "O modelo não tem plantões para aplicar.";
  else if (dirty && !draft.name.trim()) message = "Dê um nome ao modelo antes de salvar e aplicar.";
  applyError.textContent = message;
  applyError.hidden = !message;
  if (message) return;
  if (dirty) modelSave.click();
  const start = mondayOf(fromKey(applyStart.value));
  const until = fromKey(applyUntil.value);
  const days = Math.round((until - start) / 86400000) + 1;
  let total = 0;
  for (let offset = 0; offset < days; offset += 1) {
    const date = addDays(start, offset);
    if (date < fromKey(applyStart.value)) continue;
    const week = (Math.floor(offset / 7) % draft.weeks) + 1;
    const day = offset % 7;
    total += draft.shifts.filter((shift) => shift.week === week && shift.day === day).length;
  }
  applyModal.close();
  showToast(`${total} ${total === 1 ? "plantão criado" : "plantões criados"} em ${currentSector}, de ${shortDate.format(fromKey(applyStart.value))} a ${shortDate.format(until)}.`);
});

/* Sair da página com alterações pendentes. */
window.addEventListener("beforeunload", (event) => {
  if (dirty) event.preventDefault();
});

fillSectorSelect();
syncSelects(modelSector.closest(".pp-field"));
openModel(currentModelId);
