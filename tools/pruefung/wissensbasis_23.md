# 23 – Prüfablauf pro Adresse (verbindlich, Stand 18.11.2026)

Gilt für jede Adresse. Ausführlich in den Docs:
- Prüfablauf: https://claude.ai/artifact/KW69kXiU2BJnGmajonVQMs
- Ablauf beim Auslesen: https://claude.ai/artifact/TqTLVVyStWA8zvX9AdCvcU
- Feste Werte und Sonderfälle: https://claude.ai/artifact/7wZbMtgz6cQXz5HcKPvFTD

Im Repo: `tools/pruefung/pruefschema.json` (Liste als Programm) und `tools/pruefung/soll.json` (Sollwerte aus Eduards 8 Blättern).

## Entscheidungen 18.11.
- **Kein nächtliches Kachel-Holen mehr** (ganz Wien vorab). Stattdessen: Rechner fertig bauen, dann Adresse für Adresse testen; Eduard liefert jeweils das Plandokument.
- Später voraussichtlich Mischbetrieb: geprüfte Adressen vorgerechnet, andere live mit denselben 14 Schritten, Ergebnis gespeichert, nächtlich neu gerechnet. Server-Frage erst nach Phase 7.
- Der Leser ist keine KI; live rechnen kostet keine Claude-Tokens.
- **Eduard 18.11. abends:** jeder Meilenstein wird gespeichert und geht online (Commit + Push). Jedes geprüfte grüne Feld je Grundstück wird gespeichert (`planleser/geprueft.json`), damit nichts neu gerechnet werden muss. Prüfstand-Bericht online zum Testen: **quickestate.at/pruefstand.html** (noindex, nicht verlinkt).
- **Eduard 18.11.:** Ohne Planleser geht nichts – er ist der Kern. Lernerkenntnisse immer speichern (Gemeinsamkeiten finden, nicht annehmen).
- Aus v204 unverändert übernehmen (mit v204-Tests): bb.js ✓, plandokumente.js, kataster.js (katStrassenbreite = 2. Beleg Straßenbreite, katSeitenFlaeche), planflaechen.summenPruefung, baurecht_wien.js (§75), geschosse_auto.js, hinweise.js. Nicht: alter Planbild-Leser (Tesseract).

## Grundsätze
- Die Liste ist Programm: Leser, Bericht und Webseite lesen nur `pruefschema.json`.
- Jedes Feld **pro Teilfläche**, jedes Feld genau ein Zustand: bestätigt (2 Belege) · trifft nicht zu (mit Grund) · offen („noch nicht gelesen“). Leeres Feld = Fehler = nicht online.
- Erst alles erfassen, dann deuten. Jede Zahl/Linie im Umkreis wird zugeordnet oder mit Grund verworfen.
- Planzahl gewinnt, Messung bestätigt. Nie schätzen.
- Widmung/Bauklasse aus Stadt-Daten, Plan bestätigt; Widerspruch sperrt die Adresse.
- BB nur, wenn Nummer in der Teilfläche steht/Pfeil zeigt; Text aus dem PD dieser Adresse; allgemeine Bestimmungen ohne Plandarstellung zu jeder Teilfläche.

## Feste Werte (bestätigt Eduard 18.11.)
- Planzahl gegen Messung ± 0,6 m
- Summe Abschnitte gegen Grundbuch ± 2 %
- §75(4) Zuschlag: BK III +3 m, ab BK IV +4 m (Achtung: v204 rechnet BK IV nur bei Straße > 15 m +4, sonst +3 – Frage an Eduard offen)
- Rundung: Maße/Flächen 2 Nachkommastellen, Geschoße abrunden
- Prüfstand-Vergleich: Planzahlen exakt, Kataster-Breiten ± 0,6 m (Blätter runden), Flächen ± 2 %

## 14 Schritte
1. Grundstück (Kataster, Grundbuch, Grenzkataster, Seiten, Eck, mehrere GNR)
2. Stadt-Daten + Plandokument (Nummer, Datum, Text, Bausperre/Aktualität)
3. Planausschnitt + 40 m Rand
4. Inventar: alle Linien, Maßlinien, Texte
5. Maßzahlen → Maßlinien (Art aus Endpunkten, Gültigkeitsbereich)
6. Teilflächen bilden, exakt nach Planzahlen
7. Texte → Teilflächen, Abgleich Stadt
8. Bedingte Pflichtfelder auslösen
9. Pflichtmaße pro Teilfläche
10. Färben (blau/grün/rot), Summe = Grundstück
11. Vollständigkeits-Kontrolle
12. Rechnungen: §76(10a), §75(4), BB-%, Höhe/Geschoße
13. Freigabe + Bericht (inkl. „verworfen + Grund“)
14. Prüfstand vor jedem Deploy (100 % gegen `soll.json`)

## Bauplan Leser (Phasen, Prüfstand vor/nach jeder Phase, kein grünes Feld darf rot werden)
0 Prüfstand + Adapter → Schema · 1 Grundstück · 2 Stadt-Daten + PD-Text (21 Texte + BB-Parser aus v204) · 3 Inventar Linien + Maßlinien (Overlay-Sichtprüfung) · 4 Maßzahl → Maßlinie · 5 Teilflächen + Abschnitte · 6 BB automatisch + bedingte Felder · 7 Färben-Summe, Kontrollen, Rechnungen · 8 Bericht + Flächen-Rechnung online (nur mit OK)

## Werkzeuge (Repo)
- `tools/pruefung/pruefstand.py` – Adapter Leser-Ausgabe (`planleser/ergebnis.json`) → Schema (`ist.json`), Vergleich gegen `soll.json`, Regressionssperre gegen `stand.json` (Exit 1, wenn ein grünes Feld nicht mehr grün ist). `--speichern` schreibt Stand, `planleser/geprueft.json` und `planleser/pruefstand.json` (Webseite).
- `tools/pruefung/grundstueck.py` – Schritt 1: BEV-Grundbuchfläche + Geometrie aus `kataster/16` (≤ 2 % = bestätigt), mehrere GNR vereinigt, Seiten, Straßenfront = Kataster-Kante parallel (< 8°) und ≤ 3 m zur Leser-Straßenkante.
- `tools/pruefung/stadt.py` – Schritt 2: SZ/WZ/Bausperre als Verschnitt (≥ 1 m²), PD-Nr. + Kundmachung (WMS SCHNITTMUSTEROGD), Fronten aus Widmungszonen = 2. Beleg Eck, allgemeine Bestimmungen über BB-Leser v204 + Vorbauten-Wörter aus dem PD-Satz.
- **Daten holen:** Mac-Terminal `python3 ~/Downloads/qe_pruefung/holen.py` (Adressen aus `auftrag.json`, curl, ~12 min für 8 Adressen inkl. Planbild-Kacheln + PD-PDFs), dann `tools/pruefung/mac_import.py <out> <planbild-ziel>`. GitHub-Workflow `pruefung-stadt.yml` als Notweg (sehr langsam). Sandbox + Mac-VM erreichen data.wien.gv.at nicht.
- `tools/planleser_py/v204/` – BB-Leser `bb.mjs` = v204 engine/bb.js unverändert, `node bb_cli.mjs <text> '{"1":true}'`; `texte/` = 21 PD-Texte aus v204 (Vorrang).
- `tools/planleser_py/inventar.py` (Phase 3) + `masse.py` (Phase 4).
- Planbilder der Prüfadressen: Branch `pruef-planbilder`.

