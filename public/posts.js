/* Comunicados (atual: alpha.pegaplantao.com.br/Comunicados).

   Lista dos comunicados do Pega Plantão para o gestor, do mais novo ao mais
   antigo, com filtros (título, período e situação) que valem ao clicar em
   Filtrar. "Ver" abre o comunicado num modal. Um comunicado ainda não lido
   tem a etiqueta "Novo" e, no modal, "Lembrar mais tarde" (fecha e continua
   não lido) e "Ok, entendi." (marca como lido); depois de lido o rodapé só
   tem "Fechar". Os lidos ficam no navegador ("pp-comunicados-lidos").

   Os textos são os do atual (os de teste, como o Pong, ficaram de fora). O
   corpo é HTML escrito aqui, com as classes .pp-news-body*.
   A lista é uma linha do tempo (como o Histórico do plantão, .pp-timeline):
   um rótulo por mês e um registro por comunicado, com o ponto na cor do
   tipo (kind: novidade, aviso, promocao, boas-vindas). O mais recente do
   resultado dos filtros fica aberto: imagem (campo image, se houver) e um
   resumo maior do texto; os outros mostram só a prévia. */
(() => {
  const READ_KEY = "pp-comunicados-lidos";
  const EQUIPE = '<p class="pp-news-body__sign"><pp-icon type="topbar" name="post" class="size-5" aria-hidden="true"></pp-icon>Equipe Pega Plantão</p>';
  const CDN = "https://cdn-images.pegaplantao.com.br/images/system-announcements/";
  /* Tipo: rótulo e o tom do ponto na linha do tempo (modificadores do
     .pp-timeline__item, os mesmos do Histórico do plantão). */
  const KINDS = {
    novidade: { label: "Novidade", tone: "create" },
    aviso: { label: "Aviso", tone: "change" },
    promocao: { label: "Promoção", tone: "request" },
    "boas-vindas": { label: "Boas-vindas", tone: "assign" },
  };
  const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

  const POSTS = [
    {
      id: "manutencao-dezembro-2026",
      kind: "aviso",
      title: "🛠️ Manutenção programada",
      date: "2026-12-15T09:30",
      preview: "No sábado, 19/12, das 23:00 às 02:00, o sistema pode ficar indisponível por alguns minutos.",
      body: `
        <p>Para melhorar a estabilidade do Pega Plantão, faremos uma manutenção programada:</p>
        <div class="pp-news-body__box">
          <p class="pp-news-body__heading">Sábado, 19/12/2026, das 23:00 às 02:00</p>
          <p>Durante esse período o sistema pode ficar indisponível por alguns minutos. Os check-ins feitos pelo aplicativo ficam guardados e são enviados assim que o sistema voltar.</p>
        </div>
        <p>Se puder, evite publicar escalas ou gerar fechamentos nesse horário.</p>
        ${EQUIPE}`,
    },
    {
      id: "novidades-novembro-2026",
      kind: "novidade",
      title: "📌 Novidades de Novembro",
      date: "2026-11-11T17:49",
      preview: "Confira as principais novidades e melhorias que chegaram ao Pega Plantão neste mês!",
      body: `
        <p>Confira as principais novidades e melhorias que chegaram ao Pega Plantão neste mês!</p>
        <div class="pp-news-body__box">
          <p class="pp-news-body__heading">1. Nova estrutura de Módulos</p>
          <p>O sistema agora conta com uma organização modular, facilitando a identificação e a contratação de funcionalidades conforme as necessidades da sua instituição.</p>
          <p>Conheça os módulos disponíveis:</p>
          <ul>
            <li><a href="https://www.pegaplantao.com.br/Financeiro/Conheca" target="_blank" rel="noopener">Financeiro Avançado</a></li>
            <li><a href="https://www.pegaplantao.com.br/Credenciamento/Conheca" target="_blank" rel="noopener">Credenciamento</a></li>
            <li><a href="https://www.pegaplantao.com.br/RegistroDePresenca/Conheca" target="_blank" rel="noopener">Entrada e Saída Avançado</a></li>
          </ul>
        </div>
        <div class="pp-news-body__box">
          <p class="pp-news-body__heading">2. Reorganização das Preferências de Entrada e Saída</p>
          <p>As configurações de Entrada e Saída foram reorganizadas para oferecer uma experiência mais simples, intuitiva e prática, facilitando o acesso e a configuração das preferências.</p>
        </div>
        <div class="pp-news-body__box">
          <p class="pp-news-body__heading">3. Novo Relatório Financeiro Unificado</p>
          <p>Um relatório único que reúne diferentes formatos de visualização e todas as variações de pagamento e informações financeiras em um só lugar.</p>
          <p>Mais flexibilidade para combinar dados, personalizar os filtros e consultar as informações financeiras sem ter que mudar de relatório!</p>
        </div>
        <div class="pp-news-body__box">
          <p class="pp-news-body__heading">4. Documentos &gt; Variáveis Dinâmicas: crie variáveis personalizadas!</p>
          <p>Agora é possível integrar o módulo de Credenciamento com as habilidades dos profissionais.</p>
          <p>Combine variáveis do cadastro e das habilidades para gerar contratos, declarações e outros documentos personalizados, com preenchimento automático das informações.</p>
        </div>
        <div class="pp-news-body__box">
          <p class="pp-news-body__heading">5. Nova aba de Pagamentos do Profissional</p>
          <p>Agora você pode lançar valores adicionais ou descontos diretamente no perfil de cada profissional.</p>
          <p>Ideal para registrar pagamentos avulsos e ajustes pontuais, mantendo as informações centralizadas.</p>
          <p>Os lançamentos também serão apresentados no <strong>Relatório Financeiro Unificado</strong>, facilitando o acompanhamento e a conferência dos valores.</p>
        </div>
        <div class="pp-news-body__box">
          <p class="pp-news-body__heading">6. Histórico de Aprovações de Documentos</p>
          <p>Agora é possível consultar o histórico de aprovações de um documento, acompanhando todas as vezes em que ele foi enviado e aprovado.</p>
          <p>Ideal para documentos recorrentes, como notas fiscais e outros comprovantes que precisam ser enviados mensalmente.</p>
          <p>Como funciona? Em vez de criar um novo tipo de documento para cada envio, o profissional pode utilizar o mesmo documento para realizar os envios recorrentes. A cada novo envio, a empresa consegue consultar o histórico das aprovações anteriores, mantendo o acompanhamento e a rastreabilidade da documentação em um só lugar.</p>
        </div>
        <div class="pp-news-body__box pp-news-body__box--center">
          <p class="pp-news-body__heading">Quer conhecer todos os detalhes?</p>
          <p>Confira o material completo na nossa Central de Ajuda: <a href="https://ajuda.pegaplantao.com.br/" target="_blank" rel="noopener"><strong>acesse aqui!</strong></a></p>
        </div>
        <hr />
        <p>Essas são as principais novidades de novembro! Continue acompanhando nossa Central de Comunicados para ficar por dentro das melhorias e novas funcionalidades do Pega Plantão.</p>
        ${EQUIPE}`,
    },
    {
      id: "black-friday-2026",
      kind: "promocao",
      title: "🏷️ Black Friday",
      date: "2026-10-28T19:00",
      preview: "É hora da grande mudança na gestão da sua equipe. Garanta uma condição exclusiva de fim de ano!",
      body: `
        <div class="pp-news-body__box pp-news-body__box--center">
          <p class="pp-news-body__heading">É hora da grande mudança na gestão da sua equipe.</p>
          <p>Garanta uma condição exclusiva de fim de ano! Fale com um de nossos consultores.</p>
        </div>
        ${EQUIPE}`,
    },
    {
      id: "bem-vindo-comunicados",
      kind: "boas-vindas",
      title: "📢 Bem-vindo aos Comunicados do Pega Plantão!",
      date: "2026-07-20T20:55",
      image: `${CDN}comunicados3.png`,
      imageAlt: "Ícone de Comunicados no menu do Pega Plantão",
      preview: "A partir de agora, este será o nosso canal oficial para compartilhar informações importantes sobre o Pega Plantão.",
      body: `
        <img src="${CDN}comunicados3.png" alt="Ícone de Comunicados no menu do Pega Plantão" class="pp-news-body__image" />
        <p>A partir de agora, este será o nosso canal oficial para compartilhar informações importantes sobre o Pega Plantão.</p>
        <div class="pp-news-body__box">
          <p class="pp-news-body__heading">Neste espaço você encontrará:</p>
          <ul>
            <li>Novas funcionalidades;</li>
            <li>Melhorias e atualizações;</li>
            <li>Avisos importantes;</li>
            <li>Manutenções;</li>
            <li>Dicas de uso e materiais de apoio.</li>
          </ul>
        </div>
        <div class="pp-news-body__box">
          <p class="pp-news-body__heading">Central de Ajuda</p>
          <p>A Central de Ajuda, que antes ficava no menu superior, agora está disponível diretamente no menu lateral, abaixo de <strong>Meus Dados</strong>.</p>
          <p>Sempre que precisar consultar tutoriais, artigos ou materiais de apoio, basta acessá-la conforme o exemplo abaixo:</p>
          <img src="${CDN}comunicados.gif" alt="Animação mostrando onde fica a Central de Ajuda no menu" class="pp-news-body__image" />
          <p>Você também pode usar <a href="https://ajuda.pegaplantao.com.br/" target="_blank" rel="noopener"><strong>este link</strong></a> para acessar a Central de Ajuda.</p>
        </div>
        <hr />
        <p>Sempre que publicarmos uma novidade, ela aparecerá neste espaço. Você também poderá voltar a qualquer momento para consultar comunicados anteriores, formando um histórico de novidades e avisos do sistema.</p>
        ${EQUIPE}`,
    },
    {
      id: "novidade-julho-2026",
      kind: "novidade",
      title: "🗓️ Novidade - Julho",
      date: "2026-07-06T13:09",
      preview: "Nova funcionalidade: seus relatórios agora ficam salvos automaticamente.",
      body: `
        <div class="pp-news-body__box">
          <p class="pp-news-body__heading">🚀 Nova funcionalidade</p>
          <p><strong>Seus relatórios agora ficam salvos automaticamente.</strong></p>
          <p>Gere relatórios quando precisar e consulte o histórico na nova aba <strong>Arquivos</strong>. Não é mais necessário gerar novamente o mesmo relatório.</p>
          <p><a href="/painel/relatorios">Saiba mais 📊</a></p>
        </div>
        ${EQUIPE}`,
    },
  ];

  /* Lidos por padrão (exemplo): os anteriores a novembro; os dois mais
     recentes chegam como "Novo" na primeira visita. */
  const DEFAULT_READ = POSTS.filter((item) => item.date < "2026-11-01").map((item) => item.id);

  const escape = (text) =>
    String(text ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const normalize = (text) => String(text ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  function dateParts(iso) {
    const [day, time] = iso.split("T");
    const [y, m, d] = day.split("-");
    return { date: `${d}/${m}/${y}`, time: time.slice(0, 5) };
  }

  function loadRead() {
    try {
      const saved = JSON.parse(localStorage.getItem(READ_KEY));
      if (Array.isArray(saved)) return new Set(saved);
    } catch {}
    return new Set(DEFAULT_READ);
  }
  let read = loadRead();
  function saveRead() {
    try {
      localStorage.setItem(READ_KEY, JSON.stringify([...read]));
    } catch {}
  }

  const form = document.querySelector("[data-news-filters]");
  const list = document.querySelector("[data-news-list]");
  const summary = document.querySelector("[data-news-summary]");
  const empty = document.querySelector("[data-news-empty]");
  const modal = document.getElementById("news-modal");
  const modalTitle = modal.querySelector("[data-news-modal-title]");
  const modalDate = modal.querySelector("[data-news-modal-date]");
  const modalBody = modal.querySelector("[data-news-modal-body]");
  const footUnread = modal.querySelector("[data-news-unread-actions]");
  const footRead = modal.querySelector("[data-news-read-actions]");

  let filters = { title: "", from: "", to: "", status: "" };
  let current = null;
  let opener = null;

  function matches(item) {
    const day = item.date.slice(0, 10);
    if (filters.title && !normalize(item.title).includes(normalize(filters.title))) return false;
    if (filters.from && day < filters.from) return false;
    if (filters.to && day > filters.to) return false;
    if (filters.status === "novos" && read.has(item.id)) return false;
    if (filters.status === "lidos" && !read.has(item.id)) return false;
    return true;
  }

  /* Resumo do mais recente: o texto do corpo, sem a assinatura. */
  function excerpt(item) {
    const holder = document.createElement("div");
    holder.innerHTML = item.body;
    holder.querySelectorAll(".pp-news-body__sign, img").forEach((node) => node.remove());
    /* Títulos das caixas viram frase: ponto no fim, se não tiverem pontuação. */
    holder.querySelectorAll(".pp-news-body__heading").forEach((node) => {
      if (!/[.!?:]$/.test(node.textContent.trim())) node.append(".");
    });
    holder.querySelectorAll("p, li, div").forEach((node) => node.append(" "));
    return holder.textContent.replace(/\s+/g, " ").trim();
  }

  /* Um registro da linha do tempo. open: o mais recente, aberto (imagem e
     resumo maior). */
  function entry(item, open) {
    const { date, time } = dateParts(item.date);
    const isNew = !read.has(item.id);
    const kind = KINDS[item.kind] || KINDS.novidade;
    const image = open && item.image ? `<img src="${escape(item.image)}" alt="${escape(item.imageAlt || "")}" class="pp-news-entry__image" />` : "";
    return `
      <li class="pp-timeline__item pp-timeline__item--${kind.tone} pp-news-entry${open ? " pp-news-entry--open" : ""}${isNew ? " pp-news-entry--new" : ""}">
        <span class="pp-timeline__dot" aria-hidden="true"></span>
        <article class="pp-timeline__card pp-news-entry__card" aria-labelledby="news-entry-${escape(item.id)}">
          <header class="pp-news-entry__header">
            <p class="pp-timeline__meta">
              <time class="pp-news-entry__time" datetime="${item.date}"><strong>${date}</strong> às ${time}</time>
              <span class="pp-news-entry__kind">${kind.label}</span>
              ${isNew ? '<span class="pp-news-entry__new">Novo</span>' : ""}
            </p>
            <h2 id="news-entry-${escape(item.id)}" class="pp-news-entry__title">${escape(item.title)}</h2>
          </header>
          ${image}
          <p class="pp-news-entry__text">${escape(open ? excerpt(item) : item.preview)}</p>
          <button type="button" class="pp-btn pp-btn--md ${open ? "" : "pp-btn--outline "}pp-news-entry__open" data-news-open="${escape(item.id)}" aria-label="Ver comunicado: ${escape(item.title)}">
            <pp-icon type="tools" name="preview" ${open ? 'monochrome="true"' : 'tone="solid" color="currentColor"'} class="size-4" aria-hidden="true"></pp-icon>${open ? "Ver comunicado" : "Ver"}
          </button>
        </article>
      </li>`;
  }

  function monthLabel(iso) {
    const [y, m] = iso.split("-");
    return `${MONTHS[Number(m) - 1]} de ${y}`;
  }

  function render() {
    const items = POSTS.filter(matches).sort((a, b) => b.date.localeCompare(a.date));
    let month = "";
    list.innerHTML = items
      .map((item, index) => {
        const key = item.date.slice(0, 7);
        const label = key !== month ? `<li class="pp-news-month" aria-hidden="true"><span>${monthLabel(item.date)}</span></li>` : "";
        month = key;
        return label + entry(item, index === 0);
      })
      .join("");
    list.hidden = items.length === 0;
    empty.hidden = items.length > 0;
    const unread = POSTS.filter((item) => !read.has(item.id)).length;
    const total = `<strong>${items.length}</strong> ${items.length === 1 ? "comunicado" : "comunicados"}`;
    summary.innerHTML = unread ? `${total} · ${unread} ${unread === 1 ? "não lido" : "não lidos"}` : total;
  }

  function open(id, trigger) {
    const item = POSTS.find((entry) => entry.id === id);
    if (!item) return;
    current = item;
    opener = trigger || null;
    const { date, time } = dateParts(item.date);
    modalTitle.textContent = item.title;
    modalDate.innerHTML = `<time datetime="${item.date}">${date} às ${time}</time>`;
    modalBody.innerHTML = item.body;
    modalBody.scrollTop = 0;
    const isNew = !read.has(item.id);
    footUnread.hidden = !isNew;
    footRead.hidden = isNew;
    modal.showModal();
  }

  function close() {
    modal.close();
  }

  modal.addEventListener("close", () => {
    current = null;
    const id = opener?.dataset.newsOpen;
    render();
    /* A lista foi redesenhada: devolve o foco ao "Ver" do mesmo comunicado. */
    if (id) document.querySelector(`.pp-news-results [data-news-open="${CSS.escape(id)}"]`)?.focus();
    opener = null;
  });
  modal.addEventListener("click", (event) => {
    if (event.target === modal) close();
  });
  modal.querySelectorAll("[data-news-close], [data-news-later]").forEach((button) => button.addEventListener("click", close));
  modal.querySelector("[data-news-ok]").addEventListener("click", () => {
    if (current) {
      read.add(current.id);
      saveRead();
    }
    close();
  });

  list.addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest("[data-news-open]") : null;
    if (button) open(button.dataset.newsOpen, button);
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(form);
    filters = {
      title: String(data.get("titulo") || "").trim(),
      from: String(data.get("de") || ""),
      to: String(data.get("ate") || ""),
      status: String(data.get("situacao") || ""),
    };
    render();
  });

  /* Começa nos últimos 30 dias. */
  Object.assign(filters, setLastDays(form.elements.de, form.elements.ate));

  window.addEventListener("storage", (event) => {
    if (event.key !== READ_KEY) return;
    read = loadRead();
    render();
  });

  render();
})();
