(() => {
  const DATA_URL = "/sara/data.enc.json";
  const DB_NAME = "sara-plan";
  const STORE = "keys";
  const KEY_ID = "derived";
  const WEDDING_MS = Date.parse("2027-06-05T10:00:00Z"); // 12:00 Europe/Oslo

  const loginEl = document.getElementById("login");
  const appEl = document.getElementById("app");
  const form = document.getElementById("login-form");
  const passwordEl = document.getElementById("password");
  const rememberEl = document.getElementById("remember");
  const errorEl = document.getElementById("login-error");
  const logoutBtn = document.getElementById("logout");
  const updatedEl = document.getElementById("updated");
  const titleEl = document.getElementById("screen-title");

  let plan = null;
  let taskOwner = "Alle";
  let taskStatus = "Alle";
  let guestQuery = "";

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
    appEl.hidden = true;
    loginEl.hidden = false;
    passwordEl.focus();
  });

  document.querySelector(".tabs").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-screen]");
    if (!button) return;
    showScreen(button.dataset.screen);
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
    document.querySelectorAll(".screen").forEach((screen) => {
      screen.hidden = screen.id !== `screen-${name}`;
    });
    document.querySelectorAll(".tabs button").forEach((button) => {
      button.classList.toggle("active", button.dataset.screen === name);
    });
    const current = document.getElementById(`screen-${name}`);
    titleEl.textContent = current ? current.dataset.title : "Hjem";
  }

  function renderAll() {
    renderHome();
    renderTasks();
    renderGuests();
    renderVendors();
    renderBudget();
    renderDay();
    renderMore();
  }

  function renderHome() {
    const root = document.getElementById("screen-hjem");
    const parts = [];
    parts.push(card("Nedtelling", countdownHtml()));

    const figures = plan.overview && Array.isArray(plan.overview.figures) ? plan.overview.figures : [];
    if (figures.length) {
      parts.push(card("Nøkkeltall", `<div class="grid-2">${figures.map((item) => (
        `<div class="figure"><span class="muted small">${esc(item.label)}</span><strong>${esc(item.value)}</strong></div>`
      )).join("")}</div>`));
    }

    const roles = plan.overview && Array.isArray(plan.overview.roles) ? plan.overview.roles : [];
    if (roles.length) {
      parts.push(card("Roller", listHtml(roles.map((role) => (
        `<h3>${esc(role.role)}</h3><p class="meta">${esc(role.name)} · ${esc(role.status)}</p>${note(role.note)}`
      )))));
    }

    const openTasks = Array.isArray(plan.tasks)
      ? plan.tasks.filter((task) => !isDone(task.status)).slice(0, 4)
      : [];
    if (openTasks.length) {
      parts.push(card("Neste oppgaver", listHtml(openTasks.map(taskItem))));
    }

    root.innerHTML = parts.join("") || emptyCard("Ingen oversikt ennå.");
  }

  function renderTasks() {
    const root = document.getElementById("screen-oppgaver");
    if (!Array.isArray(plan.tasks) || !plan.tasks.length) {
      root.innerHTML = emptyCard("Ingen oppgaver i planen.");
      return;
    }
    const owners = ["Alle", "Sara", "Andreas", "Begge"];
    const statuses = ["Alle", ...unique(plan.tasks.map((task) => task.status).filter(Boolean))];
    const filtered = plan.tasks.filter((task) => {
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
      ${filtered.length ? `<div class="card"><ul class="list">${filtered.map((task) => `<li class="item">${taskItem(task)}</li>`).join("")}</ul></div>` : emptyCard("Ingen oppgaver matcher filteret.")}
    `;
    root.querySelector("#owner-filters").addEventListener("click", (event) => {
      const button = event.target.closest("button[data-owner]");
      if (!button) return;
      taskOwner = button.dataset.owner;
      renderTasks();
    });
    root.querySelector("#status-filters").addEventListener("click", (event) => {
      const button = event.target.closest("button[data-status]");
      if (!button) return;
      taskStatus = button.dataset.status;
      renderTasks();
    });
  }

  function renderGuests() {
    const root = document.getElementById("screen-gjester");
    const guests = plan.guests;
    const seating = Array.isArray(plan.seating) ? plan.seating : [];
    if (!guests && !seating.length) {
      root.innerHTML = emptyCard("Ingen gjestedata ennå.");
      return;
    }
    const parts = [];
    if (guests && guests.summary) {
      const s = guests.summary;
      parts.push(card("Svar", `<div class="grid-2">
        ${figure("Ja", s.yes)}${figure("Nei", s.no)}${figure("Ikke svart", s.noAnswer)}${figure("Totalt", s.total)}
      </div>`));
    }
    if (guests && Array.isArray(guests.list)) {
      const q = guestQuery.trim().toLowerCase();
      const list = guests.list.filter((guest) => !q || String(guest.name || "").toLowerCase().includes(q));
      parts.push(`<div class="card">
        <h2>Gjester</h2>
        <label for="guest-search">Søk</label>
        <input id="guest-search" type="search" value="${esc(guestQuery)}" placeholder="Søk etter navn">
        <ul class="list" style="margin-top:12px">${list.map((guest) => `<li class="item">
          <h3>${esc(guest.name)}</h3>
          <p class="meta">${esc(guest.side)} · ${esc(guest.rsvp)}${guest.bus ? ` · buss: ${esc(guest.bus)}` : ""}</p>
          ${guest.allergies ? `<p class="meta">Allergi: ${esc(guest.allergies)}</p>` : ""}
          ${note(guest.note)}
        </li>`).join("") || `<li class="empty">Ingen treff.</li>`}</ul>
      </div>`);
    }
    if (seating.length) {
      parts.push(card("Bordkart", listHtml(seating.map((table) => (
        `<h3>${esc(table.table)}</h3><p class="meta">${esc((table.guests || []).join(", "))}</p>`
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
      });
    }
  }

  function renderVendors() {
    const root = document.getElementById("screen-leverandorer");
    const vendors = Array.isArray(plan.vendors) ? plan.vendors : [];
    const offers = Array.isArray(plan.offers) ? plan.offers : [];
    if (!vendors.length && !offers.length) {
      root.innerHTML = emptyCard("Ingen leverandører ennå.");
      return;
    }
    const groups = {};
    vendors.forEach((vendor) => {
      const status = vendor.status || "ukjent";
      if (!groups[status]) groups[status] = [];
      groups[status].push(vendor);
    });
    const parts = Object.keys(groups).map((status) => card(status, listHtml(groups[status].map((vendor) => {
      const related = offers.filter((offer) => offer.vendor === vendor.name);
      return `<h3>${esc(vendor.name)}</h3>
        <p class="meta">${esc(vendor.category)} · ${esc(vendor.price)}</p>
        ${note(vendor.note)}
        ${related.map(offerHtml).join("")}`;
    }))));
    const unmatched = offers.filter((offer) => !vendors.some((vendor) => vendor.name === offer.vendor));
    if (unmatched.length) {
      parts.push(card("Tilbud", unmatched.map(offerHtml).join("")));
    } else if (!vendors.length && offers.length) {
      parts.push(card("Tilbud", offers.map(offerHtml).join("")));
    }
    root.innerHTML = parts.join("");
  }

  function renderBudget() {
    const root = document.getElementById("screen-budsjett");
    const budget = plan.budget;
    if (!budget) {
      root.innerHTML = emptyCard("Ingen budsjett ennå.");
      return;
    }
    const parts = [];
    if (Array.isArray(budget.totals) && budget.totals.length) {
      parts.push(card("Totalt", `<div class="grid-2">${budget.totals.map((item) => figure(item.label, item.value)).join("")}</div>`));
    }
    if (Array.isArray(budget.items) && budget.items.length) {
      parts.push(card("Poster", listHtml(budget.items.map((item) => (
        `<h3>${esc(item.post)}</h3>
         <p class="meta">Estimat ${esc(item.estimate)} · faktisk ${esc(item.actual)}</p>
         <p class="meta">Betalt ${esc(item.paid)} · gjenstår ${esc(item.remaining)}</p>
         ${note(item.note)}`
      )))));
    }
    root.innerHTML = parts.join("") || emptyCard("Ingen budsjett ennå.");
  }

  function renderDay() {
    const root = document.getElementById("screen-dagen");
    if (!Array.isArray(plan.schedule) || !plan.schedule.length) {
      root.innerHTML = emptyCard("Ingen timeplan ennå.");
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
      return `<article class="item">
        <div class="time">${esc(item.time)}</div>
        <h3>${esc(item.what)} <span class="badge ${confirmed ? "ok" : "warn"}">${confirmed ? "bekreftet" : "utkast"}</span></h3>
        <p class="meta">${esc(item.where)}${item.who ? ` · ${esc(item.who)}` : ""}</p>
        ${note(item.note)}
      </article>`;
    }).join("")}</div>`)).join("");
  }

  function renderMore() {
    const root = document.getElementById("screen-mer");
    if (!Array.isArray(plan.tips) || !plan.tips.length) {
      root.innerHTML = emptyCard("Ingen tips ennå.");
      return;
    }
    root.innerHTML = card("Tips", `<ul class="list">${plan.tips.map((tip) => `<li class="item">${esc(tip)}</li>`).join("")}</ul>`);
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
    return `<h3>${esc(task.nr)}. ${esc(task.task)}</h3>
      <p class="meta">${esc(task.owner)} · ${esc(task.status)} · ${esc(task.period)}</p>
      <p class="meta">Frist: ${esc(task.deadline)}</p>
      ${note(task.note)}`;
  }

  function offerHtml(offer) {
    return `<div class="item" style="margin-top:8px">
      <p class="meta">Tilbud ${esc(offer.date)}</p>
      <p>${esc(offer.description)}</p>
      <p class="meta">${offer.perPerson ? `${esc(offer.perPerson)} per person · ` : ""}${esc(offer.total)}</p>
      ${note(offer.note)}
    </div>`;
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
    return `<div class="figure"><span class="muted small">${esc(label)}</span><strong>${esc(value)}</strong></div>`;
  }

  function note(value) {
    return value ? `<p class="meta">${esc(value)}</p>` : "";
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
