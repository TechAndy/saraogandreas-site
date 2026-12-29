(() => {
  const WEDDING_MS = Date.parse("2027-06-05T10:00:00Z"); // 12:00 Europe/Oslo
  const STORAGE_KEY = "sara-utkast-opened";
  const envelope = document.getElementById("envelope");
  const menuBtn = document.getElementById("menu-btn");
  const menu = document.getElementById("menu");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function closeInvite() {
    try { sessionStorage.setItem(STORAGE_KEY, "1"); } catch { /* ignore */ }
    envelope.classList.add("is-open");
    const hide = () => { envelope.hidden = true; };
    if (reduceMotion) hide();
    else window.setTimeout(hide, 700);
  }

  let alreadyOpen = false;
  try { alreadyOpen = sessionStorage.getItem(STORAGE_KEY) === "1"; } catch { alreadyOpen = false; }
  if (alreadyOpen) {
    envelope.hidden = true;
  }

  document.getElementById("open-invite").addEventListener("click", closeInvite);
  document.getElementById("skip-invite").addEventListener("click", closeInvite);
  document.getElementById("wax-seal").addEventListener("click", closeInvite);

  function closeMenu() {
    menu.classList.remove("is-open");
    menuBtn.setAttribute("aria-expanded", "false");
  }

  menuBtn.addEventListener("click", () => {
    const open = !menu.classList.contains("is-open");
    menu.classList.toggle("is-open", open);
    menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
  });

  menu.addEventListener("click", (event) => {
    if (event.target.closest("a")) closeMenu();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeMenu();
  });

  const links = [...menu.querySelectorAll("a[href^='#']")];
  const sections = links
    .map((link) => document.querySelector(link.getAttribute("href")))
    .filter(Boolean);

  function markCurrent() {
    const y = window.scrollY + 90;
    let current = sections[0];
    sections.forEach((section) => {
      if (section.offsetTop <= y) current = section;
    });
    links.forEach((link) => {
      const active = current && link.getAttribute("href") === `#${current.id}`;
      if (active) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
  }

  window.addEventListener("scroll", markCurrent, { passive: true });
  markCurrent();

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

  tick();
  setInterval(tick, 1000);
})();
