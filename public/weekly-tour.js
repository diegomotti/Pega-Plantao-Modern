/* Novidades da Escala Semanal em relação à versão anterior (components/tour.js).
   Só entra aqui o que não existia lá: filtro, calendário, legenda, Replicar,
   prévia no hover e o formulário do plantão já eram conhecidos. */
(() => {
  const $ = (selector) => document.querySelector(selector);
  const shown = (element) => element.getClientRects().length > 0;
  const cards = () => [...document.querySelectorAll("#weekly-sectors .pp-weekly-shift")].filter(shown);
  /* Um furo no primeiro setor com furo; numa semana sem furos, um plantão. */
  const furoCard = () => cards().find((card) => card.querySelector(".pp-weekly-furo")) || cards()[0];
  const staffedCard = () => cards().find((card) => !card.querySelector(".pp-weekly-furo")) || cards()[0];

  const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  let reopened = null;

  ppTour({
    id: "semanal-1",
    onStart() {
      if (massEdit) setMassEdit(false);
      /* Com tudo recolhido não há plantão para mostrar: abre o 1º setor só
         durante o tour. */
      if (cards().length) return;
      reopened = $("#weekly-sectors .pp-weekly-sector--collapsed");
      if (reopened) setSectorCollapsed(reopened, false);
    },
    onEnd() {
      if (reopened?.isConnected) setSectorCollapsed(reopened, true);
      reopened = null;
      syncCollapseAll();
    },
    steps: [
      {
        target: () => {
          const card = furoCard();
          return [card?.closest(".pp-weekly-column")?.querySelector(".pp-weekly-add"), card];
        },
        title: "Furos e novos plantões à vista",
        text: "Plantão sem profissional agora mostra “Furo” em vermelho. E o botão + fica sempre no topo do dia, sem precisar rolar até o fim da lista.",
      },
      {
        target: () => [staffedCard(), $("[data-shift-menu]")],
        title: "Clique com o botão direito",
        text: "Use o botão direito do mouse em um plantão para anunciar ou apagar, sem procurar a opção dentro da edição.",
        enter() {
          const card = staffedCard();
          if (!card) return;
          openShiftMenu(null, shiftForCard(card), {
            sector: card.dataset.shiftEditSector,
            key: card.dataset.shiftEditDate,
            ref: card.dataset.shiftEdit,
          }, card);
        },
        leave: () => closeShiftMenu(),
      },
      {
        target: () => $("[data-sectors-collapse-all]"),
        title: "Recolha os setores",
        text: "Veja só o total de plantões por dia. Recolha todos aqui, ou um setor por vez na seta à direita dele. Sua escolha fica salva neste navegador.",
      },
      {
        target: () => $("[data-mass-edit-toggle]"),
        title: "Altere vários plantões de uma vez",
        text: "Ative a edição em massa, marque os plantões ou um setor inteiro e mude horário, valor, tipo ou profissional de todos juntos.",
      },
      {
        target: () => $("[data-command-search-open]"),
        title: "Encontre tudo pela busca",
        text: `Procure profissionais, plantões, setores e páginas em um só lugar. Clique na lupa ou use ${IS_MAC ? "⌘\u00a0K" : "Ctrl\u00a0K"}.`,
      },
      {
        target: () => [$("[data-font-size]"), $("#account-menu-toggle")],
        title: "Deixe a tela do seu jeito",
        text: "Ajuste o tamanho do texto em A− e A+ e escolha as cores em Temas, no menu da sua conta. Lá também fica Novidades da tela, para rever estas dicas.",
      },
    ],
  });
})();
