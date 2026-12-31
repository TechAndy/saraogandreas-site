(function () {
  var target = Date.parse("2027-06-05T10:00:00Z"); // 12.00 Europe/Oslo
  var daysEl = document.getElementById("dager");
  var hoursEl = document.getElementById("timer");
  var minsEl = document.getElementById("minutter");
  var secsEl = document.getElementById("sekunder");
  var liveEl = document.getElementById("countdown-live");

  function pad(n) {
    return String(n).padStart(2, "0");
  }

  function tick() {
    var diff = Math.max(0, target - Date.now());
    var days = Math.floor(diff / 86400000);
    var hours = Math.floor((diff % 86400000) / 3600000);
    var mins = Math.floor((diff % 3600000) / 60000);
    var secs = Math.floor((diff % 60000) / 1000);
    daysEl.textContent = String(days);
    hoursEl.textContent = pad(hours);
    minsEl.textContent = pad(mins);
    secsEl.textContent = pad(secs);
    if (liveEl && secs === 0) {
      liveEl.textContent = days + " dager, " + hours + " timer og " + mins + " minutter til vielsen, 5. juni 2027 kl. 12.00.";
    }
  }

  if (daysEl) {
    tick();
    setInterval(tick, 1000);
  }

  var links = Array.prototype.slice.call(document.querySelectorAll(".menu a"));
  var sections = links
    .map(function (link) { return document.querySelector(link.getAttribute("href")); })
    .filter(Boolean);

  function setActive() {
    var y = window.scrollY + 120;
    var current = sections[0];
    sections.forEach(function (section) {
      if (section.offsetTop <= y) current = section;
    });
    links.forEach(function (link) {
      var on = current && link.getAttribute("href") === "#" + current.id;
      link.classList.toggle("is-active", on);
      if (on) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
  }

  if (links.length) {
    setActive();
    window.addEventListener("scroll", setActive, { passive: true });
  }

  document.querySelectorAll("[data-more]").forEach(function (button) {
    button.addEventListener("click", function () {
      var panel = document.getElementById(button.getAttribute("aria-controls"));
      var open = button.getAttribute("aria-expanded") === "true";
      button.setAttribute("aria-expanded", open ? "false" : "true");
      if (panel) panel.hidden = open;
    });
  });

  document.querySelectorAll("[data-copy]").forEach(function (button) {
    button.addEventListener("click", function () {
      var code = button.getAttribute("data-copy") || "";
      var status = document.getElementById("spa-kopi");
      function done(ok) {
        button.textContent = ok ? "Kopiert" : "Kopier koden";
        if (status) status.textContent = ok ? "Koden er kopiert." : "Koden kunne ikke kopieres.";
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(code).then(function () { done(true); }).catch(function () { done(false); });
      } else {
        done(false);
      }
    });
  });
})();
