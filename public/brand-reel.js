/* Apresentação da marca (public/apresentacao.html).
   Um "relógio" (a animação da barra de progresso) manda em tudo: a cena
   visível, a contagem dos números e o fim. Pausar o relógio pausa a
   apresentação inteira. A coreografia de cada cena está no CSS. */
(() => {
  const reel = document.querySelector("[data-reel]");
  if (!reel) return;

  const ENTRY = "/escala/semanal";
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const scenes = [...reel.querySelectorAll("[data-scene]")];
  const durations = scenes.map((scene) => Number(scene.dataset.dur) || 4000);
  const starts = durations.map((_, i) => durations.slice(0, i).reduce((sum, d) => sum + d, 0));
  const total = durations.reduce((sum, d) => sum + d, 0);
  scenes.forEach((scene, i) => scene.style.setProperty("--scene-dur", `${durations[i]}ms`));

  const $ = (selector) => reel.querySelector(selector);
  const ui = {
    index: $("[data-reel-index]"),
    total: $("[data-reel-total]"),
    name: $("[data-reel-name]"),
    caption: $("[data-reel-caption]"),
    pause: $("[data-reel-pause]"),
    replay: $("[data-reel-replay]"),
    enter: $("[data-reel-enter]"),
  };
  ui.total.textContent = String(scenes.length).padStart(2, "0");

  const clock = $("[data-reel-progress]").animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], {
    duration: total,
    easing: "linear",
    fill: "forwards",
  });

  /* As páginas reais (iframes) só carregam a partir da cena de cores, para
     não pesar na abertura. A escala acompanha a largura da janela. */
  const screen = $("[data-reel-screen]");
  const preloadAt = Math.max(0, scenes.findIndex((scene) => scene.dataset.scene === "Cores"));
  let framesLoaded = false;
  const loadFrames = () => {
    if (framesLoaded) return;
    framesLoaded = true;
    screen.querySelectorAll("iframe[data-src]").forEach((frame) => {
      frame.src = frame.dataset.src;
    });
  };
  new ResizeObserver(([entry]) => {
    screen.style.setProperty("--s", entry.contentRect.width / 1440);
  }).observe(screen);

  let current = -1;
  const show = (i, force = false) => {
    if (i === current && !force) return;
    scenes[current]?.classList.remove("is-active");
    if (force) void reel.offsetWidth; // reinicia as animações da mesma cena
    scenes[i].classList.add("is-active");
    current = i;

    const name = scenes[i].dataset.scene;
    ui.index.textContent = String(i + 1).padStart(2, "0");
    ui.name.textContent = name;
    ui.caption.textContent = `Cena ${i + 1} de ${scenes.length}: ${name}`;
    ui.replay.hidden = i !== scenes.length - 1;
    if (i >= preloadAt) loadFrames();
  };

  const easeOut = (x) => 1 - Math.pow(1 - x, 4);
  const updateCounts = (sceneTime) => {
    scenes[current].querySelectorAll("[data-count]").forEach((el) => {
      const target = Number(el.dataset.count);
      const progress = reduce ? 1 : Math.min(1, Math.max(0, (sceneTime - Number(el.dataset.countDelay || 0)) / 1100));
      el.textContent = String(Math.round(target * easeOut(progress)));
    });
  };

  const tick = () => {
    const time = Math.min(Number(clock.currentTime) || 0, total - 1);
    let i = 0;
    while (i < starts.length - 1 && time >= starts[i + 1]) i++;
    show(i);
    updateCounts(time - starts[i]);
    requestAnimationFrame(tick);
  };

  const enter = () => {
    try {
      sessionStorage.setItem("pp-intro-skip", "1"); // a Semanal não repete o logo
    } catch {}
    location.href = ENTRY;
  };

  let paused = [];
  const setPaused = (shouldPause) => {
    if (shouldPause) {
      paused = document.getAnimations().filter((animation) => animation.playState === "running");
      paused.forEach((animation) => animation.pause());
    } else {
      paused.forEach((animation) => animation.play());
      paused = [];
    }
    ui.pause.setAttribute("aria-pressed", String(shouldPause));
    ui.pause.textContent = shouldPause ? "Continuar" : "Pausar";
  };

  ui.pause.addEventListener("click", () => setPaused(paused.length === 0));
  ui.replay.addEventListener("click", () => {
    setPaused(false);
    clock.currentTime = 0;
    clock.play();
    show(0, true);
  });
  ui.enter.addEventListener("click", (event) => {
    event.preventDefault();
    enter();
  });
  clock.finished.then(function onFinish() {
    if (paused.length === 0) enter();
    else clock.finished.then(onFinish);
  });

  show(0);
  tick();
})();
