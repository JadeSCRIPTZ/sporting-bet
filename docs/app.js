(() => {
  const TYPES = [["safe", "Sigur"], ["balanced", "Echilibrat"], ["ambitious", "Ambițios"]];
  const ST = { won: "Câștigat", lost: "Pierdut", void: "Anulat", pending: "În așteptare" };
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; kids.forEach((k) => k != null && k !== "" && n.append(k)); return n; };
  const fmt = (iso, o) => { const [y, m, d] = iso.split("-").map(Number); return new Intl.DateTimeFormat("ro-RO", o).format(new Date(y, m - 1, d)); };
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const RO = { timeZone: "Europe/Bucharest" }, ro = (d) => d.toLocaleDateString("sv-SE", RO), hm = (d) => d.toLocaleTimeString("sv-SE", { ...RO, hour: "2-digit", minute: "2-digit" });
  const today = ro(new Date());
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
    const b = $("banner"), msg = d.local ? "Generat în browserul tău, nu e salvat în repo." : d.demo ? "Date demo. Biletele reale apar după prima rulare a generatorului (Actions, Sporting BET, Run workflow)."
      : idx === 0 && d.date < today ? "Biletele de azi nu au fost generate încă. Mai jos e ultima zi disponibilă." : d.tickets.length ? "" : d.note || "Azi nu sunt bilete.";
    b.hidden = !msg; b.textContent = msg;
    $("slips").replaceChildren(...d.tickets.map(slip));
    const hosts = (d.sources || []).slice(0, 6).map((s) => { const a = el("a", "", s.title || "sursă"); a.href = s.url; a.target = "_blank"; a.rel = "noopener"; return a; });
    const src = $("sources"); src.replaceChildren(); if (hosts.length) { src.append("Surse folosite de model: "); hosts.forEach((a, i) => src.append(i ? ", " : "", a)); }
  };

  const history = () => {
    const real = days.filter((d) => !d.demo && !d.local), all = real.flatMap((d) => d.tickets), done = all.filter((t) => t.status === "won" || t.status === "lost");
    const card = (n, a) => { const w = a.filter((t) => t.status === "won").length; return el("div", "st", el("b", "", a.length ? Math.round((100 * w) / a.length) + "%" : "–"), el("span", "", `${n}: ${w} din ${a.length} câștigate`)); };
    $("stats").replaceChildren(card("Toate", done), ...TYPES.map(([id, n]) => card(n, done.filter((t) => t.id === id))));
    $("days").replaceChildren(...real.map((d) => {
      const r = el("button", "day", el("span", "", cap(fmt(d.date, { weekday: "short", day: "numeric", month: "short" }))),
        el("div", "", ...d.tickets.map((t) => el("span", t.status, `${t.name} ${t.total_odds.toFixed(2)}: ${ST[t.status].toLowerCase()}`))));
      r.onclick = () => { idx = days.indexOf(d); render(); scrollTo({ top: 0 }); }; return r;
    }));
  };


  const LG = { "eng.1": "Premier League", "esp.1": "La Liga", "ita.1": "Serie A", "ger.1": "Bundesliga", "fra.1": "Ligue 1", "ned.1": "Eredivisie", "por.1": "Liga Portugal", "rou.1": "SuperLiga", "tur.1": "Süper Lig", "uefa.champions": "Champions League", "uefa.europa": "Europa League", "uefa.europa.conf": "Conference League", "eng.2": "Championship" };
  const NM = { safe: "Sigur", balanced: "Echilibrat", ambitious: "Ambițios" };
  const generate = async (key) => {
    const now = new Date(), day = ro(now); let fails = 0;
    let rows = (await Promise.all(Object.entries(LG).map(async ([c, n]) => {
      try {
        const r = await (await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${c}/scoreboard?dates=${day.replaceAll("-", "")}`)).json();
        return (r.events || []).flatMap((e) => { try {
          const cp = e.competitions[0].competitors, d = new Date(e.date);
          return e.status.type.state === "pre" && d > now && ro(d) === day ? [{ match: `${cp.find((x) => x.homeAway === "home").team.displayName} - ${cp.find((x) => x.homeAway === "away").team.displayName}`, league: n, kickoff: hm(d) }] : [];
        } catch { return []; } });
      } catch { fails++; return []; }
    }))).flat().sort((x, y) => x.kickoff.localeCompare(y.kickoff));
    if (!rows.length) { try { // sursă de rezervă: TheSportsDB (gratuit)
      const r = await (await fetch(`https://www.thesportsdb.com/api/v1/json/3/eventsday.php?d=${day}&s=Soccer`)).json(), all = (r.events || []).flatMap((e) => { const d = new Date(`${e.dateEvent}T${(e.strTime || "").slice(0, 8)}Z`); return d > now && ro(d) === day ? [{ match: `${e.strHomeTeam} - ${e.strAwayTeam}`, league: e.strLeague, kickoff: hm(d) }] : []; }), top = all.filter((x) => /Premier League|La Liga|Serie A|Bundesliga|Ligue 1|Champions|Europa|Conference|Eredivisie|Primeira|Romanian|Super Lig|Championship/.test(x.league));
      rows = (top.length >= 5 ? top : all).sort((x, y) => x.kickoff.localeCompare(y.kickoff)).slice(0, 60); fails = 0;
    } catch {} }
    if (fails === Object.keys(LG).length) throw new Error("Nu pot citi meciurile din browser (ESPN și TheSportsDB).");
    const out = { date: day, generated_at: now.toISOString(), model: "gemini-2.5-flash", note: "", tickets: [], sources: [], local: true };
    if (!rows.length) { out.note = "Azi nu mai sunt meciuri în ligile urmărite."; return out; }
    const fx = Object.fromEntries(rows.map((r, i) => ["f" + (i + 1), r]));
    const prompt = `Azi este ${day}, ora ${hm(now)} (România). Alege DOAR din aceste meciuri reale, citând id-ul în "fixture":
${Object.entries(fx).map(([k, v]) => `${k} | ${v.kickoff} | ${v.league} | ${v.match}`).join("\n")}
Cercetează pe web pentru fiecare meci ales: forma recentă, absențe, istoric direct, clasament, motivație și cote orientative.
Creează 3 bilete: "safe" (2-3 selecții, cota totală ~2), "balanced" (3-4 selecții, ~5), "ambitious" (4-6 selecții, ~12).
Reguli: un singur pariu per meci într-un bilet; piețe: 1X2, dublă șansă, goluri peste/sub, ambele marchează; "confidence" = probabilitatea ta REALĂ (1-95), fără optimism; "odds_estimated" true dacă nu ai găsit cota pe o pagină; "reasoning" = 1-2 propoziții cu fapte concrete. Dacă nu sunt meciuri bune, întoarce mai puține bilete și explică în "note".
Format: {"note":"","tickets":[{"id":"safe","summary":"...","selections":[{"fixture":"f1","market":"Dublă șansă","pick":"1X","odds":1.3,"odds_estimated":true,"confidence":80,"reasoning":"..."}]}]}`;
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent", { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: "Ești analist de fotbal. Răspunzi DOAR cu JSON valid, în română. Ești sincer despre incertitudine și nu promiți câștiguri." }] }, contents: [{ role: "user", parts: [{ text: prompt }] }], tools: [{ google_search: {} }], generationConfig: { temperature: 0.3 } }) });
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}: ${(await res.text()).slice(0, 160)}`);
    const cand = ((await res.json()).candidates || [{}])[0], text = (cand.content?.parts || []).map((p) => p.text || "").join("");
    let data; try { data = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)); } catch { throw new Error("Modelul nu a întors JSON valid. Încearcă din nou."); }
    const seen = {}; (cand.groundingMetadata?.groundingChunks || []).forEach((c) => c.web?.uri && (seen[c.web.uri] = { title: c.web.title || "", url: c.web.uri }));
    const done = {};
    (data.tickets || []).forEach((t) => {
      const sels = [];
      (t.selections || []).forEach((s) => {
        const f = fx[s.fixture], odds = Math.round(parseFloat(s.odds) * 100) / 100, conf = Math.max(1, Math.min(95, Math.round(parseFloat(s.confidence))));
        if (f && s.pick && odds >= 1.01 && conf && !sels.some((x) => x.match === f.match)) sels.push({ id: `${t.id}-${sels.length + 1}`, ...f, market: String(s.market || "").slice(0, 40), pick: String(s.pick).slice(0, 60), odds, odds_estimated: s.odds_estimated !== false, confidence: conf, reasoning: String(s.reasoning || "").slice(0, 400), result: "pending", score: "" });
      });
      if (NM[t.id] && sels.length && !done[t.id]) done[t.id] = { id: t.id, name: NM[t.id], summary: String(t.summary || "").slice(0, 240), selections: sels, total_odds: Math.round(sels.reduce((a, x) => a * x.odds, 1) * 100) / 100, probability: Math.round(sels.reduce((a, x) => a * x.confidence / 100, 1) * 1000) / 10, status: "pending" };
    });
    return { ...out, note: String(data.note || "").slice(0, 400), tickets: Object.keys(NM).filter((k) => done[k]).map((k) => done[k]), sources: Object.values(seen).slice(0, 8) };
  };
  $("go").onclick = async () => {
    const key = $("key").value.trim(), st = $("gstat"); if (!key) { st.textContent = "Introdu cheia Gemini."; return; }
    $("go").disabled = true; st.textContent = "Caut meciurile și cercetez, durează ~1 minut.";
    try {
      const d = await generate(key);
      try { localStorage.setItem("sb_key", key); localStorage.setItem("sb_day", JSON.stringify(d)); } catch {}
      days = [d, ...days.filter((x) => x.date !== d.date)]; idx = 0; render(); history(); st.textContent = "Gata.";
    } catch (e) { st.textContent = "Eroare: " + e.message; }
    $("go").disabled = false;
  };

  $("back").onclick = () => { idx = 0; render(); };
  fetch("data/days.json?" + Date.now()).then((r) => r.json()).then((j) => {
    days = j.days || [];
    try { const l = JSON.parse(localStorage.getItem("sb_day") || "null"); if (l && l.date === today) days = [l, ...days.filter((d) => !d.demo && d.date !== l.date)]; $("key").value = localStorage.getItem("sb_key") || ""; } catch {} if (!days.length) throw 0; render(); history();
  }).catch(() => { $("day-title").textContent = "Fără date"; $("banner").hidden = false; $("banner").textContent = "Nu am putut încărca biletele. Reîncarcă pagina sau rulează generatorul din Actions."; });
})();
