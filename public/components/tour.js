/* Tour de novidades: destaca uma parte da tela por vez, com um cartão curto.
   Os passos ficam em um arquivo por página (ex.: weekly-tour.js):

     ppTour({
       id: "semanal-1",            // troque o número para mostrar de novo a todos
       steps: [{ target, title, text, enter, leave }],
       onStart, onEnd,             // opcionais: preparar / restaurar a tela
     });

   target() devolve um elemento ou uma lista (o destaque cobre todos); passo
   cujo alvo não está visível fica de fora. enter()/leave() abrem e fecham
   algo de demonstração.

   Abre sozinho uma vez por navegador (localStorage "pp-tour-<id>"), depois da
   abertura com o logo, e fica em menu da conta › Novidades da tela
   ([data-tour-open], app-shell.js) ou no endereço com ?tour=1. É um <dialog>
   modal: o resto da página não recebe foco nem clique enquanto ele está
   aberto. Teclado: ← → mudam de passo, Esc fecha. Só a partir de 768px. */
(() => {
  if (window.ppTour) return;

  const root = document.documentElement;
  const GAP = 12; /* entre o destaque e o cartão */
  const EDGE = 12; /* margem mínima da janela */
  const PAD = 6; /* folga do destaque em volta do alvo */

  const visible = (element) => Boolean(element?.isConnected && element.getClientRects().length && getComputedStyle(element).visibility !== "hidden");

  function rectOf(targets) {
    const rects = targets.filter(visible).map((element) => element.getBoundingClientRect());
    if (!rects.length) return null;
    const left = Math.max(2, Math.min(...rects.map((rect) => rect.left)) - PAD);
    const top = Math.max(2, Math.min(...rects.map((rect) => rect.top)) - PAD);
    const right = Math.min(innerWidth - 2, Math.max(...rects.map((rect) => rect.right)) + PAD);
    const bottom = Math.min(innerHeight - 2, Math.max(...rects.map((rect) => rect.bottom)) + PAD);
    return { left, top, right, bottom, width: right - left, height: bottom - top };
  }

  window.ppTour = ({ id, steps, onStart, onEnd }) => {
    const KEY = `pp-tour-${id}`;
    const dialog = document.createElement("dialog");
    dialog.className = "pp-tour";
    dialog.setAttribute("aria-labelledby", "pp-tour-title");
    dialog.setAttribute("aria-describedby", "pp-tour-text");
    dialog.innerHTML = `
      <div class="pp-tour__spot" aria-hidden="true" data-tour-spot></div>
      <div class="pp-tour__card" data-tour-card>
        <div class="pp-tour__head">
          <span class="pp-tour__count" data-tour-count></span>
          <button type="button" class="pp-tour__close" aria-label="Fechar novidades" title="Fechar" data-tour-close>
            <pp-icon type="appbar" name="close" tone="solid" color="currentColor" class="size-4" aria-hidden="true"></pp-icon>
          </button>
        </div>
        <div class="pp-tour__body" aria-live="polite" data-tour-body>
          <h2 id="pp-tour-title" class="pp-tour__title"></h2>
          <p id="pp-tour-text" class="pp-tour__text"></p>
        </div>
        <div class="pp-tour__footer">
          <span class="pp-tour__dots" aria-hidden="true" data-tour-dots></span>
          <button type="button" class="pp-btn pp-btn--md pp-btn--text" data-tour-back>Voltar</button>
          <button type="button" class="pp-btn pp-btn--md" data-tour-next>Próximo</button>
        </div>
      </div>`;
    const part = (name) => dialog.querySelector(`[data-tour-${name}]`);
    const spot = part("spot");
    const card = part("card");

    let list = [];
    let index = 0;
    let running = 0; /* muda a cada passo: descarta posicionamentos atrasados */

    const targetsOf = (step) => [step.target()].flat().filter(visible);

    function place() {
      const step = list[index];
      const rect = step && dialog.open ? rectOf([step.target()].flat()) : null;
      if (!rect) return;
      spot.style.width = `${rect.width}px`;
      spot.style.height = `${rect.height}px`;
      spot.style.translate = `${rect.left}px ${rect.top}px`;
      /* O cartão cresce com o tamanho do texto (zoom): mede na tela e divide
         a posição pela escala. O destaque fica sempre em px da janela. */
      const { width, height } = card.getBoundingClientRect();
      const scale = Number(getComputedStyle(root).getPropertyValue("--pp-font-scale")) || 1;
      const clamp = (value, max) => Math.max(EDGE, Math.min(value, max));
      const maxX = innerWidth - width - EDGE;
      const maxY = innerHeight - height - EDGE;
      const centerX = clamp(rect.left + rect.width / 2 - width / 2, maxX);
      const besideY = clamp(rect.top, maxY);
      const spots = [
        [rect.bottom + GAP <= maxY, centerX, rect.bottom + GAP],
        [rect.right + GAP <= maxX, rect.right + GAP, besideY],
        [rect.left - GAP - width >= EDGE, rect.left - GAP - width, besideY],
        [rect.top - GAP - height >= EDGE, centerX, rect.top - GAP - height],
      ];
      /* Sem espaço em volta (alvo muito alto): no pé da janela. */
      const [, x, y] = spots.find(([fits]) => fits) || [true, centerX, maxY];
      card.style.translate = `${Math.round(x) / scale}px ${Math.round(y) / scale}px`;
    }

    function show(next) {
      list[index]?.leave?.();
      index = next;
      running += 1;
      const run = running;
      const step = list[index];
      const last = index === list.length - 1;
      part("count").textContent = `Novidades · ${index + 1} de ${list.length}`;
      dialog.querySelector("#pp-tour-title").textContent = step.title;
      dialog.querySelector("#pp-tour-text").textContent = step.text;
      part("dots").innerHTML = list.map((_, dot) => `<i${dot === index ? ' class="is-current"' : ""}></i>`).join("");
      part("back").hidden = index === 0;
      part("next").textContent = last ? "Concluir" : "Próximo";
      part("next").focus({ preventScroll: true });
      targetsOf(step)[0]?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
      place();
      if (!step.enter) return;
      /* Depois da rolagem: rolar a página fecha os menus de demonstração. */
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (run !== running || !dialog.open) return;
          step.enter();
          place();
        })
      );
    }

    function start() {
      if (dialog.open || document.querySelector("dialog[open]")) return;
      onStart?.();
      list = steps.filter((step) => targetsOf(step).length);
      if (!list.length) {
        onEnd?.();
        return;
      }
      index = 0;
      if (!dialog.isConnected) document.body.append(dialog);
      dialog.classList.add("pp-tour--placing"); /* o 1º passo já nasce no lugar */
      dialog.showModal();
      show(0);
      requestAnimationFrame(() => requestAnimationFrame(() => dialog.classList.remove("pp-tour--placing")));
    }

    part("next").addEventListener("click", () => (index === list.length - 1 ? dialog.close() : show(index + 1)));
    part("back").addEventListener("click", () => {
      show(index - 1);
      if (index > 0) part("back").focus({ preventScroll: true });
    });
    part("close").addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => {
      list[index]?.leave?.();
      running += 1;
      list = [];
      onEnd?.();
      try {
        localStorage.setItem(KEY, "1");
      } catch {
        /* sem localStorage o tour volta na próxima carga */
      }
    });
    /* Atalhos e "clique fora" da página não valem durante o tour. */
    dialog.addEventListener("keydown", (event) => {
      event.stopPropagation();
      if (event.key === "ArrowRight" && index < list.length - 1) show(index + 1);
      else if (event.key === "ArrowLeft" && index > 0) show(index - 1);
    });
    dialog.addEventListener("pointerdown", (event) => event.stopPropagation());
    addEventListener("resize", place);
    addEventListener("blur", () => requestAnimationFrame(place));

    /* No celular a tela ainda passa da largura da janela e não há botão
       direito: o tour só é oferecido a partir de 768px. */
    if (!matchMedia("(min-width: 48rem)").matches) return;
    document.querySelectorAll("[data-tour-open]").forEach((button) => {
      button.hidden = false;
      button.addEventListener("click", start);
    });

    /* Abre sozinho: uma vez, fora de iframe (a apresentação mostra esta tela
       num) e só quando a página não abriu outro diálogo pelo endereço. */
    let seen = false;
    try {
      seen = Boolean(localStorage.getItem(KEY));
    } catch {
      seen = true;
    }
    const asked = new URLSearchParams(location.search).get("tour") === "1";
    if ((seen && !asked) || window.top !== window.self) return;
    const whenReady = () => setTimeout(start, 400);
    if (root.dataset.intro !== "play") {
      whenReady();
      return;
    }
    const observer = new MutationObserver(() => {
      if (root.dataset.intro === "play") return;
      observer.disconnect();
      whenReady();
    });
    observer.observe(root, { attributes: true, attributeFilter: ["data-intro"] });
  };
})();
