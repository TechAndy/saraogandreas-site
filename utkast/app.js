(() => {
  const WEDDING_MS = Date.parse("2027-06-05T10:00:00Z"); // 12:00 Europe/Oslo
  const tabs = ["hjem", "overnatting", "transport", "gaveonsker"];
  const menuBtn = document.getElementById("menu-btn");
  const nav = document.getElementById("site-nav");

  function currentTab() {
    const hash = (location.hash || "#hjem").slice(1);
    return tabs.includes(hash) ? hash : "hjem";
  }

  function showTab(name, { focus = false } = {}) {
    tabs.forEach((tab) => {
      const panel = document.getElementById(`panel-${tab}`);
      const link = document.querySelector(`.site-nav a[data-tab="${tab}"]`);
      const active = tab === name;
      if (panel) {
        panel.hidden = !active;
        panel.classList.toggle("is-active", active);
      }
      if (link) {
        if (active) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
      }
    });
    closeMenu();
    if (focus) {
      const heading = document.querySelector(`#panel-${name} h1, #panel-${name} h2`);
      if (heading) heading.focus({ preventScroll: true });
    }
    window.scrollTo(0, 0);
  }

  function closeMenu() {
    nav.classList.remove("is-open");
    menuBtn.setAttribute("aria-expanded", "false");
  }

  menuBtn.addEventListener("click", () => {
    const open = !nav.classList.contains("is-open");
    nav.classList.toggle("is-open", open);
    menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeMenu();
  });

  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[data-tab]");
    if (!link) return;
    event.preventDefault();
    const tab = link.dataset.tab;
    history.pushState(null, "", `#${tab}`);
    showTab(tab, { focus: true });
  });

  window.addEventListener("hashchange", () => showTab(currentTab()));
  window.addEventListener("popstate", () => showTab(currentTab()));

  function tick() {
    const diff = Math.max(0, WEDDING_MS - Date.now());
    const values = {
      days: Math.floor(diff / 86400000),
      hours: Math.floor((diff % 86400000) / 3600000),
      minutes: Math.floor((diff % 3600000) / 60000),
      seconds: Math.floor((diff % 60000) / 1000),
    };
    Object.entries(values).forEach(([key, value]) => {
      const el = document.getElementById(`cd-${key}`);
      if (el) el.textContent = String(value);
    });
  }

  showTab(currentTab());
  tick();
  setInterval(tick, 1000);
})();
