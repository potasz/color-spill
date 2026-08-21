document.addEventListener('DOMContentLoaded', function() {
  const STORAGE_KEY = 'color-spill-theme';
  const AUTO_KEY = 'color-spill-theme-auto';

  const html = document.documentElement;
  const themeAutoCheckbox = document.getElementById('themeAuto');
  const themeOptions = document.querySelectorAll('.theme-option');
  const settingsBtn = document.getElementById('settingsBtn');
  const settingsPanel = document.getElementById('settings-panel');
  const overlay = document.getElementById('overlay');
  const closeSettingsBtn = document.getElementById('closeSettingsBtn');

  if (!settingsBtn || !settingsPanel || !overlay || !closeSettingsBtn) {
    document.body.insertAdjacentHTML('beforeend', '<div style="position:fixed;top:0;left:0;background:red;color:white;padding:10px;z-index:9999;">Theme.js: Missing elements</div>');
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

  overlay.addEventListener('click', function(e) {
    closeSettings();
  });

  settingsPanel.addEventListener('click', function(e) {
    e.stopPropagation();
  });

  if (themeOptions) {
    themeOptions.forEach(function(btn) {
      btn.addEventListener('click', function(e) {
        e.stopPropagation();
        setAuto(false);
        setTheme(btn.dataset.theme);
      });
    });
  }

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

  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function(e) {
    if (isAuto) {
      setTheme(e.matches ? 'dark' : 'light');
    }
  });
});