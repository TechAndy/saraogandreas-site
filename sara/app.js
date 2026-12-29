(() => {
  const DATA_URL = "/sara/data.enc.json";
  const DB_NAME = "sara-plan";
  const STORE = "keys";
  const KEY_ID = "derived";
  const WEDDING_MS = Date.parse("2027-06-05T10:00:00Z"); // 12:00 Europe/Oslo
  const LIST_SCREENS = new Set(["oppgaver", "gjester", "leverandorer", "budsjett"]);

  const loginEl = document.getElementById("login");
  const appEl = document.getElementById("app");
  const form = document.getElementById("login-form");
  const passwordEl = document.getElementById("password");
  const rememberEl = document.getElementById("remember");
  const errorEl = document.getElementById("login-error");
  const logoutBtn = document.getElementById("logout");
  const updatedEl = document.getElementById("updated");
  const titleEl = document.getElementById("screen-title");
  const workspaceBody = document.getElementById("workspace-body");
  const detailSheet = document.getElementById("detail-sheet");
  const detailHeading = document.getElementById("detail-heading");
  const detailBody = document.getElementById("detail-body");
  const detailBack = document.getElementById("detail-back");

  let plan = null;
  let currentScreen = "hjem";
  let taskOwner = "Alle";
  let taskStatus = "Alle";
  let guestQuery = "";
  let vendorQuery = "";
  let detail = null;

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sara/sw.js", { scope: "/sara/" }).catch(() => {});
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    errorEl.hidden = true;
    const password = passwordEl.value;
    try {
      const payload = await loadEncrypted();
      const key = await deriveKey(password, payload);
      const data = await decryptPayload(key, payload);
      if (rememberEl.checked) {
        await saveKey(key);
      } else {
        await clearKey();
      }
      passwordEl.value = "";
      showApp(data);
    } catch {
      errorEl.textContent = "Feil passord. Prøv igjen.";
      errorEl.hidden = false;
    }
  });

  logoutBtn.addEventListener("click", async () => {
    await clearKey();
    plan = null;
    detail = null;
    document.body.classList.remove("detail-open");
    appEl.hidden = true;
    loginEl.hidden = false;
    passwordEl.focus();
  });

  document.querySelector(".tabs").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-screen]");
    if (!button) return;
    showScreen(button.dataset.screen);
  });

  document.getElementById("screens").addEventListener("click", (event) => {
    const row = event.target.closest("[data-open]");
    if (!row) return;
    openDetail(row.dataset.open, Number(row.dataset.index));
  });

  detailBack.addEventListener("click", () => closeDetail());
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && detail) closeDetail();
  });
  window.addEventListener("resize", () => {
    if (plan) renderDetail();
  });

  restoreSession();
  setInterval(() => {
    if (plan) renderHome();
  }, 30000);

  async function restoreSession() {
    try {
      const key = await loadKey();
      if (!key) return;
      const payload = await loadEncrypted();
      const data = await decryptPayload(key, payload);
      showApp(data);
    } catch {
      await clearKey();
    }
  }

  async function loadEncrypted() {
    const response = await fetch(DATA_URL, { cache: "no-store" });
    if (!response.ok) throw new Error("missing");
    return response.json();
  }

  function b64ToBytes(value) {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  async function deriveKey(password, payload) {
    if (payload.v !== 1) throw new Error("version");
    const iterations = Number(payload.iterations);
    if (!Number.isInteger(iterations) || iterations < 600000) throw new Error("iterations");
    const baseKey = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(password),
      "PBKDF2",
      false,
      ["deriveKey"]
    );
    return crypto.subtle.deriveKey(
      {
        name: "PBKDF2",
        salt: b64ToBytes(payload.salt),
        iterations,
        hash: "SHA-256",
      },
      baseKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["decrypt"]
    );
  }

  async function decryptPayload(key, payload) {
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: b64ToBytes(payload.iv) },
      key,
      b64ToBytes(payload.ciphertext)
    );
    return JSON.parse(new TextDecoder().decode(plain));
  }

  function openDb() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(STORE);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function saveKey(key) {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(key, KEY_ID);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }

  async function loadKey() {
    const db = await openDb();
    const key = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).get(KEY_ID);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return key;
  }

  async function clearKey() {
    try {
      const db = await openDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, "readwrite");
        tx.objectStore(STORE).delete(KEY_ID);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch {
      /* ignore */
    }
  }

  function showApp(data) {
    plan = data || {};
    loginEl.hidden = true;
    appEl.hidden = false;
    updatedEl.textContent = formatUpdated(plan.meta && plan.meta.generatedAt);
    renderAll();
    showScreen("hjem");
  }

  function showScreen(name) {
    currentScreen = name;
    detail = null;
    document.body.classList.remove("detail-open");
    document.querySelectorAll(".screen").forEach((screen) => {
      const active = screen.id === `screen-${name}`;
      screen.hidden = !active;
      screen.classList.toggle("is-entering", active);
    });
    document.querySelectorAll(".tabs button").forEach((button) => {
      button.classList.toggle("active", button.dataset.screen === name);
    });
    const current = document.getElementById(`screen-${name}`);
    titleEl.textContent = current ? current.dataset.title : "Hjem";
    renderDetail();
    window.scrollTo(0, 0);
  }

  function renderAll() {
    renderHome();
    renderTasks();
    renderGuests();
    renderVendors();
    renderBudget();
    renderDay();
    renderMore();
    renderDetail();
  }

  function isDesktop() {
    return window.matchMedia("(min-width: 960px)").matches;
  }

  function openDetail(kind, index) {
    if (!Number.isInteger(index) || index < 0) return;
    detail = { kind, index };
    renderDetail();
    markSelectedRow();
    if (!isDesktop()) {
      detailSheet.scrollTop = 0;
    }
  }

  function closeDetail() {
    detail = null;
    document.body.classList.remove("detail-open");
    renderDetail();
    markSelectedRow();
  }

  function markSelectedRow() {
    document.querySelectorAll(".list-row").forEach((row) => {
      const selected = detail
        && row.dataset.open === detail.kind
        && Number(row.dataset.index) === detail.index;
      row.classList.toggle("is-selected", Boolean(selected));
    });
  }

  function renderDetail() {
    const listScreen = LIST_SCREENS.has(currentScreen);
    workspaceBody.classList.toggle("split", listScreen && isDesktop());
    if (!listScreen) {
      detailSheet.hidden = true;
      document.body.classList.remove("detail-open");
      return;
    }
    if (!detail) {
      document.body.classList.remove("detail-open");
      if (isDesktop()) {
        detailSheet.hidden = false;
        detailSheet.classList.add("is-empty");
        detailHeading.textContent = "Detaljer";
        detailBody.innerHTML = `<p class="empty">Velg en rad for å se detaljene.</p>`;
      } else {
        detailSheet.hidden = true;
      }
      return;
    }
    const view = detailView(detail);
    if (!view) {
      closeDetail();
      return;
    }
    detailSheet.hidden = false;
    detailSheet.classList.remove("is-empty");
    document.body.classList.toggle("detail-open", !isDesktop());
    detailHeading.textContent = view.title;
    detailBody.innerHTML = view.html;
    markSelectedRow();
  }

  function detailView(item) {
    if (item.kind === "vendor") return vendorDetail(item.index);
    if (item.kind === "offer") return offerDetail(item.index);
    if (item.kind === "task") return taskDetail(item.index);
    if (item.kind === "guest") return guestDetail(item.index);
    if (item.kind === "budget") return budgetDetail(item.index);
    return null;
  }

  function vendorDetail(index) {
    const vendors = Array.isArray(plan.vendors) ? plan.vendors : [];
    const vendor = vendors[index];
    if (!vendor) return null;
    const offers = Array.isArray(plan.offers) ? plan.offers : [];
    const related = offers
      .map((offer, offerIndex) => ({ offer, offerIndex }))
      .filter(({ offer }) => offer && offer.vendor === vendor.name);
    const facts = keyFacts(vendor, related.map(({ offer }) => offer));
    return {
      title: hasValue(vendor.name) ? vendor.name : "Leverandør",
      html: `
        <div class="detail-hero">
          ${hasValue(vendor.category) ? `<span class="chip static">${esc(vendor.category)}</span>` : ""}
          ${hasValue(vendor.status) ? `<span class="chip static status">${esc(vendor.status)}</span>` : ""}
          ${hasValue(vendor.price) ? `<span class="price-pill">${esc(vendor.price)}</span>` : ""}
        </div>
        ${facts.length ? `<ul class="facts">${facts.map((fact) => `<li><strong>${esc(fact.label)}</strong> ${fact.html}</li>`).join("")}</ul>` : ""}
        ${hasValue(vendor.note) ? `<section class="detail-block"><h3>Detaljer</h3>${formatDetails(vendor.note)}</section>` : ""}
        ${related.length ? `<section class="detail-block"><h3>Tilbud</h3><div class="offer-list">${related.map(({ offer }) => offerBlock(offer, vendor.note || "")).join("")}</div></section>` : ""}
      `,
    };
  }

  function offerDetail(index) {
    const offers = Array.isArray(plan.offers) ? plan.offers : [];
    const offer = offers[index];
    if (!offer) return null;
    const vendor = Array.isArray(plan.vendors)
      ? plan.vendors.find((item) => item && item.name === offer.vendor)
      : null;
    return {
      title: firstLine(offer.description) || firstLine(offer.note) || offer.vendor || "Tilbud",
      html: offerBlock(offer, vendor && vendor.note ? vendor.note : "", true),
    };
  }

  function taskDetail(index) {
    const tasks = Array.isArray(plan.tasks) ? plan.tasks : [];
    const task = tasks[index];
    if (!task) return null;
    const title = [hasValue(task.nr) ? `${task.nr}.` : "", task.task].filter(hasValue).join(" ") || "Oppgave";
    return {
      title,
      html: `
        <div class="detail-hero">
          ${hasValue(task.owner) ? `<span class="chip static">${esc(task.owner)}</span>` : ""}
          ${hasValue(task.status) ? `<span class="chip static status">${esc(task.status)}</span>` : ""}
        </div>
        ${factList([
          ["Periode", task.period],
          ["Frist", task.deadline],
        ])}
        ${hasValue(task.note) ? `<section class="detail-block"><h3>Notat</h3>${formatDetails(task.note)}</section>` : ""}
      `,
    };
  }

  function guestDetail(index) {
    const list = plan.guests && Array.isArray(plan.guests.list) ? plan.guests.list : [];
    const guest = list[index];
    if (!guest) return null;
    return {
      title: hasValue(guest.name) ? guest.name : "Gjest",
      html: `
        <div class="detail-hero">
          ${hasValue(guest.side) ? `<span class="chip static">${esc(guest.side)}</span>` : ""}
          ${hasValue(guest.rsvp) ? `<span class="chip static status">${esc(guest.rsvp)}</span>` : ""}
        </div>
        ${factList([
          ["Allergi", guest.allergies],
          ["Buss", guest.bus],
        ])}
        ${hasValue(guest.note) ? `<section class="detail-block"><h3>Notat</h3>${formatDetails(guest.note)}</section>` : ""}
      `,
    };
  }

  function budgetDetail(index) {
    const items = plan.budget && Array.isArray(plan.budget.items) ? plan.budget.items : [];
    const item = items[index];
    if (!item) return null;
    return {
      title: hasValue(item.post) ? item.post : "Post",
      html: `
        ${hasValue(item.remaining) || hasValue(item.actual) || hasValue(item.estimate)
          ? `<div class="detail-hero">${hasValue(item.remaining) ? `<span class="price-pill">${esc(item.remaining)}</span>` : hasValue(item.actual) ? `<span class="price-pill">${esc(item.actual)}</span>` : `<span class="price-pill">${esc(item.estimate)}</span>`}</div>`
          : ""}
        ${factList([
          ["Estimat", item.estimate],
          ["Faktisk", item.actual],
          ["Betalt", item.paid],
          ["Gjenstår", item.remaining],
        ])}
        ${hasValue(item.note) ? `<section class="detail-block"><h3>Notat</h3>${formatDetails(item.note)}</section>` : ""}
      `,
    };
  }

  function renderHome() {
    const root = document.getElementById("screen-hjem");
    const parts = [`<div class="home-countdown">${card("Nedtelling", countdownHtml())}</div>`];

    const figures = plan.overview && Array.isArray(plan.overview.figures)
      ? plan.overview.figures.filter((item) => hasValue(item && item.label) || hasValue(item && item.value))
      : [];
    if (figures.length) {
      parts.push(`<div class="home-figures">${card("Nøkkeltall", `<div class="grid-2">${figures.map((item) => (
        `<div class="figure">${hasValue(item.label) ? `<span class="muted small">${esc(item.label)}</span>` : ""}<strong>${esc(hasValue(item.value) ? item.value : "")}</strong></div>`
      )).join("")}</div>`)}</div>`);
    }

    const roles = plan.overview && Array.isArray(plan.overview.roles)
      ? plan.overview.roles.filter((role) => role && (hasValue(role.role) || hasValue(role.name) || hasValue(role.status) || hasValue(role.note)))
      : [];
    if (roles.length) {
      parts.push(`<div class="home-roles">${card("Roller", listHtml(roles.map((role) => (
        `${hasValue(role.role) ? `<h3>${esc(role.role)}</h3>` : ""}${metaLine([role.name, role.status])}${note(role.note)}`
      ))))}</div>`);
    }

    const openTasks = Array.isArray(plan.tasks)
      ? plan.tasks.filter((task) => !isDone(task.status)).slice(0, 4)
      : [];
    if (openTasks.length) {
      parts.push(`<div class="home-tasks">${card("Neste oppgaver", listHtml(openTasks.map(taskItem)))}</div>`);
    }

    root.innerHTML = parts.length > 1 || figures.length || roles.length || openTasks.length
      ? `<div class="home-grid">${parts.join("")}</div>`
      : emptyCard("Ingen oversikt ennå.");
  }

  function renderTasks() {
    const root = document.getElementById("screen-oppgaver");
    if (!Array.isArray(plan.tasks) || !plan.tasks.length) {
      root.innerHTML = "";
      return;
    }
    const owners = ["Alle", "Sara", "Andreas", "Begge"];
    const statuses = ["Alle", ...unique(plan.tasks.map((task) => task.status).filter(Boolean))];
    const filtered = plan.tasks
      .map((task, index) => ({ task, index }))
      .filter(({ task }) => {
        const ownerOk = taskOwner === "Alle" || task.owner === taskOwner;
        const statusOk = taskStatus === "Alle" || task.status === taskStatus;
        return ownerOk && statusOk;
      });
    root.innerHTML = `
      <div class="card">
        <h2>Hvem</h2>
        <div class="filters" id="owner-filters">
          ${owners.map((owner) => `<button type="button" data-owner="${esc(owner)}" class="${owner === taskOwner ? "active" : ""}">${esc(owner)}</button>`).join("")}
        </div>
        <h2 style="margin-top:14px">Status</h2>
        <div class="chips" id="status-filters">
          ${statuses.map((status) => `<button type="button" class="chip ${status === taskStatus ? "active" : ""}" data-status="${esc(status)}">${esc(status)}</button>`).join("")}
        </div>
      </div>
      ${filtered.length ? `<div class="card"><div class="list-rows">${filtered.map(({ task, index }) => listRow({
        kind: "task",
        index,
        title: [hasValue(task.nr) ? `${task.nr}.` : "", task.task].filter(hasValue).join(" ") || "Oppgave",
        value: hasValue(task.status) ? task.status : task.deadline,
        status: task.status,
      })).join("")}</div></div>` : `<div class="card"><p class="empty">Ingen oppgaver matcher filteret.</p></div>`}
    `;
    root.querySelector("#owner-filters").addEventListener("click", (event) => {
      const button = event.target.closest("button[data-owner]");
      if (!button) return;
      taskOwner = button.dataset.owner;
      renderTasks();
      markSelectedRow();
    });
    root.querySelector("#status-filters").addEventListener("click", (event) => {
      const button = event.target.closest("button[data-status]");
      if (!button) return;
      taskStatus = button.dataset.status;
      renderTasks();
      markSelectedRow();
    });
  }

  function renderGuests() {
    const root = document.getElementById("screen-gjester");
    const guests = plan.guests;
    const seating = Array.isArray(plan.seating)
      ? plan.seating.filter((table) => table && (hasValue(table.table) || (Array.isArray(table.guests) && table.guests.some(hasValue))))
      : [];
    const guestList = guests && Array.isArray(guests.list) ? guests.list : [];
    if (!guests && !seating.length) {
      root.innerHTML = "";
      return;
    }
    const parts = [];
    if (guests && guests.summary) {
      const s = guests.summary;
      const figures = [
        ["Ja", s.yes],
        ["Nei", s.no],
        ["Ikke svart", s.noAnswer],
        ["Totalt", s.total],
        ["Save the date", s.saveTheDate],
      ].filter(([, value]) => hasValue(value));
      if (figures.length) {
        parts.push(card("Svar", `<div class="grid-2">${figures.map(([label, value]) => figure(label, value)).join("")}</div>`));
      }
    }
    if (guestList.some((guest) => guest && hasValue(guest.name))) {
      const q = guestQuery.trim().toLowerCase();
      const list = guestList
        .map((guest, index) => ({ guest, index }))
        .filter(({ guest }) => guest && hasValue(guest.name) && (!q || [guest.name, guest.side, guest.rsvp, guest.allergies, guest.bus, guest.note].join(" ").toLowerCase().includes(q)));
      parts.push(`<div class="card">
        <h2>Gjester</h2>
        <label for="guest-search">Søk</label>
        <input id="guest-search" type="search" value="${esc(guestQuery)}" placeholder="Søk etter navn">
        <div class="list-rows" style="margin-top:12px">${list.length ? list.map(({ guest, index }) => listRow({
          kind: "guest",
          index,
          title: guest.name,
          value: guest.rsvp,
          status: guest.rsvp,
        })).join("") : `<p class="empty">Ingen treff.</p>`}</div>
      </div>`);
    }
    if (seating.length) {
      parts.push(card("Bordkart", listHtml(seating.map((table) => (
        `${hasValue(table.table) ? `<h3>${esc(table.table)}</h3>` : ""}${Array.isArray(table.guests) && table.guests.some(hasValue) ? `<p class="meta">${esc(table.guests.filter(hasValue).join(", "))}</p>` : ""}`
      )))));
    }
    root.innerHTML = parts.join("");
    const search = document.getElementById("guest-search");
    if (search) {
      search.addEventListener("input", () => {
        guestQuery = search.value;
        renderGuests();
        const again = document.getElementById("guest-search");
        if (again) {
          again.focus();
          again.setSelectionRange(guestQuery.length, guestQuery.length);
        }
        markSelectedRow();
      });
    }
  }

  function renderVendors() {
    const root = document.getElementById("screen-leverandorer");
    const vendors = Array.isArray(plan.vendors) ? plan.vendors : [];
    const offers = Array.isArray(plan.offers) ? plan.offers : [];
    if (!vendors.length && !offers.length) {
      root.innerHTML = "";
      return;
    }
    const q = vendorQuery.trim().toLowerCase();
    const matches = (text) => !q || String(text || "").toLowerCase().includes(q);
    const visibleVendors = vendors
      .map((vendor, index) => ({ vendor, index }))
      .filter(({ vendor }) => {
        const related = offers.filter((offer) => offer.vendor === vendor.name);
        return matches([vendor.name, vendor.category, vendor.status, vendor.price, vendor.note].join(" "))
          || related.some((offer) => matches([offer.description, offer.note, offer.total, offer.perPerson].join(" ")));
      });
    const groups = {};
    visibleVendors.forEach((entry) => {
      const status = entry.vendor.status || "ukjent";
      if (!groups[status]) groups[status] = [];
      groups[status].push(entry);
    });
    const parts = [`<div class="card search-card">
      <label for="vendor-search">Søk</label>
      <input id="vendor-search" type="search" value="${esc(vendorQuery)}" placeholder="Søk etter leverandør eller tilbud">
    </div>`];
    if (visibleVendors.length) {
      parts.push(Object.keys(groups).map((status) => card(status, `<div class="list-rows">${groups[status].map(({ vendor, index }) => {
        const related = offers.find((offer) => offer.vendor === vendor.name && hasValue(offer.total));
        return listRow({
          kind: "vendor",
          index,
          title: hasValue(vendor.name) ? vendor.name : "Leverandør",
          value: hasValue(vendor.price) ? vendor.price : (related ? related.total : ""),
          status: vendor.status,
        });
      }).join("")}</div>`)).join(""));
    } else if (vendors.length) {
      parts.push(`<div class="card"><p class="empty">Ingen treff.</p></div>`);
    }
    const unmatched = offers
      .map((offer, index) => ({ offer, index }))
      .filter(({ offer }) => !vendors.some((vendor) => vendor.name === offer.vendor) && matches([offer.vendor, offer.description, offer.note, offer.total].join(" ")));
    if (unmatched.length) {
      parts.push(card("Tilbud", `<div class="list-rows">${unmatched.map(({ offer, index }) => listRow({
        kind: "offer",
        index,
        title: firstLine(offer.description) || firstLine(offer.note) || offer.vendor || "Tilbud",
        value: offer.total,
        status: offer.vendor,
      })).join("")}</div>`));
    } else if (!vendors.length && offers.length) {
      const visibleOffers = offers
        .map((offer, index) => ({ offer, index }))
        .filter(({ offer }) => matches([offer.vendor, offer.description, offer.note, offer.total].join(" ")));
      parts.push(card("Tilbud", visibleOffers.length ? `<div class="list-rows">${visibleOffers.map(({ offer, index }) => listRow({
        kind: "offer",
        index,
        title: firstLine(offer.description) || firstLine(offer.note) || offer.vendor || "Tilbud",
        value: offer.total,
        status: offer.vendor,
      })).join("")}</div>` : `<p class="empty">Ingen treff.</p>`));
    }
    root.innerHTML = parts.join("");
    const search = document.getElementById("vendor-search");
    if (search) {
      search.addEventListener("input", () => {
        vendorQuery = search.value;
        renderVendors();
        const again = document.getElementById("vendor-search");
        if (again) {
          again.focus();
          again.setSelectionRange(vendorQuery.length, vendorQuery.length);
        }
        markSelectedRow();
      });
    }
    markSelectedRow();
  }

  function keyFacts(vendor, offers) {
    const blob = [vendor.note, vendor.price, ...offers.map((offer) => [offer.note, offer.description, offer.perPerson, offer.date].join(" "))].join(" ");
    const facts = [];
    const deadline = blob.match(/(?:frist|deadline|innen)\s*[:\-]?\s*([0-9]{1,2}[./-][0-9]{1,2}(?:[./-][0-9]{2,4})?|[0-9]{4}-[0-9]{2}-[0-9]{2})/i);
    if (deadline) facts.push({ label: "Frist", html: esc(deadline[1]) });
    const email = blob.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    const phone = blob.match(/(?:\+47\s*)?(?:\d{2}\s*){3}\d{2}|\+?\d[\d\s-]{7,}\d/);
    if (email) facts.push({ label: "Kontakt", html: `<a href="mailto:${esc(email[0])}">${esc(email[0])}</a>` });
    else if (phone) facts.push({ label: "Kontakt", html: `<a href="tel:${esc(phone[0].replace(/\s+/g, ""))}">${esc(phone[0].trim())}</a>` });
    const perCover = offers.map((offer) => offer.perPerson).find(hasValue)
      || (blob.match(/(\d[\d\s]*\s*kr\s*\/\s*(?:kuvert|pers(?:on)?))/i) || [])[1];
    if (perCover && facts.length < 3) facts.push({ label: "Per kuvert", html: esc(perCover) });
    return facts.slice(0, 3);
  }

  function renderBudget() {
    const root = document.getElementById("screen-budsjett");
    const budget = plan.budget;
    if (!budget) {
      root.innerHTML = "";
      return;
    }
    const parts = [];
    const totals = Array.isArray(budget.totals)
      ? budget.totals.filter((item) => item && (hasValue(item.label) || hasValue(item.value)))
      : [];
    if (totals.length) {
      parts.push(card("Totalt", `<div class="grid-2">${totals.map((item) => figure(item.label, item.value)).join("")}</div>`));
    }
    const items = Array.isArray(budget.items) ? budget.items : [];
    const visible = items
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => item && (hasValue(item.post) || hasValue(item.estimate) || hasValue(item.actual) || hasValue(item.paid) || hasValue(item.remaining) || hasValue(item.note)));
    if (visible.length) {
      parts.push(card("Poster", `<div class="list-rows">${visible.map(({ item, index }) => listRow({
        kind: "budget",
        index,
        title: hasValue(item.post) ? item.post : "Post",
        value: hasValue(item.remaining) ? item.remaining : (hasValue(item.actual) ? item.actual : item.estimate),
        status: hasValue(item.paid) ? "betalt" : "",
      })).join("")}</div>`));
    }
    root.innerHTML = parts.join("");
  }

  function renderDay() {
    const root = document.getElementById("screen-dagen");
    if (!Array.isArray(plan.schedule) || !plan.schedule.length) {
      root.innerHTML = "";
      return;
    }
    const days = [];
    plan.schedule.forEach((item) => {
      const day = item.day || "Uten dato";
      let group = days.find((entry) => entry.day === day);
      if (!group) {
        group = { day, items: [] };
        days.push(group);
      }
      group.items.push(item);
    });
    root.innerHTML = days.map((group) => card(group.day, `<div class="timeline">${group.items.map((item) => {
      const confirmed = String(item.status || "").toLowerCase() === "bekreftet";
      const badge = hasValue(item.status)
        ? ` <span class="badge ${confirmed ? "ok" : "warn"}">${confirmed ? "bekreftet" : esc(item.status)}</span>`
        : "";
      return `<article class="item">
        ${hasValue(item.time) ? `<div class="time">${esc(item.time)}</div>` : ""}
        ${hasValue(item.what) || badge ? `<h3>${hasValue(item.what) ? esc(item.what) : ""}${badge}</h3>` : ""}
        ${metaLine([item.where, item.who])}
        ${hasValue(item.note) ? formatDetails(item.note) : ""}
      </article>`;
    }).join("")}</div>`)).join("");
  }

  function renderMore() {
    const root = document.getElementById("screen-mer");
    const tips = Array.isArray(plan.tips) ? plan.tips.filter(hasValue) : [];
    if (!tips.length) {
      root.innerHTML = "";
      return;
    }
    root.innerHTML = card("Tips", `<ul class="list">${tips.map((tip) => `<li class="item">${esc(tip)}</li>`).join("")}</ul>`);
  }

  function countdownHtml() {
    const diff = Math.max(0, WEDDING_MS - Date.now());
    const days = Math.floor(diff / 86400000);
    const hours = Math.floor((diff % 86400000) / 3600000);
    const minutes = Math.floor((diff % 3600000) / 60000);
    const seconds = Math.floor((diff % 60000) / 1000);
    return `<p class="muted">Til vielsen 5. juni 2027 kl. 12.00</p>
      <div class="countdown">
        <div><strong>${days}</strong><span class="small">dager</span></div>
        <div><strong>${hours}</strong><span class="small">timer</span></div>
        <div><strong>${minutes}</strong><span class="small">min</span></div>
        <div><strong>${seconds}</strong><span class="small">sek</span></div>
      </div>`;
  }

  function taskItem(task) {
    const title = [hasValue(task.nr) ? `${task.nr}.` : "", task.task].filter(hasValue).join(" ");
    return `${title ? `<h3>${esc(title)}</h3>` : ""}${metaLine([task.owner, task.status, task.period])}${hasValue(task.deadline) ? `<p class="meta">Frist: ${esc(task.deadline)}</p>` : ""}`;
  }

  function listRow({ kind, index, title, value, status }) {
    return `<button type="button" class="list-row" data-open="${esc(kind)}" data-index="${index}">
      ${statusDot(status)}
      <span class="row-title">${esc(title)}</span>
      ${hasValue(value) ? `<span class="row-value">${esc(value)}</span>` : `<span class="row-value"></span>`}
      <span class="row-chevron" aria-hidden="true">›</span>
    </button>`;
  }

  function statusDot(status) {
    const key = String(status || "").toLowerCase();
    let tone = "neutral";
    if (["bekreftet", "booket", "ja", "ferdig", "gjort", "fullført", "betalt"].includes(key)) tone = "ok";
    else if (["tilbud mottatt", "åpen", "forespurt", "venter", "kanskje"].includes(key)) tone = "wait";
    else if (["nei", "avvist", "avslått"].includes(key)) tone = "no";
    return `<span class="status-dot ${tone}" title="${esc(status || "")}"></span>`;
  }

  function offerBlock(offer, vendorNote, showVendor) {
    if (!offer || !(hasValue(offer.date) || hasValue(offer.description) || hasValue(offer.perPerson) || hasValue(offer.total) || hasValue(offer.note) || hasValue(offer.vendor))) {
      return "";
    }
    const title = firstLine(offer.description) || firstLine(offer.note) || "Tilbud";
    const detailText = uniqueDetail(
      [offer.description, offer.note].filter(hasValue).join(" | "),
      [vendorNote, title].filter(hasValue).join(" | ")
    );
    return `<article class="offer-row">
      <div class="offer-top">
        ${hasValue(offer.date) ? `<span class="meta">${esc(offer.date)}</span>` : ""}
        <strong>${esc(title)}</strong>
        ${hasValue(offer.total) ? `<span class="price-pill small-pill">${esc(offer.total)}</span>` : ""}
      </div>
      ${showVendor && hasValue(offer.vendor) ? `<p class="meta">${esc(offer.vendor)}</p>` : ""}
      ${hasValue(offer.perPerson) ? `<p class="meta">${esc(offer.perPerson)} per person</p>` : ""}
      ${hasValue(detailText) ? formatDetails(detailText) : ""}
    </article>`;
  }

  function firstLine(text) {
    if (!hasValue(text)) return "";
    return String(text).split(/\s\|\s|;\s|\n/)[0].trim().slice(0, 80);
  }

  function splitDetails(text) {
    return String(text)
      .split(/\s\|\s|;\s|\s·\s|\n+/)
      .flatMap((part) => splitSentences(part))
      .map((part) => part.trim())
      .filter(Boolean);
  }

  function splitSentences(part) {
    const dates = [];
    const protectedText = String(part).replace(/\b\d{1,2}\.\d{1,2}\.\d{2,4}\b/g, (match) => {
      dates.push(match);
      return `\u0000${dates.length - 1}\u0000`;
    });
    return protectedText.split(/\.\s+(?=[A-ZÆØÅ0-9])/).map((chunk) => (
      chunk.replace(/\u0000(\d+)\u0000/g, (_, index) => dates[Number(index)]).replace(/\.$/, "").trim()
    )).filter(Boolean);
  }

  function uniqueDetail(text, alreadyShown) {
    if (!hasValue(text)) return "";
    if (!hasValue(alreadyShown)) return text;
    const shown = String(alreadyShown).toLowerCase();
    return splitDetails(text)
      .filter((part) => !shown.includes(part.toLowerCase()))
      .join(" | ");
  }

  function formatDetails(text) {
    const parts = splitDetails(text);
    if (!parts.length) return "";
    return `<ul class="detail-list">${parts.map((part) => {
      const match = part.match(/^([A-Za-zÆØÅæøå][^:]{0,41}):\s+(.+)$/);
      if (match) return `<li><strong>${esc(match[1])}:</strong> ${linkify(match[2])}</li>`;
      return `<li>${linkify(part)}</li>`;
    }).join("")}</ul>`;
  }

  function linkify(text) {
    const source = String(text);
    const re = /(https?:\/\/[^\s<]+)|(www\.[^\s<]+)|([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})|((?:\+47\s*)?(?:\d{2}\s*){3}\d{2})/gi;
    let html = "";
    let last = 0;
    let match;
    while ((match = re.exec(source))) {
      html += esc(source.slice(last, match.index));
      if (match[1]) html += `<a href="${esc(match[1])}" rel="noopener noreferrer">${esc(match[1])}</a>`;
      else if (match[2]) html += `<a href="https://${esc(match[2])}" rel="noopener noreferrer">${esc(match[2])}</a>`;
      else if (match[3]) html += `<a href="mailto:${esc(match[3])}">${esc(match[3])}</a>`;
      else html += `<a href="tel:${esc(match[4].replace(/\s+/g, ""))}">${esc(match[4])}</a>`;
      last = match.index + match[0].length;
    }
    html += esc(source.slice(last));
    return html;
  }

  function factList(pairs) {
    const rows = pairs.filter(([, value]) => hasValue(value));
    if (!rows.length) return "";
    return `<ul class="facts">${rows.map(([label, value]) => `<li><strong>${esc(label)}</strong> ${linkify(String(value))}</li>`).join("")}</ul>`;
  }

  function metaLine(values) {
    const parts = values.filter(hasValue).map(esc);
    return parts.length ? `<p class="meta">${parts.join(" · ")}</p>` : "";
  }

  function hasValue(value) {
    if (value === 0) return true;
    if (value == null) return false;
    if (typeof value === "string") return value.trim() !== "";
    if (Array.isArray(value)) return value.some(hasValue);
    return true;
  }

  function card(title, body) {
    return `<section class="card"><h2>${esc(title)}</h2>${body}</section>`;
  }

  function emptyCard(text) {
    return `<section class="card"><p class="empty">${esc(text)}</p></section>`;
  }

  function listHtml(items) {
    return `<ul class="list">${items.map((item) => `<li class="item">${item}</li>`).join("")}</ul>`;
  }

  function figure(label, value) {
    return `<div class="figure">${hasValue(label) ? `<span class="muted small">${esc(label)}</span>` : ""}<strong>${hasValue(value) ? esc(value) : ""}</strong></div>`;
  }

  function note(value) {
    return hasValue(value) ? `<p class="meta">${esc(value)}</p>` : "";
  }

  function formatUpdated(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return `Sist oppdatert: ${value}`;
    return `Sist oppdatert: ${new Intl.DateTimeFormat("nb-NO", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Europe/Oslo",
    }).format(date)}`;
  }

  function isDone(status) {
    return ["ferdig", "gjort", "fullført"].includes(String(status || "").toLowerCase());
  }

  function unique(values) {
    return [...new Set(values)];
  }

  function esc(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }
})();
