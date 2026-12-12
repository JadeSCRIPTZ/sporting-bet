#!/usr/bin/env python3
"""Sporting BET: generează biletele zilei cu Gemini (Google Search grounding)."""
import json, os, sys, time, urllib.request, urllib.error
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

DATA = Path(__file__).resolve().parent.parent / "docs" / "data" / "days.json"
TZ = ZoneInfo("Europe/Bucharest")
MODEL = os.environ.get("GEMINI_MODEL") or "gemini-2.5-flash"
NAMES = {"safe": "Sigur", "balanced": "Echilibrat", "ambitious": "Ambițios"}
SYSTEM = ("Ești analist de fotbal. Răspunzi DOAR cu JSON valid, în română. "
          "Ești sincer despre incertitudine și nu promiți câștiguri.")


class ApiError(RuntimeError):
    pass


def call(url, body=None, headers=None):
    data = json.dumps(body).encode() if body else None
    hdr = {"Content-Type": "application/json", **(headers or {})}
    for attempt in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, data, hdr), timeout=180) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            msg = e.read().decode("utf-8", "replace")[:400]
            if e.code in (429, 500, 503) and attempt < 2:
                time.sleep(30 * (attempt + 1))
                continue
            raise ApiError(f"HTTP {e.code}: {msg}")
        except urllib.error.URLError as e:
            if attempt < 2:
                time.sleep(10)
                continue
            raise ApiError(str(e))


def ask(prompt):
    key = os.environ.get("GEMINI_API_KEY")
    if not key:
        raise ApiError("Lipsește secretul GEMINI_API_KEY (vezi README).")
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent"
    body = {"systemInstruction": {"parts": [{"text": SYSTEM}]},
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "tools": [{"google_search": {}}], "generationConfig": {"temperature": 0.3}}
    for _ in range(2):
        res = call(url, body, {"x-goog-api-key": key})
        cand = (res.get("candidates") or [{}])[0]
        text = "".join(p.get("text", "") for p in cand.get("content", {}).get("parts", []))
        src = [{"title": c["web"].get("title", ""), "url": c["web"]["uri"]}
               for c in cand.get("groundingMetadata", {}).get("groundingChunks", []) if c.get("web", {}).get("uri")]
        try:
            return json.loads(text[text.find("{"):text.rfind("}") + 1]), src
        except ValueError:
            pass
    raise ApiError("Modelul nu a întors JSON valid.")


LEAGUES = {"eng.1": "Premier League", "esp.1": "La Liga", "ita.1": "Serie A", "ger.1": "Bundesliga", "fra.1": "Ligue 1",
           "ned.1": "Eredivisie", "por.1": "Liga Portugal", "rou.1": "SuperLiga", "tur.1": "Süper Lig",
           "uefa.champions": "Champions League", "uefa.europa": "Europa League", "uefa.europa.conf": "Conference League",
           "eng.2": "Championship"}


TOP = ("Premier League", "La Liga", "Serie A", "Bundesliga", "Ligue 1", "Champions", "Europa", "Conference",
       "Eredivisie", "Primeira", "Romanian", "Super Lig", "Championship")


def sportsdb(now):
    """Sursă de rezervă: TheSportsDB (gratuit, cheia publică 3)."""
    try:
        res = call(f"https://www.thesportsdb.com/api/v1/json/3/eventsday.php?d={now:%Y-%m-%d}&s=Soccer")
    except ApiError:
        return []
    rows = []
    for e in res.get("events") or []:
        try:
            t = datetime.fromisoformat(f'{e["dateEvent"]}T{e["strTime"][:8]}+00:00').astimezone(TZ)
            r = (t, dict(match=f'{e["strHomeTeam"]} - {e["strAwayTeam"]}', league=e["strLeague"], kickoff=f"{t:%H:%M}"))
        except (KeyError, TypeError, ValueError):
            continue
        if t.date() == now.date() and t > now:
            rows.append(r)
    top = [r for r in rows if any(k in r[1]["league"] for k in TOP)]
    return (top if len(top) >= 5 else rows)[:60]


