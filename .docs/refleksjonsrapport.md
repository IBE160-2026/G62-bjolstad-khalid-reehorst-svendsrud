# Refleksjonsrapport - Programmering med KI

*Utkast skrevet med KI (Claude Code) på grunnlag av prosjektets egne filer (README, `.docs/rapport-metodevalg.md`, `.docs/ki-logg.md`, `.docs/implementation-artifacts/`, `.logs/`, git-historikken). Faktaseksjonene (1-3 og deler av 4) er fylt ut fra disse kildene. De personlige/vurderende seksjonene (markert med `[GRUPPA/NAVN SKRIVER]`) er med vilje latt stå åpne — det er gruppas egne refleksjoner, ikke noe KI skal gjette på. Tall om commits/PR-er er hentet 2026-12-10 og bør oppdateres nærmere innlevering.*

---

## 1. Gruppeinformasjon

**Gruppenavn:** Prompt Force (G62)

**Gruppemedlemmer:**
- Karianne A. Bjolstad - karianne.a.bjolstad@himolde.no
- Muhammad O. Khalid (Osman Khalid) - Muhammad.o.khalid@himolde.no
- Gustav Åbyholm Reehorst - [student-e-post/ID, fylles inn]
- Fernando A. Svendsrud - fernando.a.svendsrud@himolde.no

**Dato:** [DD.MM.ÅÅÅÅ - fylles inn ved innlevering]

---

## 2. Utviklingsprosessen

### 2.1 Oversikt over prosjektet

Prompt Force er en treningsapp bygget i IBE160 Programmering med KI ved Høgskolen i Molde (gruppeprosjekt, 15 studiepoeng, høst 2026). Appen lar en bruker logge mat og kalorier, følge et daglig kalorimål beregnet fra profilen (Mifflin-St Jeor), søke og logge trening fra et øvelsesbibliotek med video og utstyrsfiltre, og se dagen sin oppsummert i en "I dag"-oversikt. Appen kjører lokalt med ett Docker Compose-kommando, uten krav til betalte tjenester eller API-nøkler — dette var et bevisst arkitekturvalg for at sensor skal kunne kjøre appen uten oppsett.

