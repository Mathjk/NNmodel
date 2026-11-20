(() => {
  "use strict";

  const key = "nnmodel:appearance:v1";
  const backgrounds = [
    ["gradient", "雾蓝渐变"], ["plain", "素色"], ["grid", "方格"],
    ["dots", "点阵"], ["paper", "暖纸"]
  ];
  const themes = [["system", "跟随系统"], ["light", "浅色"], ["dark", "深色"]];
  const root = document.documentElement;
  const system = matchMedia("(prefers-color-scheme: dark)");
  let menu;

  function decode(value) {
    let data;
    try { data = JSON.parse(value); } catch {}
    const background = backgrounds.some(([name]) => name === data?.background)
      ? data.background : "gradient";
    const theme = themes.some(([name]) => name === data?.theme) ? data.theme : "system";
    return {background, theme};
  }

  let preference = decode(null);

  function apply() {
    root.dataset.atlasBackground = preference.background;
    if (preference.theme === "system") root.removeAttribute("data-theme");
    else root.dataset.theme = preference.theme;
    root.dataset.atlasScheme = preference.theme === "system"
      ? (system.matches ? "dark" : "light") : preference.theme;
    if (!menu) return;
    for (const radio of menu.querySelectorAll("input[type=radio]")) {
      const field = radio.name === "atlas-background" ? "background" : "theme";
      radio.checked = preference[field] === radio.value;
    }
  }

  function restore() {
    try { preference = decode(localStorage.getItem(key)); } catch {}
    apply();
  }

  // Restore the colors before the reading surface or the menu is built.
  restore();
  if (system.addEventListener) system.addEventListener("change", apply);
  else system.addListener(apply);
  window.addEventListener("pageshow", event => {
    if (event.persisted) restore();
  });
  window.addEventListener("storage", event => {
    if (event.key !== key && event.key !== null) return;
    preference = decode(event.newValue);
    apply();
  });

  function makeGroup(label, field, options) {
    const samples = field === "background";
    const choices = options.map(([value, text]) => {
      const swatch = samples
        ? '<span class="atlas-look-sample" data-look-preview="' + value + '" aria-hidden="true"></span>' : "";
      return '<label class="atlas-look-choice"><input type="radio" name="atlas-' + field + '" value="' + value + '">' +
        '<span class="atlas-look-item">' + swatch + '<span>' + text + '</span></span></label>';
    }).join("");
    return '<fieldset' + (samples ? '' : ' class="atlas-look-mode"') + '><legend>' + label + '</legend>' +
      '<div class="atlas-look-choices">' + choices + '</div></fieldset>';
  }

  function buildMenu() {
    const host = document.querySelector(".atlas-model-navigation") || document.querySelector(".atlas-directory-inner");
    if (!host || host.querySelector("[data-atlas-appearance]")) return;
    menu = document.createElement("details");
    menu.className = "atlas-appearance";
    menu.dataset.atlasAppearance = "";
    menu.innerHTML = '<summary aria-controls="atlas-look-panel">外观</summary>' +
      '<div class="atlas-look-panel" id="atlas-look-panel">' +
      makeGroup("背景", "background", backgrounds) + makeGroup("明暗", "theme", themes) + '</div>';
    const trigger = menu.querySelector("summary");
    host.append(menu);
    apply();

    menu.addEventListener("change", event => {
      const input = event.target;
      if (!input.matches("input[type=radio]:checked")) return;
      const field = input.name === "atlas-background" ? "background" : "theme";
      preference = {...preference, [field]: input.value};
      apply();
      try { localStorage.setItem(key, JSON.stringify(preference)); } catch {}
    });

    menu.addEventListener("keydown", event => {
      if (!menu.open || event.key !== "Escape") return;
      event.preventDefault();
      menu.open = false;
      trigger.focus({preventScroll: true});
    });
    menu.addEventListener("toggle", () => {
      if (!menu.open) return;
      host.querySelector("details[data-atlas-switch][open]")?.removeAttribute("open");
    });
    document.addEventListener("pointerdown", event => {
      if (!menu.open || menu.contains(event.target)) return;
      const focusWasInside = menu.contains(document.activeElement);
      menu.open = false;
      if (focusWasInside) requestAnimationFrame(() => {
        if (!menu.open && (document.activeElement === document.body || menu.contains(document.activeElement))) {
          trigger.focus({preventScroll: true});
        }
      });
    });
    document.addEventListener("focusin", event => {
      if (menu.open && !menu.contains(event.target)) menu.open = false;
    });
    window.addEventListener("pagehide", () => { menu.open = false; });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", buildMenu, {once: true});
  else buildMenu();
})();
