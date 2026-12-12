(() => {
  "use strict";

  const TYPE_LABELS = {
    startup: "Startup", hackathon: "Hackathon", coding: "Coding", research: "Research",
    science: "Science", environment: "Environment", innovation: "Innovation",
    hardware: "Hardware", gamedev: "Game dev",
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
  const CITY_ALIASES = { bangalore: "bengaluru", madras: "chennai", calcutta: "kolkata", bombay: "mumbai", gurgaon: "gurugram" };
  const normCity = (v) => { const t = (v || "").trim().toLowerCase(); return CITY_ALIASES[t] || t; };

  const DEFAULTS = { age: null, country: "India", state: "", city: "", pref: 50, saved: [] };
  const REDUCE = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- state ----------
  // Nothing is written to the browser. Answers and saved stars live in memory
  // and are gone when the page is reloaded. To persist again, restore a
  // localStorage read in load() and a write in save().
  const load = () => ({ ...DEFAULTS, saved: [] });
  const save = () => {};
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
  const restart = (node, cls) => { node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls); };

  // ---------- dates ----------
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const daysUntil = (iso) => Math.round((new Date(iso + "T00:00:00") - today) / 86400000);
  const fmtDate = (iso) => new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

  // ---------- matching ----------
  function eligibility(c) {
    const age = s.age;
    const known = [c.ageMin, c.ageMax, c.gradeMin, c.gradeMax].some((v) => v != null);
    if (age == null || !known) return { ok: true, known: false, why: "" };
    if (c.ageMin != null && age < c.ageMin) return { ok: false, known: true, why: `Needs age ${c.ageMin}+` };
    if (c.ageMax != null && age > c.ageMax) return { ok: false, known: true, why: `Age ${c.ageMax} and under` };
    const grade = age - 5; // rough: age 14 is about Class 9. One class of slack either way.
    if (c.gradeMin != null && grade < c.gradeMin - 1) return { ok: false, known: true, why: `Class ${c.gradeMin}–${c.gradeMax}` };
    if (c.gradeMax != null && grade > c.gradeMax + 1) return { ok: false, known: true, why: `Class ${c.gradeMin}–${c.gradeMax}` };
    return { ok: true, known: true, why: "" };
  }

  function describe(c) {
    const days = c.deadline ? daysUntil(c.deadline) : null;
    const opensIn = c.opens ? daysUntil(c.opens) : null;
    const closed = days !== null && days < 0;
    const elig = eligibility(c);
    const inCity = !!(c.place && c.place.city && s.city && normCity(c.place.city) === normCity(s.city));
    const inState = !inCity && !!(c.place && s.state && c.place.state === s.state);
    let score = 50;
    const lean = (s.pref - 50) * 0.8; // -40 (India) .. +40 (international)
    score += c.scope === "international" ? lean : -lean;
    if (inCity) score += 12; else if (inState) score += 8;
    if (elig.known && elig.ok) score += 10;
    if (c.status === "confirmed") score += 6;
    if (days !== null && days >= 0) score += days <= 14 ? 12 : days <= 45 ? 6 : 0;
    if (opensIn !== null && opensIn > 0) score -= 4;
    return { c, days, opensIn, closed, elig, inCity, inState, score };
  }

  function prefText(v) {
    if (v <= 20) return "India first";
    if (v <= 42) return "Leaning India";
    if (v <= 58) return "Both";
    if (v <= 80) return "Leaning abroad";
    return "Abroad first";
  }

  // =====================================================
  //  One question at a time
  // =====================================================
  let obOpen = false;

  function onboarding({ only = null, onFinish = () => {} } = {}) {
    if (obOpen) return;
    obOpen = true;
    const root = $("onboard"), stage = $("ob-stage"), bar = $("ob-bar"), back = $("ob-back");
    const draft = { age: s.age, country: s.country, state: s.state, city: s.city, pref: s.pref };
    let idx = 0, dir = 1, busy = false;

    const order = () => only ? [only] : ["age", "country", ...(draft.country === "India" ? ["state"] : []), "city", "pref"];
    const last = () => idx >= order().length - 1;
    const later = (fn, ms) => (REDUCE ? fn() : setTimeout(fn, ms));
    const shake = (node) => { restart(node, "shake"); };
    const head = (q, sub) => [el("h1", { class: "ob-q" }, q), el("p", { class: "ob-sub" }, sub || "")];

    // --- steps ---
    const steps = {
      age(next) {
        const input = el("input", { class: "ob-big", type: "text", inputmode: "numeric", maxlength: "2", autocomplete: "off", "aria-label": "Your age", "data-focus": "", placeholder: "14" });
        input.value = draft.age ?? "";
        const hint = el("p", { class: "ob-hint", role: "alert" });
        const btn = el("button", { class: "ob-next", type: "button" }, last() ? "Save" : "Continue");
        const valid = () => { const a = +input.value; return Number.isInteger(a) && a >= 8 && a <= 25; };
        const sync = () => { input.value = input.value.replace(/\D/g, "").slice(0, 2); btn.classList.toggle("ready", valid()); hint.textContent = ""; };
        const go = () => {
          if (!valid()) { hint.textContent = "Enter an age between 8 and 25."; shake(input); return; }
          draft.age = +input.value; next();
        };
        input.addEventListener("input", sync);
        input.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
        btn.addEventListener("click", go);
        sync();
        return el("div", { class: "ob-step" }, ...head("How old are you?", "So we only show what you can enter."), input, hint, btn);
      },

      country(next) {
        return el("div", { class: "ob-step" }, ...head("Where do you live?", ""),
          choices([["India", "India", ""], ["Other", "Somewhere else", ""]], draft.country, (v) => { draft.country = v; if (v !== "India") draft.state = ""; next(); }));
      },

      state(next) {
        const input = el("input", { class: "ob-big text", type: "text", autocomplete: "off", placeholder: "Type your state", "aria-label": "Your state", "data-focus": "" });
        const list = el("div", { class: "ob-list" });
        const pick = (n) => { draft.state = n; next(); };
        const draw = () => {
          const q = input.value.trim().toLowerCase();
          const m = STATES.filter((n) => n.toLowerCase().includes(q)).slice(0, 6);
          list.replaceChildren(...m.map((n, i) => el("button", { class: "ob-pill", type: "button", style: `--p:${i}`, onclick: () => pick(n) }, n)));
          input._first = m[0];
        };
        input.addEventListener("input", draw);
        input.addEventListener("keydown", (e) => { if (e.key === "Enter" && input._first) pick(input._first); });
        draw();
        const skip = el("button", { class: "ob-skip", type: "button", onclick: () => { draft.state = ""; next(); } }, "Skip");
        return el("div", { class: "ob-step" }, ...head("Which state?", "Used to flag events near you."), input, list, skip);
      },

      city(next) {
        const input = el("input", { class: "ob-big text", type: "text", autocomplete: "off", placeholder: "Your city", "aria-label": "Your city", "data-focus": "" });
        input.value = draft.city || "";
        const btn = el("button", { class: "ob-next", type: "button" }, last() ? "Save" : "Continue");
        const sync = () => btn.classList.toggle("ready", input.value.trim().length > 0);
        const go = () => { draft.city = input.value.trim().slice(0, 40); next(); };
        input.addEventListener("input", sync);
        input.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
        btn.addEventListener("click", go);
        sync();
        const skip = el("button", { class: "ob-skip", type: "button", onclick: () => { draft.city = ""; next(); } }, "Skip");
        return el("div", { class: "ob-step" }, ...head("Which city?", "Events in your city get a badge."), input, btn, skip);
      },

      pref(next) {
        const cur = draft.pref <= 35 ? "20" : draft.pref >= 65 ? "80" : "50";
        return el("div", { class: "ob-step" }, ...head("What are you after?", "You can change this any time."),
          choices([
            ["20", "India first", "Events at home come first."],
            ["50", "Both", "No preference."],
            ["80", "Abroad first", "International and online come first."],
          ], cur, (v) => { draft.pref = +v; next(); }));
      },
    };

    function choices(items, current, onPick) {
      const wrap = el("div", { class: "ob-choices" });
      wrap.replaceChildren(...items.map(([value, title, sub]) => {
        const b = el("button", { class: "ob-choice" + (value === current ? " current" : ""), type: "button", "data-focus": value === current ? "" : null },
          el("b", {}, title), sub ? el("span", {}, sub) : null);
        b.addEventListener("click", () => {
          if (busy) return;
          wrap.querySelectorAll(".ob-choice").forEach((x) => x.classList.remove("picked"));
          b.classList.add("picked");
          later(() => onPick(value), 300);
        });
        return b;
      }));
      return wrap;
    }

    // --- flow ---
    function draw() {
      const name = order()[idx];
      const view = steps[name](next);
      view.classList.add(dir > 0 ? "in-right" : "in-left");
      stage.replaceChildren(view);
      bar.style.width = ((idx + 1) / order().length) * 100 + "%";
      back.hidden = idx === 0 && !only ? true : false;
      back.textContent = idx === 0 && only ? "Cancel" : "← Back";
      later(() => { const f = view.querySelector("[data-focus]"); if (f) f.focus({ preventScroll: true }); }, 120);
    }

    function swap(n, d) {
      if (busy) return;
      busy = true;
      const cur = stage.firstElementChild;
      const run = () => { idx = n; dir = d; draw(); busy = false; };
      if (cur && !REDUCE) { cur.classList.add(d > 0 ? "out-left" : "out-right"); setTimeout(run, 260); } else run();
    }

    function next() { last() ? finish() : swap(idx + 1, 1); }
    function prev() { if (idx > 0) swap(idx - 1, -1); else if (only) close(false); }

    function finish() {
      s.age = draft.age;
      s.country = draft.country;
      s.state = draft.country === "India" ? draft.state : "";
      s.city = draft.city;
      s.pref = draft.pref;
      save();
      close(true);
    }

    function close(saved) {
      document.removeEventListener("keydown", onKey);
      root.classList.add("leaving");
      later(() => {
        root.hidden = true;
        root.classList.remove("leaving");
        document.body.classList.remove("is-onboarding");
        obOpen = false;
        if (saved) onFinish(); else render();
      }, 450);
    }

    function onKey(e) { if (e.key === "Escape" && only) close(false); }

    document.addEventListener("keydown", onKey);
    back.onclick = prev;
    document.body.classList.add("is-onboarding");
    root.hidden = false;
    idx = 0; dir = 1;
    draw();
  }

  // =====================================================
  //  Cards and views
  // =====================================================
  let animateNext = true;

  function deadlineBadge(d) {
    if (d.c.opens && d.opensIn > 0) return el("span", { class: "badge" }, `Opens in ${d.opensIn} days`);
    if (d.days === null) return el("span", { class: "badge dash" }, "Rolling / no date");
    if (d.closed) return el("span", { class: "badge dash" }, "Closed");
    if (d.days === 0) return el("span", { class: "badge red" }, "Due today");
    return el("span", { class: "badge" + (d.days <= 7 ? " red" : "") }, `${d.days} day${d.days === 1 ? "" : "s"} left`);
  }

  function card(d, topIds, i = 0) {
    const c = d.c;
    const link = c.link || "https://www.google.com/search?q=" + encodeURIComponent(c.name + " " + c.org + " 2027");
    const saved = s.saved.includes(c.id);

    const star = el("button", {
      class: "star", type: "button", "aria-pressed": String(saved),
      "aria-label": (saved ? "Remove " : "Save ") + c.name, title: saved ? "Saved" : "Save",
      onclick: (e) => {
        const btn = e.currentTarget;
        const now = !s.saved.includes(c.id);
        s.saved = now ? [...s.saved, c.id] : s.saved.filter((x) => x !== c.id);
        save();
        btn.setAttribute("aria-pressed", String(now));
        btn.setAttribute("aria-label", (now ? "Remove " : "Save ") + c.name);
        btn.title = now ? "Saved" : "Save";
        btn.textContent = now ? "★" : "☆";
        restart(btn, "pop");
        updateSavedCount();
        if (route() === "saved") renderSaved();
      },
    }, saved ? "★" : "☆");

    const primary = TYPE_LABELS[c.types[0]] || c.types[0];
    const badges = el("div", { class: "badges" },
      topIds.has(c.id) && el("span", { class: "badge solid" }, "Top pick"),
      d.inCity && el("span", { class: "badge solid" }, "In your city"),
      d.inState && el("span", { class: "badge solid" }, "In your state"),
      el("span", { class: "badge" }, c.scope === "india" ? "India" : "Abroad"),
      el("span", { class: "badge" }, primary),
      deadlineBadge(d),
      !d.elig.ok && el("span", { class: "badge red" }, d.elig.why),
      c.status !== "confirmed" && el("span", { class: "badge dash" }, "Verify first"));

    const facts = (rows) => {
      const dl = el("dl", { class: "facts" });
      for (const [k, v] of rows) if (v) dl.append(el("dt", {}, k), el("dd", {}, v));
      return dl;
    };
    const main = facts([
      [c.deadline ? (c.deadlineLabel || "Deadline") : "When", c.deadline ? fmtDate(c.deadline) : c.deadlineLabel],
      ["Team", c.team],
    ]);

    const panel = el("div", { class: "details", hidden: true },
      el("p", { class: "blurb" }, c.blurb),
      facts([
        ["Where", c.where],
        ["Who can enter", c.eligibility],
        ["Opens", c.opens && d.opensIn > 0 ? fmtDate(c.opens) : null],
        ["Cost", c.cost],
        ["Type", c.types.map((t) => TYPE_LABELS[t] || t).join(", ")],
      ]),
      c.note && el("p", { class: "note" }, c.note));

    const toggle = el("button", {
      class: "link-btn", type: "button", "aria-expanded": "false",
      onclick: (e) => {
        const open = panel.hidden;
        panel.hidden = !open;
        e.currentTarget.setAttribute("aria-expanded", String(open));
        e.currentTarget.textContent = open ? "Less" : "Details";
        if (open) restart(panel, "reveal");
      },
    }, "Details");

    return el("article", {
      class: "card" + (animateNext ? " enter" : "") + (topIds.has(c.id) ? " is-top" : "") + (d.closed ? " is-closed" : ""),
      style: animateNext ? `--i:${Math.min(i, 8)}` : null,
    },
      el("div", { class: "card-head" }, el("div", {}, el("h3", {}, c.name), el("div", { class: "org" }, c.org)), star),
      badges,
      el("p", { class: "blurb" }, c.short),
      main,
      panel,
      el("div", { class: "card-foot" },
        el("a", { class: "btn", href: link, target: "_blank", rel: "noopener noreferrer" }, c.link ? "Official page ↗" : "Search for it ↗"),
        toggle));
  }

  // ---------- find ----------
  const f = { scope: "all", types: new Set(), q: "", sort: "match", onlyEligible: true, onlyConfirmed: false };

  function buildTypeChips() {
    const used = [...new Set(window.COMPETITIONS.flatMap((c) => c.types))].sort();
    $("types").replaceChildren(...used.map((t) => {
      const b = el("button", { class: "chip", type: "button", "aria-pressed": "false" }, TYPE_LABELS[t] || t);
      b.addEventListener("click", () => {
        f.types.has(t) ? f.types.delete(t) : f.types.add(t);
        b.setAttribute("aria-pressed", String(f.types.has(t)));
        renderFind(true);
      });
      return b;
    }));
  }

  function renderFind(swap = false) {
    const bits = [];
    if (s.age != null) bits.push(`Age ${s.age}`);
    bits.push(s.city || (s.country === "India" ? s.state || "India" : "Outside India"));
    bits.push(prefText(s.pref));
    $("profile-line").replaceChildren(bits.join(" · ") + " · ", el("a", { href: "#settings" }, "Change"));

    const filters = f.types.size + (f.onlyEligible ? 0 : 1) + (f.onlyConfirmed ? 1 : 0);
    $("more-btn").textContent = filters ? `Filters · ${filters}` : "Filters";

    const q = f.q.trim().toLowerCase();
    const matches = window.COMPETITIONS.map(describe).filter((d) => {
      const c = d.c;
      if (f.scope !== "all" && c.scope !== f.scope) return false;
      if (f.types.size && !c.types.some((t) => f.types.has(t))) return false;
      if (f.onlyConfirmed && c.status !== "confirmed") return false;
      if (f.onlyEligible && !d.elig.ok) return false;
      if (q && !(c.name + " " + c.org + " " + c.short + " " + c.blurb).toLowerCase().includes(q)) return false;
      return true;
    });
    const open = matches.filter((d) => !d.closed);
    const closed = matches.filter((d) => d.closed);
    if (f.sort === "deadline") open.sort((a, b) => (a.days ?? 99999) - (b.days ?? 99999));
    else open.sort((a, b) => b.score - a.score);

    const topIds = new Set(f.sort === "match" && f.scope === "all"
      ? open.filter((d) => d.elig.ok && d.c.status === "confirmed" && !(d.opensIn > 0)).slice(0, 3).map((d) => d.c.id) : []);

    const list = $("list");
    list.replaceChildren(...(open.length
      ? open.map((d, i) => card(d, topIds, i))
      : [el("div", { class: "empty" }, el("b", {}, "Nothing matches"), "Clear a filter, or turn off “Hide ones I can't enter”.")]));
    if (swap) restart(list, "swap");

    $("result-count").textContent = `${open.length} open${closed.length ? ` · ${closed.length} closed` : ""}`;
    $("closed-wrap").hidden = closed.length === 0;
    $("closed-count").textContent = `(${closed.length})`;
    $("closed-list").replaceChildren(...closed.map((d, i) => card(d, new Set(), i)));
  }

  // ---------- saved + settings ----------
  function renderSaved() {
    const items = window.COMPETITIONS.filter((c) => s.saved.includes(c.id)).map(describe);
    items.sort((a, b) => (a.days ?? 99999) - (b.days ?? 99999));
    $("saved-list").replaceChildren(...(items.length
      ? items.map((d, i) => card(d, new Set(), i))
      : [el("div", { class: "empty" }, el("b", {}, "Nothing saved yet"), "Tap the ☆ on a competition to keep it here.")]));
  }

  function renderSettings() {
    const rows = [
      ["age", "Age", s.age ?? "Not set"],
      ["country", "Country", s.country === "India" ? "India" : "Somewhere else"],
      ...(s.country === "India" ? [["state", "State", s.state || "Not set"]] : []),
      ["city", "City", s.city || "Not set"],
      ["pref", "Domestic or international", prefText(s.pref)],
    ];
    $("settings-panel").replaceChildren(el("ul", { class: "rows" }, rows.map(([key, label, val], i) =>
      el("li", { style: animateNext ? `--i:${i}` : "animation:none" },
        el("div", {}, el("span", { class: "row-label" }, label), el("span", { class: "row-val" }, String(val))),
        el("button", { class: "btn ghost sm", type: "button", onclick: () => onboarding({ only: key, onFinish: () => { toast("Saved"); render(); } }) }, "Change")))));
  }

  // ---------- chrome ----------
  let toastTimer;
  function toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.hidden = false;
    restart(t, "toast");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 1800);
  }

  function updateSavedCount() {
    const sc = $("saved-count");
    sc.hidden = s.saved.length === 0;
    sc.textContent = s.saved.length;
  }

  function route() {
    const r = (location.hash || "#find").slice(1);
    return ["find", "saved", "settings"].includes(r) ? r : "find";
  }

  function render(animate = false) {
    animateNext = animate;
    const r = route();
    for (const id of ["find", "saved", "settings"]) {
      const sec = $("view-" + id);
      sec.hidden = id !== r;
      if (id === r && animate) restart(sec, "in");
    }
    document.querySelectorAll("nav a").forEach((a) => {
      if (a.dataset.route === r) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    updateSavedCount();
    if (r === "find") renderFind();
    if (r === "saved") renderSaved();
    if (r === "settings") renderSettings();
    animateNext = false;
  }

  function init() {
    $("checked").textContent = window.LAST_CHECKED;
    buildTypeChips();

    $("q").addEventListener("input", (e) => { f.q = e.target.value; renderFind(); });
    $("sort").addEventListener("change", (e) => { f.sort = e.target.value; renderFind(true); });
    $("only-eligible").addEventListener("change", (e) => { f.onlyEligible = e.target.checked; renderFind(true); });
    $("only-confirmed").addEventListener("change", (e) => { f.onlyConfirmed = e.target.checked; renderFind(true); });
    document.querySelectorAll(".seg button").forEach((b) => b.addEventListener("click", () => {
      f.scope = b.dataset.scope;
      document.querySelectorAll(".seg button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      renderFind(true);
    }));
    $("more-btn").addEventListener("click", () => {
      const more = $("more");
      const open = more.hidden;
      more.hidden = !open;
      $("more-btn").setAttribute("aria-expanded", String(open));
      if (open) restart(more, "more");
    });
    $("reset").addEventListener("click", () => {
      if (!confirm("Clear your answers and saved list?")) return;
      s = load();
      start();
    });
    window.addEventListener("hashchange", () => render(true));
    start();
  }

  function start() {
    if (s.age == null) onboarding({ onFinish: () => { location.hash = "#find"; render(true); } });
    else render(true);
  }

  init();
})();
