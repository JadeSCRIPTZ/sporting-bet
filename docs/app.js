(() => {
  const TYPES = [["safe", "Sigur"], ["balanced", "Echilibrat"], ["ambitious", "Ambițios"]];
  const ST = { won: "Câștigat", lost: "Pierdut", void: "Anulat", pending: "În așteptare" };
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; kids.forEach((k) => k != null && k !== "" && n.append(k)); return n; };
  const fmt = (iso, o) => { const [y, m, d] = iso.split("-").map(Number); return new Intl.DateTimeFormat("ro-RO", o).format(new Date(y, m - 1, d)); };
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const today = new Date().toLocaleDateString("sv-SE");
  let days = [], idx = 0;

  const slip = (t, i) => {
    const sw = el("article", "sw"), s = el("div", "slip"); s.style.setProperty("--i", i);
    s.append(el("div", "sh", el("h3", "sn", t.name), el("span", "chip " + t.status, ST[t.status])), el("p", "sum", t.summary));
    const ul = el("ul");
    t.selections.forEach((x) => {
      const bar = el("div", "bar", el("i")); bar.firstChild.style.setProperty("--w", x.confidence + "%");
      const li = el("li", "sel", el("div", "meta", el("span", "", x.kickoff), el("span", "", x.league)), el("p", "m", x.match),
        el("div", "pick", el("span", "", (x.market ? x.market + ": " : "") + x.pick), el("span", "odds", (x.odds_estimated ? "~" : "") + x.odds.toFixed(2))), bar,
        el("details", "", el("summary", "", "De ce"), el("p", "", x.reasoning), el("p", "", "Încredere model: " + x.confidence + "%")));
      if (x.result !== "pending") li.append(el("p", "res " + x.result, ST[x.result] + (x.score ? ", scor " + x.score : "")));
      ul.append(li);
    });
    s.append(ul, el("div", "tot", el("span", "", "Cota totală", el("small", "", "Probabilitate estimată " + t.probability + "%")), el("b", "", t.total_odds.toFixed(2))));
    sw.append(s); return sw;
  };

  const render = () => {
    const d = days[idx];
    $("day-title").textContent = cap(fmt(d.date, { weekday: "long", day: "numeric", month: "long" })) + (d.date === today ? ", biletele de azi" : "");
    $("back").hidden = idx === 0;
    const b = $("banner"), msg = d.demo ? "Date demo. Biletele reale apar după prima rulare a generatorului (Actions, Sporting BET, Run workflow)."
      : idx === 0 && d.date < today ? "Biletele de azi nu au fost generate încă. Mai jos e ultima zi disponibilă." : d.tickets.length ? "" : d.note || "Azi nu sunt bilete.";
    b.hidden = !msg; b.textContent = msg;
    $("slips").replaceChildren(...d.tickets.map(slip));
    const hosts = (d.sources || []).slice(0, 6).map((s) => { const a = el("a", "", s.title || "sursă"); a.href = s.url; a.target = "_blank"; a.rel = "noopener"; return a; });
    const src = $("sources"); src.replaceChildren(); if (hosts.length) { src.append("Surse folosite de model: "); hosts.forEach((a, i) => src.append(i ? ", " : "", a)); }
  };

  const history = () => {
    const real = days.filter((d) => !d.demo), all = real.flatMap((d) => d.tickets), done = all.filter((t) => t.status === "won" || t.status === "lost");
    const card = (n, a) => { const w = a.filter((t) => t.status === "won").length; return el("div", "st", el("b", "", a.length ? Math.round((100 * w) / a.length) + "%" : "–"), el("span", "", `${n}: ${w} din ${a.length} câștigate`)); };
    $("stats").replaceChildren(card("Toate", done), ...TYPES.map(([id, n]) => card(n, done.filter((t) => t.id === id))));
    $("days").replaceChildren(...real.map((d) => {
      const r = el("button", "day", el("span", "", cap(fmt(d.date, { weekday: "short", day: "numeric", month: "short" }))),
        el("div", "", ...d.tickets.map((t) => el("span", t.status, `${t.name} ${t.total_odds.toFixed(2)}: ${ST[t.status].toLowerCase()}`))));
      r.onclick = () => { idx = days.indexOf(d); render(); scrollTo({ top: 0 }); }; return r;
    }));
  };

  $("back").onclick = () => { idx = 0; render(); };
  fetch("data/days.json?" + Date.now()).then((r) => r.json()).then((j) => {
    days = j.days || []; if (!days.length) throw 0; render(); history();
  }).catch(() => { $("day-title").textContent = "Fără date"; $("banner").hidden = false; $("banner").textContent = "Nu am putut încărca biletele. Reîncarcă pagina sau rulează generatorul din Actions."; });
})();
