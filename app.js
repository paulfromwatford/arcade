(() => {
  "use strict";

  const PAGE = 60;
  const FAV_KEY = "arcade-favourites-v1";
  const NAME_KEY = "arcade-name-v1";
  const SEND_TO = "arcade@paulwatkins.co.uk";
  const LIKELY = [
    { cls: "ok", label: "Likely to work" },
    { cls: "maybe", label: "Might work" },
    { cls: "no", label: "Won't start" },
  ];

  // Friendlier names for some HyperSpin menus.
  const WHEEL_LABELS = { "MAME": "Arcade (MAME)", "MAME 4 Players": "Arcade 4P (MAME)" };
  const wheelLabel = (i) => WHEEL_LABELS[db.wheels[i]] || db.wheels[i];

  const $ = (id) => document.getElementById(id);
  const els = {
    q: $("q"), list: $("list"), more: $("more"), count: $("count"), sort: $("sort"),
    filters: $("filters"), scrim: $("scrim"), toggle: $("toggleFilters"),
    activeCount: $("activeCount"), systems: $("systems"), favOnly: $("favOnly"),
    favCount: $("favCount"), clones: $("clones"), yearFrom: $("yearFrom"), yearTo: $("yearTo"),
    built: $("built"),
  };

  let db = null;          // raw data
  let games = [];         // decoded games
  let filtered = [];
  let shown = 0;
  let yearMin = 0, yearMax = 0;
  let favs = loadFavs();

  function loadFavs() {
    try { return new Set(JSON.parse(localStorage.getItem(FAV_KEY) || "[]")); }
    catch { return new Set(); }
  }
  function saveFavs() {
    try { localStorage.setItem(FAV_KEY, JSON.stringify([...favs])); } catch { /* private mode */ }
  }

  const norm = (s) => s.toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ").trim();

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[c]);

  function decode(data) {
    return data.games.map((g, i) => {
      const [name, version, clone, wheel, system, emulator, gun, players, playersGuessed,
        rating, ratingSource, year, yearApprox, manufacturer, genre, likely, why, id,
        special, multitap] = g;
      const wheelName = data.wheels[wheel];
      return {
        i, name, version, clone: !!clone, wheel, system: data.systems[system] || "",
        emulator: data.emulators[emulator] || "", gun, players, playersGuessed: !!playersGuessed,
        rating, ratingSource, year, yearApprox: !!yearApprox, manufacturer,
        genre: data.genres[genre] || "", likely, why, special, multitap,
        key: [wheelName, id, name, version].join("|"),
        search: " " + norm(name + " " + version) + " ",
      };
    });
  }

  // ---------- Filters ----------
  function readFilters() {
    const val = (name) => document.querySelector(`input[name="${name}"]:checked`).value;
    const likely = new Set([...document.querySelectorAll("#likely input:checked")].map((x) => +x.value));
    const wheels = new Set([...els.systems.querySelectorAll("input:checked")].map((x) => +x.value));
    let from = parseInt(els.yearFrom.value, 10);
    let to = parseInt(els.yearTo.value, 10);
    if (isNaN(from)) from = yearMin;
    if (isNaN(to)) to = yearMax;
    if (from > to) [from, to] = [to, from];
    return {
      words: norm(els.q.value).split(" ").filter(Boolean),
      favOnly: els.favOnly.checked,
      likely,
      players: +val("players"),
      gun: val("gun"),
      rating: +val("rating"),
      from, to,
      fullYears: from <= yearMin && to >= yearMax,
      clones: els.clones.checked,
      wheels,
    };
  }

  function matches(g, f) {
    if (!f.wheels.has(g.wheel)) return false;
    if (!f.likely.has(g.likely)) return false;
    if (f.favOnly && !favs.has(g.key)) return false;
    if (!f.clones && g.clone) return false;
    if (f.players > 1 && !(g.players >= f.players)) return false;
    if (f.gun === "yes" && !g.gun) return false;
    if (f.gun === "no" && g.gun) return false;
    if (f.rating && !(g.rating >= f.rating)) return false;
    if (!f.fullYears && (g.year == null || g.year < f.from || g.year > f.to)) return false;
    for (const w of f.words) if (!g.search.includes(" " + w)) return false;
    return true;
  }

  const sorters = {
    name: (a, b) => a.rank - b.rank,
    rating: (a, b) => (b.rating ?? -1) - (a.rating ?? -1) || a.rank - b.rank,
    yearNew: (a, b) => (b.year ?? -1) - (a.year ?? -1) || a.rank - b.rank,
    yearOld: (a, b) => (a.year ?? 9999) - (b.year ?? 9999) || a.rank - b.rank,
  };

  function countActive(f) {
    let n = 0;
    if (f.favOnly) n++;
    if (!(f.likely.size === 2 && f.likely.has(0) && f.likely.has(1))) n++;
    if (f.players > 1) n++;
    if (f.gun !== "any") n++;
    if (f.rating) n++;
    if (!f.fullYears) n++;
    if (f.clones) n++;
    if (f.wheels.size !== db.wheels.length) n++;
    return n;
  }

  function apply() {
    const f = readFilters();
    filtered = games.filter((g) => matches(g, f));
    filtered.sort(sorters[els.sort.value] || sorters.name);
    shown = 0;
    els.list.innerHTML = "";
    const n = countActive(f);
    els.activeCount.hidden = n === 0;
    els.activeCount.textContent = n;
    els.count.textContent = `${filtered.length.toLocaleString("en-GB")} game${filtered.length === 1 ? "" : "s"}`;
    if (!filtered.length) {
      els.list.innerHTML = `<li class="empty">No games match. Try clearing the search or <button class="btn link" id="emptyReset">resetting the filters</button>.</li>`;
      $("emptyReset").onclick = reset;
    }
    renderMore();
  }

  // ---------- Rendering ----------
  function playersText(g) {
    if (g.players == null) return "";
    const p = g.players === 1 ? "1 player" : `1–${g.players} players`;
    return g.playersGuessed ? p + " (probably)" : p;
  }

  function card(g) {
    const li = document.createElement("li");
    li.className = "game";
    li.dataset.i = g.i;
    const fav = favs.has(g.key);
    const L = LIKELY[g.likely];
    const year = g.year ? (g.yearApprox ? `${g.year}s` : g.year) : "";
    const meta = [
      `<span class="wheel">${esc(wheelLabel(g.wheel))}</span>`,
      year && `<span>${year}</span>`,
      playersText(g) && `<span>${playersText(g)}</span>`,
      g.gun ? `<span>🔫 Light gun${g.gun === 2 ? " (probably)" : ""}</span>` : "",
      g.rating != null ? `<span>★ <span class="rate">${g.rating}</span></span>` : "",
      `<span class="tag ${L.cls}">${L.label}</span>`,
    ].filter(Boolean).join("");
    const rows = [
      ["Find it in", `the "${db.wheels[g.wheel]}" menu on the cabinet`],
      g.system && g.system !== db.wheels[g.wheel] && g.system !== wheelLabel(g.wheel) && ["System", g.system],
      g.manufacturer && ["Made by", g.manufacturer],
      g.genre && ["Genre", g.genre],
      g.emulator && ["Emulator", g.emulator],
      g.special && ["Special controls", g.special],
      g.multitap && ["Note", "Supports multitap (more players)"],
      g.ratingSource && ["Rating from", g.ratingSource],
      g.why && ["Why " + L.label.toLowerCase(), g.why],
    ].filter(Boolean).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("");
    li.innerHTML = `
      <button class="main" aria-expanded="false">
        <div class="name">${esc(g.name)}${g.version && !g.name.includes(`(${g.version})`) ? ` <span class="ver">(${esc(g.version)})</span>` : ""}</div>
        <div class="meta">${meta}</div>
      </button>
      <button class="star" aria-pressed="${fav}" aria-label="${fav ? "Remove from" : "Add to"} favourites" title="Favourite">${fav ? "★" : "☆"}</button>
      <div class="details"><dl>${rows}</dl></div>`;
    return li;
  }

  function renderMore() {
    const frag = document.createDocumentFragment();
    const end = Math.min(shown + PAGE, filtered.length);
    for (let k = shown; k < end; k++) frag.appendChild(card(filtered[k]));
    els.list.appendChild(frag);
    shown = end;
    els.more.textContent = shown < filtered.length ? `Showing ${shown.toLocaleString("en-GB")} of ${filtered.length.toLocaleString("en-GB")}. Scroll for more…` : "";
  }

  new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting) && shown < filtered.length) renderMore();
  }, { rootMargin: "800px" }).observe(els.more);

  els.list.addEventListener("click", (e) => {
    const li = e.target.closest(".game");
    if (!li) return;
    const g = games[+li.dataset.i];
    if (e.target.closest(".star")) {
      const btn = e.target.closest(".star");
      if (favs.has(g.key)) favs.delete(g.key); else favs.add(g.key);
      saveFavs();
      const on = favs.has(g.key);
      btn.setAttribute("aria-pressed", on);
      btn.setAttribute("aria-label", `${on ? "Remove from" : "Add to"} favourites`);
      btn.textContent = on ? "★" : "☆";
      updateFavCount();
      return;
    }
    if (e.target.closest(".main")) {
      const open = li.classList.toggle("open");
      li.querySelector(".main").setAttribute("aria-expanded", open);
    }
  });

  function updateFavCount() {
    els.favCount.textContent = favs.size ? `(${favs.size})` : "";
  }

  // ---------- Sending favourites ----------
  function favList() {
    return games.filter((g) => favs.has(g.key)).sort((a, b) => a.rank - b.rank).map((g) => {
      const rom = g.key.split("|")[1];
      return `${g.name}${g.version ? ` (${g.version})` : ""} - ${db.wheels[g.wheel]} menu${rom ? ` [${rom}]` : ""}`;
    });
  }

  function note(text) { $("sendNote").textContent = text; }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(() => true, () => false);
    }
    return Promise.resolve(false);
  }

  function favText(lines) {
    const who = $("myName").value.trim();
    return `${who ? who + "'s" : "My"} arcade favourites (${lines.length}):\n\n${lines.join("\n")}\n`;
  }

  $("myName").value = (() => { try { return localStorage.getItem(NAME_KEY) || ""; } catch { return ""; } })();
  $("myName").addEventListener("input", (e) => {
    e.stopPropagation();
    try { localStorage.setItem(NAME_KEY, e.target.value.trim()); } catch { /* private mode */ }
  });
  $("myName").addEventListener("change", (e) => e.stopPropagation());

  $("emailFavs").addEventListener("click", () => {
    const lines = favList();
    if (!lines.length) { note("You haven't starred any games yet. Tap ☆ next to a game first."); return; }
    const who = $("myName").value.trim();
    const subject = `Arcade favourites${who ? " from " + who : ""}`;
    let body = favText(lines);
    // Some email apps cut off very long links, so long lists are also copied to paste in.
    const long = body.length > 1500;
    if (long) {
      copyText(body);
      body = `${who ? who + "'s" : "My"} arcade favourites (${lines.length}). The list was too long to fill in, so it's been copied: paste it here.\n\n`;
    }
    location.href = `mailto:${SEND_TO}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    note(long
      ? `Your list is long, so it's been copied too. Paste it into the email before sending. If no email app opened, send it to ${SEND_TO}.`
      : `If no email app opened, tap "Copy list" and send it to ${SEND_TO}.`);
  });

  const dlg = $("sendDialog");
  function openSend() {
    const n = favs.size;
    $("sendSummary").textContent = n
      ? `You've starred ${n} game${n === 1 ? "" : "s"}. Send the list to Paul so he can have them ready.`
      : "You haven't starred any games yet. Tap ☆ next to a game, then come back here.";
    note("Opens your email app with your list filled in, ready to send.");
    openFilters(false);
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
  }
  $("openSend").addEventListener("click", openSend);
  $("openSend2").addEventListener("click", openSend);

  $("copyFavs").addEventListener("click", () => {
    const lines = favList();
    if (!lines.length) { note("You haven't starred any games yet. Tap ☆ next to a game first."); return; }
    copyText(favText(lines)).then((ok) => note(ok
      ? `Copied ${lines.length} game${lines.length === 1 ? "" : "s"}. Paste it into an email or message to Paul (${SEND_TO}).`
      : "Your browser wouldn't let the page copy. Please try the email button instead."));
  });

  // ---------- Systems ----------
  function buildSystems() {
    const counts = new Array(db.wheels.length).fill(0);
    for (const g of games) if (!g.clone) counts[g.wheel]++;
    els.systems.innerHTML = db.wheels.map((w, i) =>
      `<label><input type="checkbox" value="${i}" checked> ${esc(wheelLabel(i))} <span class="n">${counts[i].toLocaleString("en-GB")}</span></label>`
    ).join("");
  }

  // ---------- Panel ----------
  function openFilters(open) {
    els.filters.classList.toggle("show", open);
    els.scrim.hidden = !open;
    els.toggle.setAttribute("aria-expanded", open);
  }

  function reset() {
    els.q.value = "";
    els.favOnly.checked = false;
    document.querySelectorAll("#likely input").forEach((x) => { x.checked = x.value !== "2"; });
    for (const name of ["players", "gun", "rating"]) document.querySelector(`input[name="${name}"]`).checked = true;
    els.yearFrom.value = yearMin;
    els.yearTo.value = yearMax;
    els.clones.checked = false;
    els.systems.querySelectorAll("input").forEach((x) => { x.checked = true; });
    apply();
  }

  let timer = 0;
  const debounced = () => { clearTimeout(timer); timer = setTimeout(apply, 120); };

  els.q.addEventListener("input", debounced);
  els.filters.addEventListener("change", apply);
  els.yearFrom.addEventListener("input", debounced);
  els.yearTo.addEventListener("input", debounced);
  els.sort.addEventListener("change", apply);
  els.toggle.addEventListener("click", () => openFilters(true));
  $("closeFilters").addEventListener("click", () => openFilters(false));
  $("done").addEventListener("click", () => { openFilters(false); window.scrollTo({ top: 0 }); });
  els.scrim.addEventListener("click", () => openFilters(false));
  $("reset").addEventListener("click", reset);
  $("sysAll").addEventListener("click", () => { els.systems.querySelectorAll("input").forEach((x) => { x.checked = true; }); apply(); });
  $("sysNone").addEventListener("click", () => { els.systems.querySelectorAll("input").forEach((x) => { x.checked = false; }); apply(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") openFilters(false); });

  // ---------- Start ----------
  fetch("data/games.json")
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then((data) => {
      db = data;
      games = decode(data);
      const collator = new Intl.Collator("en-GB", { numeric: true, sensitivity: "base" });
      const byName = [...games].sort((a, b) =>
        collator.compare(a.name.replace(/^[^a-z0-9]+/i, ""), b.name.replace(/^[^a-z0-9]+/i, ""))
        || collator.compare(db.wheels[a.wheel], db.wheels[b.wheel])
        || (a.clone - b.clone) || collator.compare(a.version, b.version));
      byName.forEach((g, r) => { g.rank = r; });
      const years = games.map((g) => g.year).filter((y) => y != null);
      yearMin = Math.min(...years);
      yearMax = Math.max(...years);
      for (const el of [els.yearFrom, els.yearTo]) { el.min = yearMin; el.max = yearMax; }
      els.yearFrom.value = yearMin;
      els.yearTo.value = yearMax;
      els.built.textContent = `List built ${new Date(data.built).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })} from the cabinet's HyperSpin menus (${games.length.toLocaleString("en-GB")} entries).`;
      buildSystems();
      updateFavCount();
      apply();
    })
    .catch((err) => {
      els.count.textContent = "Sorry, the games list didn't load. Please refresh the page.";
      console.error(err);
    });
})();
