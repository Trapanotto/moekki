# Mökki · Winter in Lappland

Ein frei begehbarer Winterabend am See bei Inari. An der Feuerstelle zieht Kaffee, von der Saunabank aus sieht man den See, und über dem Steg bewegen sich Nordlichter. Du kannst bleiben, so lange du möchtest.

![Mondlicht im Hof von Mökki](docs/start.jpg)

[Hof, Fensterlicht und See im direkten Vergleich](docs/vergleich/index.html) · [Kamera und Licht einstellen](docs/kamera.jpg) · [Leuchtfeuerinsel vom Wasser aus](docs/insel.jpg)

[Rundgang zum Steg mit Spielton · 17 Sekunden](docs/lichtgang.mp4) · [Wanderkarte](docs/wanderkarte.jpg) · [Gipfelblick](docs/hoehe.jpg) · [Am Kap](docs/kap.jpg) · [Oststeg](docs/oststeg.jpg)

[Frühere Fassung · Gang zum Steg mit Spielton](docs/spaziergang.mp4) · [Blick über den See](docs/see.jpg) · [Spiegelung beim Rudern](docs/ruder.jpg)

![Licht der Fenster und der Kerze auf den Holzdielen](docs/wohnlicht.jpg)

[23 Sekunden aus der ersten Rucksack-Version mit Spielton](docs/rucksack.mp4) · [3D-Inventar](docs/rucksack.jpg) · [Sturmlaterne](docs/laterne.jpg) · [Emailletasse](docs/kaffeetasse.jpg) · [Abend am Kamin](docs/wohnraum.jpg)

[Vorher und nachher im interaktiven Vergleich](docs/vergleich/index.html) · [41 Sekunden im Spiel mit Ton](docs/winterabend.mp4) · [Erster Rundgang](docs/rundgang.mp4) · [Startansicht](docs/start.jpg) · [Kaffee](docs/kaffee.jpg) · [Aufguss](docs/aufguss.jpg) · [Wohnraum](docs/huette.jpg) · [Schneegestöber](docs/gestoeber.jpg) · [Nordlichter](docs/pier.jpg) · [Blick nach oben](docs/himmel.jpg) · [Mondlicht am Steg](docs/mondlicht.jpg) · [Ruderboot](docs/boot.jpg)

[Rentierporträt](docs/portrait.jpg) · [Offene Blende am See](docs/barsch-fokus.jpg) · [Radio](docs/radio.jpg) · [Rentiere](docs/rentiere.jpg) · [Angelrute](docs/angeln.jpg) · [Barsch](docs/barsch.jpg) · [Fotoalbum](docs/fotoalbum.jpg)

## Spielen

Die gebaute Einzeldatei [dist/Moekki.html](dist/Moekki.html) lässt sich direkt in einem PC-Browser mit WebGL 2 öffnen. Für einen frischen Checkout brauchst du Node.js ab 22.18 und npm.

```sh
npm ci
npm run build
npm run preview
```

Der Build erzeugt die Website in `dist` und die eigenständige HTML-Datei mit eingebetteten Bildern, Klängen und Schriften. `npm run dev` startet den Entwicklungsserver. Die Website funktioniert unter einem Unterpfad wie `/moekki/`. Der GitHub-Pages-Workflow veröffentlicht nur über `main`.

## Rund um den See

Mit **K** öffnest du die Wanderkarte. Der grüne Pfeil zeigt deinen Standort und deine Blickrichtung. Die gelben Linien verbinden auf knapp 318 Metern die Rastplätze rund um die Hütte. An den Wegen stehen Holzpfosten mit einer ockerfarbenen Markierung. Die blauen Punkte führen vom Hüttensteg zum Anleger auf der Insel.

- **Westen** · Gehe am Rentierpfad nach rechts, wenn du von der Hütte in den Wald schaust. Auf dem Kap kannst du dich im offenen Holzunterstand mit **E** auf die Bank setzen.
- **Süden** · Folge dem mittleren Pfad bergauf. Vom Steinmann aus siehst du über die Dächer bis zur Leuchtfeuerinsel.
- **Osten** · Hinter dem Wald führt ein Steg in die Ostbucht. Auf der Bank kannst du sitzen und Kaffee trinken.
- **Norden** · Steige am Hüttensteg ein und rudere mit **W** geradeaus. Sobald „An der Insel anlegen“ erscheint, drücke **E**. Vom Anleger aus kannst du bis zum Leuchtfeuer gehen. Schau zur Rückfahrt auf das Boot, steig mit **E** ein und rudere nach Süden oder kehre mit **E** direkt zur Hütte zurück.

## Dein erster Abend

Spalte Holz vor der großen Hütte. Ein Scheit reicht für den Kamin und eines für den Saunaofen. Den Wassereimer findest du am Steg. Schließe die Saunatür, warte auf 60 °C und wähle die Kelle neben dem Ofen. Zum Abkühlen kannst du über die Leiter ins Wasser. Wer lieber draußen bleibt, kann am Feuer Kaffee trinken oder direkt mit dem Boot losrudern.

