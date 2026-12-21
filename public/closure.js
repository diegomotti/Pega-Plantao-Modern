/* Financeiro › Fechamento (financeiro/fechamento.html)
   Atual: alpha.pegaplantao.com.br/Fechamento e /Fechamento/v/<id>.

   /financeiro/fechamento lista os fechamentos (filtros por período, nome e
   status; Upload de retorno; excluir). /financeiro/fechamento/<id> mostra
   um fechamento criado em Painel › Relatórios (Criar fechamento).
   Tudo fica no navegador (localStorage "pp-fechamentos"):
   { id, name, from, to, hours, createdAt, createdBy,
     professionals: [{ name, crm, shifts, toReceive, paid, error, bank }],
     remessas: [...], retornos: [...] }
   bank é null quando o profissional não tem dados bancários; senão traz a
   conta favorita (Pix ou TED) e as contas por CPF e por CNPJ.

   Status (como no sistema atual)
   · fechamento: Sem pagamento, Pago parcialmente, Pago integralmente, Pago
     acima do esperado, Erro no pagamento;
   · profissional: os mesmos e Informações bancárias não cadastradas.
   Abas do fechamento: Fechamento (os marcados entram na próxima remessa;
   lançar como pago manualmente), Remessa e Retorno (Download e Visualizar;
   o retorno dá baixa nos pagamentos e pode trazer pagamentos rejeitados). */
