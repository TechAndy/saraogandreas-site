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

  var busForm = document.getElementById("buss-skjema");
  if (busForm) {
    var busButton = document.getElementById("buss-send");
    var busError = document.getElementById("buss-feil");
    var busThanks = document.getElementById("buss-takk");
    var busSum = document.getElementById("buss-sum");
    var formUrl = "https://docs.google.com/forms/d/e/1FAIpQLSfLB_mG_DGU-R1g3kpXZS5_8RnEZyhMHmQc7zsmLjN8avSptg/formResponse";

    function showBusError(message) {
      busError.hidden = false;
      busError.textContent = message;
    }

    busForm.addEventListener("submit", function (event) {
      event.preventDefault();
      busError.hidden = true;
      busError.textContent = "";

      var navn = busForm.navn.value.trim();
      var mobil = busForm.mobil.value.trim();
      var antall = busForm.antall.value;
      var pastigning = busForm.pastigning.value;
      var kommentar = busForm.kommentar.value.trim();
      var digits = mobil.replace(/\D/g, "");

      if (!navn) {
        showBusError("Skriv inn navn.");
        busForm.navn.focus();
        return;
      }
      if (!mobil || digits.length < 8) {
        showBusError("Skriv inn et mobilnummer.");
        busForm.mobil.focus();
        return;
      }
      if (antall !== "1" && antall !== "2" && antall !== "3" && antall !== "4") {
        showBusError("Velg antall plasser.");
        busForm.antall.focus();
        return;
      }
      if (!pastigning) {
        showBusError("Velg påstigning.");
        var firstStop = busForm.querySelector('input[name="pastigning"]');
        if (firstStop) firstStop.focus();
        return;
      }

      var body = new URLSearchParams();
      body.set("entry.1329925100", navn);
      body.set("entry.2073303775", mobil);
      body.set("entry.1449011249", antall);
      body.set("entry.708936798", pastigning);
      body.set("entry.604749537", kommentar);

      busButton.disabled = true;
      busButton.textContent = "Sender …";

      fetch(formUrl, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString()
      }).then(function () {
        busForm.hidden = true;
        busThanks.hidden = false;
        busSum.textContent = "Totalt for " + antall + (antall === "1" ? " plass" : " plasser") + ": " + (400 * Number(antall)) + " kr.";
        busThanks.setAttribute("tabindex", "-1");
        busThanks.focus();
      }).catch(function () {
        busButton.disabled = false;
        busButton.textContent = "Meld på";
        showBusError("Påmeldingen ble ikke sendt. Prøv igjen, eller åpne skjemaet.");
      });
    });
  }
})();