- **Im Rucksack** siehst du den Vorrat und kannst Holz, den Eimer, die Kaffeetasse und die Laterne von allen Seiten betrachten. Mit **I** oder **Tab** öffnest du ihn, mit **I** oder **Esc** schließt du ihn. Solange du im Rucksack bist, ruht der Abend. Wähle einen Gegenstand mit der Maus oder **1–4** aus, drehe ihn durch Ziehen oder mit den Pfeiltasten und nimm ihn mit **E** in die Hand. Leere Plätze verraten dir, wo es Nachschub gibt.
- **Beim Sammeln** nimmst du die neuen Vorräte direkt in die Hand. Brennt die Laterne, bleibt sie in deiner Hand und die Vorräte wandern in den Rucksack. Du kannst am Ofen Holz nachlegen und in der Sauna Wasser aufgießen, auch wenn du die Vorräte verstaut hast.
- **Am Steg** setzt du dich mit E an die Kante. R wirft die Angel aus. Wenn die Pose untertaucht, holst du die Schnur mit R ein. Mit R lässt du den Barsch zurück ins Wasser. Auch wenn du einen Biss verpasst, kannst du einfach sitzen bleiben und auf den nächsten warten.
- **In der Hütte** steht am Fenster neben dem Bett ein Radio. Mit E wechselst du von der Kantele zum Klavier und schaltest das Radio wieder aus. Wenn du die Hüttentür schließt, klingt die Musik draußen gedämpft.
- **Am südlichen Waldrand** weiden ein Rentier und sein Kalb. Bleib ein paar Schritte entfernt stehen und beobachte sie für einen Moment, um die Begegnung im Tagebuch festzuhalten.

| Eingabe | Aktion |
| --- | --- |
| WASD, Umschalt | Gehen, schneller gehen |
| Maus, Pfeiltasten | Blick bewegen. Ohne Mausfang mit gedrückter Maustaste ziehen |
| E, Linksklick bei Mausfang | Gegenstand benutzen, aufstehen, aus dem Wasser steigen oder zum Steg zurückkehren |
| R an der Stegkante im Sitzen | Auswerfen, einholen, Fisch freilassen |
| W und S, A und D im Boot | Rudern und steuern |
| I oder Tab | Rucksack öffnen |
| 1, 2, 3, 4 | Brennholz, Wasser, Kaffee oder Laterne auswählen. Erneut drücken zum Verstauen oder Löschen |
| F, L, M | Trinken, Laterne, Ton |
| K | Wanderkarte öffnen und schließen |
| J | Tagebuch, Fotoalbum und Lageplan mit Standort |
| V | Kamera und Licht mit Vorschau öffnen oder schließen |
| P, Mausrad, Eingabetaste | Fotomodus umschalten, zoomen, PNG speichern |
| B, + und − im Fotomodus | Blende wechseln und Belichtung in Viertelstufen ändern |
| Esc | Pausenmenü mit Steuerung, Einstellungen und Neustart |

Mit **V** oder unter **Einstellungen → Kamera & Licht** stellst du die Weitwinkellinse, Schärfe, Belichtung und Körperbewegung ein. Während du die Werte im Spiel änderst, bleibt der Abend stehen. Auf dem Startbildschirm läuft die Szene weiter. Der Browser merkt sich die Einstellungen. **Standardwerte** stellt nur die Kamera und das Licht zurück.

Beim Anlaufen und Abbremsen federt die Kamera kurz nach. Beim normalen Gehen bleibt der Bildwinkel konstant. Die Körperbewegung steht standardmäßig auf 68 %. Bei 0 % verschwinden auch das Nachfedern und die Bewegungsunschärfe am Bildrand. Die Weitwinkellinse regelt auch die Abdunklung zum Bildrand. Bei 0 % sind alle geraden Linien unverzerrt. Wenn die Bildrate niedrig ist, kannst du Spiegelungen, indirektes Licht und Lichtstrahlen einzeln abschalten.

Auf „Hoch“ mit HDR-Renderzielen spiegeln sich Fenster und Lichtquellen je nach Rauheit unterschiedlich deutlich auf Dielen, Metall und feuchten Oberflächen. Das Spiel nutzt dafür die im Bild sichtbaren Flächen. Am Bildrand blenden diese Reflexe weich aus. Auch die zusätzliche Aufhellung durch nahe Oberflächen, die automatische Lichtanpassung, Lichtstrahlen und Blendensterne setzen „Hoch“ und HDR-Renderziele voraus. Ohne HDR bleiben die manuelle Belichtung, Körperbewegung, das indirekte Licht und die Seespiegelungen einstellbar.

