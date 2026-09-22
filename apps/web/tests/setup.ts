import "@testing-library/jest-dom/vitest";

// jsdom n'implémente pas matchMedia : les composants qui observent un point de
// rupture ou `prefers-reduced-motion` échoueraient au montage sans ce relais.
if (!window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
}
