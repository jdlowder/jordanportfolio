// Apply the saved preference before styles paint. Storage may be unavailable.
(() => {
  let preference = 'system';
  try {
    const saved = localStorage.getItem('jl-theme');
    if (saved === 'light' || saved === 'dark') preference = saved;
  } catch {
    // System appearance remains usable in restricted browsing contexts.
  }
  const dark =
    preference === 'dark' ||
    (preference === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
})();
