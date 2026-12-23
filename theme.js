// Chargé avant l'affichage pour éviter un flash de couleurs.
(() => {
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const get = (k, d) => { try { return JSON.parse(localStorage.getItem('conj.' + k)) || d; } catch { return d; } };
  window.applyTheme = () => {
    const r = document.documentElement, mode = get('mode', 'auto');
    r.dataset.theme = get('theme', 'cahier');
    r.dataset.size = get('size', 'm');
    r.dataset.ar = get('ar', 'on');
    r.toggleAttribute('data-dark', mode === 'dark' || (mode === 'auto' && dark.matches));
    document.querySelector('meta[name=theme-color]').content = getComputedStyle(r).getPropertyValue('--sheet').trim() || '#1d3a8f';
  };
  window.applyTheme();
  dark.addEventListener('change', window.applyTheme);
})();