## Befunde 18.11.
- **Theresiengasse 47:** Blatt 672 m² / Front 21 m / W IV / 5,5 m First / keine Erker – heute BEV 762 m² (Geometrie 749), Front 23,66, Stadt W III, PD 7208 sagt 4,5 m und Erker ≤ 0,6 m erlaubt. Kursstand ≠ heute. Bleibt rot → Eduard entscheidet.
- Grenzkataster-Kennzeichen fehlt in unseren Kataster-Daten → offen.
- Zentagasse 6: Geometrie 3 % unter BEV (488 vs. 503) → Fläche offen. Zentagasse PD = 7486.
- Gartengasse 8: heute Bausperre (Stadt) – Blatt ist Kursstand.
- §75(4) rechnerisch konsistent mit allen Blättern (Leitermayergasse 11,38+3 = 14,38 < 16 → Einschränkung; Bestätigung Eduard offen).

## Lernregel
Neues Wissen = Schema-Feld + Testfall in `soll.json` + Wissensbasis + `lernwissen.json`. Erst dann erledigt.

## Lernwissen (Eduard 18.11.: Gemeinsamkeiten finden statt annehmen)
- Alle Muster mit Beleg in `tools/pruefung/lernwissen.json` (14 Einträge, Stand 18.11.). Neues Muster = Eintrag dort + Testfall in `soll.json` + kurz hier.
- Kern: Maßpfeil = offenes V (7 px, ±27–30°, dünn) an der Linie, Achse quer zur Linie · Maßzahl parallel zu den gemessenen Linien · Trakttiefe = Baulinie (voll) → Baufluchtlinie (strich) · Stadt liefert nur Widmungs-Code (G, Bauweise, Höhe, BB nur im Plan) · fast jedes PD: Dach 4,5 m über Gebäudehöhe · Vorbauten-Liste aus dem PD-Satz · Leser-Front kann Baulinie hinter Abtretung sein · Kursblatt ≠ heute möglich → fragen.
- Lesefehler bei Maßzahlen (fehlende Ziffer) zeigt die Messung auf → verwerfen, nie korrigieren.