def apifootball(now):
    """Opțional: API-Football (secret API_FOOTBALL_KEY). Planul gratuit pare să nu acopere sezonul curent."""
    key = os.environ.get("API_FOOTBALL_KEY")
    if not key:
        return []
    try:
        res = call(f"https://v3.football.api-sports.io/fixtures?date={now:%Y-%m-%d}&timezone=Europe/Bucharest",
                   headers={"x-apisports-key": key})
    except ApiError as e:
        print("API-Football indisponibil:", e, file=sys.stderr)
        return []
    if res.get("errors"):
        print("API-Football:", res["errors"], file=sys.stderr)
        return []
    rows = []
    for e in res.get("response", []):
        try:
            t = datetime.fromisoformat(e["fixture"]["date"]).astimezone(TZ)
            r = (t, dict(match=f'{e["teams"]["home"]["name"]} - {e["teams"]["away"]["name"]}',
                         league=e["league"]["name"], kickoff=f"{t:%H:%M}"))
            ok = e["fixture"]["status"]["short"] == "NS" and t > now and any(k in r[1]["league"] for k in TOP + ("Liga I",))
        except (KeyError, ValueError):
            continue
        if ok:
            rows.append(r)
    return rows


def fixtures(now):
    """Meciuri reale rămase azi, de la ESPN (API public, fără cheie)."""
    rows = apifootball(now)
    for code, name in ({} if rows else LEAGUES).items():
        try:
            res = call(f"https://site.api.espn.com/apis/site/v2/sports/soccer/{code}/scoreboard?dates={now:%Y%m%d}")
        except ApiError:
            continue
        for e in res.get("events", []):
            try:
                c = e["competitions"][0]["competitors"]
                h = next(x for x in c if x["homeAway"] == "home")["team"]["displayName"]
                a = next(x for x in c if x["homeAway"] == "away")["team"]["displayName"]
                t = datetime.fromisoformat(e["date"].replace("Z", "+00:00")).astimezone(TZ)
            except (KeyError, StopIteration, ValueError):
                continue
            if e.get("status", {}).get("type", {}).get("state") == "pre" and t.date() == now.date() and t > now:
                rows.append((t, dict(match=f"{h} - {a}", league=name, kickoff=f"{t:%H:%M}")))
    rows = rows or sportsdb(now)
    return {f"f{i}": r for i, (_, r) in enumerate(sorted(rows, key=lambda x: x[0]), 1)}


def generate(now):
    fx = fixtures(now)
    print(f"Meciuri reale găsite: {len(fx)}")
    day = {"date": f"{now:%Y-%m-%d}", "generated_at": now.isoformat(timespec="seconds"), "model": MODEL,
           "note": "", "tickets": [], "sources": []}
    if not fx:
        day["note"] = "Azi nu mai sunt meciuri în ligile urmărite."
        return day
    lst = "\n".join(f'{k} | {v["kickoff"]} | {v["league"]} | {v["match"]}' for k, v in fx.items())
    prompt = f"""Azi este {now:%Y-%m-%d}, ora {now:%H:%M} (România). Alege DOAR din aceste meciuri reale, citând id-ul în "fixture":
{lst}
Cercetează pe web pentru fiecare meci ales: forma recentă, absențe, istoric direct, clasament, motivație și cote orientative.
Creează 3 bilete: "safe" (2-3 selecții, cota totală ~2), "balanced" (3-4 selecții, ~5), "ambitious" (4-6 selecții, ~12).
Reguli: un singur pariu per meci într-un bilet; piețe: 1X2, dublă șansă, goluri peste/sub, ambele marchează; "confidence" = probabilitatea ta REALĂ (1-95), fără optimism; "odds_estimated" true dacă nu ai găsit cota pe o pagină; "reasoning" = 1-2 propoziții cu fapte concrete. Dacă nu sunt meciuri bune, întoarce mai puține bilete și explică în "note".
Format: {{"note":"","tickets":[{{"id":"safe","summary":"...","selections":[{{"fixture":"f1","market":"Dublă șansă","pick":"1X","odds":1.3,"odds_estimated":true,"confidence":80,"reasoning":"..."}}]}}]}}"""
    data, srcs = ask(prompt)
    tickets = {}
    for t in data.get("tickets", []):
        tid, sels = t.get("id"), []
        for s in t.get("selections", []):
            try:
                f = fx[s["fixture"]]  # meciul vine din date reale, nu din model
                o = dict(id=f"{tid}-{len(sels) + 1}", **f, market=str(s.get("market", ""))[:40],
                         pick=str(s["pick"]).strip()[:60], odds=round(float(s["odds"]), 2),
                         odds_estimated=bool(s.get("odds_estimated", True)),
                         confidence=max(1, min(95, int(float(s["confidence"])))),
                         reasoning=str(s.get("reasoning", ""))[:400], result="pending", score="")
            except (KeyError, TypeError, ValueError):
                continue
            if o["odds"] >= 1.01 and o["pick"] and all(o["match"] != x["match"] for x in sels):
                sels.append(o)
        if tid in NAMES and sels and tid not in tickets:
            odds = prob = 1.0
            for s in sels:
                odds *= s["odds"]
                prob *= s["confidence"] / 100
            tickets[tid] = dict(id=tid, name=NAMES[tid], summary=str(t.get("summary", ""))[:240], selections=sels,
                                total_odds=round(odds, 2), probability=round(prob * 100, 1), status="pending")
    seen = {}
    for s in srcs:
        seen.setdefault(s["url"], s)
    day.update(note=str(data.get("note", ""))[:400], tickets=[tickets[k] for k in NAMES if k in tickets],
               sources=list(seen.values())[:8])
    return day