Alle Must-krav i PRD-en er levert, i tillegg til fem Should-stories (ukestripe, filtre på muskelgruppe/nivå, muskelfigur, deaktiver konto, glemt passord). To ting ble bevisst ikke bygget: strekkodeskanning med kamera (kamera i nettleseren krever HTTPS når appen åpnes fra en mobil på nettverket, og appen kjører kun lokalt — "skriv strekkode" dekker behovet) og Epic 7 "kalorier fra bilde" (planlagt som fase 2, krever en betalt KI-tjeneste med API-nøkkel, i strid med kravet om at appen skal virke uten nøkler). Se [README.md](../README.md#endret-fra-planen) for full begrunnelse.

### 2.2 Arbeidsmetodikk

Gruppa brukte BMAD-metodikken (Breakthrough Method for Agile AI-Driven Development) gjennom hele prosjektet, og bygget **én story om gangen med menneskelig kontroll i hvert steg**, i stedet for å la en agent kjøre hele epicer autonomt. Hvorfor dette valget ble gjort — og hva det kostet og ga — er dokumentert i detalj i [`.docs/rapport-metodevalg.md`](rapport-metodevalg.md); kortversjonen:

1. **Spec.** KI skrev en kort spec med frosset intensjon, regler og en tabell med kanttilfeller for hver story (`.docs/implementation-artifacts/spec-*.md`).
2. **Godkjenning.** Et gruppemedlem leste og godkjente spec-en før koding startet.
3. **Bygging.** En subagent med eget kontekstvindu implementerte spec-en og skrev tester.
4. **Review.** Uavhengige KI-kontrollører (1-3, avhengig av brukstilgjengelighet) gjennomgikk endringene; hvert funn ble vurdert som «rett», «utsett» eller «avvist» med begrunnelse i spec-ens Review Triage Log.
5. **Verifisering.** Backend- og frontend-tester, lint og build ble kjørt; mot slutten også Playwright-tester i ekte nettleser.
6. **Logg, commit og pull request.** Hver story ble en egen PR som et annet gruppemedlem godkjente/flettet.

**Fordeling av oppgaver (roller):**
- **Osman Khalid:** styrte byggingen med KI, godkjente spec-ene, laget pull requestene.
- **Karianne Bjolstad:** UX-design (runde 3 og felles-designet), review og testing av PR-er i nettleseren.
- **Fernando Svendsrud:** øvelseslisten og treningsvideoene (byttet alle 34 til YouTube Shorts), og idéen til muskelfiguren (4.6).
- **Gustav Reehorst:** strekkodetesting med ekte varer (issue #14), justering av PRD for nettleserbruk, review og godkjenning av pull requests.

**Verktøy for samarbeid:** Git/GitHub med én branch og pull request per story (hver PR testet av en annen enn den som bygde, fra PR #42 til #55 — automatiske tester, manuell testing i nettleseren, API-sjekker og fra #51 Playwright mot en fersk database). `.logs/<bruker>/` brukes som sesjonslogg per gruppemedlem, og `.docs/ki-logg.md` som fortløpende KI-bruksmarksjon over hele prosjektet.

*(Forslag fra Osman)* Vi brukte Discord til å snakke sammen. Det fungerte greit, men noen ganger tok det tid før folk svarte.

### 2.3 Teknologi og verktøy

- **Frontend:** Next.js 16 (React 19, TypeScript), Tailwind CSS 4, TanStack Query, `openapi-fetch` (typegenerert API-klient fra backendens OpenAPI-spec), Vitest + Testing Library (enhetstester), Playwright (ende-til-ende-tester i Chromium)
- **Backend:** FastAPI (Python 3.14), SQLAlchemy 2 + Alembic (migrasjoner), Pydantic 2, Argon2 (passordhashing), pytest
- **Database:** PostgreSQL 18 (via Docker)
- **Eksterne datakilder:** Open Food Facts (matvaredatabase og norske merkevarer), YouTube (øvelsesvideoer, Shorts-spiller)
- **KI-verktøy:** Claude Code (hoveddrivverk for BMAD-byggingen — spec, build, review, retro), Claude.ai (tidlig research, PRD-arbeid, UX-mockuper via Impeccable-skillen), ChatGPT (brukt i én test til å lese strekkodebilder — se 3.3)
- **Andre verktøy:** Docker / Docker Compose (kjøremiljø, ingen nøkler kreves), BMAD-metodikken (spec → build → review-flyten), Mailpit (lokal e-postfanger for glemt-passord-flyten), GitHub (PR-basert flyt), VS Code

### 2.4 Utviklingsfaser

Hele KI-bruksloggen med alle prompter og vurderinger finnes i [`.docs/ki-logg.md`](ki-logg.md) (1500+ linjer, oppdatert fortløpende gjennom prosjektet). Under følger et sammendrag av de viktigste stegene i hver fase.

**Fase 1: Planlegging**

- **13.10.2026** (Osman, Claude.ai) — Ba KI tolke faglærers tilbakemelding på product brief v1, finne alle `[ASSUMPTION]`-merkene og foreslå avklaring for hver, lage regneeksempler med fasit for kaloriberegningen (Mifflin-St Jeor) for 4 testprofiler, lage en øvelsesliste med 30 øvelser (utstyr/muskelgruppe/nivå) og finne én instruksjonsvideo per øvelse. **Oppdaget 28.10:** øvelseslisten (`ovelsesliste.xlsx`) ble aldri faktisk committet til repoet — måtte bygges på nytt fra grunnen.
- **27.10.2026** (Osman, Claude Code) — Ba KI bygge et forskningsdokument fra brief + addendum + tilbakemelding. KI fant via websøk at Open Food Facts har et tak på 15 oppslag/minutt og krever egen User-Agent + ODbL-attribusjon (uskikket for søk-mens-du-skriver), og at nettleserens `BarcodeDetector`-API er upålitelig på iOS Safari — anbefalte et zxing-basert bibliotek i stedet.
- **28.10.2026** (Karianne, Claude Code) — Ba KI verifisere de 4 Mifflin-St Jeor-regneeksemplene uavhengig (Python, for hånd) — alle fire stemte eksakt. Bygget en ny 30-øvelses liste fra grunnen (etter tapet fra 13.10), denne gangen med hver video individuelt verifisert mot YouTubes oEmbed-API (bekrefter at videoen finnes og at titelen matcher øvelsen), ikke bare funnet via søk.
- **28.10.2026** (Osman) — Ba KI gjennomgå den nye øvelseslisten for dekningshull. Fant at brukere med bare manualer eller kroppsvekt hadde **null ryggøvelser**, og at setemuskler/hamstrings manglet helt. KI la til 4 øvelser og byttet video på 3 som passet nybegynnere dårlig.
- **02.11.2026** (Osman, `bmad-prd`) — Full PRD-utkast fra brief + tilbakemelding + all research: 30 FR, 10 NFR, 5 brukerreiser, ordliste, åpne spørsmål/antagelser. Osman overstyrte KI på: målbasert kaloriejustering (−500/0/+300 kcal), måltid+gram-matlogg, lagrede utstyrsprofiler, norsk språk i appen, og aldersgrense 16 år (KI hadde foreslått 18).
- **03.11.2026** (Gustav, Claude Code) — Nedgraderte FR-8 (kamera-strekkodeskanning) fra Must til **Should** etter at Gustav påpekte at eksamen krever nettleserbasert testing på PC; KI bekreftet at liten-skjerm-responsivitet fortsatt var nødvendig, men at mobil ikke var hovedmålet.
- **10.11.2026** (Osman, Impeccable-skillen + Claude i Chrome) — Leste en forelesningstranskripsjon (Panopto), genererte 3 UI-konsepter (A/B/C) for "I dag"-skjermen, deretter 3 varianter (A1/A2/A3) av det valgte konseptet. Osman valgte A1 over KIs egen anbefaling (A3).
- **10.11.2026** (Osman, `bmad-ux`) — `DESIGN.md`/`EXPERIENCE.md`. KI målte kontrastforhold og fant at oransje `#D9542B` bare nådde 4.0:1 på hvitt (under 4.5:1-kravet for tekst) → la til en mørkere `#B9471F` (5.3:1). KI fanget også at sin egen første versjon av Saras eksempelprofil regnet ut 1491 kcal i stedet for riktige 1640 kcal, og rettet det.
- **10.11.2026** (Osman) — Testet Open Food Facts-dekning mot 15 vanlige norske produkter: 9/15 funnet med norsk visning og kcal, 4 delvis, 2 ikke funnet.
- **13.11.2026** (Osman, `bmad-architecture`) — 17 arkitekturbeslutninger (AD-1–17). Avhengighetsversjoner ble verifisert direkte mot npm/PyPI/Docker Hub 13.11 (ikke hentet fra KI-modellens hukommelse), fordi websøk ga motstridende svar.
- **13.11.2026** (Osman, `bmad-create-epics-and-stories`) — 30 FR + 11 NFR + 18 UX-krav → 7 epics, 32 stories med Gitt/Når/Så og sporbarhet ("Covers:").
- **13.11.2026** (Gustav, Claude Code) — Ekte-produkt strekkodetest: fant 10 norske produktstrekkoder via OFF og slo dem opp via API-et. **Fant en reell OFF-datafeil:** Akasiehonning hadde kcal=95 i stedet for ca. 329 (feil som matcher en kJ/kcal-forveksling). Del 2: fotograferte 10 tilfeldige produkter og ga bildene til **ChatGPT** for å lese strekkoder; Claude Code kryss-sjekket med sjekksiffer-matematikk, nettleser-strekkodeleser og manuell avlesning. **ChatGPT leste 2 av 10 strekkoder feil** og gjettet 3 produktnavn feil. Fant også en ny OFF-datafeil: Carlsberg oppgitt som 0,146 kJ i stedet for ca. 146.

**Fase 2: Utvikling**

Byggingen fulgte løpet i 2.2 (spec → godkjenning → bygging → review → verifisering → PR) for hver av de 32 planlagte storiene. Noen representative eksempler på KI-bidrag og menneskelig rettelse:

- **1.3 (opprett konto):** 3 kontrollører fant 24 funn; 4 rettet — bl.a. at en tom `APP_URL` kunne stille CSRF/Origin-sjekken.
- **1.4 (logg inn/ut):** 3 kontrollører, 18 funn, 3 rettet — bl.a. feil omdirigering etter en utløpt innlogging.
- **2.3 (intro-dialog):** Esc i Chrome kunne lukke dialogen uten å lagre at den var sett.
- **3.1 (søk og logg mat):** 30 funn, 8 grupper rettet — bl.a. at sletting av en matvare kunne kaskade-slette loggen, og at "dagen" ikke rullet over ved midnatt korrekt.
- **3.2 (egen mat):** KI tolket "2.000" som 2 g i stedet for 2000 g — fanget og rettet.
- **3.4 (nylig brukt):** KI flagget selv en motsigelse mellom spec 3.1 (søk-først-fane) og 3.4 (≤3 trykk) — Osman løste det ved å vise "nylig brukt"-fanen som standard når historikk finnes.
- **3.5 (porsjoner):** avrundingsfeil funnet av tester: 1,5 × 33,3 g ble 49,9 i stedet for 50,0 — rettet ved å gå over til tidels-basert aritmetikk.
- **3.7 (norske merkevarer):** Open Food Facts svarte 503 for det meste av en dag; KI la til retries og en gjenopptakbar sidecache.
- **4.3 (utstyrsforslag):** KI fanget at PRD-addendumets dekningstabell (14 øvelser for manualer+bench) var utdatert mot faktisk data (16) — rettet.
- **4.4 (øvelsessøk):** KI fanget at egen spec hadde feil fakta — sa at matsøk-debounce var 300 ms, faktisk 200 ms — logget som en Spec Change Log-oppføring i stedet for å bare rette stille.
- **5.1-5.4 (treningsøkter):** brukstak tvang en reduksjon fra 3 til 1 kontrollør; PR **#44 ble ved et uhell flettet inn i feil branch** (5.2 sin branch i stedet for main) fordi den var stablet — krevde en oppfølgings-PR (#45). Byggingen av 5.4 ble **stoppet midtveis ved 87 % av brukstaket** og fortsatt senere.
- **6.1+6.2 (I dag):** slått sammen til én story for å spare brukstak; kontrollør fant en UTC-mot-norsk-dato-feil og feil tekst for tidligere dager.
- **1.7 (glemt passord, 23.11):** Mailpit (lokal SMTP-fanger) ble brukt i stedet for å skrive reset-lenken til backend-loggen som først planlagt. Kontrollør fant: reset-lenken forsvant for nettlesere som blokkerer cookies, TLS-sertifikatsjekk var deaktivert, og uhåndterte sendefeil — alle tre rettet.
- **4.6 (muskelfigur, prøvestory):** kontrollør fant en mørk-modus-feil der hjelpemuskler lyste sterkere enn hovedmuskelen — farger byttet og kontrollert mot et skjermbilde.

---

## 3. Utfordringer og løsninger

### 3.1 Tekniske utfordringer

**Utfordring 1: Stablet pull request flettet i feil branch**
- Problem: PR #44 (story 5.3) var bygget på toppen av #43 og ble ved en feil flettet inn i feature-branchen for 5.2 i stedet for `main`.
- Løsning: En ny PR (#45) la endringene på nytt oppå `main`. Gruppa gikk deretter over til å rebase stablede PR-er mot `main` før fletting (brukt igjen for #47 og #49).
- KI sin rolle: KI bygget de stablede PR-ene, men fanget ikke selv branch-forvekslingen — det var et menneske (Karianne) som rettet det ved fletting.

**Utfordring 2: Ekstern avhengighet (Open Food Facts) var ustabil og delvis feil**
- Problem: OFF-API-et svarte 503 for det meste av 16.11 under importen av norske merkevarer (story 3.7), og hadde i tillegg to bekreftede datafeil (Akasiehonning ca. 3,5× feil kcal, Carlsberg 1000× feil kJ).
- Løsning: KI la til retry-logikk og en gjenopptakbar sidecache slik at importen kunne fortsette der den stoppet; datafeilene ble dokumentert som kjente begrensninger i stedet for å bli stolt på blindt.
- KI sin rolle: foreslo og implementerte robusthetsfiksen; et menneske (Gustav) oppdaget datafeilene ved manuell kryssjekk mot kJ-verdier og ekte produkter.

**Utfordring 3: Tilbakevendende flettekonflikter i logg-filene**
- Problem: `issues.md`, `ki-logg.md` og `sprint-status.yaml` fikk konflikt på nesten hver fletting, fordi hver story oppdaterte de samme filene.
- Løsning: løst manuelt for hånd hver gang — ingen prosessendring ble innført før levering (notert som en lærdom til neste prosjekt).
- KI sin rolle: KI skrev oppdateringene som forårsaket konfliktene, men konfliktløsningen selv ble gjort av mennesker.

### 3.2 Samarbeidsutfordringer

- Arbeidet var konsentrert: Osman kjørte nesten alle `bmad-build`-sesjoner og laget PR-ene, mens Karianne, Gustav og Fernandos hovedbidrag var review/testing av PR-er og beslutninger om omfang.
- Review- og fletterutinen fungerte som et sikkerhetsnett: hver PR fra **#42 til #55** ble testet av en annen enn bygger — automatiske tester, manuell testing i nettleseren, API-sjekker (isolasjon, grenser, låsing), og fra #51 Playwright mot en fersk database.
- Tilbakevendende feil som bare dukket opp i et ekte miljø: en strekkodetest antok et produktnavn som bare fantes i en gammel database (funnet av Karianne i #53); en "sist"-demotest var avhengig av datoen demodataen ble generert på (funnet ved testing av #57). Begge ble bare fanget fordi en *annen* enn byggeren testet.
- Brukstak endret reviewprosessen midt i prosjektet: antall uavhengige KI-kontrollører gikk fra 3 til 1 fra rundt story 5.1, og 6.4 del 2 (Playwright) ble kontrollert av orkestratoren alene.
- Designiterasjon ga friksjon: Kariannes "endelige" design (runde 3) og Osmans valgte konsept (A1) ble bygget uavhengig av hverandre og måtte forenes ved gruppeavstemning (12.11) etter synlig uenighet om fargebalanse og skrifttype (runde-3-skissen ble ved en feil rendret i reserveskriften Georgia fordi den tiltenkte skriften, Fraunces, aldri lastet — så forventningen og det flettede resultatet var synlig forskjellige til det ble fanget opp).

*(Forslag fra Osman og Karianne)* At Osman gjorde mesteparten av byggingen, var ikke et bevisst valg, det ble bare sånn. Likevel fungerte det godt at én person hadde styringen på akkurat det. Osman bygget etter design og UX, Karianne testet de fleste PR-ene rett etterpå, og vi ble veiledet underveis av Claude. Det var mest effektivt og ga mindre rot. De andre i gruppa kom også med forslag underveis. Samtidig fikk ikke alle bygge med KI selv, og arbeidet kunne vært fordelt jevnere.

### 3.3 KI-spesifikke utfordringer

- **Et fil KI sa den hadde produsert, ble aldri faktisk lagret/committet** (`ovelsesliste.xlsx`, sesjonen 13.10) — oppdaget 15 dager senere under en egen verifiseringsrunde, og måtte bygges helt på nytt.
- **KI lot et nytt krav glippe inn uflagget:** det første PRD-utkastet antok en aldersgrense på 18 år; gruppa måtte overstyre til 16. KI flagget andre antagelser korrekt og eksplisitt som `[ASSUMPTION]` (bl.a. en ny grense på maks 5000 g per matloggoppføring) — men aldersgrensen gled inn som om den var avgjort.
- **Et tredjeparts KI-verktøy (ChatGPT) leste data direkte feil:** av 10 strekkodebilder ble 2 lest feil og 3 produktnavn gjettet feil, mot Claude Codes sjekksiffer- og nettleserverifisering som fanget 10/10 korrekt.
- **KI regnet feil på sin egen kaloriemål-matematikk én gang:** det første EXPERIENCE.md-utkastet regnet Saras eksempel til 1491 kcal i stedet for riktige 1640 kcal (samme Mifflin-St Jeor-formel som allerede var verifisert andre steder) — fanget av en kontrast-/konsistenssjekk i samme sesjon.
- **KI flagget motsigelser mellom dokumenter i stedet for å løse dem stille** — gjentatte ganger: UX "skjul raden" mot PRD "vis Første gang" (story 5.3, PRD-en vant); dekningstabell som sa 14 mot faktiske data som viste 16 (story 4.3); 300 ms mot 200 ms debounce i sin egen spec (story 4.4). Dette er trukket fram i retroen som noe KI gjorde *riktig* — flagge, ikke avgjøre stille.

*(Forslag fra Osman)* Vi ble mer tillitsfulle til KI underveis, selv om vi fant feil. Grunnen er at KI selv sa fra når noe var uklart eller dokumentene var uenige, i stedet for å bestemme selv.

---

## 4. Kritisk vurdering av KI sin påvirkning

### 4.1 Fordeler med KI-assistanse

**Effektivitet og produktivitet:**
- Hele planleggingsfasen (brief → research → PRD → UX → arkitektur → 32 stories) og byggingen av 6 fulle epics med alle Must-krav ble gjort av en gruppe på fire i løpet av prosjektperioden, med spec → build → review → PR per story som fast rytme (se 2.2 og `rapport-metodevalg.md` for tall: 31 spec-er, 578 backend-tester, 477 frontend-tester, 10 Playwright-tester ved midtveismåling 18.11).

**Læring og forståelse:**
- Den obligatoriske spec-godkjenningen før hver story tvang gruppa til å forstå hver endring før den ble bygget, i stedet for å bare akseptere KI-generert kode.

**Kvalitet på koden:**
- Uavhengig numerisk verifisering bygget tillit uten å finne feil: Claude Code regnet selvstendig gjennom alle 4 Mifflin-St Jeor-profilene i Python, og alle stemte eksakt med briefens tall (28.10).
- Maskinverifiserbare påstander i stedet for antatt-riktige lenker: hver av de 30 (senere 34) øvelsesvideolenkene ble kontrollert mot YouTubes oEmbed-API for eksistens og titelmatch — ikke bare "funnet via søk".
- Reelle funksjonelle feil ble fanget før fletting, trukket fram spesifikt i retroen: en avsluttet treningsøkt kunne komme tilbake som aktiv (5.4), en deaktivert konto kunne i sjeldne tilfeller beholde en innlogging (1.8), en "prøv igjen"-knapp virket aldri etter en slettet profil (4.3).
- Avhengighetsversjoner ble slått opp mot npm/PyPI/Docker Hub direkte (13.11) i stedet for å stole på modellens treningshukommelse, etter at websøk ga motstridende svar.
- Tilgjengelighetsfeil ble fanget systematisk: kontrastforhold ble målt tallmessig for hvert fargepar gjennom 3 designrevisjoner, og fokus-etter-lukk/Esc-håndtering ble en gjenbrukt testhjelper etter gjentatt funn i flere stories.

*(Forslag fra Osman)* KI gjorde oss faktisk raskere. Vi brukte noe tid på å dobbeltsjekke, men vi sparte mye mer enn vi brukte.

### 4.2 Begrensninger og ulemper

**Kvalitet og pålitelighet:**
- Et helt leveranseresultat (øvelseslisten fra 13.10) ble aldri faktisk levert til repoet, og dette ble bare oppdaget 15 dager senere.
- Flere "selvsikre" førstesvar var feil: Saras kaloriemål-eksempel (1491 mot riktig 1640 kcal); dekningstabellen for øvelser (14 mot faktisk 16); debounce-verdien i sin egen spec (300 ms mot faktisk 200 ms).
- Et tredjeparts KI-verktøy (ChatGPT) produserte direkte feil data ved lesing av strekkodebilder (2/10 feillest, 3/10 feil produktnavn) — krevde uavhengig kryssverifisering for å fange.

**Avhengighet og forståelse:**
- Reviewgrundigheten falt under brukstakspress: antall kontrollører gikk fra 3 til 1 fra story 5.1, med færre funn per story som direkte konsekvens (ifølge metoderapporten), selv om gruppa vurderer at alvorlige feil fortsatt ble fanget.
- Kjent, akseptert teknisk gjeld ble stående: ingen samtidighetstest på den per-bruker-advisory-låsen for utstyrsprofiler (`deferred-work.md`, story 4.2); utløpte passord-reset-rader blir aldri renset (story 1.7).

*(Forslag fra Osman)* Ja. Vi ble ganske avhengige av KI, og ikke alle i gruppa forstår all koden i appen, fordi det var KI som skrev den og vi mest godkjente og kontrollerte.

**Kreativitet og problemløsning:**

*(Forslag fra Osman)* Vi klarte å tenke fritt. Et eksempel er at vi valgte designkonsept A1, selv om KI anbefalte A3.

### 4.3 Sammenligning: Med og uten KI

*(Forslag fra Osman og Karianne)* Uten KI hadde prosjektet tatt mye lengre tid, men vi tror vi hadde lært mer, fordi vi hadde måttet skrive og forstå koden selv. Samtidig ville resultatet ikke blitt det samme med det kunnskapsnivået noen av oss hadde. KI gjorde det mulig å lage en app vi ikke kunne laget alene.

### 4.4 Samlet vurdering

*(Forslag fra Osman)* KI var totalt sett positivt for prosjektet. Den viktigste lærdommen er at man må dobbeltsjekke alt KI lager.

---

## 5. Etiske implikasjoner

### 5.1 Ansvar og eierskap

*(Forslag fra Osman)* Hele gruppa har ansvaret for koden, selv om KI skrev den. Det er vi som har godkjent og levert den.

### 5.2 Transparens

Gruppa valgte å være fullstendig transparent om KI-bruk: `.docs/ki-logg.md` dokumenterer fortløpende hva som ble spurt om, hva KI produserte, og hva som ble kontrollert/bestemt av mennesker, og `.logs/<bruker>/` logger hver arbeidssesjon per person.

*(Forslag fra Osman)* Vi dokumenterte KI-bruken grundig først og fremst for oss selv, så vi kunne huske hva som var gjort og hvorfor.

### 5.3 Påvirkning på læring og kompetanse

*(Forslag fra Osman)* Vi fikk ikke øvd nok på å feilsøke, skrive tester og forstå hvordan appen er bygget opp, fordi KI gjorde mye av det.

### 5.4 Arbeidsmarkedet

*(Forslag fra Osman)* Vi tror utviklere kommer til å skrive mindre kode selv, og heller styre og kontrollere KI.

### 5.5 Datasikkerhet og personvern

Appen håndterer helse-/kroppsdata (vekt, høyde, kaloribehov) og krever et eksplisitt samtykke før slike data lagres (epic 1.5). Ingen ekte personopplysninger ble delt med eksterne KI-tjenester i prosjektet — testdataene som ble brukt i prompter var fiktive profiler (f.eks. "Sara"), og bildene gitt til ChatGPT for strekkodetesten (13.11) var av vanlige handelsprodukter, ikke personopplysninger.

*(Forslag fra Osman)* Det er greit å dele koden med en KI-tjeneste, men ikke ekte brukerdata, særlig ikke helsedata.

---

## 6. Teknologiske implikasjoner

### 6.1 Kodekvalitet og vedlikehold

Hver story gikk gjennom en obligatorisk reviewrunde der uavhengige KI-kontrollører vurderte endringene mot spec-ens Review Triage Log. Dette fanget reelle feil (se 3.3, 4.1), men reviewgrundigheten var direkte avhengig av brukstilgjengelighet — fra 3 kontrollører tidlig i prosjektet til 1 fra story 5.1.

*(Forslag fra Osman)* Det var vanskeligere å finne og rette feil, fordi vi ikke kjente koden like godt som om vi hadde skrevet den selv.

### 6.2 Standarder og beste praksis

KI fulgte ikke alltid beste praksis uten videre kontroll — eksempler fra prosjektet: en tom `APP_URL` kunne stille sikkerhetssjekken for CSRF/Origin (story 1.3) før review fanget det, og TLS-sertifikatsjekk var deaktivert i et tidlig utkast av glemt-passord-flyten (story 1.7, 23.11) før review rettet det.

*(Forslag fra Osman og Karianne)* KI-reviewen var viktig for å fange feil, men gruppa fanget også mye selv ved å teste. Testing i nettleseren fant for eksempel at hjelpemusklene i muskelfiguren var nesten umulige å skille fra hovedmuskelen i mørk modus (#66), og at fokus havnet feil etter at passordet var endret (#64).

### 6.3 Fremtidig utvikling

*(Forslag fra Osman)* Den viktigste ferdigheten blir å være presis i kravene og instruksjonene man gir KI.

---

## 7. Konklusjon og læring

### 7.1 Viktigste lærdommer

*(Forslag fra Osman)* 
- Dobbeltsjekk alt KI lager.
- Vær presis i det du ber KI om.
- KI kan påstå at den har gjort noe den ikke har gjort.

### 7.2 Hva ville dere gjort annerledes?

*(Forslag fra Osman og Karianne)* Vi ville fordelt oppgavene jevnere, så alle i gruppa fikk bygge med KI. Vi ville også latt én person ta seg av designet og heller lagt til endringer, i stedet for å blande to ulike designstiler.

### 7.3 Anbefalinger

*(Forslag fra Osman)* Godkjenn én ting om gangen i stedet for å la KI kjøre alt selv, og dobbeltsjekk alt.

### 7.4 Personlig refleksjon (individuelt)

**Karianne A. Bjolstad:**
Jeg opplevde generelt å få lite respons fra andre gruppemedlemmer på brainstorming i starten, og synes dette prosjektet hadde stort potensiale til å få til mange ulike problemløsninger. Jeg ønsket personlig å ha en egen idé, i stedet for en idé læreren hadde foreslått, fordi det blir mer som sitt eget prosjekt når man har kommet opp med sin egen idé.

Jeg ville i starten lage en applikasjon som handlet om å få kattepass i området man bor i, siden flere sliter med å få kattepass i perioder — denne idéen ble nedstemt i gruppen. Deretter forsøkte jeg å komme inn med idéer om logistikk i helsevesenet. Jeg jobber som sykepleier og opplever ofte at jeg selv eller kollegaer ikke får en turnus de er fornøyd med, fordi mange faktorer spiller inn, blant annet at ikke alle har en hel stilling på grunn av deltidsstillinger. Denne idéen kom heller ikke gjennom.

Etter hvert kom Osman på at han var glad i trening og kunne tenke seg å gå i denne retningen. Jeg bruker selv en del ernæringsapper for å måle kalorier, og da ble vi sammen enige om at det skulle være en applikasjon som kombinerer både trening og ernæring for å få best mulig resultat.

I selve prosjektet la jeg mest arbeid i design og UX. Det var utfordrende å få KI til å lage designet slik jeg ville ha det, selv om jeg beskrev det så godt jeg kunne. Det ble mye retting, og jeg brukte mange timer på det. I tillegg ble designet mitt blandet med Osmans. Jeg syntes det ble feil, fordi de var to helt ulike designstiler, og det ga mye korrigering i etterkant.

Jeg testet mange av PR-ene før de ble flettet. Jeg laget min egen bruker og klikket meg gjennom appen for å se om noe manglet eller burde rettes. Strekkoden ble ikke slik jeg hadde sett for meg. De færreste orker å skrive inn en lang kode for hånd, når det er enklest å skanne den.

Vi hadde nesten ikke noe valg om å bruke KI, siden prosjektet gikk ut på det. Jeg stoler på at KI kan lage en app som denne, som henter inn ulike data og bygger det vi skulle ha. Gruppa hadde også en regel om at et annet medlem skulle se over og flette hver PR, og det ga en form for sikkerhet.

Uten KI tror jeg prosjektet hadde tatt mye lengre tid, og med det kunnskapsnivået jeg har, hadde resultatet ikke blitt det samme. Hvis jeg skulle gjort det igjen, ville jeg latt én person ta seg av designet og heller lagt til endringer, i stedet for å blande to design.

Mitt råd til andre er å være mest mulig kreativ, og å lage et prosjekt som kan gi løsninger bedrifter kan bruke i framtiden. Det er veldig lærerikt å tenke på den måten.

**Muhammad O. Khalid (Osman Khalid):**
Jeg var den i gruppa som kjørte mesteparten av byggingen med Claude Code og godkjente specene. Det var mye ansvar, men det var også kjekt å se appen vokse story for story.

Underveis måtte jeg flere ganger overstyre forslagene til KI. Den foreslo for eksempel aldersgrense 18 år og et annet designkonsept enn det vi ville ha. Det lærte meg at man ikke kan stole blindt på det KI foreslår.

Da bruksgrensen tvang oss ned fra tre til én KI-reviewer per story, synes jeg det gikk greit, fordi gruppa uansett testet hver PR før den ble flettet.

Jeg må være ærlig og si at jeg ble ganske avhengig av KI. Jeg forstår ikke all koden i appen selv, fordi det var KI som skrev den, og jeg mest godkjente og kontrollerte. Uten KI hadde prosjektet tatt mye lengre tid, men jeg tror jeg hadde lært mer, fordi jeg hadde måttet skrive og forstå koden selv.

Mitt råd til andre er å dobbeltsjekke alt KI lager, og ikke ta noe for gitt bare fordi det ser riktig ut.

**Gustav Åbyholm Reehorst:**
I prosjektet var jeg mer den som testet og kontrollerte enn den som bygget med KI. Jeg endret PRD-en slik at kameraskanning ble «Should» i stedet for «Must», fordi appen skulle testes i nettleser på PC. Jeg gjorde også strekkodetesten med 10 ekte varer jeg fant hjemme på kjøkkenet og testet PR #16 lokalt med alle testene før jeg godkjente den.

Å ha en kontrollrolle i stedet for å bygge var lærerikt fordi man ser også at dette er en stor del av å bygge et prosjekt. KI kan fortsatt gjøre feil, og det er viktig at mennesker kontrollerer arbeidet deres. Det er viktig å ikke stole blindt på KI, og man må ha en idé om hva man holder på med, ellers kan man levere et resultat man ikke forstår eller kan stå innenfor. Min viktigste lærdom fra dette kurset er dermed at KI er et verktøy som kan hjelpe deg i arbeidet ditt.

Det som overrasket meg mest, var strekkodetesten. Jeg tok bilder av 10 tilfeldige varer fra kjøleskapet og ga dem til ChatGPT, som leste 2 av 10 strekkoder feil og gjettet feil på 3 produktnavn. I tillegg fant jeg feil i Open Food Facts: Akasiehonning hadde 95 kcal i stedet for ca. 329, og Carlsberg hadde 0,146 kJ. Det lærte meg at man må også gjøre manuelle tester slik at man ser at appen bygget av KI også fungerer i virkeligheten. Her kunne vi risikert at en database ikke hadde fungert riktig.

Jeg foreslo å nedprioritere kameraskanningen, fordi appen skulle testes i nettleser på PC. Til slutt ble den likevel bygget (3.8, PR #71), da resten av appen var ferdig. I ettertid synes jeg det var lurt å vente med kameraskanningen til at appen var nesten ferdig. Dette er fordi KI kan bygge nesten hva som helst raskt, og dermed kan endringer også gjøres raskt. Når appen nesten er ferdig kan alle faktorer som er relevante være med i testen.

Før kurset tenkte jeg at KI var noe man brukte i nettleseren, og at det var slik det ble brukt. Nå ser jeg at man kan bruke det direkte i terminalen på pc-en og hvor kraftfullt det er, og hvordan det kan endre måten vi jobber på innen kort tid. Jeg har derfor blitt oppmerksom på at kunnskap om dette har stor verdi, fordi jeg mener det blir et stort fortrinn på arbeidsmarkedet. Det jeg også tar med meg er at det er viktig hvordan man skriver prompter til KI. Grunnen til at vi ofte får feil er fordi vi har spurt om feil ting eller ikke gitt nok informasjon. Jeg vil nå fortsette å bruke KI i terminalen i stedet for i nettleseren, men jeg vil alltid sjekke arbeidet og følge med.

Hvis jeg skulle gjort prosjektet på nytt, ville jeg brukt mer tid på å skrive en PRD og full oversikt over hva som skal gjøres. Det er lett å legge til ting for sent i prosessen, noe som kan føre til at mye unødvendig må endres.

Mitt råd til andre studenter er å sette seg med en gang i terminalen og først prøve seg litt frem før man starter med prosjektet slik at man forstår hva det er. Det tar ikke lang tid å sette seg inn i det grunnlegende.

**Fernando A. Svendsrud:**
Jeg kom sent inn i prosjektet, og det var mye jeg måtte sette meg inn i før jeg turte å gjøre noe som helst. Det som hjalp meg mest, var å bruke KI riktig. Jeg ba den gå gjennom prosjektet og forklare hva gruppa hadde gjort, slik at jeg kunne jobbe videre derfra. Da jeg først skjønte hvordan ting hang sammen, ble det mye enklere å bidra. I starten lagde jeg min egen branch fordi det føltes tryggere, men jeg fant ut at alle egentlig jobbet på main. Senere gikk gruppa over til branches og pull requests.

Mitt hovedbidrag var øvelsene og videoene. Jeg syntes de opprinnelige videoene var for lange for nybegynnere, og foreslo å bytte dem til YouTube Shorts. Gruppa var enig, og til slutt byttet jeg alle 34. Jeg foreslo også muskelfiguren som viser hvilke muskler en øvelse trener, og den ble bygget som story 4.6.

Den første pull requesten min med Shorts fikk «Changes requested». Review-en fant to ting jeg ikke hadde tenkt på: en konflikt i KI-loggen, og at de som allerede hadde appen kjørende ikke ville fått de nye videoene, fordi databasen bare fylles én gang. Jeg rettet begge med Claude Code og fikk en test som sjekker det. Det viste meg hvor viktig det er at noen andre ser over arbeidet, både det man gjør selv og det KI gjør.

Jeg lærte mye av å bruke Claude Code. Jeg lærte å styre den, men fant ganske tidlig ut at den kunne lede meg feil vei eller ikke gjøre det jeg ba om. Ba jeg den endre noe, kunne den endre mer eller mindre enn jeg forventet, så jeg måtte alltid sjekke hva den faktisk hadde gjort. Jeg lærte også å bruke Docker til å kjøre appen på min egen maskin, slik at jeg kunne sjekke at den faktisk fungerte og at testene passerte, i stedet for bare å stole på at KI hadde gjort det riktig. Det var også tydelig hva KI ikke kunne gjøre. Den kunne ikke finne gode videoer for meg på YouTube, og den kunne ikke se videoene. For KI er en video bare en lenke. Derfor måtte jeg velge og se alle videoene selv.

Synet mitt på KI er svært positivt. Når det gjelder koding, kan den gjøre mye av det et menneske kan, bare mye mer effektivt. Samtidig så jeg i prosjektet at den fortsatt trenger et menneske som styrer den, sjekker arbeidet og gjør det den ikke kan, som å se på en video.

Det var greit å jobbe med branches og pull requests. Det var nesten alltid noen i gruppa som var aktive og kunne godkjenne og flette inn, så ting gikk raskt.

Jeg ville nok ikke gjort så mye annerledes med selve gruppeprosjektet. Vi hadde møter og fordelte oppgavene ganske bra.

Mitt råd til andre studenter er at kommunikasjon er viktig, så man ikke gjør ting dobbelt. Kom med innspill når du synes noe ikke er bra nok, og forklar hvordan det kan gjøres bedre.

---

## 8. Vedlegg (valgfritt)

- Skjermbilder av applikasjonen: se [README.md](../README.md#skjermbilder) (demobrukeren Sara på mobilbredde, generert med `node frontend/scripts/screenshots.mjs`)
- Lenke til GitHub repository: `https://github.com/IBE160-2026/G62-bjolstad-khalid-reehorst-svendsrud`
- Full KI-bruksmarksjon: [`.docs/ki-logg.md`](ki-logg.md)
- Metoderapport (story-for-story vs. autonom kjøring): [`.docs/rapport-metodevalg.md`](rapport-metodevalg.md)
- Prosjektretrospektiv: [`.docs/implementation-artifacts/prosjekt-retro-2026-11-18.md`](implementation-artifacts/prosjekt-retro-2026-11-18.md)
- Åpne punkter / kjent teknisk gjeld: [`.docs/implementation-artifacts/deferred-work.md`](implementation-artifacts/deferred-work.md)

---

**Ordantall:** [Ca. antall ord - telles når seksjon 4-7 er fylt ut]

**Forventet lengde:** 3000-5000 ord (avhengig av gruppestørrelse og prosjektets kompleksitet)
