document.addEventListener('DOMContentLoaded', function() {
  const STORAGE_KEY = 'color-spill-theme';
  const AUTO_KEY = 'color-spill-theme-auto';
  const PALETTE_KEY = 'color-spill-palette';
  const PALETTES = ['standard', 'colorblind'];

  const html = document.documentElement;
  const themeAutoCheckbox = document.getElementById('themeAuto');
  const themeOptions = document.querySelectorAll('.theme-option');
  const paletteOptions = document.querySelectorAll('.palette-option');
  const settingsBtn = document.getElementById('settingsBtn');
  const settingsPanel = document.getElementById('settings-panel');
  const overlay = document.getElementById('overlay');
  const closeSettingsBtn = document.getElementById('closeSettingsBtn');

  if (!settingsBtn || !settingsPanel || !overlay || !closeSettingsBtn) {
    return;
  }

  let isAuto = false;

  function getSystemTheme() {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function setTheme(theme) {
    html.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch (e) {}
    themeOptions.forEach(btn => {
      const isActive = btn.dataset.theme === theme;
      btn.setAttribute('aria-checked', isActive);
      btn.tabIndex = isActive ? 0 : -1;
    });
  }

  function setPalette(palette) {
    const resolved = PALETTES.includes(palette) ? palette : 'standard';
    html.setAttribute('data-palette', resolved);
    try {
      localStorage.setItem(PALETTE_KEY, resolved);
    } catch (e) {}
    paletteOptions.forEach(btn => {
      const isActive = btn.dataset.palette === resolved;
      btn.setAttribute('aria-checked', isActive);
      btn.tabIndex = isActive ? 0 : -1;
    });
    document.dispatchEvent(new CustomEvent('palettechange', { detail: { palette: resolved } }));
  }

  function setAuto(auto) {
    isAuto = auto;
    try {
      localStorage.setItem(AUTO_KEY, String(auto));
    } catch (e) {}
    if (themeAutoCheckbox) themeAutoCheckbox.checked = auto;
    if (auto) {
      setTheme(getSystemTheme());
    }
  }

  function openSettings() {
    settingsPanel.classList.add('visible');
    overlay.classList.add('visible');
    settingsBtn.setAttribute('aria-expanded', 'true');
    settingsPanel.setAttribute('aria-hidden', 'false');
    overlay.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeSettings() {
    settingsPanel.classList.remove('visible');
    overlay.classList.remove('visible');
    settingsBtn.setAttribute('aria-expanded', 'false');
    settingsPanel.setAttribute('aria-hidden', 'true');
    overlay.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  function toggleSettings(e) {
    if (e) e.stopPropagation();
    if (settingsPanel.classList.contains('visible')) {
      closeSettings();
    } else {
      openSettings();
    }
  }

  settingsBtn.addEventListener('click', toggleSettings);

  closeSettingsBtn.addEventListener('click', function(e) {
    e.stopPropagation();
    closeSettings();
  });

  overlay.addEventListener('click', closeSettings);

  settingsPanel.addEventListener('click', function(e) {
    e.stopPropagation();
  });

  themeOptions.forEach(function(btn) {
    btn.addEventListener('click', function(e) {
      e.stopPropagation();
      setAuto(false);
      setTheme(btn.dataset.theme);
    });
  });

  paletteOptions.forEach(function(btn) {
    btn.addEventListener('click', function(e) {
      e.stopPropagation();
      setPalette(btn.dataset.palette);
    });
  });

  if (themeAutoCheckbox) {
    themeAutoCheckbox.addEventListener('change', function(e) {
      setAuto(e.target.checked);
    });
  }

  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape' && settingsPanel.classList.contains('visible')) {
      closeSettings();
    }
  });

  isAuto = localStorage.getItem(AUTO_KEY) === 'true';
  if (themeAutoCheckbox) themeAutoCheckbox.checked = isAuto;

  if (isAuto) {
    setTheme(getSystemTheme());
  } else {
    const stored = localStorage.getItem(STORAGE_KEY);
    setTheme(stored || getSystemTheme());
  }

  setPalette(localStorage.getItem(PALETTE_KEY));

  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function() {
    if (isAuto) {
      setTheme(getSystemTheme());
     }
   });
});