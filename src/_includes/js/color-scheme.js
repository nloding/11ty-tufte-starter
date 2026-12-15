// Color-scheme toggle. See base.njk.
(function () {
  var KEY = "color-scheme";
  var root = document.documentElement;
  var system = window.matchMedia("(prefers-color-scheme: dark)");

  function stored() {
    try {
      var value = localStorage.getItem(KEY);
      return value === "light" || value === "dark" ? value : null;
    } catch (error) {
      return null;
    }
  }

  function store(value) {
    try {
      if (value) localStorage.setItem(KEY, value);
      else localStorage.removeItem(KEY);
    } catch (error) {
      // No storage: the choice lasts for this page only.
    }
  }

  function systemScheme() {
    return system.matches ? "dark" : "light";
  }

  function apply(choice) {
    if (choice) root.setAttribute("data-theme", choice);
    else root.removeAttribute("data-theme");
  }

  apply(stored());

  document.addEventListener("DOMContentLoaded", function () {
    var button = document.querySelector(".scheme-toggle");
    if (!button) return;

    function current() {
      return root.getAttribute("data-theme") || systemScheme();
    }

    function sync() {
      button.setAttribute("aria-pressed", current() === "dark" ? "true" : "false");
    }

    button.addEventListener("click", function () {
      var next = current() === "dark" ? "light" : "dark";
      var choice = next === systemScheme() ? null : next;
      apply(choice);
      store(choice);
      sync();
    });

    system.addEventListener("change", sync);
    sync();
    button.hidden = false;
  });
})();
