/* nutriOS — camada de movimento (v14, 29/12/2026)
   Isolada de propósito: não lê nem altera estado, não intercepta cliques,
   não toca em data-act. Se este arquivo falhar, o app funciona igual,
   só sem a animação de entrada. Respeita prefers-reduced-motion. */
(function () {
  "use strict";
  try {
    if (window.matchMedia && (window.matchMedia("(prefers-reduced-motion: reduce)").matches || window.matchMedia("(hover: none) and (pointer: coarse) and (min-width: 600px) and (min-height: 600px)").matches)) return; /* v46: tablet sem reflow forçado */
    var view = document.getElementById("view");
    if (!view || typeof MutationObserver !== "function") return;

    var lastSignature = null;
    var scheduled = false;

    function signature() {
      var current = document.querySelector('.nav-item[aria-current="page"]');
      var heading = view.querySelector("h1, h2");
      return (current ? current.textContent.trim() : "") + "|" +
             (heading ? heading.textContent.trim().slice(0, 80) : "");
    }

    function animateEntrance() {
      var targets = view.querySelectorAll(
        ".hero-greeting, .dash-ask, .dash-shortcuts, .section-head, " +
        ".stat, .dash-panel, .card, .menu-card, " +
        ".treino-ex-card, .ghost-empty, .treino-empty"
      );
      var count = Math.min(targets.length, 14);
      for (var i = 0; i < count; i++) {
        var el = targets[i];
        /* não reanimar quem já está animando; delay escalonado com teto */
        el.style.setProperty("--motion-delay", Math.min(i * 32, 256) + "ms");
        el.classList.remove("motion-rise");
        /* força reflow para a animação reiniciar só neste elemento */
        void el.offsetWidth;
        el.classList.add("motion-rise");
        (function (node) {
          window.setTimeout(function () { node.classList.remove("motion-rise"); }, 900);
        })(el);
      }
    }

    function check() {
      scheduled = false;
      var sig = signature();
      /* Só anima quando a tela muda de verdade (aba/subtela/título).
         Re-render da mesma tela (salvar, excluir, trocar status) não
         pisca nem atrasa o uso. */
      if (sig !== lastSignature) {
        lastSignature = sig;
        animateEntrance();
      }
    }

    var observer = new MutationObserver(function () {
      if (!scheduled) {
        scheduled = true;
        window.requestAnimationFrame(check);
      }
    });
    observer.observe(view, { childList: true });

    /* primeira pintura */
    window.requestAnimationFrame(check);
  } catch (err) {
    /* movimento é enfeite: nunca pode derrubar o app */
  }
})();
