/* Modal do documento: compartilhado pela aba Documentos do cadastro do
   profissional (professionals.js) e pela página Credenciamento › Documentos
   (documents.js). Como o modal de documento da tela atual: dados do
   arquivo, anexo (Ver/Baixar), histórico de arquivos aprovados (painel no
   ícone ao lado do nome) e, no cabeçalho, Aprovar/Recusar. Recusar pede a
   justificativa. Enviar/Reenviar abre o mesmo modal no modo de envio.

   O <dialog> é criado aqui na primeira abertura (o markup fica neste
   arquivo, para as duas páginas usarem o mesmo). Precisa de app.js
   (showToast, setupDialogMenu) e professionals-data.js (ProData).

   Uso: DocumentModal.open(doc, { mode: "view" | "send", personName, onCommit }) */

(() => {
  const { DOC_STATUS, DOC_STATUS_LINE, ME, isoNow, brDate, brDateTime, escape } = ProData;
  const downloadToast = (fileName) => showToast(`Download de “${fileName}” iniciado.`, { tone: "info" });

  const MARKUP = `
      <!-- Documento: como o modal de documento da tela atual. Dados do arquivo, anexo (Ver/Baixar), histórico de
           arquivos aprovados (painel no ícone ao lado do nome) e, no cabeçalho, Aprovar/Recusar. Recusar pede a justificativa. "Enviar"/"Reenviar"
           abre o mesmo modal no modo de envio (arquivo, validade e observação). -->
      <dialog id="pro-doc-modal" class="pp-modal pp-pro-doc-modal" aria-labelledby="pro-doc-title">
        <div class="pp-modal__layout">
          <div class="pp-modal__header">
            <div class="pp-pro-doc-modal__who">
              <pp-icon type="tools" name="docs" class="size-7 shrink-0" aria-hidden="true"></pp-icon>
              <span class="pp-pro-doc-modal__person" data-pro-doc-person></span>
              <!-- Histórico de arquivos aprovados: painel pequeno no ícone, como a legenda "Tipos de Plantão" da Escala Semanal. -->
              <div class="pp-dialog-menu-anchor" data-dialog-menu="click" data-dialog-menu-fixed>
                <span class="pp-tooltip">
                  <button type="button" class="pp-pro-info-btn" aria-expanded="false" aria-controls="pro-doc-history" aria-label="Histórico de arquivos aprovados" data-dialog-menu-trigger data-pro-doc-history-toggle>
                    <pp-icon type="tools" name="history" class="size-5" aria-hidden="true"></pp-icon>
                  </button>
                  <span class="pp-tooltip__bubble" aria-hidden="true">Histórico</span>
                </span>
                <div id="pro-doc-history" class="pp-dialog-menu pp-dialog-menu--fixed pp-pro-doc-history" role="dialog" aria-labelledby="pro-doc-history-title" data-pro-doc-history hidden>
                  <div class="pp-pro-doc-history__head">
                    <p id="pro-doc-history-title" class="pp-pro-legend-pop__title">Histórico de arquivos aprovados</p>
                    <button type="button" class="pp-pro-icon-btn pp-pro-legend-pop__close" aria-label="Fechar" data-pro-doc-history-close>
                      <pp-icon type="appbar" name="close" tone="solid" color="currentColor" class="size-4" aria-hidden="true"></pp-icon>
                    </button>
                  </div>
                  <div class="pp-dialog-menu__section">
                    <ul class="pp-pro-doc-history__list scrollbar-slim" data-pro-doc-history-list></ul>
                  </div>
                </div>
              </div>
            </div>
            <div class="pp-pro-doc-modal__actions">
              <span class="pp-tooltip pp-tooltip--end">
                <button type="button" class="pp-pro-lgpd-btn" aria-describedby="pro-doc-lgpd-tip">
                  <pp-icon type="tools" name="lock" tone="solid" color="currentColor" class="size-4" aria-hidden="true"></pp-icon>LGPD
                </button>
                <span role="tooltip" id="pro-doc-lgpd-tip" class="pp-tooltip__bubble w-72 whitespace-normal">O conteúdo dos documentos anexados é de responsabilidade exclusiva do seu login de usuário. A segurança dos dados pessoais ou sensíveis que podem estar nesta documentação é garantida nos termos da Lei Geral de Proteção de Dados.</span>
              </span>
              <button type="button" class="pp-btn pp-btn--md pp-btn--outline pp-btn--red" data-pro-doc-reject>
                <pp-icon type="appbar" name="close" tone="solid" color="currentColor" class="size-4"></pp-icon>Recusar
              </button>
              <button type="button" class="pp-btn pp-btn--md pp-btn--green" data-pro-doc-approve>
                <pp-icon type="ui" name="circleCheck" stroke-width="1.8" class="size-4"></pp-icon>Aprovar
              </button>
            </div>
            <button type="button" class="pp-modal__close" aria-label="Fechar" data-pro-doc-close>
              <pp-icon type="appbar" name="modalClose" class="size-6"></pp-icon>
            </button>
          </div>

          <div class="pp-modal__body pp-pro-doc-modal__body">
            <!-- Ilustração animada à esquerda (como no sistema atual). professionals.js injeta o SVG a cada
                 abertura para a animação de entrada tocar de novo. Decorativa; some em telas estreitas. -->
            <div class="pp-pro-doc-modal__art" aria-hidden="true" data-pro-doc-art></div>

            <!-- data-modal-alert-host: as mensagens (showToast) aparecem no alto desta coluna, não ao lado da ilustração. -->
            <div class="pp-pro-doc-modal__content" data-modal-alert-host>
            <div class="pp-pro-doc-modal__heading">
              <h2 id="pro-doc-title" class="pp-pro-doc-modal__title" data-pro-doc-title></h2>
              <p class="pp-pro-doc-modal__status" data-pro-doc-status></p>
            </div>

            <div class="pp-pro-doc-modal__grid" data-pro-doc-info>
              <dl class="pp-pro-doc-modal__facts">
                <div class="pp-pro-doc-modal__fade"><dt>Classificação</dt><dd data-pro-doc-category></dd></div>
                <div><dt>Arquivo</dt><dd data-pro-doc-file></dd></div>
                <div>
                  <dt><label for="pro-doc-edit-validity" class="cursor-[inherit]">Validade</label></dt>
                  <dd data-pro-doc-validity></dd>
                  <!-- Editar: a validade vira campo de data (só nos documentos que vencem) -->
                  <dd class="pp-pro-doc-modal__edit-validity" data-pro-doc-edit-validity-wrap hidden>
                    <input id="pro-doc-edit-validity" type="date" class="pp-input" data-pro-doc-edit-validity />
                  </dd>
                </div>
              </dl>
              <div class="pp-pro-doc-modal__note pp-pro-doc-modal__fade">
                <p class="pp-pro-doc-modal__label">Observação</p>
                <p data-pro-doc-note></p>
              </div>
            </div>

            <!-- Anexo (Ver/Baixar) e Editar. Editando: "Ações" com Substituir (novo arquivo) e Ok. -->
            <div class="pp-pro-doc-modal__attach" data-pro-doc-attach>
              <span class="pp-pro-doc-modal__label" data-pro-doc-attach-label>Anexo</span>
              <button type="button" class="pp-btn pp-btn--md pp-btn--outline" data-pro-doc-view>
                <pp-icon type="tools" name="eyeOpen" tone="solid" color="currentColor" class="size-4"></pp-icon>Ver
              </button>
              <button type="button" class="pp-btn pp-btn--md pp-btn--outline" data-pro-doc-download>
                <pp-icon type="tools" name="download" tone="solid" color="currentColor" class="size-4"></pp-icon>Baixar
              </button>
              <button type="button" class="pp-btn pp-btn--md pp-btn--outline" data-pro-doc-replace hidden>
                <pp-icon type="tools" name="upload" tone="solid" color="currentColor" class="size-4"></pp-icon>Substituir
              </button>
              <input type="file" accept=".pdf,.png,.jpg,.jpeg" hidden data-pro-doc-replace-input />
              <span class="pp-pro-doc-modal__attach-end">
                <button type="button" class="pp-btn py-2" data-pro-doc-edit>
                  <pp-icon type="tools" name="edit" monochrome="true" class="size-4"></pp-icon>Editar
                </button>
                <button type="button" class="pp-btn py-2 pp-btn--green" data-pro-doc-edit-ok hidden>
                  <pp-icon type="ui" name="circleCheck" stroke-width="1.8" class="size-4"></pp-icon>Ok
                </button>
              </span>
            </div>
            <p class="pp-model-modal__error" role="alert" data-pro-doc-edit-error hidden></p>

            <!-- Recusado: justificativa do coordenador -->
            <div class="pp-shift-notice pp-pro-doc-reason" data-pro-doc-reason hidden>
              <p class="font-semibold">Documento não aprovado conforme justificativa do coordenador abaixo:</p>
              <p data-pro-doc-reason-text></p>
            </div>

            <!-- Recusar: pede a justificativa antes de confirmar -->
            <div class="pp-shift-box pp-pro-doc-reject" data-pro-doc-reject-box hidden>
              <label class="pp-field">
                <span>Para confirmar, informe sua justificativa abaixo. *</span>
                <textarea rows="3" maxlength="600" class="pp-textarea" data-pro-doc-reject-reason></textarea>
              </label>
              <p class="pp-model-modal__error" role="alert" data-pro-doc-reject-error hidden>Informe a justificativa para recusar.</p>
              <div class="pp-pro-actions justify-end">
                <button type="button" class="pp-btn pp-btn--md pp-btn--outline" data-pro-doc-reject-cancel>Cancelar e voltar</button>
                <button type="button" class="pp-btn pp-btn--md pp-btn--red" data-pro-doc-reject-confirm>Confirmar e recusar</button>
              </div>
            </div>

            <!-- Enviar / reenviar pela coordenação -->
            <div class="pp-shift-box pp-pro-doc-send" data-pro-doc-send hidden>
              <div class="pp-pro-doc-send__file">
                <button type="button" class="pp-btn pp-btn--md pp-btn--outline" data-pro-doc-pick>
                  <pp-icon type="tools" name="upload" tone="solid" color="currentColor" class="size-4"></pp-icon>Selecionar arquivo
                </button>
                <span class="pp-pro-doc-send__name" data-pro-doc-pick-name>Nenhum arquivo selecionado</span>
                <input type="file" accept=".pdf,.png,.jpg,.jpeg" hidden data-pro-doc-file-input />
              </div>
              <div class="pp-pro-doc-send__fields">
                <label class="pp-field" data-pro-doc-send-validity-field><span>Validade *</span><input type="date" data-pro-doc-send-validity /></label>
                <label class="pp-field pp-pro-doc-send__note"><span>Observação</span><textarea rows="2" maxlength="600" class="pp-textarea" placeholder="Opcional" data-pro-doc-send-note></textarea></label>
              </div>
              <p class="pp-model-modal__error" role="alert" data-pro-doc-send-error hidden></p>
              <div class="pp-pro-actions justify-end">
                <button type="button" class="pp-btn pp-btn--md pp-btn--outline" data-pro-doc-send-cancel>Cancelar</button>
                <button type="button" class="pp-btn pp-btn--md" data-pro-doc-send-confirm>
                  <pp-icon type="tools" name="upload" monochrome="true" class="size-4"></pp-icon>Enviar documento
                </button>
              </div>
            </div>
            </div>

          </div>

          <div class="pp-modal__footer pp-pro-doc-modal__footer">
            <span data-pro-doc-sent></span>
            <span data-pro-doc-moderated></span>
          </div>
        </div>
      </dialog>
  `;

  let docModal = null;
  const dm = (name) => docModal.querySelector(`[data-pro-doc-${name}]`);
  let currentDoc = null;
  let docOpener = null;
  let options = {};
  let pickedFile = "";
  let editing = false;
  let replacedFile = "";

  /* Editar: mostra o campo de validade (se o documento vence), troca
     Ver/Baixar por Substituir e Editar por Ok, e apaga um pouco o
     resto. Aprovar/Recusar somem enquanto edita. */
  function syncEditing() {
    const doc = currentDoc;
    const content = docModal.querySelector(".pp-pro-doc-modal__content");
    content.toggleAttribute("data-editing", editing);
    dm("attach-label").textContent = editing ? "Ações" : "Anexo";
    dm("view").hidden = editing;
    dm("download").hidden = editing;
    dm("replace").hidden = !editing;
    dm("edit").hidden = editing;
    dm("edit-ok").hidden = !editing;
    dm("edit-error").hidden = true;
    const editValidity = editing && doc.hasValidity;
    dm("validity").hidden = editValidity;
    dm("edit-validity-wrap").hidden = !editValidity;
    dm("file").textContent = replacedFile || doc.fileName || "—";
    dm("file").classList.toggle("pp-pro-doc-modal__file--new", Boolean(replacedFile));
    if (editing) {
      dm("approve").hidden = true;
      dm("reject").hidden = true;
      dm("reject-box").hidden = true;
    }
  }
  function startEditing() {
    editing = true;
    replacedFile = "";
    dm("edit-validity").value = currentDoc.validity || "";
    syncEditing();
    (currentDoc.hasValidity ? dm("edit-validity") : dm("replace")).focus();
  }
  function stopEditing() {
    renderDocumentModal("view");
    dm("edit").focus();
  }
  function saveEditing() {
    const doc = currentDoc;
    const validity = doc.hasValidity ? dm("edit-validity").value : doc.validity;
    const errors = [];
    if (doc.hasValidity && !validity) errors.push("Informe a validade.");
    else if (doc.hasValidity && validity < isoNow().slice(0, 10)) errors.push("A validade não pode ser uma data passada.");
    dm("edit-error").textContent = errors.join(" ");
    dm("edit-error").hidden = !errors.length;
    if (errors.length) return;
    const changed = validity !== doc.validity || Boolean(replacedFile);
    if (!changed) {
      stopEditing();
      return;
    }
    doc.validity = validity;
    if (replacedFile) Object.assign(doc, { fileName: replacedFile, sentAt: isoNow(), sentBy: ME });
    /* Continua aberto (para aprovar em seguida); a página guarda a mudança. */
    options.onCommit({ doc, kind: "edited", message: `Documento alterado: ${doc.title}.` });
    stopEditing();
  }

  function renderDocumentModal(mode) {
    const doc = currentDoc;
    const sent = Boolean(doc.fileName);
    const [, tone] = DOC_STATUS[doc.status];
    dm("person").textContent = `Documentos de ${options.personName || "Profissional"}`;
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
    /* Editar (como na tela atual): só nos documentos aguardando análise. */
    editing = false;
    replacedFile = "";
    syncEditing();
    dm("edit").hidden = sending || !sent || doc.status !== "aguardando";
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

  /* Abre o documento. O objeto é alterado no lugar (aprovar, recusar,
     enviar); depois o modal fecha e chama onCommit({ doc, kind, message }),
     com kind "approved" | "rejected" | "sent" | "resent" | "edited" ("edited":
     validade ou arquivo trocados em Editar; nesse caso o modal continua aberto). */
  function open(doc, { mode = "view", personName = "", onCommit = () => {} } = {}) {
    mount();
    currentDoc = doc;
    options = { personName, onCommit };
    if (!currentDoc) return;
    docOpener = document.activeElement;
    dm("history").dispatchEvent(new CustomEvent("dialog-menu-close"));
    renderDocumentModal(mode);
    docModal.showModal();
    playDocumentArt();
    (mode === "send" ? dm("pick") : dm("approve").hidden ? dm("close") : dm("approve")).focus();
  }
  function commit(kind, message) {
    const doc = currentDoc;
    const { onCommit } = options;
    docModal.close();
    onCommit({ doc, kind, message });
  }

  /* Cria o <dialog> (uma vez) e liga os eventos. */
  function mount() {
    if (docModal) return;
    document.body.insertAdjacentHTML("beforeend", MARKUP.trim());
    docModal = document.getElementById("pro-doc-modal");
    /* O painel do histórico é um pp-dialog-menu (app.js), que só liga sozinho
       o que já estava na página ao carregar. */
    docModal.querySelectorAll("[data-dialog-menu]").forEach((root) => {
      if (typeof setupDialogMenu === "function") setupDialogMenu(root);
    });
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
      commit("approved", `Documento aprovado: ${title}.`);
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
      commit("rejected", `Documento recusado: ${title}.`);
    });

    /* Anexo e histórico: no protótipo não há arquivo de verdade. */
    dm("view").addEventListener("click", () => showToast(`Abrindo “${currentDoc.fileName}” em outra aba.`, { tone: "info" }));
    dm("edit").addEventListener("click", startEditing);
    dm("edit-ok").addEventListener("click", saveEditing);
    dm("edit-validity").addEventListener("input", () => (dm("edit-error").hidden = true));
    dm("replace").addEventListener("click", () => dm("replace-input").click());
    dm("replace-input").addEventListener("change", () => {
      const name = dm("replace-input").files[0]?.name;
      dm("replace-input").value = "";
      if (!name) return;
      replacedFile = name;
      syncEditing();
      dm("replace").focus();
    });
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
      commit(resend ? "resent" : "sent", `${resend ? "Documento reenviado" : "Documento enviado"}: ${doc.title}.`);
    });
  }

  window.DocumentModal = { open, downloadToast, isOpen: () => Boolean(docModal?.open) };
})();
