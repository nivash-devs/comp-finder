(() => {
  "use strict";

  const STORE = "compfinder.v1";
  const TYPE_LABELS = {
    startup: "Startup",
    hackathon: "Hackathon",
    coding: "Coding",
    research: "Research",
    science: "Science",
    environment: "Environment",
    innovation: "Innovation",
  };
  const STATES = [
    "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat",
    "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh",
    "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab",
    "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh",
    "Uttarakhand", "West Bengal", "Andaman and Nicobar Islands", "Chandigarh",
    "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Jammu and Kashmir", "Ladakh",
    "Lakshadweep", "Puducherry",
  ];

  const DEFAULTS = { age: null, country: "India", state: "", pref: 50, saved: [] };

  // ---------- storage ----------
  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE) || "{}");
      return { ...DEFAULTS, ...raw, saved: Array.isArray(raw.saved) ? raw.saved : [] };
    } catch {
      return { ...DEFAULTS };
    }
  }
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(s)); } catch { /* private mode */ }
  }
  let s = load();

  // ---------- tiny DOM helper (no innerHTML) ----------
  function el(tag, props = {}, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === "class") n.className = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) {
      if (kid == null || kid === false) continue;
      n.append(kid.nodeType ? kid : document.createTextNode(kid));
    }
    return n;
  }
  const $ = (id) => document.getElementById(id);

  // ---------- dates ----------
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  function daysUntil(iso) {
    return Math.round((new Date(iso + "T00:00:00") - today) / 86400000);
  }
  function fmtDate(iso) {
    return new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  }

  // ---------- matching ----------
  function eligibility(c) {
    const age = s.age;
    const known = [c.ageMin, c.ageMax, c.gradeMin, c.gradeMax].some((v) => v != null);
    if (age == null || !known) return { ok: true, known: false, why: "" };
    if (c.ageMin != null && age < c.ageMin) return { ok: false, known: true, why: `Needs age ${c.ageMin}+` };
    if (c.ageMax != null && age > c.ageMax) return { ok: false, known: true, why: `Age ${c.ageMax} and under` };
    // Rough grade from age (India): age 14 is about Class 9. Allow one class either way.
    const grade = age - 5;
    if (c.gradeMin != null && grade < c.gradeMin - 1) return { ok: false, known: true, why: `Class ${c.gradeMin}–${c.gradeMax}` };
    if (c.gradeMax != null && grade > c.gradeMax + 1) return { ok: false, known: true, why: `Class ${c.gradeMin}–${c.gradeMax}` };
    return { ok: true, known: true, why: "" };
  }

  function describe(c) {
    const days = c.deadline ? daysUntil(c.deadline) : null;
    const opensIn = c.opens ? daysUntil(c.opens) : null;
    const closed = days !== null && days < 0;
    const elig = eligibility(c);
    const inState = !!(c.place && s.state && c.place.state === s.state);
    let score = 50;
    const lean = (s.pref - 50) * 0.8; // -40 (India) .. +40 (international)
    score += c.scope === "international" ? lean : -lean;
    if (inState) score += 8;
    if (elig.known && elig.ok) score += 10;
    if (c.status === "confirmed") score += 6;
    if (days !== null && days >= 0) score += days <= 14 ? 12 : days <= 45 ? 6 : 0;
    if (opensIn !== null && opensIn > 0) score -= 4;
    return { c, days, opensIn, closed, elig, inState, score };
  }

  // ---------- profile form (used by welcome + settings) ----------
  function prefText(v) {
    if (v <= 20) return "Mostly India";
    if (v <= 42) return "Lean India";
    if (v <= 58) return "No preference";
    if (v <= 80) return "Lean international";
    return "Mostly international";
  }

  function profileForm(submitLabel, onDone) {
    const age = el("input", { id: "f-age", type: "number", min: 8, max: 25, inputmode: "numeric", required: true, "aria-describedby": "f-age-hint" });
    age.value = s.age ?? "";

    const country = el("select", { id: "f-country" },
      el("option", { value: "India" }, "India"),
      el("option", { value: "Other" }, "Somewhere else"));
    country.value = s.country;

    const state = el("select", { id: "f-state" },
      el("option", { value: "" }, "Choose your state"),
      STATES.map((n) => el("option", { value: n }, n)));
    state.value = s.state;
    const stateField = el("div", { class: "field" },
      el("label", { for: "f-state" }, "State or UT"),
      state,
      el("span", { class: "hint" }, "Used to flag events in your own state."));
    const syncState = () => { stateField.hidden = country.value !== "India"; };
    country.addEventListener("change", syncState);
    syncState();

    const pref = el("input", { id: "f-pref", type: "range", min: 0, max: 100, step: 5, "aria-valuetext": prefText(s.pref) });
    pref.value = s.pref;
    const prefVal = el("span", { class: "range-val" }, prefText(s.pref));
    pref.addEventListener("input", () => {
      prefVal.textContent = prefText(+pref.value);
      pref.setAttribute("aria-valuetext", prefText(+pref.value));
    });

    const error = el("div", { class: "error", role: "alert" });

    const form = el("form", { novalidate: true },
      el("div", { class: "field" },
        el("label", { for: "f-age" }, "How old are you?"),
        age,
        el("span", { id: "f-age-hint", class: "hint" }, "We hide competitions with age or class limits you don't meet.")),
      el("div", { class: "field" },
        el("label", { for: "f-country" }, "Where do you live?"),
        country),
      stateField,
      el("div", { class: "field" },
        el("span", { class: "label" }, "Domestic or international? ", prefVal),
        el("div", { class: "range-row" },
          pref,
          el("div", { class: "range-ends" }, el("span", {}, "India"), el("span", {}, "International"))),
        el("span", { class: "hint" }, "This changes the order, it never hides anything.")),
      error,
      el("button", { class: "btn", type: "submit" }, submitLabel));

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const a = parseInt(age.value, 10);
      if (!Number.isInteger(a) || a < 8 || a > 25) {
        error.textContent = "Enter an age between 8 and 25.";
        age.focus();
        return;
      }
      error.textContent = "";
      s.age = a;
      s.country = country.value;
      s.state = country.value === "India" ? state.value : "";
      s.pref = +pref.value;
      save();
      onDone();
    });
    return form;
  }

  // ---------- card ----------
  function deadlineBadge(d) {
    if (d.c.opens && d.opensIn > 0) return el("span", { class: "badge amber" }, `Opens in ${d.opensIn} days`);
    if (d.days === null) return el("span", { class: "badge plain" }, "Rolling / no date");
    if (d.closed) return el("span", { class: "badge plain" }, "Closed");
    if (d.days === 0) return el("span", { class: "badge red" }, "Due today");
    const cls = d.days <= 7 ? "red" : d.days <= 21 ? "amber" : "plain";
    return el("span", { class: `badge ${cls}` }, `${d.days} day${d.days === 1 ? "" : "s"} left`);
  }

  function card(d, topIds) {
    const c = d.c;
    const isSaved = s.saved.includes(c.id);
    const link = c.link || "https://www.google.com/search?q=" + encodeURIComponent(c.name + " " + c.org + " 2027");

    const star = el("button", {
      class: "star", type: "button", "aria-pressed": String(isSaved),
      "aria-label": (isSaved ? "Remove " : "Save ") + c.name,
      title: isSaved ? "Saved" : "Save",
      onclick: () => {
        s.saved = isSaved ? s.saved.filter((x) => x !== c.id) : [...s.saved, c.id];
        save();
        render();
      },
    }, isSaved ? "★" : "☆");

    const badges = el("div", { class: "badges" },
      el("span", { class: "badge" }, c.scope === "india" ? "India" : "International"),
      c.types.map((t) => el("span", { class: "badge plain" }, TYPE_LABELS[t] || t)),
      topIds.has(c.id) && el("span", { class: "badge green" }, "Top pick"),
      d.inState && el("span", { class: "badge green" }, "In your state"),
      c.status === "confirmed"
        ? el("span", { class: "badge green" }, "Confirmed")
        : el("span", { class: "badge amber" }, "Verify first"),
      !d.elig.ok && el("span", { class: "badge red" }, d.elig.why),
      d.elig.ok && !d.elig.known && el("span", { class: "badge plain" }, "Check age rules"),
      deadlineBadge(d));

    const facts = el("dl", { class: "facts" });
    const add = (k, v) => { if (v) facts.append(el("dt", {}, k), el("dd", {}, v)); };
    add(c.deadlineLabel || "Deadline", c.deadline ? fmtDate(c.deadline) : null);
    if (c.opens && d.opensIn > 0) add("Opens", fmtDate(c.opens));
    add("Team", c.team);
    add("Where", c.where);
    add("Who can enter", c.eligibility);
    add("Cost", c.cost);
    add("Cost note", c.costNote);

    return el("article", { class: "card" + (topIds.has(c.id) ? " is-top" : "") + (d.closed ? " is-closed" : "") },
      el("div", { class: "card-head" },
        el("div", {}, el("h3", {}, c.name), el("div", { class: "org" }, c.org)),
        star),
      badges,
      el("p", { class: "blurb" }, c.blurb),
      facts,
      c.note && el("p", { class: "note" }, c.note),
      el("div", { class: "card-foot" },
        el("a", { class: "btn", href: link, target: "_blank", rel: "noopener noreferrer" },
          c.link ? "Official page ↗" : "Search for it ↗")));
  }

  // ---------- find view ----------
  const f = { scope: "all", types: new Set(), q: "", sort: "match", onlyEligible: true, onlyConfirmed: false };

  function buildTypeChips() {
    const used = [...new Set(window.COMPETITIONS.flatMap((c) => c.types))].sort();
    const box = $("types");
    box.replaceChildren(...used.map((t) => {
      const b = el("button", { class: "chip", type: "button", "aria-pressed": "false", "data-type": t }, TYPE_LABELS[t] || t);
      b.addEventListener("click", () => {
        f.types.has(t) ? f.types.delete(t) : f.types.add(t);
        b.setAttribute("aria-pressed", String(f.types.has(t)));
        renderFind();
      });
      return b;
    }));
  }

  function renderFind() {
    const parts = [];
    if (s.age != null) parts.push(`Age ${s.age}`);
    parts.push(s.country === "India" ? (s.state || "India") : "Outside India");
    parts.push(prefText(s.pref));
    const line = $("profile-line");
    line.replaceChildren(parts.join(" · ") + " · ", el("a", { href: "#settings" }, "Change"));

    const all = window.COMPETITIONS.map(describe);
    const q = f.q.trim().toLowerCase();
    const matches = all.filter((d) => {
      const c = d.c;
      if (f.scope !== "all" && c.scope !== f.scope) return false;
      if (f.types.size && !c.types.some((t) => f.types.has(t))) return false;
      if (f.onlyConfirmed && c.status !== "confirmed") return false;
      if (f.onlyEligible && !d.elig.ok) return false;
      if (q && !(c.name + " " + c.org + " " + c.blurb).toLowerCase().includes(q)) return false;
      return true;
    });

    const open = matches.filter((d) => !d.closed);
    const closed = matches.filter((d) => d.closed);
    if (f.sort === "deadline") {
      open.sort((a, b) => (a.days ?? 99999) - (b.days ?? 99999));
    } else {
      open.sort((a, b) => b.score - a.score);
    }

    const topIds = new Set(
      f.sort === "match" && f.scope === "all"
        ? open.filter((d) => d.elig.ok && d.c.status === "confirmed" && !(d.opensIn > 0)).slice(0, 3).map((d) => d.c.id)
        : []);

    const list = $("list");
    if (open.length) {
      list.replaceChildren(...open.map((d) => card(d, topIds)));
    } else {
      list.replaceChildren(el("div", { class: "empty" },
        el("b", {}, "Nothing matches these filters"),
        "Try clearing a type, or switch off “Hide ones I can't enter”."));
    }
    $("result-count").textContent = `${open.length} open${closed.length ? ` · ${closed.length} closed` : ""}`;

    $("closed-wrap").hidden = closed.length === 0;
    $("closed-count").textContent = `(${closed.length})`;
    $("closed-list").replaceChildren(...closed.map((d) => card(d, new Set())));
  }

  // ---------- saved + settings ----------
  function renderSaved() {
    const items = window.COMPETITIONS.filter((c) => s.saved.includes(c.id)).map(describe);
    items.sort((a, b) => (a.days ?? 99999) - (b.days ?? 99999));
    const list = $("saved-list");
    list.replaceChildren(...(items.length
      ? items.map((d) => card(d, new Set()))
      : [el("div", { class: "empty" }, el("b", {}, "Nothing saved yet"), "Tap the ☆ on a competition to keep it here.")]));
  }

  function renderSettings() {
    $("settings-panel").replaceChildren(profileForm("Save changes", () => { toast("Saved"); render(); }));
  }

  // ---------- chrome ----------
  let toastTimer;
  function toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 1800);
  }

  function route() {
    const r = (location.hash || "#find").slice(1);
    return ["find", "saved", "settings"].includes(r) ? r : "find";
  }

  function render() {
    const r = route();
    for (const id of ["find", "saved", "settings"]) $("view-" + id).hidden = id !== r;
    document.querySelectorAll("nav a").forEach((a) => {
      if (a.dataset.route === r) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    const sc = $("saved-count");
    sc.hidden = s.saved.length === 0;
    sc.textContent = s.saved.length;
    if (r === "find") renderFind();
    if (r === "saved") renderSaved();
    if (r === "settings") renderSettings();
  }

  function maybeWelcome() {
    if (s.age != null) return;
    const dlg = $("welcome");
    $("welcome-form").replaceChildren(profileForm("Show me competitions", () => { dlg.close(); render(); }));
    dlg.addEventListener("cancel", (e) => e.preventDefault()); // must answer once
    if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
    $("f-age").focus();
  }

  function init() {
    $("checked").textContent = window.LAST_CHECKED;
    buildTypeChips();

    $("q").addEventListener("input", (e) => { f.q = e.target.value; renderFind(); });
    $("sort").addEventListener("change", (e) => { f.sort = e.target.value; renderFind(); });
    $("only-eligible").addEventListener("change", (e) => { f.onlyEligible = e.target.checked; renderFind(); });
    $("only-confirmed").addEventListener("change", (e) => { f.onlyConfirmed = e.target.checked; renderFind(); });
    document.querySelectorAll(".seg button").forEach((b) => b.addEventListener("click", () => {
      f.scope = b.dataset.scope;
      document.querySelectorAll(".seg button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      renderFind();
    }));
    $("reset").addEventListener("click", () => {
      if (!confirm("Clear your settings and saved list from this device?")) return;
      try { localStorage.removeItem(STORE); } catch { /* ignore */ }
      s = load();
      render();
      maybeWelcome();
    });

    window.addEventListener("hashchange", render);
    render();
    maybeWelcome();
  }

  init();
})();
