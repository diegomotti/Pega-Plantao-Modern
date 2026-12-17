/* Abertura com o logo (Escala Semanal).
   O <head> da página decide se ela toca (por enquanto, sempre) e marca
   <html data-intro="play">. O CSS faz toda a animação e se esconde sozinho;
   este script só permite pular (clique ou tecla) e remove o elemento no fim. */
(() => {
  const intro = document.querySelector("[data-page-intro]");
  if (!intro) return;

  const root = document.documentElement;
  if (root.dataset.intro !== "play") {
    intro.remove();
    return;
  }

  const finish = () => {
    intro.remove();
    delete root.dataset.intro;
    removeEventListener("keydown", skip, true);
  };

  const skip = () => intro.classList.add("is-skipping");

  intro.addEventListener("animationend", (event) => {
    if (event.target === intro && event.animationName === "pp-intro-exit") finish();
  });
  intro.addEventListener("pointerdown", skip);
  addEventListener("keydown", skip, true);
})();