(() => {
  const STORE_KEY = "pp-fechamentos";
  const COORDINATOR = "Diego Motti";
  const ROUTE = /^\/financeiro\/fechamento\/([^/]+)\/?$/;

  /* ------------------------------------------------------------ util */
  const escape = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const moneyFormat = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  const money = (value) => (Math.abs(value) < 0.005 ? "R$ -" : moneyFormat.format(value));
  const round2 = (value) => Math.round(value * 100) / 100;
  const pad2 = (value) => String(value).padStart(2, "0");
  const shortDate = (iso) => {
    const [year, month, day] = iso.slice(0, 10).split("-");
    return `${day}/${month}/${year}`;
  };
  const dateTime = (iso) => {
    const date = new Date(iso);
    return `${date.toLocaleDateString("pt-BR")} às ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
  };
  const percent = (part, whole) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
  const percentLabel = (part, whole) => `${(whole > 0 ? (part / whole) * 100 : 0).toFixed(2).replace(".", ",")}%`;
  const initialsOf = (name) =>
    name
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => part[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();
  const hash = (text) => {
    let value = 2166136261;
    for (let index = 0; index < text.length; index += 1) value = Math.imul(value ^ text.charCodeAt(index), 16777619);
    return value >>> 0;
  };
  const docNumber = (seed) => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789";
    let value = seed;
    return Array.from({ length: 10 }, () => {
      value = Math.imul(value ^ (value >>> 13), 1274126177) >>> 0;
      return chars[value % chars.length];
    }).join("");
  };
  const HOURS_LABEL = { previsto: "Horas previstas", realizado: "Horas realizadas", tolerancia: "Horas com tolerância" };
  const TYPE_LABEL = { favorita: "Conta favorita", cpf: "CPF", cnpj: "CNPJ" };
  const toast = (message, options) => window.showToast?.(message, options);

  const readStore = () => {
    try {
      return JSON.parse(localStorage.getItem(STORE_KEY) || "[]");
    } catch {
      return [];
    }
  };
  const closures = readStore();
  const save = () => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(closures));
    } catch {
      toast("Não foi possível salvar o fechamento neste navegador.", { tone: "error" });
    }
  };
  closures.forEach((item) => {
    item.remessas ||= [];
    item.retornos ||= [];
    item.remessas.forEach((remessa) => {
      if (remessa.status === "aguardando") remessa.status = "novo";
    });
  });

  /* ----------------------------------------------------------- status */
  const owed = (person) => round2(Math.max(0, person.toReceive - person.paid));

  function personStatus(person) {
    if (!person.bank) return { label: "Informações bancárias não cadastradas", tone: "red" };
    if (person.error) return { label: "Erro no pagamento", tone: "red" };
    if (person.toReceive <= 0) return { label: "Nada a receber", tone: "gray" };
    if (person.paid > person.toReceive + 0.005) return { label: "Pago acima do esperado", tone: "blue" };
    if (person.paid >= person.toReceive - 0.005) return { label: "Pago integralmente", tone: "green" };
    if (person.paid > 0) return { label: "Pago parcialmente", tone: "yellow" };
    return { label: "Sem pagamento", tone: "gray" };
  }

  function totalsOf(item) {
    const list = item.professionals || [];
    const shifts = list.reduce((sum, person) => sum + person.shifts, 0);
    const toPay = round2(list.reduce((sum, person) => sum + person.toReceive, 0));
    const paid = round2(list.reduce((sum, person) => sum + person.paid, 0));
    return { professionals: list.length, shifts, toPay, paid, missing: round2(Math.max(0, toPay - paid)) };
  }

  const CLOSURE_STATUS = {
    sem: { label: "Sem pagamento", tone: "gray" },
    parcial: { label: "Pago parcialmente", tone: "yellow" },
    integral: { label: "Pago integralmente", tone: "green" },
    acima: { label: "Pago acima do esperado", tone: "blue" },
    erro: { label: "Erro no pagamento", tone: "red" },
  };
  function closureStatus(item) {
    if ((item.professionals || []).some((person) => person.error)) return "erro";
    const totals = totalsOf(item);
    if (totals.paid <= 0.005) return "sem";
    if (totals.paid > totals.toPay + 0.005) return "acima";
    if (totals.paid >= totals.toPay - 0.005) return "integral";
    return "parcial";
  }
  const tag = ({ label, tone }) => `<span class="pp-search-tag pp-search-tag--${tone}">${label}</span>`;
  /* Botões de Opções: o mesmo tooltip escuro (aberto à esquerda, para não
     ser cortado pelo cartão da tabela) no lugar do title do navegador. */
  const withTip = (label, button) => `<span class="pp-tooltip pp-tooltip--left">${button}<span class="pp-tooltip__bubble" aria-hidden="true">${label}</span></span>`;

  /* --------------------------------------------------- upload de retorno
     Na lista e no fechamento: escolhe uma remessa "Novo" e o arquivo do
     banco. Dá baixa nos pagamentos; um rejeitado (conta ou chave Pix
     inválida) deixa o profissional com Erro no pagamento. */
  const uploadModal = document.querySelector("#closure-upload-modal");
  const uploadForm = uploadModal.querySelector("[data-closure-upload-form]");
  const uploadSelect = uploadModal.querySelector("[data-closure-upload-remessa]");
  const uploadFile = uploadModal.querySelector("[data-closure-upload-file]");
  const uploadName = uploadModal.querySelector("[data-closure-upload-name]");
  const uploadError = uploadModal.querySelector("[data-closure-upload-error]");
  const FILE_HINT = "Escolher arquivo de retorno (.ret, .txt)";
  let afterUpload = () => {};

  function openUpload(scope) {
    const pending = scope.flatMap((item) => item.remessas.filter((remessa) => remessa.status === "novo").map((remessa) => ({ item, remessa })));
    if (!pending.length) {
      toast("Não há remessa aguardando retorno. Crie uma remessa no fechamento antes de enviar o retorno do banco.", { tone: "warning" });
      return;
    }
    uploadForm.reset();
    uploadName.textContent = FILE_HINT;
    uploadSelect.innerHTML = pending
      .map(({ item, remessa }) => `<option value="${escape(item.id)}|${escape(remessa.id)}">${scope.length > 1 ? `${escape(item.name)} · ` : ""}${escape(remessa.file)} · ${money(remessa.total)}</option>`)
      .join("");
    uploadSelect.dispatchEvent(new Event("change", { bubbles: true }));
    uploadError.hidden = true;
    uploadModal.showModal();
  }
  uploadModal.querySelectorAll("[data-closure-upload-cancel]").forEach((button) => button.addEventListener("click", () => uploadModal.close()));
  uploadFile.addEventListener("change", () => {
    uploadName.textContent = uploadFile.files[0]?.name || FILE_HINT;
    uploadError.hidden = true;
  });

  /* Protótipo: num retorno com 5 pagamentos ou mais, um volta rejeitado
     (sempre o mesmo para a mesma remessa), para mostrar o Erro no pagamento. */
  function applyRetorno(item, remessa, fileName) {
    const seeds = remessa.items.map((entry) => hash(`retorno|${remessa.id}|${entry.name}`));
    const rejectedIndex = remessa.items.length >= 5 ? seeds.indexOf(Math.min(...seeds)) : -1;
    const results = remessa.items.map((entry, index) => {
      const person = item.professionals.find((candidate) => candidate.name === entry.name);
      const rejected = index === rejectedIndex;
      if (person) {
        if (rejected) person.error = true;
        else {
          person.paid = round2(person.paid + entry.amount);
          person.error = false;
        }
      }
      return { ...entry, ok: !rejected, occurrence: rejected ? "Rejeitado: conta ou chave Pix inválida" : "Crédito efetuado" };
    });
    remessa.status = "processado";
    const paidResults = results.filter((entry) => entry.ok);
    const retorno = {
      id: `ret-${Date.now()}`,
      file: fileName,
      sentAt: new Date().toISOString(),
      sentBy: COORDINATOR,
      remessaId: remessa.id,
      remessa: remessa.file,
      paidCount: paidResults.length,
      errorCount: results.length - paidResults.length,
      total: round2(paidResults.reduce((sum, entry) => sum + entry.amount, 0)),
      items: results,
    };
    item.retornos.unshift(retorno);
    save();
    return retorno;
  }

  uploadForm.addEventListener("submit", (event) => {
    const file = uploadFile.files[0];
    const [itemId, remessaId] = uploadSelect.value.split("|");
    const item = closures.find((candidate) => candidate.id === itemId);
    const remessa = item?.remessas.find((candidate) => candidate.id === remessaId);
    if (!file || !remessa) {
      event.preventDefault();
      uploadError.textContent = "Escolha o arquivo de retorno do banco.";
      uploadError.hidden = false;
      return;
    }
    const retorno = applyRetorno(item, remessa, file.name);
    toast(
      `Retorno processado: ${money(retorno.total)} baixado para ${retorno.paidCount} ${retorno.paidCount === 1 ? "profissional" : "profissionais"}` +
        (retorno.errorCount ? `; ${retorno.errorCount} com erro no pagamento.` : "."),
      { tone: retorno.errorCount ? "warning" : "success" }
    );
    afterUpload(item);
  });

  /* --------------------------------------------------- visualizar arquivo
     Prévia do arquivo de remessa ou de retorno, aberta abaixo da linha:
     dados do arquivo, do lote e os pagamentos (Segmento A). */
  function previewMarkup(item, remessa, retorno) {
    const bankName = (remessa.bankLabel || remessa.bank).replace(/^\d+\s*–\s*/, "");
    const entries = retorno ? retorno.items : remessa.items;
    const viewedAt = dateTime(new Date().toISOString());
    return `<div class="pp-closure-preview">
      <div class="pp-closure-preview__bar">
        <div class="min-w-0">
          <p class="pp-search-strong">Arquivo de ${retorno ? "retorno" : "remessa"} · ${escape(retorno ? retorno.file : remessa.file)}</p>
          <p class="pp-search-sub">Gerado em ${dateTime(retorno ? retorno.sentAt : remessa.createdAt)} · visualizado em ${viewedAt}</p>
        </div>
        <button type="button" class="pp-btn pp-btn--md pp-btn--secondary pp-btn--outline pp-btn--icon" aria-label="Imprimir arquivo" title="Imprimir arquivo" data-closure-preview-print>
          <pp-icon type="tools" name="printer" tone="solid" color="currentColor" class="size-5"></pp-icon>
        </button>
      </div>
      <h3 class="pp-closure-preview__title">Dados do arquivo</h3>
      <dl class="pp-closure-preview__grid">
        <div><dt>Banco</dt><dd>${escape(remessa.bank)} – ${escape(bankName)}</dd></div>
        <div><dt>Tipo</dt><dd>CNPJ</dd></div>
        <div><dt>Cód. do convênio</dt><dd>${escape(remessa.agreement)}</dd></div>
        <div><dt>Agência</dt><dd>${escape(remessa.agency)}</dd></div>
        <div><dt>Nº da conta</dt><dd>${escape(remessa.account)}</dd></div>
        <div><dt>Empresa</dt><dd>${escape(remessa.company)}</dd></div>
        <div><dt>Gravação do arquivo</dt><dd>${dateTime(remessa.createdAt)}</dd></div>
      </dl>
      <h3 class="pp-closure-preview__title">Dados do lote</h3>
      <dl class="pp-closure-preview__grid">
        <div><dt>Lote</dt><dd>1</dd></div>
        <div><dt>CNPJ</dt><dd>${escape(remessa.cnpj)}</dd></div>
        <div><dt>Contrato</dt><dd>${escape(remessa.agreement)}</dd></div>
        <div><dt>Serviço</dt><dd>Pagamento a fornecedor</dd></div>
        <div><dt>Forma</dt><dd>${remessa.type === "favorita" ? "Conta favorita (Pix e TED)" : `Pix · ${TYPE_LABEL[remessa.type]}`}</dd></div>
        <div><dt>Total do lote</dt><dd>${money(remessa.total)}</dd></div>
      </dl>
      <h3 class="pp-closure-preview__title">Pagamentos (Segmento A)</h3>
      <table class="pp-closure-preview__table">
        <thead><tr><th>Favorecido</th><th>Conta / chave</th><th>Nº do documento</th><th>Dt. pgto.</th><th class="text-right">Vlr. pgto.</th><th>Situação</th>${retorno ? "<th>Ocorrências</th>" : ""}</tr></thead>
        <tbody>${entries
          .map(
            (entry) => `<tr>
              <td>${escape(entry.name.toUpperCase())}</td>
              <td>${escape(entry.account)}</td>
              <td class="tabular-nums">${escape(entry.doc || "")}</td>
              <td class="tabular-nums">${shortDate(remessa.paymentDate || remessa.createdAt)}</td>
              <td class="text-right tabular-nums">${money(entry.amount)}</td>
              <td>${retorno ? (entry.ok ? "Pago" : "Rejeitado") : "Liberado"}</td>
              ${retorno ? `<td class="${entry.ok ? "" : "pp-closure-missing"}">${escape(entry.occurrence)}</td>` : ""}
            </tr>`
          )
          .join("")}</tbody>
      </table>
    </div>`;
  }

  /* Baixar: um arquivo de texto com os pagamentos (simula o CNAB). */
  function download(item, remessa, retorno) {
    const entries = retorno ? retorno.items : remessa.items;
    const lines = [
      item.name,
      `${retorno ? "Retorno" : "Remessa"} ${retorno ? retorno.file : remessa.file}`,
      `Banco ${remessa.bank};Ag. ${remessa.agency};Conta ${remessa.account};Convênio ${remessa.agreement};${remessa.company};CNPJ ${remessa.cnpj}`,
      `Favorecido;Conta;Documento;Valor${retorno ? ";Ocorrência" : ""}`,
      ...entries.map((entry) => `${entry.name};${entry.account};${entry.doc || ""};${entry.amount.toFixed(2).replace(".", ",")}${retorno ? `;${entry.occurrence}` : ""}`),
    ];
    const blob = new Blob([`﻿${lines.join("\r\n")}`], { type: "text/plain;charset=utf-8" });
    const name = (retorno ? retorno.file : remessa.file).replace(/\.[a-z0-9]+$/i, "") + ".txt";
    const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(link.href);
  }

  const listSection = document.querySelector("[data-closure-list]");
  const viewSection = document.querySelector("[data-closure-view]");
  const id = decodeURIComponent(location.pathname.match(ROUTE)?.[1] || "");
  const closure = id ? closures.find((item) => item.id === id) : null;

  /* =============================================== lista (sem id) */
  if (!closure) {
    listSection.hidden = false;
    document.title = "Financeiro | Fechamentos | Pega Plantão";
    if (id) toast("Fechamento não encontrado neste navegador.", { tone: "error" });
    const filters = document.querySelector("[data-closure-filters]");
    const body = document.querySelector("[data-closure-list-body]");
    const empty = document.querySelector("[data-closure-list-empty]");

    function renderList() {
      const data = Object.fromEntries(new FormData(filters));
      const name = (data.nome || "").trim().toLowerCase();
      const list = closures.filter((item) => {
        if (data.inicio && item.to < data.inicio) return false;
        if (data.fim && item.from > data.fim) return false;
        if (name && !item.name.toLowerCase().includes(name)) return false;
        if (data.status && closureStatus(item) !== data.status) return false;
        return true;
      });
      document.querySelector("[data-closure-list-count]").textContent = closures.length ? String(closures.length) : "";
      document.querySelector("[data-closure-list-summary]").innerHTML = closures.length
        ? `Exibindo <strong>${list.length}</strong> de <strong>${closures.length}</strong> ${closures.length === 1 ? "fechamento" : "fechamentos"}`
        : "";
      empty.hidden = list.length > 0;
      document.querySelector("[data-closure-list-empty-text]").textContent = closures.length ? "Nenhum fechamento com esses filtros." : "Nenhum fechamento criado ainda.";
      document.querySelector("[data-closure-list-empty-hint]").hidden = closures.length > 0;
      body.innerHTML = list
        .map((item) => {
          const totals = totalsOf(item);
          const href = `/financeiro/fechamento/${encodeURIComponent(item.id)}`;
          return `<tr class="pp-closure-list__row" data-closure-href="${href}">
            <td><a class="pp-search-open" href="${href}">${escape(item.name)}</a><span class="pp-search-sub">${totals.professionals} profissionais · ${totals.shifts.toLocaleString("pt-BR")} plantões</span></td>
            <td>${tag(CLOSURE_STATUS[closureStatus(item)])}</td>
            <td class="tabular-nums">${shortDate(item.from)}</td>
            <td class="tabular-nums">${shortDate(item.to)}</td>
            <td class="text-right tabular-nums"><span class="pp-search-strong">${money(totals.toPay)}</span></td>
            <td class="text-right tabular-nums">${money(totals.paid)}</td>
            <td class="text-right tabular-nums">${percentLabel(totals.paid, totals.toPay)}</td>
            <td class="text-right">
              <span class="pp-closure-options">
              ${withTip(
                "Excluir fechamento",
                `<button type="button" class="pp-topbar-icon pp-closure-delete" aria-label="Excluir ${escape(item.name)}" data-closure-delete="${escape(item.id)}">
                  <pp-icon type="tools" name="delete" class="size-5" aria-hidden="true"></pp-icon>
                </button>`
              )}
              </span>
            </td>
          </tr>`;
        })
        .join("");
    }

    filters.addEventListener("submit", (event) => {
      event.preventDefault();
      renderList();
    });
    filters.addEventListener("change", renderList);

    /* A linha inteira abre o fechamento (botões e links seguem o próprio). */
    body.addEventListener("click", (event) => {
      if (event.target.closest("a, button")) return;
      const row = event.target.closest("[data-closure-href]");
      if (row) location.href = row.dataset.closureHref;
    });

    /* Excluir */
    const deleteModal = document.querySelector("#closure-delete-modal");
    let deleting = null;
    body.addEventListener("click", (event) => {
      const button = event.target.closest("[data-closure-delete]");
      if (!button) return;
      deleting = closures.find((item) => item.id === button.dataset.closureDelete);
      if (!deleting) return;
      const files = deleting.remessas.length + deleting.retornos.length;
      deleteModal.querySelector("[data-closure-delete-name]").textContent = deleting.name;
      deleteModal.querySelector("[data-closure-delete-text]").textContent =
        `O fechamento de ${shortDate(deleting.from)} a ${shortDate(deleting.to)} sai da lista` +
        (files ? `, com ${files} ${files === 1 ? "arquivo" : "arquivos"} de remessa e retorno.` : ".") +
        " Os plantões e os pagamentos já feitos não mudam.";
      deleteModal.showModal();
    });
    deleteModal.querySelectorAll("[data-closure-delete-cancel]").forEach((button) => button.addEventListener("click", () => deleteModal.close()));
    deleteModal.querySelector("[data-closure-delete-form]").addEventListener("submit", () => {
      if (!deleting) return;
      closures.splice(closures.indexOf(deleting), 1);
      save();
      toast(`Fechamento excluído: ${deleting.name}.`);
      deleting = null;
      renderList();
    });

    document.querySelector("[data-closure-list] [data-closure-upload]").addEventListener("click", () => openUpload(closures));
    afterUpload = renderList;
    /* Começa nos fechamentos dos últimos 30 dias. */
    setLastDays(filters.elements.inicio, filters.elements.fim);
    renderList();
    return;
  }

  /* ===================================================== um fechamento */
  viewSection.hidden = false;
  const nameEl = document.querySelector("[data-closure-name]");
  const statusEl = document.querySelector("[data-closure-status]");
  const metaEl = document.querySelector("[data-closure-meta]");
  const body = document.querySelector("[data-closure-body]");
  const summary = document.querySelector("[data-closure-summary]");
  const kpis = document.querySelector("[data-closure-kpis]");
  const paymentType = document.querySelector("[data-closure-payment-type]");
  const selectAll = document.querySelector("[data-closure-select-all]");

  /* Conta usada para o tipo de pagamento escolhido ("" quando não há). */
  const accountOf = (person, type = paymentType.value) => {
    if (!person.bank) return "";
    if (type === "cpf") return person.bank.cpf;
    if (type === "cnpj") return person.bank.cnpj;
    return person.bank.favorite;
  };

  /* Marcados para a próxima remessa: quem tem conta e ainda tem a receber. */
  const payable = (person) => Boolean(accountOf(person)) && owed(person) > 0;
  const selected = new Set(closure.professionals.filter(payable).map((person) => person.name));
  let alerted = new Set();

  function renderHead() {
    nameEl.textContent = closure.name;
    const status = CLOSURE_STATUS[closureStatus(closure)];
    statusEl.className = `pp-search-tag pp-search-tag--${status.tone}`;
    statusEl.textContent = status.label;
    document.title = `Financeiro | ${closure.name} | Pega Plantão`;
    metaEl.textContent = `${shortDate(closure.from)} a ${shortDate(closure.to)} · ${HOURS_LABEL[closure.hours] || "Horas previstas"} · Criado em ${dateTime(closure.createdAt)} por ${closure.createdBy}`;
    document.querySelector('[data-closure-count="fechamento"]').textContent = String(closure.professionals.length);
    document.querySelector('[data-closure-count="remessa"]').textContent = closure.remessas.length ? String(closure.remessas.length) : "";
    document.querySelector('[data-closure-count="retorno"]').textContent = closure.retornos.length ? String(closure.retornos.length) : "";
  }

  function renderTable() {
    body.innerHTML = closure.professionals
      .map((person, index) => {
        const account = accountOf(person);
        const canSelect = payable(person);
        const checked = canSelect && selected.has(person.name);
        const settled = person.toReceive <= 0 || (owed(person) === 0 && !person.error);
        /* Dados bancários: texto cortado; o tooltip mostra tudo e copia. As
           duas últimas linhas abrem o tooltip para cima (o cartão corta). */
        const up = index >= closure.professionals.length - 2 ? " pp-tooltip--up" : "";
        const bankCell = !person.bank
          ? `<span class="pp-closure-missing">Não cadastrados</span>`
          : account
            ? `<span class="pp-tooltip pp-tooltip--start pp-closure-bank-tip${up}">
                <button type="button" class="pp-closure-bank" aria-describedby="closure-bank-${index}">${escape(account)}</button>
                <span class="pp-tooltip__bubble pp-closure-bank-tip__bubble">
                  <span id="closure-bank-${index}">${escape(account)}</span>
                  <button type="button" class="pp-closure-copy" aria-label="Copiar dados bancários de ${escape(person.name)}" title="Copiar" data-closure-copy="${index}">
                    <pp-icon type="tools" name="copy" monochrome="true" class="size-4" aria-hidden="true"></pp-icon>
                  </button>
                </span>
              </span>`
            : `<span class="pp-search-sub">Sem conta ${paymentType.value === "cnpj" ? "CNPJ" : "CPF"}</span>`;
        /* Opções: como no sistema atual, some quando já está pago. */
        const options = settled
          ? ""
          : withTip(
              "Lançar como pago manualmente",
              `<button type="button" class="pp-topbar-icon pp-closure-pay" aria-label="Lançar como pago manualmente: ${escape(person.name)}" data-closure-pay="${index}">
                <pp-icon type="sidebarSettings" name="setAsPaid" class="size-5" aria-hidden="true"></pp-icon>
              </button>`
            );
        return `<tr class="${alerted.has(person.name) ? "pp-closure-row--alert" : ""}">
          <td class="pp-search-table__check">
            <label class="pp-check" title="${canSelect ? "Incluir na remessa" : "Sem conta para pagamento ou nada a receber"}">
              <input type="checkbox" class="sr-only" aria-label="Incluir ${escape(person.name)} na remessa" data-closure-select="${index}" ${checked ? "checked" : ""} ${canSelect ? "" : "disabled"} />
              <pp-icon type="ui" name="check" stroke-width="3"></pp-icon>
            </label>
          </td>
          <td>
            <span class="pp-search-pro">
              <span class="pp-search-avatar" aria-hidden="true">${initialsOf(person.name)}</span>
              <span class="min-w-0"><strong class="pp-search-strong" title="${escape(person.name)}">${escape(person.name)}</strong><span class="pp-search-sub">${person.crm ? `CRM ${escape(person.crm)}` : "Sem CRM"}</span></span>
            </span>
          </td>
          <td>${bankCell}</td>
          <td class="text-right tabular-nums">${person.shifts}</td>
          <td class="text-right tabular-nums"><span class="pp-search-strong">${money(person.toReceive)}</span></td>
          <td class="text-right tabular-nums"><span class="pp-search-strong">${money(person.paid)}</span><span class="pp-search-sub">${(person.manual || []).some((entry) => !entry.reverted) ? `<span class="pp-closure-manual-tag" title="Tem lançamento manual">manual</span>` : ""}${percent(person.paid, person.toReceive)}%</span></td>
          <td>${tag(personStatus(person))}</td>
          <td class="text-right">${options}</td>
        </tr>`;
      })
      .join("");
    const selectable = closure.professionals.filter(payable);
    selectAll.checked = selectable.length > 0 && selectable.every((person) => selected.has(person.name));
    selectAll.indeterminate = !selectAll.checked && selectable.some((person) => selected.has(person.name));
    selectAll.disabled = selectable.length === 0;
  }

  function renderSummary() {
    const totals = totalsOf(closure);
    const missingBank = closure.professionals.filter((person) => !person.bank).length;
    const errors = closure.professionals.filter((person) => person.error).length;
    const chosen = closure.professionals.filter((person) => selected.has(person.name) && payable(person));
    const chosenTotal = round2(chosen.reduce((sum, person) => sum + owed(person), 0));
    summary.innerHTML =
      `<strong>${totals.professionals}</strong> profissionais` +
      (missingBank ? ` · <span class="pp-closure-missing">${missingBank} sem informações bancárias</span>` : "") +
      (errors ? ` · <span class="pp-closure-missing">${errors} com erro no pagamento</span>` : "") +
      ` · <strong>${chosen.length}</strong> ${chosen.length === 1 ? "marcado" : "marcados"} para a remessa (${money(chosenTotal)})`;
    const items = [
      ["Nº de plantões", totals.shifts.toLocaleString("pt-BR"), `${totals.professionals} ${totals.professionals === 1 ? "profissional" : "profissionais"}`],
      ["Total a pagar", money(totals.toPay), ""],
      ["Total pago", money(totals.paid), `${percentLabel(totals.paid, totals.toPay)} do total`],
      ["Falta pagar", money(totals.missing), totals.missing > 0 ? `${percentLabel(totals.missing, totals.toPay)} do total` : "Tudo pago"],
    ];
    kpis.innerHTML = items
      .map(([label, value, note]) => `<div class="pp-report-kpi"><dt>${label}</dt><dd>${value}</dd>${note ? `<span>${escape(note)}</span>` : ""}</div>`)
      .join("");
  }

  const render = () => {
    renderHead();
    renderTable();
    renderSummary();
    renderRemessas();
    renderRetornos();
    renderManual();
  };

  /* Seleção para a remessa */
  body.addEventListener("change", (event) => {
    const input = event.target.closest("[data-closure-select]");
    if (!input) return;
    const person = closure.professionals[Number(input.dataset.closureSelect)];
    if (input.checked) selected.add(person.name);
    else selected.delete(person.name);
    renderTable();
    renderSummary();
  });
  selectAll.addEventListener("change", () => {
    closure.professionals.filter(payable).forEach((person) => (selectAll.checked ? selected.add(person.name) : selected.delete(person.name)));
    renderTable();
    renderSummary();
  });

  /* Tipo de pagamento: muda a conta mostrada e quem pode ser pago. */
  paymentType.addEventListener("change", () => {
    closure.professionals.forEach((person) => {
      if (!payable(person)) selected.delete(person.name);
    });
    renderTable();
    renderSummary();
  });

  /* Validar dados cadastrais: destaca quem não tem conta para o tipo. */
  document.querySelector("[data-closure-validate]").addEventListener("click", () => {
    const missing = closure.professionals.filter((person) => owed(person) > 0 && !accountOf(person));
    alerted = new Set(missing.map((person) => person.name));
    renderTable();
    if (!missing.length) {
      toast(`Dados cadastrais completos: os ${closure.professionals.length} profissionais têm conta para pagamento.`);
      return;
    }
    const names = missing
      .slice(0, 3)
      .map((person) => person.name)
      .join(", ");
    toast(`${missing.length} ${missing.length === 1 ? "profissional sem conta" : "profissionais sem conta"} para pagamento: ${names}${missing.length > 3 ? "…" : ""}`, { tone: "error" });
    body.querySelector(".pp-closure-row--alert")?.scrollIntoView({ behavior: "smooth", block: "center" });
  });

  /* Copiar dados bancários (botão no tooltip). */
  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const area = Object.assign(document.createElement("textarea"), { value: text });
      area.style.cssText = "position:fixed;opacity:0";
      document.body.append(area);
      area.select();
      const ok = document.execCommand("copy");
      area.remove();
      return ok;
    }
  }
  body.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-closure-copy]");
    if (!button) return;
    const person = closure.professionals[Number(button.dataset.closureCopy)];
    const text = accountOf(person);
    if (!text) return;
    const ok = await copyText(text);
    toast(ok ? `Dados bancários de ${person.name} copiados.` : "Não foi possível copiar. Selecione o texto no tooltip.", { tone: ok ? "success" : "error" });
    if (ok) {
      button.classList.add("pp-closure-copy--done");
      window.setTimeout(() => button.classList.remove("pp-closure-copy--done"), 1500);
    }
  });

  /* ------------------------------------------- lançar como pago manualmente
     Mostra o que o profissional tem a receber, o que já foi pago e o que
     falta; avisa quando ele está numa remessa ainda sem retorno (o retorno
     também daria baixa: pagamento em dobro). O valor pode ser parcial; data,
     forma e observação ficam registradas em Lançamentos manuais (aba
     Retorno), de onde dá para estornar. O aviso de sucesso tem Desfazer. */
  const paidModal = document.querySelector("#closure-paid-modal");
  const paidForm = paidModal.querySelector("[data-closure-paid-form]");
  const paidError = paidModal.querySelector("[data-closure-paid-error]");
  const paidPending = paidModal.querySelector("[data-closure-paid-pending]");
  const todayIso = () => {
    const now = new Date();
    return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  };
  const formatAmount = (value) => value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const parseAmount = (text) => {
    const clean = String(text).replace(/[^\d,.-]/g, "");
    const normalized = clean.includes(",") ? clean.replace(/\./g, "").replace(",", ".") : clean;
    const value = Number(normalized);
    return Number.isFinite(value) ? round2(value) : NaN;
  };
  const pendingRemessas = (person) => closure.remessas.filter((remessa) => remessa.status === "novo" && remessa.items.some((entry) => entry.name === person.name));
  let paying = null;

  body.addEventListener("click", (event) => {
    const button = event.target.closest("[data-closure-pay]");
    if (!button) return;
    paying = closure.professionals[Number(button.dataset.closurePay)];
    paidForm.reset();
    paidModal.querySelector("[data-closure-paid-name]").textContent = paying.name;
    paidModal.querySelector("[data-closure-paid-total]").textContent = money(paying.toReceive);
    paidModal.querySelector("[data-closure-paid-done]").textContent = money(paying.paid);
    paidModal.querySelector("[data-closure-paid-owed]").textContent = money(owed(paying));
    paidForm.elements.valor.value = formatAmount(owed(paying));
    paidForm.elements.data.value = todayIso();
    paidForm.elements.data.max = todayIso();
    paidForm.elements.forma.value = paying.bank?.method === "TED" ? "TED" : "Pix";
    paidForm.elements.forma.dispatchEvent(new Event("change", { bubbles: true }));
    const pending = pendingRemessas(paying);
    paidPending.hidden = !pending.length;
    if (pending.length) {
      const amount = round2(pending.reduce((sum, remessa) => sum + (remessa.items.find((entry) => entry.name === paying.name)?.amount || 0), 0));
      paidPending.innerHTML = `<strong>Remessa aguardando retorno.</strong> ${escape(paying.name)} está em ${pending.map((remessa) => escape(remessa.file)).join(", ")} (${money(amount)}). Quando o retorno chegar, esse valor também será baixado: lançar agora pode pagar em dobro.`;
    }
    paidError.hidden = true;
    paidModal.showModal();
    paidModal.querySelector("[data-closure-paid-cancel][autofocus]")?.focus();
  });
  paidModal.querySelectorAll("[data-closure-paid-cancel]").forEach((button) => button.addEventListener("click", () => paidModal.close()));
  paidForm.addEventListener("input", () => (paidError.hidden = true));

  function applyManual(person, entry) {
    person.manual ||= [];
    person.manual.push(entry);
    person.paid = round2(person.paid + entry.amount);
    person.error = false;
    if (!payable(person)) selected.delete(person.name);
  }
  function removeManual(person, entry, { keep }) {
    person.paid = round2(Math.max(0, person.paid - entry.amount));
    if (keep) {
      entry.reverted = true;
      entry.revertedAt = new Date().toISOString();
      entry.revertedBy = COORDINATOR;
    } else {
      person.manual = person.manual.filter((item) => item !== entry);
    }
  }

  paidForm.addEventListener("submit", (event) => {
    if (!paying) return;
    const amount = parseAmount(paidForm.elements.valor.value);
    const date = paidForm.elements.data.value;
    const due = owed(paying);
    let message = "";
    let field = null;
    if (!(amount > 0)) [message, field] = ["Informe o valor pago.", paidForm.elements.valor];
    else if (amount > due + 0.005) [message, field] = [`O valor passa do que falta pagar (${money(due)}).`, paidForm.elements.valor];
    else if (!date) [message, field] = ["Informe a data do pagamento.", paidForm.elements.data];
    else if (date > todayIso()) [message, field] = ["A data do pagamento não pode ser futura.", paidForm.elements.data];
    if (message) {
      event.preventDefault();
      paidError.textContent = message;
      paidError.hidden = false;
      field?.focus();
      return;
    }
    const person = paying;
    const entry = {
      id: `man-${Date.now()}`,
      amount,
      date,
      method: paidForm.elements.forma.value,
      note: paidForm.elements.nota.value.trim(),
      at: new Date().toISOString(),
      by: COORDINATOR,
    };
    applyManual(person, entry);
    save();
    render();
    paying = null;
    toast(`${money(amount)} lançado como pago para ${person.name}.`, {
      action: {
        label: "Desfazer",
        onClick: () => {
          removeManual(person, entry, { keep: false });
          if (payable(person)) selected.add(person.name);
          save();
          render();
          toast(`Lançamento desfeito: ${person.name}.`);
        },
      },
    });
  });

  /* Lançamentos manuais (aba Retorno) e estorno */
  const METHOD_LABEL = { Pix: "Pix", TED: "TED", Dinheiro: "Dinheiro", Outro: "Outro" };
  function manualEntries() {
    return closure.professionals
      .flatMap((person, index) => (person.manual || []).map((entry) => ({ person, index, entry })))
      .sort((a, b) => b.entry.at.localeCompare(a.entry.at));
  }
  function renderManual() {
    const list = manualEntries();
    const active = list.filter(({ entry }) => !entry.reverted).length;
    document.querySelector("[data-closure-manual-count]").textContent = list.length ? String(active) : "";
    document.querySelector("[data-closure-manual-empty]").hidden = list.length > 0;
    document.querySelector("[data-closure-manual-body]").innerHTML = list
      .map(
        ({ person, index, entry }) => `<tr class="${entry.reverted ? "pp-closure-row--muted" : ""}">
          <td><span class="pp-search-strong" title="${escape(person.name)}">${escape(person.name)}</span><span class="pp-search-sub">${person.crm ? `CRM ${escape(person.crm)}` : "Sem CRM"}</span></td>
          <td class="text-right tabular-nums"><span class="pp-search-strong">${money(entry.amount)}</span></td>
          <td class="tabular-nums">${shortDate(entry.date)}</td>
          <td>${METHOD_LABEL[entry.method] || escape(entry.method)}</td>
          <td><span class="block truncate" title="${escape(entry.note)}">${entry.note ? escape(entry.note) : "—"}</span></td>
          <td><span class="pp-search-strong tabular-nums">${dateTime(entry.at)}</span><span class="pp-search-sub">por ${escape(entry.by)}</span></td>
          <td>${entry.reverted ? `${tag({ label: "Estornado", tone: "gray" })}<span class="pp-search-sub">${dateTime(entry.revertedAt)}</span>` : tag({ label: "Lançado", tone: "green" })}</td>
          <td class="text-right">${
            entry.reverted
              ? ""
              : withTip(
                  "Estornar lançamento",
                  `<button type="button" class="pp-topbar-icon" aria-label="Estornar ${money(entry.amount)} de ${escape(person.name)}" data-closure-reverse="${index}|${escape(entry.id)}">
                    <pp-icon type="tools" name="reload" class="size-5" aria-hidden="true"></pp-icon>
                  </button>`
                )
          }</td>
        </tr>`
      )
      .join("");
  }

  const reverseModal = document.querySelector("#closure-reverse-modal");
  let reversing = null;
  document.querySelector("[data-closure-manual-body]").addEventListener("click", (event) => {
    const button = event.target.closest("[data-closure-reverse]");
    if (!button) return;
    const [index, entryId] = button.dataset.closureReverse.split("|");
    const person = closure.professionals[Number(index)];
    const entry = person?.manual?.find((item) => item.id === entryId);
    if (!entry) return;
    reversing = { person, entry };
    reverseModal.querySelector("[data-closure-reverse-heading]").textContent = `Estornar ${money(entry.amount)} de ${person.name}?`;
    reverseModal.showModal();
  });
  reverseModal.querySelectorAll("[data-closure-reverse-cancel]").forEach((button) => button.addEventListener("click", () => reverseModal.close()));
  reverseModal.querySelector("[data-closure-reverse-form]").addEventListener("submit", () => {
    if (!reversing) return;
    const { person, entry } = reversing;
    removeManual(person, entry, { keep: true });
    if (payable(person)) selected.add(person.name);
    save();
    render();
    toast(`Lançamento estornado: ${money(entry.amount)} de ${person.name}.`);
    reversing = null;
  });

  /* --------------------------------------------------------------- abas */
  const tabs = [...document.querySelectorAll("[data-closure-tab]")];
  function selectTab(name, focus = false) {
    tabs.forEach((tab) => {
      const active = tab.dataset.closureTab === name;
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
      if (active && focus) tab.focus();
    });
    document.querySelectorAll("[data-closure-panel]").forEach((panel) => (panel.hidden = panel.dataset.closurePanel !== name));
    const url = new URL(location.href);
    if (name === "fechamento") url.searchParams.delete("aba");
    else url.searchParams.set("aba", name);
    history.replaceState(history.state, "", url);
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => selectTab(tab.dataset.closureTab));
    tab.addEventListener("keydown", (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      selectTab(tabs[(index + step + tabs.length) % tabs.length].dataset.closureTab, true);
    });
  });

  /* ------------------------------------------------------------- remessa */
  const remessaModal = document.querySelector("#closure-remessa-modal");
  const remessaForm = remessaModal.querySelector("[data-closure-remessa-form]");
  const remessaError = remessaModal.querySelector("[data-closure-remessa-error]");
  const BANK_NAMES = Object.fromEntries([...remessaForm.elements.banco.options].map((option) => [option.value, option.textContent]));

  /* Quem entra no arquivo com os dados do formulário. */
  function remessaItems() {
    const type = remessaForm.elements.tipo.value;
    const sicoob = remessaForm.elements.banco.value === "756";
    const pct = Math.min(100, Math.max(1, Number(remessaForm.elements.percentual.value) || 100));
    return closure.professionals
      .filter((person) => selected.has(person.name) && owed(person) > 0)
      .map((person) => ({ person, account: accountOf(person, type) }))
      .filter(({ account }) => account && !(sicoob && account.startsWith("Pix")))
      .map(({ person, account }) => ({ name: person.name, account, amount: round2((owed(person) * pct) / 100) }));
  }
  /* Contas da empresa cadastradas por banco (Configurações › Contas
     Bancárias). Protótipo: Bradesco com duas, Unicred sem nenhuma. */
  function companyAccounts(bank) {
    if (bank === "136") return [];
    const count = bank === "237" ? 2 : 1;
    const digits = (value, size) => String(value % 10 ** size).padStart(size, "0");
    return Array.from({ length: count }, (_, index) => {
      const seed = hash(`conta-empresa|${bank}|${index}`);
      return {
        agency: `${digits(seed, 4)}-${seed % 10}`,
        account: `${digits(seed >>> 4, 5)}-${(seed >>> 3) % 10}`,
        agreement: digits(seed >>> 2, 9) + digits(seed >>> 7, 3),
        company: index ? "Pega Plantão Serviços Médicos Ltda" : "Hospital e Maternidade Pega Plantão Ltda",
        cnpj: index ? "41.226.093/0001-17" : "57.912.734/0001-54",
      };
    });
  }
  const accountsBody = remessaModal.querySelector("[data-closure-accounts]");
  let accounts = [];
  function renderAccounts() {
    accounts = companyAccounts(remessaForm.elements.banco.value);
    remessaModal.querySelector("[data-closure-accounts-empty]").hidden = accounts.length > 0;
    accountsBody.innerHTML = accounts
      .map(
        (item, index) => `<tr>
          <td class="pp-search-table__check">
            <label class="pp-check pp-check--radio" title="Usar esta conta">
              <input type="radio" class="sr-only" name="contaEmpresa" value="${index}" aria-label="Usar a conta ${escape(item.account)} da agência ${escape(item.agency)}" ${index === 0 ? "checked" : ""} />
            </label>
          </td>
          <td class="tabular-nums">${escape(item.agency)}</td>
          <td class="tabular-nums">${escape(item.account)}</td>
          <td class="tabular-nums">${escape(item.agreement)}</td>
          <td><span class="pp-search-strong" title="${escape(item.company)}">${escape(item.company)}</span></td>
          <td class="text-right tabular-nums">${escape(item.cnpj)}</td>
        </tr>`
      )
      .join("");
  }
  /* Clicar na linha escolhe a conta. */
  accountsBody.addEventListener("click", (event) => {
    const radio = event.target.closest("tr")?.querySelector("input[type=radio]");
    if (radio && !radio.checked) {
      radio.checked = true;
      radio.dispatchEvent(new Event("change", { bubbles: true }));
    }
  });

  function updateRemessaLead() {
    const items = remessaItems();
    const total = round2(items.reduce((sum, item) => sum + item.amount, 0));
    remessaModal.querySelector("[data-closure-remessa-lead]").innerHTML =
      `Você vai pagar <strong>${money(total)}</strong> para <strong>${items.length}</strong> ${items.length === 1 ? "profissional" : "profissionais"}`;
    const sicoob = remessaForm.elements.banco.value === "756";
    remessaModal.querySelector("[data-closure-remessa-notice]").hidden = !sicoob;
    remessaForm.elements.ciente.required = sicoob;
  }
  const clearRemessaError = () => (remessaError.hidden = true);
  ["input", "change"].forEach((type) =>
    remessaForm.addEventListener(type, (event) => {
      clearRemessaError();
      if (event.target === remessaForm.elements.banco) renderAccounts();
      updateRemessaLead();
    })
  );

  document.querySelector("[data-closure-new-remessa]").addEventListener("click", () => {
    remessaForm.reset();
    remessaForm.elements.tipo.value = paymentType.value;
    remessaForm.elements.tipo.dispatchEvent(new Event("change", { bubbles: true }));
    remessaForm.elements.banco.dispatchEvent(new Event("change", { bubbles: true }));
    remessaModal.querySelector("[data-closure-remessa-name]").textContent = closure.name;
    renderAccounts();
    remessaError.hidden = true;
    updateRemessaLead();
    remessaModal.showModal();
  });
  remessaModal.querySelectorAll("[data-closure-remessa-cancel]").forEach((button) => button.addEventListener("click", () => remessaModal.close()));

  remessaForm.addEventListener("submit", (event) => {
    const items = remessaItems();
    const chosen = new FormData(remessaForm).get("contaEmpresa");
    const company = chosen === null ? null : accounts[Number(chosen)];
    const invalid = [...remessaForm.elements].find((element) => element.willValidate && !element.checkValidity());
    let message = "";
    if (!accounts.length) message = "Escolha um banco com conta da empresa cadastrada.";
    else if (!company) message = "Escolha a conta da empresa que paga a remessa.";
    else if (invalid) message = invalid.name === "ciente" ? "Marque “Estou ciente” para criar o arquivo." : invalid.name === "percentual" ? "Total a pagar: informe de 1% a 100%." : "Confira os dados da remessa.";
    else if (!items.length) message = "Nenhum profissional marcado tem conta para esse tipo de pagamento e banco.";
    if (message) {
      event.preventDefault();
      remessaError.textContent = message;
      remessaError.hidden = false;
      invalid?.focus();
      return;
    }
    const now = new Date();
    const data = Object.fromEntries(new FormData(remessaForm));
    const stamp = `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}${pad2(now.getHours())}${pad2(now.getMinutes())}${pad2(now.getSeconds())}`;
    const remessa = {
      id: `rem-${now.getTime()}`,
      file: `Remessa_${stamp}.rem`,
      createdAt: now.toISOString(),
      createdBy: COORDINATOR,
      bank: data.banco,
      bankLabel: BANK_NAMES[data.banco] || data.banco,
      agency: company.agency,
      account: company.account,
      agreement: company.agreement,
      company: company.company,
      cnpj: company.cnpj,
      paymentDate: data.data || "",
      type: data.tipo,
      pct: Number(data.percentual) || 100,
      total: round2(items.reduce((sum, item) => sum + item.amount, 0)),
      items: items.map((item) => ({ ...item, doc: docNumber(hash(`${stamp}|${item.name}`)) })),
      status: "novo",
    };
    closure.remessas.unshift(remessa);
    save();
    render();
    selectTab("remessa");
    toast(`Arquivo de remessa criado: ${items.length} ${items.length === 1 ? "profissional" : "profissionais"}, ${money(remessa.total)}.`);
  });

  /* Remessa e retorno: Download e Visualizar (prévia abaixo da linha). */
  const openPreview = new Set();
  const fileOptions = (kind, fileId) => {
    const open = openPreview.has(fileId);
    return `<span class="pp-closure-options">${withTip(
      "Download",
      `<button type="button" class="pp-topbar-icon" aria-label="Download do arquivo" data-closure-download="${kind}|${escape(fileId)}">
        <pp-icon type="tools" name="download" class="size-5" aria-hidden="true"></pp-icon>
      </button>`
    )}${withTip(
      open ? "Fechar" : "Visualizar",
      `<button type="button" class="pp-topbar-icon" aria-label="${open ? "Fechar a visualização" : "Visualizar o arquivo"}" aria-expanded="${open}" data-closure-view-file="${kind}|${escape(fileId)}">
        <pp-icon type="tools" name="${open ? "eyeClosed" : "eyeOpen"}" class="size-5" aria-hidden="true"></pp-icon>
      </button>`
    )}</span>`;
  };

  function renderRemessas() {
    const tbody = document.querySelector("[data-closure-remessa-body]");
    document.querySelector("[data-closure-remessa-empty]").hidden = closure.remessas.length > 0;
    tbody.innerHTML = closure.remessas
      .map((remessa) => {
        const done = remessa.status === "processado";
        const row = `<tr>
          <td><span class="pp-search-strong" title="${escape(remessa.file)}">${escape(remessa.file)}</span><span class="pp-search-sub">${remessa.items.length} ${remessa.items.length === 1 ? "profissional" : "profissionais"}${remessa.paymentDate ? ` · pagamento em ${shortDate(remessa.paymentDate)}` : ""}</span></td>
          <td><span class="pp-search-strong tabular-nums">${dateTime(remessa.createdAt)}</span><span class="pp-search-sub">por ${escape(remessa.createdBy)}</span></td>
          <td>${escape(remessa.bankLabel || BANK_NAMES[remessa.bank] || remessa.bank)}</td>
          <td class="tabular-nums"><span class="pp-search-strong">${escape(remessa.agency)}</span><span class="pp-search-sub">Conta ${escape(remessa.account)}</span></td>
          <td>${TYPE_LABEL[remessa.type] || remessa.type}</td>
          <td class="text-right tabular-nums">${remessa.pct}%</td>
          <td class="text-right tabular-nums"><span class="pp-search-strong">${money(remessa.total)}</span></td>
          <td>${tag(done ? { label: "Processado", tone: "green" } : { label: "Novo", tone: "blue" })}</td>
          <td class="text-right whitespace-nowrap">${fileOptions("remessa", remessa.id)}</td>
        </tr>`;
        return openPreview.has(remessa.id) ? `${row}<tr class="pp-closure-preview-row"><td colspan="9">${previewMarkup(closure, remessa)}</td></tr>` : row;
      })
      .join("");
  }

  function renderRetornos() {
    document.querySelector("[data-closure-retorno-empty]").hidden = closure.retornos.length > 0;
    document.querySelector("[data-closure-retorno-body]").innerHTML = closure.retornos
      .map((retorno) => {
        const remessa = closure.remessas.find((item) => item.id === retorno.remessaId);
        const row = `<tr>
          <td><span class="pp-search-strong" title="${escape(retorno.file)}">${escape(retorno.file)}</span></td>
          <td><span class="pp-search-strong tabular-nums">${dateTime(retorno.sentAt)}</span><span class="pp-search-sub">por ${escape(retorno.sentBy)}</span></td>
          <td>${escape(retorno.remessa)}</td>
          <td class="text-right tabular-nums">${retorno.paidCount ?? retorno.count ?? 0}</td>
          <td class="text-right tabular-nums${retorno.errorCount ? " pp-closure-missing" : ""}">${retorno.errorCount || 0}</td>
          <td class="text-right tabular-nums"><span class="pp-search-strong">${money(retorno.total)}</span></td>
          <td class="text-right whitespace-nowrap">${remessa ? fileOptions("retorno", retorno.id) : ""}</td>
        </tr>`;
        return remessa && openPreview.has(retorno.id) && retorno.items
          ? `${row}<tr class="pp-closure-preview-row"><td colspan="7">${previewMarkup(closure, remessa, retorno)}</td></tr>`
          : row;
      })
      .join("");
  }

  const fileFrom = (value) => {
    const [kind, fileId] = value.split("|");
    if (kind === "remessa") return { remessa: closure.remessas.find((item) => item.id === fileId), retorno: null, fileId };
    const retorno = closure.retornos.find((item) => item.id === fileId);
    return { remessa: closure.remessas.find((item) => item.id === retorno?.remessaId), retorno, fileId };
  };
  ["[data-closure-remessa-body]", "[data-closure-retorno-body]"].forEach((selector) =>
    document.querySelector(selector).addEventListener("click", (event) => {
      const downloadButton = event.target.closest("[data-closure-download]");
      const viewButton = event.target.closest("[data-closure-view-file]");
      const printButton = event.target.closest("[data-closure-preview-print]");
      if (downloadButton) {
        const { remessa, retorno } = fileFrom(downloadButton.dataset.closureDownload);
        if (remessa) download(closure, remessa, retorno);
      } else if (viewButton) {
        const { fileId } = fileFrom(viewButton.dataset.closureViewFile);
        if (openPreview.has(fileId)) openPreview.delete(fileId);
        else openPreview.add(fileId);
        renderRemessas();
        renderRetornos();
      } else if (printButton) {
        const preview = printButton.closest(".pp-closure-preview");
        preview.classList.add("pp-closure-preview--print");
        window.addEventListener("afterprint", () => preview.classList.remove("pp-closure-preview--print"), { once: true });
        window.print();
      }
    })
  );

  document.querySelector("[data-closure-view] [data-closure-upload]").addEventListener("click", () => openUpload([closure]));
  afterUpload = () => {
    closure.professionals.forEach((person) => {
      if (!payable(person)) selected.delete(person.name);
    });
    render();
    selectTab("retorno");
  };

  /* ------------------------------------------------------------ renomear */
  const renameModal = document.querySelector("#closure-rename-modal");
  const renameForm = renameModal.querySelector("[data-closure-rename-form]");
  document.querySelector("[data-closure-rename]").addEventListener("click", () => {
    renameForm.elements.nome.value = closure.name;
    renameModal.showModal();
    renameForm.elements.nome.select();
  });
  renameModal.querySelectorAll("[data-closure-rename-cancel]").forEach((button) => button.addEventListener("click", () => renameModal.close()));
  renameForm.addEventListener("submit", (event) => {
    const value = renameForm.elements.nome.value.trim();
    if (!value) {
      event.preventDefault();
      renameForm.elements.nome.focus();
      return;
    }
    closure.name = value;
    save();
    renderHead();
    toast("Nome do fechamento salvo.");
  });

  /* ------------------------------------------------------------- início */
  render();
  const tab = new URL(location.href).searchParams.get("aba");
  selectTab(["remessa", "retorno"].includes(tab) ? tab : "fechamento");
  /* Chegando de Relatórios (Criar fechamento): confirma a criação. */
  if (document.referrer.includes("/painel/relatorios") && Date.now() - new Date(closure.createdAt).getTime() < 15000) {
    toast(`Fechamento criado: ${closure.name}.`);
  }
})();
