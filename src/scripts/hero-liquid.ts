import gsap from "gsap";

const REDUCED_MOTION = window.matchMedia(
  "(prefers-reduced-motion: reduce)",
).matches;
const FINE_POINTER = window.matchMedia(
  "(hover: hover) and (pointer: fine)",
).matches;
const DESKTOP_LAYOUT = window.matchMedia("(min-width: 960px)").matches;
const MOBILE_LAYOUT = window.matchMedia("(max-width: 768px)").matches;

function createVisibilityGate() {
  let heroVisible = true;
  let tabVisible = !document.hidden;

  const isActive = () => heroVisible && tabVisible;

  const onVisibility = () => {
    tabVisible = !document.hidden;
  };
  document.addEventListener("visibilitychange", onVisibility);

  return {
    isActive,
    setHeroVisible(visible: boolean) {
      heroVisible = visible;
    },
    dispose() {
      document.removeEventListener("visibilitychange", onVisibility);
    },
  };
}

function scheduleFrame(callback: () => void) {
  let rafId = 0;
  return () => {
    if (rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      callback();
    });
  };
}

function setHeroParallax(hero: HTMLElement, clientX: number, clientY: number) {
  const rect = hero.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const px = (clientX - rect.left) / rect.width - 0.5;
  const py = (clientY - rect.top) / rect.height - 0.5;
  hero.style.setProperty("--px", px.toFixed(3));
  hero.style.setProperty("--py", py.toFixed(3));
}

function initHeroParallax(
  hero: HTMLElement,
  gate: ReturnType<typeof createVisibilityGate>,
): () => void {
  if (!FINE_POINTER || !DESKTOP_LAYOUT) return () => {};

  let pointerX = 0;
  let pointerY = 0;

  const flushPointer = scheduleFrame(() => {
    if (!gate.isActive()) return;
    setHeroParallax(hero, pointerX, pointerY);
  });

  const onPointerMove = (event: PointerEvent) => {
    pointerX = event.clientX;
    pointerY = event.clientY;
    flushPointer();
  };

  hero.addEventListener("pointermove", onPointerMove, { passive: true });

  const observer = new IntersectionObserver(
    ([entry]) => {
      gate.setHeroVisible(entry.isIntersecting);
    },
    { threshold: 0.05, rootMargin: "80px 0px" },
  );
  observer.observe(hero);

  return () => {
    hero.removeEventListener("pointermove", onPointerMove);
    observer.disconnect();
  };
}

const INTERACTIVE_SELECTOR = [
  "a[href]",
  "button:not(:disabled)",
  "input:not(:disabled)",
  "select:not(:disabled)",
  "textarea:not(:disabled)",
  "label[for]",
  "summary",
  '[role="button"]:not([aria-disabled="true"])',
  '[role="link"]',
  '[role="tab"]',
  ".button",
  ".nav-link",
  ".nav-cta",
  ".map-tab",
  ".filter-tab",
  ".console-tab",
  ".menu-toggle",
  ".lang-option",
  ".wordmark",
  "[data-doc]",
  ".contact-link",
].join(",");

export function initSiteCursor() {
  const cursor = document.querySelector<HTMLElement>(".hero-cursor");
  const dot = document.querySelector<HTMLElement>(".hero-cursor-dot");
  if (!cursor || !dot) return;

  gsap.set(cursor, { autoAlpha: 0 });
  gsap.set(dot, { xPercent: -50, yPercent: -50 });

  const dotX = gsap.quickTo(dot, "x", { duration: 0.16, ease: "power3.out" });
  const dotY = gsap.quickTo(dot, "y", { duration: 0.16, ease: "power3.out" });

  let visible = false;
  let interactive = false;
  let pendingX = 0;
  let pendingY = 0;
  let pendingTarget: EventTarget | null = null;

  const show = () => {
    if (visible || document.hidden) return;
    visible = true;
    gsap.to(cursor, { autoAlpha: 1, duration: 0.2 });
  };

  const hide = () => {
    if (!visible) return;
    visible = false;
    gsap.to(cursor, { autoAlpha: 0, duration: 0.2 });
  };

  const setInteractive = (next: boolean) => {
    if (next === interactive) return;
    interactive = next;
    cursor.classList.toggle("hero-cursor--interactive", interactive);
  };

  const flushCursor = scheduleFrame(() => {
    if (document.hidden) {
      hide();
      return;
    }
    dotX(pendingX);
    dotY(pendingY);
    const el = pendingTarget instanceof Element ? pendingTarget : null;
    setInteractive(Boolean(el?.closest(INTERACTIVE_SELECTOR)));
    show();
  });

  const onMove = (event: PointerEvent) => {
    pendingX = event.clientX;
    pendingY = event.clientY;
    pendingTarget = event.target;
    flushCursor();
  };

  const onLeave = () => hide();

  window.addEventListener("pointermove", onMove, { passive: true });
  document.documentElement.addEventListener("pointerleave", onLeave);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) hide();
  });
}

export function initMagneticButtons() {
  const buttons = document.querySelectorAll<HTMLElement>(
    ".button-primary, .button-secondary",
  );
  buttons.forEach((btn) => {
    const xTo = gsap.quickTo(btn, "x", { duration: 0.35, ease: "power2.out" });
    const yTo = gsap.quickTo(btn, "y", { duration: 0.35, ease: "power2.out" });

    btn.addEventListener(
      "pointermove",
      (e: PointerEvent) => {
        const rect = btn.getBoundingClientRect();
        const x = (e.clientX - (rect.left + rect.width / 2)) * 0.18;
        const y = (e.clientY - (rect.top + rect.height / 2)) * 0.18;
        xTo(x);
        yTo(y);
      },
      { passive: true },
    );

    btn.addEventListener("pointerleave", () => {
      gsap.to(btn, {
        x: 0,
        y: 0,
        duration: 0.5,
        ease: "power3.out",
      });
    });
  });
}

export function initHeroLiquid() {
  const hero = document.querySelector<HTMLElement>(".hero");
  if (!hero) return;

  hero.classList.add("hero--liquid");
  if (MOBILE_LAYOUT) {
    hero.classList.add("hero--compact");
  }

  if (REDUCED_MOTION) {
    hero.classList.add("hero--reduced-motion");
    return;
  }

  const gate = createVisibilityGate();
  const disposeParallax = initHeroParallax(hero, gate);

  return () => {
    disposeParallax();
    gate.dispose();
  };
}

if (!REDUCED_MOTION && FINE_POINTER) {
  initSiteCursor();
  initMagneticButtons();
}

initHeroLiquid();