## Stand
- **Phase 0:** 46 / 174 grün = 26 %.
- **Phase 1:** 55 grün = 31 % (Fläche Ybbs 596 / Nordmann 536, Front 5×, mehrere GNR).
- **Phase 2 fertig:** 87 grün = 48 %, keine Regression. Stadt-Daten + 8 PD-Texte (6538, 6999, 7208, 7216, 7294, 7318, 7462, 7486 = Zentagasse) über Eduards Mac (`~/Downloads/qe_pruefung/holen.py`, Import `tools/pruefung/mac_import.py`). PD-Nr. 7/7 = Blatt; SZ/WZ alle = Blatt; allgemeine Bestimmungen 15/18 grün. Planbilder der 8 Adressen: Branch `pruef-planbilder`.
- **Phase 3 (Teil):** `planleser_py/inventar.py` – Linienarten gut; Maßpfeile noch viele Fehltreffer an Ecken/Textresten.
- **Phase 4 (Teil):** `planleser_py/masse.py` – Ybbs Trakttiefe 12,00 ✓, Gartengasse 15,00/12,00 ✓, Enenkelstraße 14,00 ✓. Hauptlücke: Maßzahlen werden noch zu selten gelesen (Leitermayergasse, Nordmanngasse: 0; Straßenbreiten 18,96/11,38/15,17 fehlen) → nächster Schritt Zahlenleser für schräge/kleine Zahlen.
- **v409 live:** Adressen ohne Planleser: Hof grau + Hinweis, Ampel gelb „Plan noch nicht geprüft“.
- **Offen bei Eduard:** Theresiengasse Kursstand (672/21 m/W IV/5,5 m/keine Erker vs. heute 762/23,66/W III/4,5 m/Erker ≤ 0,6 m); §75(4) BK IV: +4 m immer oder nur bei Straße > 15 m (v204: sonst +3); Leitermayergasse §75(4) Einschränkung bestätigen.
  - **24.11. Theresiengasse 47 tf1.hof BB1 – ERLEDIGT:** PD 7208 gilt für Theresiengasse 47 (Stadtkarte zeigt „WGV I 4,5 m g" im Hof = Festsetzung PD 7208, Hand-Anker-Overlay bestätigt). „G BB" nur im Nachbarhof (Richtung Nr. 43/45), kein Pfeil → **keine BB in tf1**, 2 Belege (PD 7208 + Stadtkarte 01514_430-18.png). `soll.json` Theresiengasse 47 tf1 geändert: `bb: ["BB1: 50 % bebaubar"]` → `bb: []`, Kurswert als `kurs_hinweis` aufbewahrt.
- Allgemeine Bestimmungen = alle PD-Treffer ohne BB-Bezug (Annahme, weil v204 den Kopf in -layout-Texten nicht erkennt) → können Punkte enthalten, die nur für bestimmte Flächen gelten (z. B. 7208 Pkt. 3.3 GV-Dächer). Zuordnung zu Flächen in Phase 6.

## Pflichtprüfungen P1–P7 (Eduard 23.11., immer, jede Adresse)
Anlass Linzer Straße 22: Seite zeigte Hof „Bauklasse I“ (wäre 9 m) statt **4,5 m**, Hof hinten W III 15 m g war in der Eckstück-Zeile versteckt (beide Stadt-Code W3). Festgelegt in `pruefschema.json → pflichtpruefungen`, Testfall in `soll.json`:
- **P1** Höhe in m je Planbereich suchen (Stadt liefert sie nie); Höhe = min(Plan, BK, §75(4)); nie BK-Höhe allein als erlaubt zeigen.
- **P2** Gleicher Stadt-Code ≠ ein Planbereich.
- **P3** Jeder Planbereich braucht eine Beschriftung (auch außerhalb, 40-m-Rand); sonst offen, keine Freigabe.
- **P4** Bauweise je Bereich.
- **P5** BB-Marke → Text aus dem PD dieser Adresse, nur diesem Bereich.
- **P6** Rolle aus der Lage zur Straße; jeder Häuserblock hat ≥ 4 Ecken → immer alle Straßenkanten prüfen.
- **P7** Mehrere GNR zusammenlegen, Bauplatz-Frage, GNR-Grenzen sind keine Planlinien.

## Stand 23.11.
- ChatGPT-Stand 10360f8 gesichtet (Team-Liste 1–16). Übernommen: Pfeilpaar endlich + 5 Querschnitte, Dezimalkomma, Mac-Schriften, Stadt-Zonen-Flächenverschnitt (v410 live, online geprüft Darwingasse 8), 11 Lernmuster. Nicht: Vektormodell, Kontrast, Figurenschluss, Testbilder.
- Prüfstand 89 grün / 12 rot / 80 offen (49 %); Linzer Straße 22 als 9. Prüfadresse (noch 0 %).
- Gültige Sicherung (ChatGPT-Stand): Downloads `Quickestate_Leser_Gesichert_2026-11-20_21-44-33` (+ .zip, c5eb815, veraltet); neue Sicherung 10360f8 läuft über `qe_pruefung/sicherung_erstellen.sh`.
- Nächste Schritte: v411 (Höhen-Hinweis je Zeile, zusammengefasste Zonen), Schritt 5 Teilflächen (Kataster + Detailplan), Phase 6 beginnt mit P1 Höhe in m.

## Fehlercodes (23.11., getestet)
Jedes rote/offene Feld → genau 1 Code = Schritt + Werkzeug + Gesetzesverweis (Text nur in WB 01). Datei `tools/pruefung/fehlercodes.json`, Zählung `python3 tools/pruefung/fehlercodes.py`.
Codes: S1-GS, S2-PD, S5-MASS, S6-TF, S7-WID, S7-HOE, S7-BW, S7-BB, S12-RE.
Test: Feld-Zuordnung 91/91 eindeutig → bleibt. Freitext-Stichwort-Zuordnung 4/10 → entfernt; Befunde bei Straßenbegehung ordnet Claude zu.
Befund: S7-HOE nur 1 Prüffeld → Höhen fehlen fast ganz in soll.json; darum blieb Linzer 22 (4,5 m / 15 m) unbemerkt.

## Schritt 5b Abschnitte am Sprung (23.11.)
`tools/planleser_py/abschnitte.py`: Grenze Straßentrakt/Hof springt quer zur Front (±20°, ≥ 1 m) → Lot zur Front durch den Sprung teilt alle Teilflächen. Leitermayergasse: Sprung bei 7,48 m (Plan 7 m, ±0,6 ✓); mittlere Tiefen 11,93 / 14,88 / 10,33 / 7,37 = Plan 12 / 15 / 10 / 7 ✓. Flächen weichen ab, weil das Blatt mit gerundeten Breiten 7 + 9 = 16 m rechnet, Kataster 16,32 m. Prüfstand 98 grün / 13 rot (54 %).
- **Entscheidung Eduard 23.11. (B):** Straßentrakt-Fläche gilt gegen Katasterbreite × Plantiefe (Breite ± 0,6, Tiefe ± 0,6, Fläche ± 2 %). Blätter runden die Breite → Abweichung zum Blatt nur gelber Hinweis (`pruefstand.json → hinweise_blatt`). Hof-Tiefe ist keine Planzahl (Rest) → Hof weiter gegen Blattfläche. Prüfstand 106 grün / 13 rot (59 %).
- **Nordmanngasse 20 (23.11.):** Netz nimmt die Baufluchtlinie (strich) bei 10,38 m hinter der Front – Plan-Linie richtig gelesen. Auf dem ganzen Planbild (1792 px, alle Pfeilpaare) keine lesbare Trakttiefe-Zahl. Blatt sagt 11 m (0,62 m daneben). → Frage an Eduard: steht im Plandokument 7216 eine Maßzahl 11?
- **Entscheidung Eduard 23.11. (Nordmanngasse):** Steht im Plan keine Maßzahl, zählt unsere Messung der Baufluchtlinie, nicht der gerundete Kurswert. Kennzeichnung „gemessen – im Plan keine Maßzahl“, Zustand offen (gelb), Vergleich ± 0,6 m. soll.json Nordmann tiefe 11 → 10,38 (mit Vermerk). Prüfstand 108 grün / 12 rot.

## Phase 6 / P1 Höhe in m (23.11.)
`tools/planleser_py/phase6_hoehe.py` → `planleser/hoehen.json`. Je Teilfläche: Beschriftung in der Fläche (+3 m); sonst entlang des Streifens (Tiefenband der Fläche, längs der Front ± 60 m, nächste Widmungs-Beschriftung + Texte ≤ 6 m). Ergebnis: Zahl · „keine“ (Beschriftung ohne m → BK-Höhe gilt) · „trifft nicht zu“ (G) · offen.
Getestet und verworfen: Stadt-Zone als Planbereich (W3 umfasst ganzen Block samt G → falsche Höhen 4,5/5,5 m) und Liniennetz-Flächen im großen Ausschnitt (Linien schließen nicht).
Ergebnis: Theresiengasse Hof WGV I 4.5m ✓ (Punkt statt Komma gelesen), Ybbs 18,5 ✓, 8 Straßentrakte „keine“ ✓ (soll.json neu „keine“ aus den Blättern: dort keine Höhe angegeben). Gerstlgasse Straßentrakt offen (keine Beschriftung im Streifen gefunden). Prüfstand 116 grün / 12 rot (61 %).

## ChatGPT-Aufträge A/B/C (23.11., geprüft)
- **A BB-Texte:** 8 PD, 49 BB + 40 allgemeine Bestimmungen → `plandokumente/bb_texte.json`. Gegen eigene Scan-Texte: 49/49 BB gleich (≥ 0,8) = bestätigt (2 Belege). Unterschiede waren Scan-Fehler bei uns („BB l“ statt BB1 in 7208/7318, „BBS“ statt BB5 in 7216) → BB-Nummern in Scan-Texten nie allein trauen.
- **B Höhen-Testfälle:** 10 Fälle; Ybbs 18,5 und Theresiengasse 4,5 = unsere Lesung ✓. Neu für P1: Sommerschuhgasse 3 (W I 6,5 m o), Enenkelstraße 21 (Hof GBGV I 5 m g), Josefstädter Straße 93-97 (Hof WGV I 8 m g) → Planbilder über Mac-Auftrag.
- **C Darwingasse 5/7/8:** Vorschläge, nicht bestätigt. Beleg C_5 plausibel (W IV g, Trakttiefe 14,00, G BB ohne Nummer, W I 6,5 m g hinten, 15,17). Wartet auf Eduard.
- Mac-Auftrag um 7 Adressen erweitert (Linzer 22 = GNR 347 KG 01210 aus Kataster am Adresspunkt, mehrere GNR noch prüfen).

## Planleser-Schriften im Repo (24.11.)
`tools/planleser_py/fonts/` enthält LiberationSans Regular/Bold + DejaVuSans Regular/Bold (OFL/Bitstream-Vera, Lizenzen dabei) – gleiche Dateien wie unter Linux (MD5 bestätigt). `glyph.py:schriftdateien()` nutzt nur noch diese Dateien, `QE_PLAN_FONTS` als Override bleibt. Mac und Linux lesen bitgleiche Templates. `zonen.py:110` Höhe: erstes Muster `re.fullmatch(r'(\d{1,2})(?:[,.](\d))?m',…)`, zweites Muster Vorsilbe `(?:GBGV|WGV|GB|W)`. „4W5m" (OCR-Rest) fällt durch → offen statt falsch 5 m. Prüfstand 116 grün / 12 rot unverändert; Theresiengasse Hof 4,5 m stabil.

## P5-Zwischenstand (24.11.)
`export.py`: Text-Quelle für BB auf `plandokumente/bb_texte.json` (ChatGPT-A, 24.11.) umgestellt, `plandokumente.json.dokumente` als Fallback. Hand-Zuordnung pro Testadresse bewusst **nicht** ergänzt – der Leser muss die Marke selbst lesen (2 Belege). Schema neu: `teilflaeche.allg` (plandokument_text, pflicht=false); Theresiengasse 47 tf1.hof soll getrennt: `bb:["BB1: 50 % bebaubar"]` + `allg:["Flachdach"]`. `pruefstand.py` setzt `tf.allg` bis `bb_marke.py` als offen. Prüfstand 116 grün / 12 rot / 63 offen (+1 offen, keine Regression). Widerspruch bb_texte 7208 BB1 „mindestens 30 % frei" vs. soll „50 % bebaubar" – an Eduard.

## Verworfen (mit Grund)
- **Tesseract als OCR**: unterschiedliche Schriften/Versionen zwischen Mac und Linux → nicht reproduzierbar; eigene Glyph-Vorlagen aus `tools/planleser_py/fonts/` (Liberation+DejaVu, MD5 fix) gewinnen (24.11.).
- **Kachel-Holen für ganz Wien**: Netzlast gegen Stadtdienst zu hoch, ohne Nutzen. Nur Adressen, die gerade getestet werden (Arbeitsregel).
- **Stadt-Zone als Planbereich**: W3 umfasst ganzen Block samt G → falsche Höhen 4,5/5,5 m. Planbereich kommt aus Plan-Netz (23.11., Phase 6).
- **Liniennetz-Flächen im großen Ausschnitt**: Linien schließen nicht. Netz nur im geschnittenen Kataster-Polygon (23.11.).
- **Freitext-Stichwort-Zuordnung von BB-Texten**: BB-Marke zur Teilfläche nur über Plan-Koordinaten (Pfeil/Enthaltensein), nie über Textähnlichkeit. Nummer ohne Position ist kein Beleg.
- **Rahmen-Vektorkoordinaten aus PD-PDF**: PD-PDF ist ein reines Rasterbild mit eingebettetem JPEG, keine Vektorebene (geprüft 24.11. an PD 7208: 0 Zeichen-Befehle, 0 Textwörter). a1 (OCR Randzahlen) + a2 (Anker-Matching) fallen aus.
- **ORB gegen flwbplmzk-Planbild (a3)**: Rohbild 6/400 und Canny-ORB 7/400 RANSAC-Inliers für PD 7208 vs. Theresiengasse-Planbild (24.11.) – farbige Widmungen vs. s/w Stadtkarte, Überlappungszone klein. Hand-Anker als Hauptweg ausgeschlossen (Live-Betrieb braucht Automatik). Aktueller Weg: a4.
- **SCHNITTMUSTEROGD per WMS/WFS auf data.wien.gv.at (verschoben)**: In GetCapabilities von `data.wien.gv.at/daten/geo` (WMS+WFS), `/daten/wms`, `/daten/geoserver/ows`, `wms.wien.gv.at`, `maps.wien.gv.at/basemap/geolandbasemap/wms` nicht gelistet (24.11.). Alternativlayer: `fmzk` via `maps.wien.gv.at/wmts/fmzk/{style}/google3857/{z}/{y}/{x}.jpeg` (Styles: farbe, grau, pastell, normal). PD-Nummer wird bis auf Weiteres manuell aus dem Fachportal entnommen; CLAUDE.md entsprechend korrigiert.
- **matchTemplate (flwbplmzk-Dunkelpixel + DKM-Linien, Grob+Fein-Winkel)**: Score Grob 0,25 → Fein 0,06; Δ zweitbest ≈ 0,001; Winkel instabil zwischen Läufen. 48 % Canny-Dichte im PD-JPEG und Text-Beschriftung im flwbplmzk-Template verrauschen die Suche (24.11.).
- **HSV-Rot-Hough automatisch für Kreuzungen (D11/D13)**: 8 000–12 000 Linien je Crop (Baufluchtlinien + Beschriftung + 45°-Hough-Rasterartefakte), Mittellinien-Logik verwaschen. Reste N11/J19 < 1,1 m, D11/D13 6+ m. Pipeline verworfen, Hand-Anker = wirklich von Hand (24.11.).
- **Rahmen-Hough auf PDF-Canny**: PDF-Canny-Edges 48 % Dichte, Rot-Hough-Peak-Winkel landet bei 45°-Rasterartefakten statt Straßen (24.11.).
- **INSPIRE plu:SpatialPlan (haleconnect WFS)**: liefert nur 1 Feature für "Flächenwidmungs- und bebauungsplan 2023" ganz Wien, keine PD-Attribute (kein "7208", kein "PD"). Für Georef pro PD unbrauchbar (24.11.).

## Hand-Anker-Georef PD 7208 (24.11.)
`planleser/georef_7208.json`. 4 Anker (Zellen D11, N11, J19, E5 im 200-Px-Raster-Overlay) gegen Welt-Knoten aus `STRASSENKNOTENOGD` (WFS data.wien.gv.at, EPSG:31256). 4-Pt-LSQ Welt→PDF: Skala 3,9261 PDF-Px/m (Soll 1:2000@200dpi = 3,937, Δ 0,3 %), Winkel +90,49° (Nordpfeil rechts). Restfehler D11 1,63 / N11 0,64 / J19 1,05 / E5 1,22 m.
**Toleranz 2 m** akzeptiert. **Grund:** `STRASSENKNOTENOGD` liefert Straßenachsen (Mittellinie), der Plan zeigt Fluchtlinien (Straßenrand) → systembedingt 1–2 m Offset. Nutzbar für BB-Marke → Teilfläche-Zuordnung (Teilflächen 15–30 m). **Nicht** nutzbar für Maßprüfung ±0,6 m.
flwbplmzk-Pixel → EPSG:31256 exakt über Slippy-Map z=19 Mercator-Umkehr (x0,y0 aus `~/qe_planbilder/<kg_gnr>.json`), pyproj EPSG:4326→31256. Mitte des 1792×1792-Mosaiks ≠ Adresspunkt (Theresiengasse 47: Punkt bei mosaic-Px (992, 880), nicht (896, 896)).
- **BB-Suche im ganzen PD-Blatt per Template** (Rot-Maske, Normschrift-Vorlage aus C10, Rotation 0–350° in 10°-Schritten, Hälften-IoU + Ziffer-Rotpixel-Zweitprüfung): Von 28 NMS-Kandidaten 14 echt / 10 falsch (GBGV×4, Maßzahlen 11,38 / 18,96, GB III, BEZIRKSGRENZE/PLANGEBIETS×3) / 1 echter BB abgelehnt (24.11.). Scores und IoU-Werte überlappen → Schwelle allein trennt nicht. Nächster Weg: Position aus flwbplmzk-Inventar, nur Nummer per Fenster-Match aus PD (über georef_7208.json).

## Noch nicht automatisch (Stand 24.11., pro Adresse Handarbeit)
- **Adresse → PD-Nummer (größte Lücke für „jede Adresse")**: Aktuell nur Hand-Zuordnung in `tools/planleser_py/plandokumente.json → zuordnung` (`KG_GNR → {pd, bebaubar, G, …}`). Es gibt keinen OGD-Layer mehr, der die PD-Nummer pro Punkt liefert (SCHNITTMUSTEROGD verschwunden; GENFLWIDMUNGOGD hat nur `BEFRISTUNG_PD`; INSPIRE `plu:SpatialPlan`/`ZoningElement` referenziert nur den Wiener Gesamtplan 2023). Ohne diesen Schritt kann keine neue Adresse automatisch geprüft werden. Nächste Suche: Fachportal-Rest-API oder BauplatzWebservice-Endpunkt.
- **PD-Georef** pro Adresse: Hand-Anker (3–4 Straßenkreuzungen im Rasterblatt) + `STRASSENKNOTENOGD`, Toleranz 2 m. Einziger Fall heute: `planleser/georef_7208.json` (Theresiengasse 47). Automatik verworfen (siehe „Verworfen (mit Grund)": ORB, matchTemplate, Rot-Hough).
- **BB-Texte** nur für 8 PDs vorhanden: `plandokumente/bb_texte.json` (ChatGPT-Auftrag A, 24.11.: 6538, 6848, 6999, 7208, 7216, 7318, 7462, 7486). Neue Adresse ohne PD-Text: Vorschlag „BB-Text offen", bis Texte ergänzt.
- **Scan vs. Vektor-PD**: Alle 8 Prüfadressen-PDs = Scan (1 JPEG, 0 Text, 0 Vektor). Neuere PDs (z. B. 8485) = Vektor + Text (1 136 Blöcke, 20 719 Zeichen-Ops). Für Vektor-PDs sind Georef + BB-Text-Extraktion vereinfachbar – später.

## Feste Regeln (Eduard 24.11.)
- **Plan vs. Kursblatt:** Kursblätter sind Lernmaterial. Soll = heute gültiger Plan – **aber nur**, wenn der Plan-Wert mit 2 Belegen bestätigt ist (z. B. PD-Text + Stadtkarte, oder PD-Text + Scan-Plan). Ohne 2 Belege bleibt der Kurswert im Soll und das Feld wird als „Abweichung ungeklärt" markiert. Nie pauschal alle Sollwerte auf heute umschreiben.
- **Stadtkarten-Text ≠ PD-Text an derselben Stelle** → PD dort veraltet → Feld offen + richtiges PD suchen. Nie veraltetes PD verwenden. (Pflichtschritt, siehe `pruefschema.json → pflichtpruefungen.P8_stadt_vs_pd`.)
- **Jede soll.json-Änderung einzeln dokumentieren** (Adresse, Feld, alt → neu, Belege) – siehe Abschnitt „soll.json-Änderungen" unten.

## soll.json-Änderungen (Protokoll)
- **24.11. Theresiengasse 47 tf1.hof.bb:** `["BB1: 50 % bebaubar"]` → `[]`. Belege: (1) PD 7208 Hand-Anker-Overlay zeigt „G BB 2" nur im Nachbarhof, nicht in tf1; (2) Stadtkarte 01514_430-18.png zeigt im Hof „WGV I 4,5 m g" (PD 7208) ohne BB-Marke. Kurswert „BB1: 50 % bebaubar" als `kurs_hinweis` aufbewahrt. Entscheidung Eduard.

## Offener Punkt „Theresiengasse Kursstand" (24.11., erledigt)
- 762 m²/23,66 m/W III/4,5 m/Erker ≤ 0,6 m sind heutige Werte aus PD 7208 + BEV/Stadt; Kurs 672/21/W IV/5,5/keine Erker ist veraltet. Siehe Protokoll oben.

## 28.11.2026 – Fertiges Beispiel Hochstettergasse 4 online (/beispiel/hochstettergasse-4/)
- Befund: Muster nach Kursblatt L50 komplett: Steckbrief (S. 1), Skizze Gebäudehöhe + Balkone/Erker, Nutzfläche a/a1/a2/b/c, Zeitplan, Ankauf, Kredit 1, Herstellung, Kredit 2, GIK, Ertrag, Halten, Zusammenfassung, Residualwert (Ziel-Rendite 4 %).
- Prüfung: Rechenlogik mit Kurs-Eingaben L50 nachgerechnet – alle Werte gleich (±1 € Rundung, Rendite 3,13 %, Deckung 52,96 %); Ankauf/Kredit 1 mit Gerstlgasse 18 gleich.
- Entscheidungen Eduard 27./28.11.: Baukosten 3.000 €/m² oberirdisch, Garage ½; Ablöse 16.200 €/Stellplatz; Fahrräder 2/Wohnung (§ 119a (3) BO, 2,40 m² bzw. Lastenrad 4,00 m²); Einlagerung 0; Notar 1 %; Kredit 2 Standard 2 Jahre; Ziel-Rendite 4 %. Zinssatz vorbelegt mit Kurswert 2,85 % (änderbar). Mieten 17–20 €/m² (2.DG 20, je Geschoß −0,50, EG Garten 17,50) von Eduard bestätigt 28.11. 08:28.
- Statische Seite, kein Server; Prüfstand unberührt (keine Leser-Änderung).
- Eingaben oben neben Ziel-Rendite: Baukosten €/m² (Garage automatisch ½) und Zinssatz (Kredit 1+2), synchron mit den Feldern in der Rechnung (Eduard 28.11. 08:21).
- Live-Rechner (Startseite): Bauplatz KG 01657 GNR 651/12 (Hochstettergasse 4) zeigt statt der Live-Karten den fertigen Steckbrief eingebettet (iframe /beispiel/hochstettergasse-4/?embed=1, Höhe per postMessage). Liste BSP in start.js – weitere fertige Beispiele dort eintragen (Eduard 28.11. 08:31). start.js v415, start.css v414.
- 8b Verkaufen (nach Kurs Gerstlgasse 18 Pkt. 19): a) Endkunde – €/m² brutto je Geschoß + Stellplatz €/Stk, Gewinn = Erlös brutto − GIK brutto (Ankauf + Errichtung brutto + Finanzierung), Rendite auf GIK und EK gesamt + p.a.; b) Investor – Kaufpreis = nachhaltige Jahresmiete ÷ 2,50/2,75/3,00 % + eigener Wert, Gewinn gegen GIK netto. Verkaufspreise vorbelegt 7.300–8.500 €/m², Stellplatz 35.000 € = Annahme (Markt 1020 Neubau 2026 teils 9.700–12.400 €/m² Angebote, Bezirk Ø gemischt ~6.700), Bestätigung offen.
- Ausnahme Planbild (Eduard 28.11.): plan.png (aus flwbplmzk, Stadt Wien OGD CC BY 4.0, Quelle auf der Seite) für dieses Beispiel bewusst im Repo. Regel „Plankarten nie ins Repo" gilt sonst weiter.

## 29.11. Beispiel H4 – Maske nach Kurs L50 + Regeln Eduard
- Befund: Kurs-Kalkulation L50 (S.6) zieht beim Mietgewinn die Zinsen nicht ab (geschönt). Eduard: richtig rechnen → Mietgewinn = Miete − Zinsen − AfA (§ 16 Abs. 1 Z 1 EStG; Betriebsausgabe GmbH).
- Entscheidungen Eduard: Mietausfall 10 % (konservativ, statt 3 %); Reparaturrücklage § 31 Abs. 5 WEG 1,12 €/m²/Monat ab 1.1.2026 (WKO, statt 0,90); Notar + Kaufvertrag 1,25 % (Kurs L50, Summe 8,85 %).
- Seite H4 neu: Ø Wohnungsgröße als Eingabe (Standard 80) → WE je Geschoß → Fahrräder → Garage netto → Stellplätze → Ablöse, alles live; Makler Pflichtwahl (ohne Wahl vorläufig mit 3 % gerechnet, rot markiert); Eigenmittel Kauf in € oder %; Abbruch m² × Höhe × €/m³ (Standard 25 wie Kurs); Stellplatz-Pflicht getrennt Wohnungen/Büro/Summe.
- Folge: H4 Rendite bei Kaufpreis 0 = 3,85 % (vorher 4,23 %) → Ziel 4 % nicht erreichbar (Max. Kaufpreis vorher 277.948 €). Typ L50 (17 Bauplätze, Skript ~/qe_planbilder/typ_L50): Rendite bei KP 0 3,90–4,01 %, nur Lampigasse 3 (9.891 €) und Nordwestbahnstraße 35 (4.597 €) erreichen 4 %.
- Prüfstand: Leser nicht geändert.
- 29.11. Stellplatz-Zone (§ 50a WGarG): automatisch aus Stadt-Layer STELLPLATZVERPFLOGD (10.203 Flächen, ganz Wien, Stand 31.01.2024) ∩ Grundstück. Entscheidung Eduard: immer 100 % Pflicht rechnen, Zone 1/2 nur Hinweis im Abschlussbericht (Stellplatzregulativ im PD geht vor, § 50a(3)). H4: Zone 1 → Pflicht wäre 8 statt 12, nicht eingerechnet.
- 29.11. Live-Rechner v416: Stellplatz-Zone als 9. Quelle in umfeld() (STELLPLATZVERPFLOGD, Punkte im Bauplatz → Anteil je Zone), Zeile „Stellplatz-Zone“ im Steckbrief (nur Hinweis). Regelwerk R134–R140 + P9; pruefschema P9_stellplatz_zone + rechenwerte.kalkulation; lernwissen 2 Muster. Logik getestet mit Zonen-Datei (Leitermayergasse Zone 2, Kagran 1, Stammersdorf 3); Live-Abruf der Stadt im Container nicht testbar (Proxy).
- 29.11. Live-Rechner v417 + maske.js: Maske Typ L50 läuft für jedes Grundstück mit Bauland W/WGV/GB/GBGV + BK I–V. Eingänge: Kataster (Fläche, Umfang), Stadt-Daten (Widmung/BK Straßentrakt), Planleser im Browser (Front, Trakttiefe, Straßenbreite, Abtretung). 3 Skizze (Schnitt aus Geschoßzahl + GH) · Alles „vorläufig“ mit Hinweisliste (Plan nicht geprüft, Hof als G angenommen, 2 DG, BB nicht gelesen, Ecke, GV, Schutzzone, Stellplatz-Zone). Trakttiefe fehlt → Eingabefeld. Test H4-Eingänge: GIK 5 513 039 (Seite 5 516 584, −0,06 %), Rendite 3,86 % (3,85 %). Noch nicht automatisch: BB, Geschoßzahl/Höhe aus Plan, Eckgrundstück 2 Fronten, Hofwidmung aus Plan.
- 29.11. BB-Schritt in der Maske (v418): Plandokument-Nr. über SCHNITTMUSTEROGD (Punkt im Bauplatz); erfasst in plandokumente/bb_texte.json (8 PD) → Abschnitt „1 Besondere Bestimmungen“ mit Texten (gelb: Zuordnung je Teil im Plan prüfen); sonst roter Hinweis „BB NICHT geprüft“. Noch nicht automatisch: BB-Fläche je Teil (Georeferenz Vektor-PD nur 8166/6832), BB-Wirkung in der Rechnung, Register für die übrigen ~20 Plan-PDFs.
- 29.11. BB-Register auf 20 PD: + 12 Vektor-PD (7650, 7740, 7869, 7912, 7964, 7996, 8033, 8166, 8216, 8378, 8399, 8485), BB-Texte automatisch aus dem digitalen Text-PDF der Stadt (1 Beleg, wortgetreu; Feld „belege“). Fehlende Pläne/Texte vom Mac-Terminal geholt (~/qe_planbilder/plandokumente/vektor, nicht im Repo). Alle 5 neuen Pläne Vektor (678–3 864 Wörter). Noch nicht automatisch: Lage der BB-Flächen je Teil (Georeferenz), BB-Wirkung in der Rechnung.
- 29.11. v420: BB-Flächen live (plandokumente/bb_flaechen.json, Teil B Terminal: 8 von 12 Vektor-PD georeferenziert, rms 0,07–0,29 m; 7650/7869/7912/7964 offen). Plandokument je Adresse jetzt über Plangebiet (statt toter SCHNITTMUSTEROGD), Stadt nur Ersatz. BB-Anteil je Grundstück aus Punkten im Bauplatz; Wirkung „keine (unterirdischen) Gebäude“ (grün, ohne Bedingung) mindert Garagenfläche; übrige Wirkungen roter Hinweis. Test Kataster: 678/8 → PD 8166 BB1 6 %, 678/11 72 %, 678/12 100 % (Register 678/12 BB1 168,4 m² ganz).

## 29.11. Rechner v4 „Gesetzbuch“ (Zweig rechner-gesetzbuch, nur lokal)
- maske.js neu: Residualwert in drei Verwertungen (R141, R142, R158), Gliederung Menü residual 1–9 (R156), jede Zeile mit Regel-/GB-Nr., Regel-Check je Lauf (A15, 113 Einträge). Gesetzeswerte nur aus `daten/gesetzbuch.json` (A17), Preise aus `daten/markt/`. Fehlt eine Datei → rot, keine Rechnung.
- Kurs-Modus (Kurs-Parameter): 120 von 120 Werten – L50 40 von 40 (GIK 3.729.679, Rendite 3,13 %), Cäsargasse Var. A/B (Trakt 351, § 75(5) 26 m², NF 1.713 / 1.956), Gerstl, Z6, G8, T21, Y7, N20. Gerstlgasse ± 0,03 m² (Kurs-Summenfehler 58,53 ↔ 58,50).
- Alliiertenstraße 12 gegen eck_calc.py: Flügel, BGF und Umfang je Ebene ± 1 % (größte Abweichung 0,77 %). Geltend: 2 Stiegenhäuser, RG-Faktor 78,1 %.
- 234 Bauplätze PD 8166: Vorlage = zuordnung_neu.json 234 von 234 (T47 136 · L50 40 · G8 40 · T21 10 · keine/offen 8 → orange, keine Rechnung), 0 NaN/negativ. Investor und Halten tragen bei allen 226 keinen Grundpreis → Frage an Eduard.
- Behoben: Zins-Eingabe „2.85“ = 2,85 % (vorher 285 %), ÷ 2,90 statt ÷ 3, DG aus Umriss, § 75(4) alle Bauklassen, Pflicht ohne Balkone × Zone, Ausgleichsabgabe 16.320 €.
- Noch nicht automatisch: Dachwert live (ohne Server 0 DG), Ecke live, Hoftrakt nur vereinfacht, €-Sätze der Pflicht-Kostenzeilen, EG-Aufteilung R124.
- Prüfstand unverändert 116 grün / 12 rot / 62 offen. Bericht: ~/qe_planbilder/stand_rechner.md.
- 29.11. FIX1 (Eduard 22:25): R162 Investor = Bruttojahresmiete ÷ Rendite · R163 Halten ohne Vermarktung/Gewinn + Rendite auf EK · R133 Keller 25 + 3,78 m² je Stiegenhaus · R190 Vorbelegung. Bei Grundwert 0 echte GIK + Zeile Fehlbetrag; Prozent/€ gerundet; § 75(5) bei Schutzzone an nur einer Front gelb. Rechenfehler behoben: gemeinsame Wand aneinanderliegender Flügel zählte doppelt. 234-Lauf: Grundwert > 0 Endkunde 226 · Investor 47 · Halten 226; Faktor außerhalb 72–78 % bei 68 (3 Ursachen, fehlende Regeln → REGELN_OFFEN). Kurs-Modus 120 von 120, Prüfstand 116 / 12 / 62.
- 29.11. FIX2 (Eduard 22:30/22:40): R113 E15 ohne Plandokument-Wert DG nach Gesetz-Standard (45°, 4,5 m) gelb · R130 E16 errechneter Faktor gilt, Band nur Hinweis · R149 E17 Aufzug je Baukörper (Hoftrakt eigenes Stiegenhaus, ohne Pflicht kein Lift/Schacht/Vorplatz) · R158 E18 Empfehlung nur Endkunde ↔ Investor, Halten separat. 234-Lauf: Straßentrakt Lift 226 von 226; Hoftrakte: Lift 18, Stiegenhaus ohne Lift 116, eingeschoßig 5; Faktor-Hinweis bei 128 (80 davon Hoftrakt mit eigenem Stiegenhaus). Kurs-Modus 120 von 120, Prüfstand 116 / 12 / 62. Live v421 nach Eduards OK (mit EHL-Daten).
- 29.11. FIX3 v422: Beispielseite Hochstettergasse 4 ohne eigene Rechnung – alle Zahlen aus maske.js (eingebettet mit den Eingaben des Live-Rechners per Nachricht, eigenständig aus eingang.json); Stil des Rechners in maske.css. Faktor-Hinweis (R130) je Baukörper: Straßentrakt 149 im Band / 47 darunter / 30 darüber, Hoftrakte 25 / 23 / 45. Baustein E6 zeigt den Gesetz-Standard. Kurs-Modus 120 von 120, Prüfstand 116 / 12 / 62.
- 30.11. FIX4 v423: R191 Vektor vor Raster – daten/vektor/pd8166.json (234 Bauplätze, 157 KB, nur Eingaben des Rechners, gebaut mit tools/rechner/vektor_bauen.mjs); start.js nimmt den Eintrag über KG + Grundstücksnummern (Fläche ± 2 %), sonst Raster-Leser mit gelbem Hinweis „gemessen, nicht aus Plan (± 0,3 m)“. Mit Vektor: Ecke mit beiden Fronten, PD-Dachvorgabe. R182 neu (E19): DG 2,50 + 0,40, oberstes + 0,60 → 48 von 226 Bauplätzen mit mehr DG. R192: Beispielseite leitet bei direktem Aufruf auf die Startseite (?adresse=), eingang.json entfernt. Vektor-Datei = Pakete 234 von 234, Kurs-Modus 120 von 120, Prüfstand 116 / 12 / 62.
- 30.11. FIX5 v425: R193 Zuordnung Vektor ↔ Live-Bauplatz als Funktion vektorTreffer() in maske.js (Plan-Grundstücke enthalten, Fläche ± 5 %); gerechnet mit der Planfläche, Grundbuchfläche als Hinweis-Zeile (über 2 % gelb). Darwingasse 3 ohne Ergebnis: Ursache war die Bedingung „Rechner nur, wenn die Seite kein bebaubar zeigt“ – die Meldung „Stadt-Daten werden geladen“ blieb stehen; jetzt läuft der Rechner für jeden Bauplatz (R152). Live-gleicher Testlauf 234: 221 mit Ergebnisblock aus dem Vektor-Eintrag, 5 ohne Vektor-Treffer (Fläche > 5 %, Raster-Leser), 8 ohne Rechnung (keine Vorlage). Skizze Gebäudehöhe der Beispielseite wird aus den Rechnerwerten gezeichnet (schnitt(), R182 neu). Kurs-Modus 120 von 120, Prüfstand 116 / 12 / 62.
- 30.11. FIX6 v426 (Eduard 09:15): R194 bei Vektor-Treffer entfällt die Karte „bebaubar höchstens“ · R193 über 5 % trotzdem Vektor mit rotem Hinweis · R195 ohne Kursbeispiel nach Gesetz gerechnet (gelb), Hof-Bauland ohne Bauklasse bleibt unbebaut, ohne bebaubaren Bauteil Ergebnisblock ohne Zahl · R196 Skizze Gebäudehöhe je Flügel unter „3 Gebäudehöhe“. 234 live-gleich: Ergebnisblock 234 von 234 (Vorlage 226 · nach Gesetz 7 · ohne Baumasse 1; Vektor über 5 %: 5). Kurs-Modus 120 von 120, Prüfstand 116 / 12 / 62.
- 30.11. FIX7 (lokal, Push offen): R197 Bauplatz je Hausnummer – liegen mehrere Plan-Bauplätze in der Grundbuch-Einlage, zählt nur der mit der eingegebenen Hausnummer (Planfläche), Hinweis-Zeile „Einlage umfasst weitere Bauplätze“ statt rotem Flächenhinweis; kein eindeutiger Treffer → Raster-Leser. Offline-Abgleich mit Zusammenlegen nach Einlagezahl: 345 von 345 Hausnummern richtiger Plan-Bauplatz; 3 Einlagen mit mehreren Plan-Bauplätzen (EZ 4967, 2484, 2317). Pflicht-Ablauf (CLAUDE.md), Stop-Hook tools/hooks/ablauf_check.sh übernommen. Kurs-Modus 120 von 120, Prüfstand 116 / 12 / 62.
- 30.11. FIX8 v429 (lokal, Push durch Eduard): R197 im Kopf – bei Einlage mit mehreren Plan-Bauplätzen zeigt der Kopf den Plan-Bauplatz der Hausnummer (Planfläche, dessen Grundstücke), die Einlage als Hinweiszeile; Hinweis „Einlage umfasst weitere Bauplätze“ oben im Ergebnisblock (kopfEinlage() in start.js, html() in maske.js ?v=11). R198 Live-Prüfung als Skript tools/rechner/live_pruefung.mjs + live_adressen.json (7 Adressen, Soll aus Live v428): gegen lokalen Stand 7 von 7 grün. Kurs-Modus 120 von 120, 234 von 234, Einlage 345 von 345, Prüfstand 116 / 12 / 62. Noch nicht automatisch: Soll-Werte der Live-Prüfung werden von Hand nachgezogen.
- 30.11. FIX9 v430 (lokal, Push durch Eduard): R134 gemischte Stellplatz-Zonen = Mittelwert der Prozentsätze (GB-46; PD 8166: kein Bauplatz mit zwei Zonen) · R157 (4) Schutzzone nur an einer Front + andere Front durch § 75(4) niedriger → § 75(5) gerechnet, gelb „Auslegung (GB-43)“ (Kurs Cäsargasse Var. B geltend 26 m² je Geschoß; PD 8166: kein Fall) · R199 Gang statt weiterem Stiegenhaus nur bis 40 m Fluchtweg und nur bei mehr Netto (GB-44; 63 Bauplätze geprüft, Stiegenhaus-Zahl bei 0 geändert; Annahme: Gang über die ganze Traktlänge) · R200 Behindertenstellplätze ab 31 Stellplätzen (GB-45; 5 Bauplätze, je 1–2 Stellplätze weniger) · R193 Kopf: Planfläche ↔ Grundstücksverzeichnis über 2 % gelbe Karte (kopfFlaeche() in start.js). daten/gesetzbuch.json um GB-41–GB-46 ergänzt. Kurs-Modus 120 von 120, 234 von 234, Einlage 345 von 345, Live-Skript lokal 7 von 7, Prüfstand 116 / 12 / 62. Noch nicht automatisch: Bauplatz teils ohne Zonen-Layer (Am Tabor 5) bleibt bei der einen Zone.
- 30.11. FIX10 v431 (lokal, Push durch Eduard): R200 Abzug je Behindertenstellplatz nur die Mehrfläche 5 m² (GB-45 neu: Standard 2,50 × 5,00 m) – 5 Bauplätze, Stellplätze wieder wie vor FIX9 bis auf Am Tabor 20-22 (124 → 123) und Lessinggasse 14 (68 → 67) · R199 Stichgang (ein Stiegenhaus) höchstens 15 m ab Wohnungstür (GB-44) – Stiegenhaus-Zahl bei 0 von 234 geändert · R134 Teil ohne Zonen-Layer zählt mit 100 % in den Mittelwert, gelb – Am Tabor 5: 70 → 85 %, Pflicht 21 → 26 (59 Stellplätze, Grundwert unverändert); daten/vektor/pd8166.json neu gebaut (1 Eintrag geändert). Kurs-Modus 120 von 120, 234 von 234, Einlage 345 von 345, Live-Skript lokal 7 von 7, Prüfstand 116 / 12 / 62. Noch nicht automatisch: Teil ohne Zonen-Layer wird nur aus dem Vektor-Paket erkannt, nicht im Raster-Weg der Live-Seite.
- 30.11. FIX11 v432 (lokal, kein Push – M34): daten/gesetzbuch.json vollständig = GESETZBUCH.json der Aufsicht (46 Einträge, GB-22 nachgezogen), Abgleich `node tools/rechner/test.mjs gb` meldet 0 Unterschiede; Aufzug liest ab_geschosse_ueber_zugang und je_baukoerper aus GB-22 (Ergebnis unverändert) · R134: Fläche ohne Zonen-Layer zählt ab 5 % des Bauplatzes als „ohne Layer“ (100 % im Mittelwert, gelb) – Vektor-Weg über die Zonen-Deckung des Pakets, Raster-Weg über die Punkte im Bauplatz; PD 8166: 6 Bauplätze neu (Deckung 92,0–94,8 %), Zone 70 → 85 %, Pflicht +2 bis +7 · daten/vektor/pd8166.json mit paketstand 2026-11-29 und gebaut getrennt. Kurs-Modus 120 von 120, 234 von 234, Einlage 345 von 345, Live-Skript lokal 7 von 7 (1. Lauf: ein einmalig fehlgeschlagener Abruf), Prüfstand 116 / 12 / 62. Noch nicht automatisch: Raster-Weg mit „ohne Layer“ an keiner Adresse mit Rechnung belegt.
- 30.11. FIX12 v433 (lokal, kein Push – M34): R134 zurückgenommen (M35) – Fläche ohne Zonen-Layer ist eine Datenlücke, keine Zone: zählt nicht in den Mittelwert (weder 100 % noch 5-%-Schwelle), nur gelbe Zeile „x % der Fläche ohne Zonen-Layer – nicht gerechnet“; ZONE_OHNE_MIN und „ohne = 100 %“ aus FIX10/FIX11 entfernt (Vektor- und Raster-Weg). Die 7 Bauplätze wieder Zone 1 = 70 %, Pflicht und Ablöse wie v430 (Am Tabor 5: Pflicht 21). Verworfen (mit Grund): „Teil ohne Zonen-Layer = 100 % im Mittelwert“ – die Lücken liegen in Hof-/G-/Grünland-Teilen derselben Liegenschaft. Bleibt aus FIX11: Gesetzbuch-Abgleich 0 Unterschiede, GB-22 aus der Datei, Paketstand 2026-11-29. Kurs-Modus 120 von 120, 234 von 234, Einlage 345 von 345, Live-Skript lokal 7 von 7, Prüfstand 116 / 12 / 62.
- 30.11. FIX13 v434 (lokal, kein Push – M34): R134 gelbe Zeile „x % der Fläche ohne Zonen-Layer“ erst ab 5 % (ZONE_OHNE_ZEIGEN, nur Anzeige) – 113 → 7 Bauplätze; Vektor-Datei: Zonen-Anteil auf 3 Stellen (Am Tabor 5 24,9 %); R198: live_pruefung.mjs schreibt das Ergebnis zusätzlich nach ~/qe_planbilder/rechner_test/live_pruefung_letzte.md (Uhrzeit, Ziel lokal/live, Version, Tabelle, GRÜN/ROT je Adresse, Fehler mit Adresse). Rechnung unverändert. Kurs-Modus 120 von 120, 234 von 234, Einlage 345 von 345, Gesetzbuch-Abgleich 0, Live-Skript lokal 7 von 7, Prüfstand 116 / 12 / 62.
- 30.11. FIX14a v435 (lokal, kein Push – M34): Darwingasse 2–10 (PD 6832, Scan, Raster-Weg). Befund: die „falsche Widmung“ kommt nicht aus dem Leser, sondern aus GENFLWIDMUNGOGD – die Stadt führt die G-Fläche im Blockinneren unter dem Code W IV (164–191 m² ↔ Eduards G 147–191 m²), die Seite zeigte das als „Widmung Hoffläche W IV“ (Tatsache). R201 gebaut: Kopf zeigt Stadt-Widmung gelb „(nicht bestätigt) · laut Stadt-Daten (generalisiert) · x m²“, Hof-Zeile heißt „Stadt-Fläche im Hof“; Raster-Rechnung: Grundwert „(unsicher – Plan prüfen)“ + gelber Absatz; Stadt-Bauland im Hof ↔ Annahme „Hof = G“ = Widerspruch rot, Hof-Teil nicht im Grundwert. Live-Skript: 5 Adressen mit Feldvergleich gegen Eduards Wahrheit (grün 0 · gelb 13 · rot 2: W II g im Hof von Nr. 6 und 8 nicht gerechnet), Wiedergabe aufgenommener Stadt-Antworten (QE_HAR, nur lokal). Kein allgemeiner Leser-Fehler behoben (G und Bauweise werden im Scan nicht gelesen – eingefroren). Noch nicht automatisch: G/Bauweise/Hof-Bauteile aus Scan-Plandokumenten; Trakttiefe Darwingasse 14 gemessen 33,8 m (unplausibel), Darwingasse 12 ohne Trakttiefe. Kurs-Modus 120 von 120, PD 8166 0 Unterschiede, Prüfstand 116 / 12 / 62.
- 30.11. FIX14a Teil 5 (v435 lokal, kein Push – M34): R202 Anzeige je Teil vollständig. Ursache: der Kopf zeigte auch bei Vektor-Treffer nur die generalisierten Stadt-Daten (Code ohne Bauweise/Höhe/%, eine Stadt-Fläche je Code → Hof-Teile zusammengefasst, G BB als „W I“). Jetzt: daten/vektor/pd8166.json trägt je Bauplatz „teile“ (Plantext, %-Angabe, bebaubar höchstens, BB, m², Trakttiefe je Front; 157 → 224 KB), planZeilen() in maske.js, kopfPlan() in start.js ersetzt die Stadt-Zeilen: z. B. Darwingasse 19 „Straßentrakt W IV g · Trakttiefe 14,00 m“, „Hof 1 G BB1“, „Hof 2 W I 6,5 m g [40 %] · höchstens 27,6 m² bebaubar“; grün nur bei Plan = Stadt-Code (Ampel des Pakets). Anzeige-Wahrheit Eduard: 15 von 15 Zeilen (7 Adressen PD 8166) erfüllt; Darwingasse 14 liegt in PD 6832 (Scan) → kein Planinhalt, rot. Rechnung nutzte Höhe 4,5 / 6,5 m und [40 %] schon (Nr. 21: 71,9 m²) – unverändert. Noch nicht automatisch: Planinhalt je Teil für Scan-Plandokumente.
- 30.11. INVENTUR (kein Rechner-Code): Plandokument-Liste ganz Wien über WMS GetFeatureInfo SCHNITTMUSTEROGD (Kachel mit einem Bildpunkt, 56 Abfragen): 1 636 Nummern / 2 060 Objekte, keine Geometrie (Fläche/Bezirk je Plan nicht lieferbar). Typ am PDF (49 Stichproben, R62): Kundmachung ab 27.07.2006 Vektor (13 von 13), davor Scan (33 von 36; 2 alte Vektor-Ausnahmen PD 7590, 7623) → Vektor 890 · Scan 746 nach Anzahl; nach Fläche grob Vektor 34 % · Scan 55 % (69 Punkte). INSPIRE Planned Land Use erneut geprüft: nur HILUCS „Wohnen“ auf den Flächen der generalisierten Widmung – verworfen als Ersatz für Scan-Pläne (wie 26.11., R63). Werkzeuge tools/inventur/, Bericht ~/qe_planbilder/inventur/INVENTUR.md. Noch nicht automatisch: Fläche/Bezirk je Plandokument, Typ aller Pläne am PDF. Prüfstand unverändert 116 / 12 / 62 (kein Rechner-/Leser-Code geändert).