def status(t):
    r = [s["result"] for s in t["selections"]]
    return "lost" if "lost" in r else "pending" if "pending" in r else "void" if set(r) == {"void"} else "won"


def grade(days, today):
    """Verifică rezultatele zilelor trecute, ca site-ul să arate rata reală de câștig."""
    todo = {f'{d["date"]}/{s["id"]}': s for d in days if not d.get("demo") and d["date"] < today
            for t in d["tickets"] for s in t["selections"] if s["result"] == "pending"}
    if todo:
        lines = "\n".join(f"{k} | {s['match']} | {s['market']}: {s['pick']}" for k, s in todo.items())
        data, _ = ask('Caută pe web scorul final al fiecărui meci și spune dacă pariul s-a îndeplinit (timp regulamentar). '
                      'Nu ghici: dacă nu găsești rezultatul sigur, "pending"; meci amânat/anulat = "void".\n' + lines +
                      '\nRăspunde doar JSON: {"results":[{"id":"...","score":"2-1","outcome":"won|lost|void|pending"}]}')
        for r in data.get("results", []):
            if r.get("id") in todo and r.get("outcome") in ("won", "lost", "void"):
                todo[r["id"]].update(result=r["outcome"], score=str(r.get("score", ""))[:10])
    cutoff = f"{datetime.fromisoformat(today) - timedelta(days=7):%Y-%m-%d}"
    for d in days:
        for t in d["tickets"]:
            for s in t["selections"]:
                if s["result"] == "pending" and d["date"] < cutoff and not d.get("demo"):
                    s["result"] = "void"
            t["status"] = status(t)


def main():
    now = datetime.now(TZ)
    today = f"{now:%Y-%m-%d}"
    store = json.loads(DATA.read_text("utf-8")) if DATA.exists() else {"days": []}
    days, err = store["days"], None
    try:
        grade(days, today)
    except ApiError as e:
        print("Notarea rezultatelor a eșuat:", e, file=sys.stderr)
    try:
        if os.environ.get("FORCE") == "1" or not any(d["date"] == today and not d.get("demo") for d in days):
            days = [generate(now)] + [d for d in days if d["date"] != today and not d.get("demo")]
    except ApiError as e:
        err = e
    store.update(days=sorted(days, key=lambda d: d["date"], reverse=True)[:60], updated=now.isoformat(timespec="seconds"))
    DATA.parent.mkdir(parents=True, exist_ok=True)
    DATA.write_text(json.dumps(store, ensure_ascii=False, indent=1), "utf-8")
    if err:
        sys.exit(f"Eroare: {err}")


if __name__ == "__main__":
    main()
