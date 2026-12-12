# Sporting BET

Site de fotbal cu bilete generate zilnic de un AI (Gemini + Google Search). **Proiect demonstrativ**, nu sfat de pariat.

Fiecare zi are 3 bilete (Sigur, Echilibrat, Ambițios). Cota totală și probabilitatea estimată se calculează în cod, iar în ziua următoare AI-ul verifică rezultatele, deci site-ul arată rata reală de câștig, nu una promisă.

## Pornire (o singură dată)
1. Cheie gratuită Gemini: https://aistudio.google.com/apikey
2. Repo, Settings, Secrets and variables, Actions, secret nou `GEMINI_API_KEY`.
3. (Opțional) `FOOTBALL_DATA_KEY` de la football-data.org: meciurile reale ale zilei, ca AI-ul să nu inventeze.
4. (Opțional) variabilă `GEMINI_MODEL` dacă vrei alt model (implicit `gemini-2.5-flash`).
5. Actions, Sporting BET, Run workflow.

Rulează singur în fiecare zi la 06:30 UTC. Site-ul se publică pe GitHub Pages din folderul `docs/`.

Dacă primești eroarea 429, quota gratuită pentru Google Search grounding e epuizată sau indisponibilă pe contul tău. Schimbă `GEMINI_MODEL` sau activează facturarea în AI Studio.

18+. Pariurile pot crea dependență.