Im Fotomodus mit **B** die Blende öffnen und das Motiv in der Bildmitte anvisieren. Der Hintergrund wird weich. Die offene Blende setzt die Qualität „Hoch“ und HDR-Renderziele voraus. **+** und **−** ändern die Belichtung um bis zu zwei Stufen. Beim Verlassen des Fotomodus kehren Blende und Belichtung zum Ausgangswert zurück.

Mit **P** hältst du beim Angeln den Fang für ein Foto fest. **Eingabe** lädt die Aufnahme als PNG herunter und legt sie im lokalen Album ab. Öffne mit **J** das Tagebuch und wähle „Fotoalbum öffnen“. Mit den Pfeiltasten blätterst du durch die letzten zwölf Fotos. Sie bleiben bei einem neuen Abend erhalten. Falls der Browser die lokale Datenbank sperrt, stehen neue Bilder nur bis zum Neuladen im Album. Die PNG-Downloads bleiben davon unabhängig.

Mit leeren Händen hast du im Stand, beim Gehen und beim Sprinten freie Sicht, auch wenn du nach unten schaust. Nimmst du die Laterne in die Hand, schwingt sie beim Drehen nach. Die Finger greifen für Holz, Eimer und Tasse unterschiedlich zu. Im Freien siehst du auf der Grafikstufe „Hoch“ kleine Atemwolken. Im Fotomodus bleiben Hände und Atem ausgeblendet.

Der Browser speichert den Abend automatisch lokal nach Aktionen, regelmäßig beim Spielen und beim Pausieren. Der Abend beginnt auf dem verschneiten Weg mit Blick auf Steg, Sauna und Feuerstelle. Beim Neuladen kehrst du zu diesem Aussichtspunkt zurück. Fortschritt, Türstellungen und Inventar bleiben erhalten. Beim Fortsetzen aus der Pause bleibst du an Ort und Stelle. Die Einzeldatei und die Website haben getrennte Speicherbereiche. Ein neuer Abend ersetzt den Spielstand nach Rückfrage. Audio startet erst nach einer Eingabe. Unter Einstellungen kannst du das Gehtempo von 65 bis 135 Prozent anpassen und über „Kamera & Licht“ die Körperbewegung regeln. Eine zuvor ausgeschaltete Kopfbewegung bleibt beim ersten Start der neuen Version ausgeschaltet.

Das Wetter wechselt im Lauf des Abends. Unter **Einstellungen → Wetter** kannst du auch „Sternenklar“, „Schneefall“ oder „Schneegestöber“ wählen. Der Schneeregler bestimmt die Niederschlagsmenge. Bei Neuschnee füllen sich Fußabdrücke langsam wieder. Zwischen den Fichten biegen sich Weiden und Gräser in den Böen. Wenn du den Eimer eintauchst oder das Ruder hebst, breiten sich im Spiegelbild der Nordlichter Wellenringe aus. Halte Ausschau nach dem Schneehasen am Ufer und dem Gimpel auf der Veranda.

## Technik

Die [eigene 3D-Engine](game/engine) verwendet WebGL 2 direkt. [Renderer](game/engine/renderer.ts), [Geometrie](game/engine/shapes.ts), [GPU-Puffer](game/engine/gpu.ts), [Beleuchtung](game/engine/glsl.ts) und [Renderziele](game/engine/targets.ts) sind Teil dieses Projekts. Für den Ton verwendet das Spiel Web Audio. Die externen Laufzeitpakete liefern die zwei Schriftfamilien. Vite und TypeScript dienen dem Build.

## Prüfen

- `npm test` prüft Inventar, Handwechsel, Matrizen, Geometrie, Tierpfade, Wetterwechsel, Handgriffe, Spielregeln, Sichtlinien, Kollisionen, Zielauswahl, Baumkronen an den Gebäuden und Spielstände ohne Browser.
- `npm run test:browser` führt mit Playwright einen Rundgang mit allen zehn Tagebucheinträgen, Inselüberfahrt und Wanderwegen aus. Für reproduzierbare Wege steuert der Test die normale Bewegung in festen Schritten und verwendet Tastendrücke für die Aktionen. Er öffnet den Rucksack, dreht die Laterne, prüft die Pause und verstaut Holz. Nach dem Neuladen prüft er auch das Fotoalbum und die Senderwahl. Die Prüfschnittstelle gibt es nur im Entwicklungsmodus mit `?inspect`.
- `npm run test:dist` prüft nach dem Build den Unterpfad und die Einzeldatei bei abgeschaltetem Netzwerk. Beide Browsertests verwenden unter Windows Edge. Auf anderen Systemen verwenden sie Playwright Chromium, installierbar mit `npx playwright install chromium`. `BROWSER_CHANNEL` kann den Browser wählen.

[Audit und Architektur](docs/AUDIT.md) · [Materialien und Prompts](docs/art.md) · [Klangquellen und Mischung](docs/audio.md) · [Bedienoberfläche und Karte](docs/diary.jpg)
