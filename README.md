# Mökki · Winter in Lappland

[**Im Browser spielen**](https://trapanotto.github.io/moekki/) · [Steuerung](#steuerung) · [Technik](#technik)

Am See bei Inari steht ein Feuer unter der Kaffeekanne. Wer am Steg einen Fisch fängt, kann ihn zurücksetzen oder auf dem Holzofen Suppe kochen. Hinter der Anhöhe führt ein Pfad zur Waldhütte Kaarna. Dort kannst du die Nacht verbringen und auf Skiern ins Morgenlicht hinausfahren.

![Verschneiter Hof mit Sauna, Feuerstelle und Nordlicht](docs/winterhof.jpg)

[Schneemobil am Waldweg](docs/kelkka.jpg) · [Am Holzofen](docs/kalakeitto.jpg) · [Auf dem Weg nach Kaarna](docs/kaarna.jpg) · [Nordlicht am See](docs/kaamos.jpg) · [Blick von der Anhöhe](docs/hoehe.jpg) · [Rentiere vor bereiften Birken](docs/rentiere.jpg) · [Früherer Rundgang mit Spielton](docs/lichtgang.mp4) · [Entwicklung des Lichts](docs/vergleich/index.html)

## Spielen

Die beim Build erzeugte Einzeldatei `dist/Moekki.html` lässt sich direkt in einem PC-Browser mit WebGL 2 öffnen. Für einen frischen Checkout brauchst du Node.js ab 22.18 und npm.

```sh
npm ci
npm run build
npm run preview
```

Der Build erzeugt die Website in `dist` und die eigenständige HTML-Datei mit eingebetteten Bildern, Klängen und Schriften. `npm run dev` startet den Entwicklungsserver. Die Website funktioniert unter einem Unterpfad wie `/moekki/`. Der GitHub-Pages-Workflow veröffentlicht nur über `main`.

## Rund um den See

**M** öffnet die Wanderkarte. Eine kleine runde Karte zeigt beim Spielen immer die nächsten 48 Meter um dich herum, Norden ist oben. Schneemobil und Besorgungen außerhalb liegen als Punkte am Rand. Der grüne Pfeil zeigt deinen Standort und deine Blickrichtung. Gelbe Markierungen verbinden die Rastplätze über rund 436 Meter Weg. Breite rote Linien sind die gewalzten Schneemobilwege, zusammen rund 690 Meter. Die Runde beginnt am Hof, überquert im Südosten ein offenes Moor, führt hinter Kaarna vorbei und kommt über den Westhang zurück. Eine Abkürzung läuft durch den Sattel östlich der Anhöhe, ein eigener Weg führt bis zum Café in Koskela. Dreiecke markieren drei Schanzen neben den Wegen. Die blauen Punkte zeigen die Bootsroute.

- **Westen** · Am Kap steht ein offener Unterstand mit Blick auf den See. Hinter der Landzunge biegt ein Waldweg Richtung Kaarna ab.
- **Süden** · Folge dem mittleren Pfad bergauf. Vom Steinmann siehst du über die Dächer bis zur Leuchtfeuerinsel. Auf der Ostseite der Anhöhe beginnt der zweite Weg nach Kaarna.
- **Osten** · Hinter dem Wald liegt der Oststeg. Auf der Bank kannst du sitzen, Kaffee trinken und angeln. Auch mit dem Boot kannst du dort mit **E** anlegen.
- **Norden** · Steige am Hüttensteg ins Boot und rudere mit **W** geradeaus. Am Anleger drückst du **E**, um an Land zu gehen. Schau für die Rückfahrt auf das Boot, steig mit **E** ein und rudere nach Süden oder kehre direkt zur Hütte zurück, indem du auf dem Wasser zweimal **E** drückst. Schwimmst du statt zu rudern, bleibt das Boot liegen. In der nächsten Nacht rudert es ein Nachbar zurück. Neben der Tür des Leuchtturms hängt ein Kasten mit einem Gästebuch. Mit **E** schlägst du es auf und trägst einmal am Tag einen Satz ein. Manchmal antwortet jemand. In Kaarna steht heißer Tee auf dem Ofen, den du dir mit **E** eingießt. Auf dem Tisch liegt ein Hüttenbuch mit Zeilen früherer Gäste, zu denen nach und nach deine eigenen kommen.

- **Koskela** · Am Nordrand des Moors beginnt eine geräumte Straße und führt nach rund 150 Metern ins Dorf. An der Dorfstraße stehen Laden, Post, das Café Lumo und Wohnhäuser, auf dem Platz leuchtet eine Tanne, am Ende steht die Kirche. Alle Häuser außer den Scheunen stehen offen. Mit **E** klopfst du an und schließt die Tür hinter dir. Drinnen brennt der Ofen, die Bewohner schauen auf und erzählen etwas, wenn du sie mit **E** ansprichst. Im Café gibt es Kaffee, im Laden Joulutorttu, vor der Post hängt der Briefkasten, und im Kirchturm hängt das Glockenseil.
- **Nachbarn** · Niemelä liegt an der Straße nach Koskela, Rantala zwischen Oststeg und Moor, Aho am Westhang neben der Schanze. Wer anklopft, wird hereingebeten und bekommt etwas Warmes und eine Geschichte.
- **Besorgungen** · Wer Onni, Timo in der Post, Marja im Laden oder Kaisa Salo ein zweites Mal anspricht, wird um einen Gefallen gebeten. Mit **E** steckst du den Brief, das Paket, den Knochen oder die Socken ein und bringst sie zum Empfänger. Das Tagebuch nennt den Weg, die Wanderkarte zeigt ein kleines Paket am Ziel. Eine Lieferung führt mit dem Boot bis zum Leuchtturm. Sind alle fünf erledigt, wartet bei Kaisa ein Paar Wollsocken. Damit wirst du nach dem Baden doppelt so schnell warm.
- **Heiligabend** · Zwischen 16 und 23 Uhr geht Joulupukki mit seinem Sack die Dorfstraße entlang. Vor dem Café Lumo stehen zwischen 16 und 22 Uhr vier Sternsinger mit Papierkronen und einem leuchtenden Stern. Mit **E** singen sie „Ihr Kinderlein, kommet“. Vorn in der Kirche steht eine Orgel, auf der du mit **E** eine Strophe von „Stille Nacht“ spielst. Nördlich der Kirche brennen auf dem Friedhof an jedem Grab Kerzen. Am Stein für die, die anderswo liegen, kannst du selbst welche anzünden.
- **Saunatonttu** · Kochst und isst du auf dem Kamin Haferbrei, bleibt eine zweite Schale übrig. Stell sie mit **E** auf die Schwelle der Sauna, unter das Fenster, und geh. Der Hauskobold kommt nach etwa zwei Stunden, aber nur, wenn niemand in der Nähe ist. Danach führen winzige Spuren in den Schnee, und neben der leeren Schale steht etwas für dich.
- **Schneemann** · Links vor der Hütte liegt eine kleine Schneekugel. Mit **E** fasst du sie an und schiebst sie durch den Schnee. Sie wächst mit jedem Schritt, wird schwerer und zieht eine Spur. Ist sie dick genug, stellst du sie ab, wo der Schneemann stehen soll. Danach rollst du Bauch und Kopf und holst Gesicht, Arme, Schal und Mütze.
- **Schneebälle** · Mit freien Händen drückst du draußen mit **F** einen Schneeball und wirfst ihn mit dem nächsten **F**. An Wänden bleibt er kleben. Triff Niilo am großen Weihnachtsbaum, er wirft zurück.

## Dein erster Abend

Auf der Kommode am Fenster liegt eine kleine Ablage zwischen Kerzen und Zeitung. Schau auf das Tablett und drücke **E**, um die Handschuhe auszuziehen. Mit **E** ziehst du sie dort wieder an. Auf den ersten Schritten hinter der Tür fällt der Schnee von den Sohlen. Ein brennender Ofen lässt die Spuren schneller schmelzen.

1. **Kaffee am Feuer** · Schau zur Kanne und drücke **E**. Sobald das Wasser kocht, mahlst du mit **E** die Bohnen. Warte, bis der Kaffee gezogen ist. Mit **E** schenkst du ein, mit **F** trinkst du. Die Wassermenge der Sauna bleibt unangetastet.
2. **Holz und Sauna** · Spalte vor der großen Hütte Holz. Lege am Ofen ein Scheit ein, entzünde es und schließe die Saunatür. Fülle am Steg den Eimer. Bei 60 °C kannst du mit der Kelle aufgießen und den Birkenquast verwenden. Er vertreibt die Kälte sofort, und danach frierst du eine Weile langsamer. Gehst du aufgeheizt hinaus in den Schnee, dampft die Haut. Über die Leiter gelangst du ins kalte Wasser. Du kannst auch mit Anlauf vom Steg springen. Schwimm mit **W A S D** und steig mit **E** an der Leiter oder an einem flachen Ufer aus. Die Anzeige „Kälte“ steigt nach und nach. Ist sie voll, rettest du dich auf den Steg. Am Feuer und in der Sauna wärmst du dich wieder auf. Ein Schluck heißer Kaffee hilft sofort. Nach einer Mahlzeit frierst du im Wasser fünf Minuten lang langsamer, nach Fischsuppe um 40 Prozent und nach Haferbrei um 20 Prozent.
3. **Angeln und kochen** · Setz dich mit **E** am Hüttensteg oder Oststeg hin. Wirf mit **R** aus und drücke **R**, wenn die Pose untertaucht. Halte **R**, um den Fisch einzuholen, und lass los, sobald er zieht. Zu viel Zug lässt die Schnur reißen. Bleibt sie zu lange schlaff, löst sich der Fisch. Entscheide am Fang mit **R** oder **F** über Freilassen oder Mitnehmen. Nach 18 Sekunden lässt du den Fisch von selbst frei. Das Fangbuch im Tagebuch zählt Barsche, Forellen und Maränen und merkt sich jeweils die größte Länge. Im Topf auf dem brennenden Holzofen kannst du Fischsuppe oder Haferbrei zubereiten. Mit **E** am Topf rührst du um und verkürzt die Garzeit. Von allein ist das Essen nach 22 Sekunden über der Flamme fertig. Drücke dann **E** und iss aus der Schale.
4. **Übernachten** · Am Bett der Seehütte oder in Kaarna kannst du bis 09:00 Uhr schlafen oder bis 18:00 Uhr ruhen. In der Grundeinstellung entspricht eine Stunde aktiver Spielzeit einem ganzen Tag. Unter **Einstellungen → Zeitverlauf** kannst du den Abend auf die doppelte oder vierfache Dauer verlängern. Die Wanduhr, der Himmel und die Wetterfronten folgen dieser Einstellung. Kochen, Heizen und Gehen behalten ihr Tempo. Öfen brennen weiter, Kaffee kühlt ab und Schnee füllt alte Spuren. Unter **J** stehen Tag, Uhrzeit und Temperatur.

## Holz und Wärme

Die Seehütte hat neben dem Wohnraum mit Bett und Esstisch eine Wohnecke mit Bücherregal, Leselampe und Sofa. Schau auf das Sofa und drücke **E**, um dich mit Blick auf den See zu setzen.

Die Seehütte kühlt aus, wenn der Kamin nicht brennt, bei offener Tür besonders schnell. In der Hütte stehen Temperatur und Holzvorrat oben links. Unter 9 °C siehst du drinnen deinen Atem, und die Scheiben vereisen.

1. **Spalten** · Neben dem Hackklotz liegen anfangs fünf Stammstücke. Jedes ergibt zwei Scheite. Liegt noch eines bereit, stellst du es nach dem Schlag gleich auf den Klotz.
2. **Holz holen** · Ist der Vorrat aufgebraucht, fährst du mit dem Schneemobil in den Wald und fällst mit der Axt (**X**) einen Baum. Steht das Schneemobil höchstens elf Meter entfernt, lädst du die Stammstücke mit **E** auf. Es trägt sechs Stück. Steig in der Nähe des Hackklotzes ab, dann werden sie abgeladen.
3. **Holzkorb füllen** · Schau auf den Ständer neben dem Kamin und drücke **E**. Du legst alle Scheite hinein oder nimmst mit leeren Armen bis zu vier heraus. Er fasst 14.
4. **Warm schlafen** · Beim Schlafen legt der brennende Kamin aus dem Korb nach. Ein Scheit hält nachts anderthalb Stunden. Für die Nacht von 18:00 bis 09:00 Uhr reichen zehn. Am Bett steht, wie lange das Holz reicht. Eine Nacht in Kaarna verbraucht kein Holz aus der Seehütte. Kaffee in der Tasse wird über Nacht kalt. Geht das Feuer aus, wachst du durchgefroren auf und rennst langsamer, bis du dich aufgewärmt hast.

Das Tagebuch (**J**) zeigt deine Vorräte und schlägt vor, was als Nächstes ansteht. Es sammelt 59 Augenblicke. Was du noch nicht erlebt hast, steht blasser in der Liste. Jeder neue Eintrag meldet sich kurz am oberen Bildrand.

Setz dich aufs Sofa oder ans Fenster und schlag mit **R** ein Buch auf. Sechs kurze Kapitel liegen bereit. Mit **R** oder den Pfeiltasten blätterst du um. Hast du Kaffee dabei, trinkst du mit **F** beim Lesen einen Schluck.

Vor der Hütte liegt ein erster Ring aus Schneebällen. Mit **E** schichtest du Ring um Ring zu einer Lumilyhty, der finnischen Schneelaterne, und zündest zum Schluss die Kerze darin an.

## Gegenstände und Ausrüstung

Öffne mit **I** den Rucksack, wähle mit **1–4** einen Gegenstand und drehe ihn mit Maus oder Pfeiltasten. Mit **E** nimmst du ihn in die Hand. Schau auf einen freien Platz und stelle ihn mit einem kurzen Druck auf **G** ab. Die Hand lässt erst in der Nähe der Oberfläche los. Auf dem Tisch musst du Platz für Kerze, Geschirr und Bücher lassen. Falls du etwas verlegst, zeigt der Rucksack Entfernung und Richtung an.

**Freies Greifen** · Halte **G** für den Gegenstand in deiner Hand oder die **rechte Maustaste** über einem abgestellten Gegenstand. Bewege die Maus und verändere mit dem Mausrad den Abstand. Mit **Umschalt + Mausrad** drehst du ihn. Lässt du die Taste los, setzt die Hand den Gegenstand ab oder lässt ihn fallen. Beim Loslassen übernimmt der Gegenstand die Bewegung deiner Hand. Ein voller Eimer reagiert träger als eine Tasse. Mit **E** oder einem Linksklick gibst du ihm einen kleinen Schubs. Mit gedrückter **Umschalttaste** stößt du ihn kräftiger an. Kippen Tasse oder Eimer, schwappt Flüssigkeit über den Rand. **Q** bricht den Griff ab. Verschüttete Portionen sind verbraucht. Ein kurzer Druck auf **E** nimmt einen abgestellten Gegenstand wieder ins Inventar.

Am Nordrand des Moors, dicht an der Straße nach Koskela, wartet das Rentier Tähti mit einem Schlitten. **E** steigt ein, **W** lässt sie antraben, **S** hält sie an. Sie kennt den Weg um das Moor selbst, und du kannst dich unter dem Fell in Ruhe umsehen. Mit einer Handvoll Flechte trabt sie eine Runde lang schneller. Steigst du unterwegs aus, geht sie allein zu ihrem Schild zurück.

**X** öffnet die Ausrüstung. Auf der geräumten Straße bist du mit dem Tretschlitten, dem finnischen Potkukelkka, mehr als doppelt so schnell wie zu Fuß. Er gleitet nach dem letzten Tritt weiter, **A** und **D** lenken, **F** klingelt. Im Tiefschnee sinken die Kufen ein. Was du für jemanden mitnimmst, liegt auf dem Sitz. Im Schnee kannst du mit der Schaufel und **E** eine Spur räumen. Mit der Axt fällst du Fichten, Kiefern und Birken im Wald. Stell dich dicht vor den Stamm und schlag mit **E** zu, bis der Baum kippt. Er fällt von dir weg und meidet Hütten und Schneemobil. Entaste danach den liegenden Stamm und spalte die Stücke zu Brennholz. Der Stumpf bleibt stehen und wird mit dem Abend gespeichert. Die Bäume direkt am Hof und auf der Insel bleiben stehen. Abseits der Wege sinkst du in Stiefeln ein und kommst langsamer voran, Schneeschuhe tragen dich. Beim Skilaufen gleitest du nach dem Anschub weiter, bergab auch ohne Stockeinsatz. **S** bremst. Auf dem Steg und in den Hütten wechselst du automatisch zu Fuß.

![Kaffee im Gegenlicht des Hüttenfensters](docs/hands-cabin.jpg)

[Handschuhe ablegen](docs/handschuhe.jpg) · [Haferbrei umrühren](docs/haferbrei.jpg) · [Wassereimer tragen](docs/wassereimer.jpg) · [Die Schublade öffnen](docs/hands-drawer.jpg) · [Die Tasse über dem Tisch drehen](docs/hands-table.jpg)

## Mit dem Schneemobil auf die Anhöhe

Dreh dich am Start nach rechts. Beim Wegweiser steht ein rotes Schneemobil. Geh nah an den Sitz und drücke **E**. Die Instrumente leuchten auf, und die Zeiger schlagen einmal über die ganze Skala. Tacho, Drehzahlmesser und Tankuhr arbeiten mit, das Zählwerk dreht alle hundert Meter weiter, und der Schlüsselanhänger schwingt in den Kurven. Der Hang vor dir führt in Richtung Anhöhe. Mit **K** öffnest du die Wanderkarte. Ein roter Punkt zeigt den aktuellen Parkplatz. Die Wege sind vier Meter breit gewalzt, eben und ohne enge Kehren. Rote Kreuze stehen am Rand, Schilder an jeder Abzweigung. Auf dem festen Schnee greift die Raupe besser: Mit gedrückter **Umschalttaste** erreichst du dort rund 70 km/h, im losen Schnee weniger. Über die Schanzen neben den Wegen und über steile Kuppen im Gelände hebt das Schneemobil ab. Streifst du mit einer Kufe einen Baum, lenkt er dich ab. Bei einem frontalen Aufprall federt es zurück. An den Pfosten am Wegrand rutscht es vorbei. Das Tagebuch merkt sich deinen weitesten Sprung. An den Wegweisern „SUO“ am Ostufer und „METSÄ“ am Westhang startet eine Uhr. Unterwegs siehst du die laufende Zeit, deine Bestzeit und zwei Zwischenzeiten. Fahr ohne abzusteigen durch Moor und Wald bis zum anderen Ende, dann steht deine Zeit im Tagebuch. Halte dort kurz an, um auch den Rückweg zu messen. Der Browser speichert den Standort auch dann, wenn du den Abend während der Fahrt beendest.

![Blick über den beleuchteten Lenker zum Höhenweg](docs/lenker.jpg)

Beim Anfahren zeichnen die Kufen zwei Rillen und die Raupe eine breitere Spur in den Schnee. Beobachte beim Lenken, wie sich die innere Kufe stärker dreht. Wenn du wieder zu Fuß unterwegs bist, erscheinen deine Abdrücke erst, sobald du den Fuß vom Schnee gehoben hast. Eine frische Schneedecke lässt die Spuren allmählich verschwinden.

## Steuerung

Die Buchstabentasten lassen sich unter **Steuerung → Tasten belegen** tauschen. Die Tabelle zeigt die Standardbelegung.

| Eingabe | Aktion |
| --- | --- |
| WASD, Umschalt | Gehen und schwimmen, schneller gehen und schwimmen |
| Leertaste | Springen, auch vom Steg in den See |
| E mit der Axt | Baum fällen, entasten, Stamm spalten |
| E am Schneemobil | Aufsteigen oder im Stand absteigen |
| W, A, D, Umschalt auf dem Schneemobil | Gas geben, lenken, schneller fahren |
| Leertaste, S auf dem Schneemobil | Bremsen, mit S nach kurzem Halt rückwärtsfahren |
| Maus, Pfeiltasten | Blick bewegen. Ohne Mausfang mit gedrückter Maustaste ziehen |
| E, Linksklick bei Mausfang | Gegenstand benutzen, aufstehen, aus dem Wasser steigen oder zum Steg zurückkehren |
| Q | Handgriff vor dem entscheidenden Moment abbrechen |
| G, X | Gegenstand abstellen, Ausrüstung wählen |
| G oder rechte Maustaste halten | Gegenstand frei bewegen |
| Mausrad, Umschalt + Mausrad | Beim Greifen den Abstand ändern oder drehen |
| R auf dem Sofa oder am Fenster | Ein Buch aufschlagen |
| R auf der Saunabank | Aufguss |
| R, F beim Angeln | Auswerfen, zum Einholen halten, Fisch freilassen oder mitnehmen |
| H | Anzeigen ausblenden oder einblenden |
| W und S, A und D im Boot | Rudern und steuern |
| I oder Tab | Rucksack öffnen |
| 1, 2, 3, 4 | Brennholz, Wasser, Kaffee oder Laterne auswählen. Erneut drücken zum Verstauen oder Löschen |
| F, L, K | Trinken, Laterne, Ton |
| M | Wanderkarte öffnen und schließen |
| J | Tagebuch, Fotoalbum und Lageplan mit Standort |
| V | Kamera und Licht mit Vorschau öffnen oder schließen |
| P, Mausrad, Eingabetaste | Fotomodus umschalten, zoomen, PNG speichern |
| B, + und − im Fotomodus | Blende wechseln und Belichtung in Viertelstufen ändern |
| Esc | Pausenmenü mit Steuerung, Einstellungen und Neustart |

Auf dem Handy oder Tablet ziehst du links zum Gehen und rechts zum Umsehen. Je weiter du ziehst, desto schneller gehst du, am Rand rennst du. Der große Knopf unten rechts nennt, was du gerade tun kannst, etwa „Spalten“, „Einschenken“ oder „Einholen“. Daneben stehen nur die Knöpfe, die zur Situation passen. Auf dem Schneemobil lenkst du links und gibst rechts Gas. Schiebst du „Gas“ nach oben, fährst du mit voller Kraft. „Greifen“ hält einen Gegenstand frei in der Hand, bis du auf „Ablegen“ tippst. Laterne, Karte, Tagebuch, Foto und Ausrüstung öffnest du oben rechts über die drei Punkte. Im Fotomodus zoomst du mit zwei Fingern. Beim ersten Start ist auf solchen Geräten die Grafikstufe „Sparsam“ gewählt.

Mit **V** oder unter **Einstellungen → Kamera & Licht** stellst du die Weitwinkellinse, Schärfe, Belichtung und Körperbewegung ein. Während du die Werte im Spiel änderst, bleibt der Abend stehen. Auf dem Startbildschirm läuft die Szene weiter. Der Browser merkt sich die Einstellungen. **Standardwerte** stellt nur die Kamera und das Licht zurück.

Beim Anlaufen und Abbremsen federt die Kamera kurz nach. Beim normalen Gehen bleibt der Bildwinkel konstant. Die Körperbewegung steht standardmäßig auf 68 %. Bei 0 % verschwinden auch das Nachfedern und die Bewegungsunschärfe am Bildrand. Die Weitwinkellinse regelt auch die Abdunklung zum Bildrand. Bei 0 % sind alle geraden Linien unverzerrt. Wenn die Bildrate niedrig ist, kannst du Spiegelungen, indirektes Licht und Lichtstrahlen einzeln abschalten.

Auf „Hoch“ oder „Ultra“ mit HDR-Renderzielen spiegeln sich Fenster und Lichtquellen je nach Rauheit unterschiedlich deutlich auf Dielen, Metall und feuchten Oberflächen. Das Spiel nutzt dafür die im Bild sichtbaren Flächen. Am Bildrand blenden diese Reflexe weich aus. Auch die zusätzliche Aufhellung durch nahe Oberflächen, die automatische Lichtanpassung, Lichtstrahlen und Blendensterne setzen „Hoch“ und HDR-Renderziele voraus. Ohne HDR bleiben die manuelle Belichtung, Körperbewegung, das indirekte Licht und die Seespiegelungen einstellbar.

**Zeitliche Glättung** verrechnet aufeinanderfolgende Bilder, damit Zweige, Kanten und Glanzlichter nicht flimmern. **Bewegungsunschärfe** verwischt schnelle Schwenks und Fahrten wie eine Filmkamera. Bei 0 bleibt jedes Bild scharf. Beide Einstellungen setzen „Hoch“ und HDR-Renderziele voraus.

Im Fotomodus mit **B** die Blende öffnen und das Motiv in der Bildmitte anvisieren. Der Hintergrund wird weich. Die offene Blende setzt die Qualität „Hoch“ und HDR-Renderziele voraus. **+** und **−** ändern die Belichtung um bis zu zwei Stufen. Beim Verlassen des Fotomodus kehren Blende und Belichtung zum Ausgangswert zurück.

Mit **P** hältst du beim Angeln den Fang für ein Foto fest. **Eingabe** lädt die Aufnahme als PNG herunter und legt sie im lokalen Album ab. Öffne mit **J** das Tagebuch und wähle „Fotoalbum öffnen“. Mit den Pfeiltasten blätterst du durch die letzten zwölf Fotos. Sie bleiben bei einem neuen Abend erhalten. Falls der Browser die lokale Datenbank sperrt, stehen neue Bilder nur bis zum Neuladen im Album. Die PNG-Downloads bleiben davon unabhängig.

Mit leeren Händen hast du im Stand, beim Gehen und beim Sprinten freie Sicht, auch wenn du nach unten schaust. Nimmst du die Laterne in die Hand, schwingt sie beim Drehen nach. Die Finger greifen für Holz, Eimer und Tasse unterschiedlich zu. Die zweite Hand stützt einen schweren Eimer. Beim Greifen stabilisiert sich die Kamera. Im Freien siehst du auf der Grafikstufe „Hoch“ kleine Atemwolken. Im Fotomodus bleiben Hände und Atem ausgeblendet.

Der Browser speichert den Abend automatisch lokal nach Aktionen, regelmäßig beim Spielen und beim Pausieren. Der Abend beginnt auf dem verschneiten Hof. Links am Wasser steht die Sauna, rechts die Hütte, dazwischen brennt das Feuer. Beim Neuladen kehrst du zu diesem Aussichtspunkt zurück. Mit **Zum letzten Standort** kehrst du direkt an die letzte gespeicherte Gehposition zurück, auch auf der Insel. Das Boot liegt dann dort, wo du es festgemacht hast, und Axt oder Schaufel bleiben in der Hand. Fortschritt, Uhrzeit, Handschuhe, Türstellungen, Essen, Inventar, Füllstände und abgestellte Gegenstände bleiben erhalten. Auch Schneelast, Verwehungen, die Schmelzmulde am Feuer und der Vereisungsgrad des Ufers bleiben erhalten. Pfützen und nasse Fußabdrücke im Haus verschwinden beim Laden. Beim Fortsetzen aus der Pause bleibst du an Ort und Stelle. Die Einzeldatei und die Website haben getrennte Speicherbereiche. Ein neuer Abend ersetzt den Spielstand nach Rückfrage. Audio startet erst nach einer Eingabe. Unter Einstellungen kannst du das Gehtempo von 65 bis 135 Prozent anpassen und über „Kamera & Licht“ die Körperbewegung regeln. Eine zuvor ausgeschaltete Kopfbewegung bleibt beim ersten Start der neuen Version ausgeschaltet.

Das Wetter wechselt im Lauf des Abends. In klaren Nächten bricht das Nordlicht einmal zwischen neun und zwei Uhr auf: Für gut eine Minute laufen grüne Vorhänge mit rosa Saum über den ganzen Himmel. Unter **Einstellungen → Wetter** kannst du auch „Sternenklar“, „Schneefall“ oder „Schneegestöber“ wählen. Der Schneeregler bestimmt die Niederschlagsmenge. Bei Neuschnee füllen sich Fußabdrücke langsam wieder. Aufgeworfener Pulverschnee verweht, und die Zweige senken sich unter der Schneelast. In flachen Buchten bilden sich bei anhaltender Kälte Eisschollen. Der Bootsweg bleibt offen. Zwischen den Fichten biegen sich Weiden und Gräser in den Böen. Wenn du den Eimer eintauchst oder das Ruder hebst, breiten sich im Spiegelbild der Nordlichter Wellenringe aus. Halte Ausschau nach dem Schneehasen am Ufer und dem Gimpel auf der Veranda.

In klaren Nächten stehen die hellen Sterne dort, wo sie um die Wintersonnenwende über Inari zu sehen sind. Der Himmel dreht sich mit der Uhrzeit um den Polarstern hoch im Norden. Behalte ein Sternbild kurz in der Bildmitte, dann erscheinen feine Verbindungslinien und sein Name. Acht lassen sich finden, vom Großen Wagen Otava bis zum Orion, der nur um Mitternacht tief im Süden über den Wald steigt. Das Tagebuch zählt mit.

## Technik

Die [eigene 3D-Engine](game/engine) verwendet WebGL 2 direkt. [Renderer](game/engine/renderer.ts), [Geometrie](game/engine/shapes.ts), [GPU-Puffer](game/engine/gpu.ts), [Beleuchtung](game/engine/glsl.ts) und [Renderziele](game/engine/targets.ts) sind Teil dieses Projekts. Für den Ton verwendet das Spiel Web Audio. Axtschläge und fallende Bäume hallen vom anderen Ufer zurück, solange der Wind schwach ist. Am See, im Moor und auf der Anhöhe bläst er stärker als zwischen den Bäumen, und bei Sturm summt er im Kamin. Die externen Laufzeitpakete liefern die zwei Schriftfamilien. Vite und TypeScript dienen dem Build.

Auf „Hoch“ durchläuft jedes Bild eine [HDR-Kette](game/world/film.ts). Vier [Rundumaufnahmen](game/world/environment.ts) im HDR-Format (draußen, Seehütte, Sauna, Kaarna) liefern Umgebungslicht und Spiegelungen. Das Spiel nimmt sie laufend in der eigenen Welt auf, daher folgen sie Tageszeit, Wetter und Feuer. Oberflächen verwenden Normalen- und Rauheitskarten. Danach folgen Umgebungsverschattung, Kontaktschatten, Höhendunst, [zeitliche Glättung und Bewegungsunschärfe](game/world/temporal.ts), Bloom und die ACES-Filmkurve. Bewegungsvektoren gibt es für starre Teile wie Schlitten, Hände und Werkzeug. Schwankende Zweige und die Beine der Tiere gehen nur über die Kamerabewegung ein.

Beim Laden zeigt ein Balken den Fortschritt in Prozent. Der Startbildschirm erscheint erst, wenn alle Oberflächen auf der GPU liegen und die ersten Bilder gezeichnet sind. Auf „Sparsam“ lässt die Engine winzige Objekte früher weg und erneuert die Seespiegelung nur in jedem zweiten Bild. Auf [Touchgeräten](game/device.ts) lädt sie die Texturen mit höchstens 1024 Pixeln Kantenlänge. Matrizen ruhender Objekte werden auf keiner Stufe neu berechnet.

Das Gelände entsteht in einem Web Worker, parallel zu Bilddekodierung und Shader-Kompilierung. Bei gesperrten Workern berechnet dasselbe Verfahren das Gelände im Hauptthread. Die Engine verwendet einen gemeinsamen Vertex-Shader für einzeln und mehrfach gezeichnete Oberflächen. Vor der ersten Interaktion lädt sie Geometrie und Texturen in kleinen Gruppen auf die GPU. Auf Geräten mit HDR und paralleler Shader-Kompilierung ist der Hof bereits mit seiner vollständigen Außenbeleuchtung spielbar, während die GPU die zusätzlichen Reflexionen und Lichtstreuung der Innenräume vorbereitet. Der Wechsel erfolgt zwischen zwei Bildern. Ohne parallele Kompilierung wartet der Start auf das vollständige Lichtprogramm.

Die Finger folgen den Griffpunkten an Henkel, Griff und Gefäßrand. Das Gewicht beeinflusst das Nachfedern des Handgelenks. Beim Loslassen übernimmt das Objekt die Drehbewegung der Hand. Streifende Stöße können Becher und Eimer kippen. Für das Verschütten zählt die Bewegung am Gefäßrand. Das Licht auf den Händen berücksichtigt Fenster, Feuer und die Fasern der Ärmel.

Die Bewegung von Hand, Kamera und gehaltenem Gegenstand wird zwischen den Simulationsschritten gemeinsam dargestellt. Die Gegenstände verwenden vereinfachte Kollisionskörper. Die Physik rechnet mit Teilschritten von höchstens 1/120 Sekunde. Bei ruhenden Objekten reicht eine gelegentliche Prüfung, bis sich beispielsweise eine Tür bewegt oder eine Stütze wegfällt.

Die vorberechneten Texturen für Strick und Leder sowie die statischen Lichtdaten liegen in `public`. Nach Änderungen an der Hütte, der Sauna, den Uferbauten oder den Textilvorlagen erzeugt `npm run bake` die vier Dateien erneut. Dazu dient derselbe Browser wie für die Spieltests. Mit `npm run bake -- --textiles` werden nur die Texturen erstellt. Ohne Unterstützung für die Dekompression oder bei beschädigten Raumdaten berechnet die Engine die Verdeckung beim Laden selbst.

## Prüfen

- `npm test` prüft Inventar, Handwechsel, Matrizen, Geometrie, Tierpfade, Wetterwechsel, Handgriffe, Spielregeln, Sichtlinien, Kollisionen, Zielauswahl, Baumkronen an den Gebäuden und Spielstände ohne Browser.
- `npm run test:browser` führt mit Playwright einen Rundgang mit den elf ursprünglichen Tagebucherinnerungen, Inselüberfahrt und Wanderwegen aus. Für reproduzierbare Wege steuert der Test die normale Bewegung in festen Schritten und verwendet Tastendrücke für die Aktionen. Er öffnet den Rucksack, dreht die Laterne, prüft die Pause und verstaut Holz. Nach dem Neuladen prüft er auch das Fotoalbum und die Senderwahl. Die Prüfschnittstelle gibt es nur im Entwicklungsmodus mit `?inspect`.
- `npm run test:stay` prüft Ausrüstung, Schnee, Möbel, Fischsuppe, Übernachten, Laden und beide Wege nach Kaarna. Der Test greift die Tasse mit der Maus, dreht sie, bricht ab, nimmt sie auf und hebt sie nach einem Schubs vom Boden auf. Mit der Umgebungsvariable `MOKKI_STILLS` als Zielordner entstehen dabei Bildschirmfotos.
- `npm run test:ride` prüft das Aufsteigen, den Fotomodus, die Fahrt, die Bremse, beide Spurarten und den gespeicherten Parkplatz.
- `npm run test:winter` prüft Handschuhe, Holzofen, Umrühren, den Griff am vollen Eimer, Verschütten und den gespeicherten Zeitverlauf in einem zweiten Browserdurchlauf.
- `npm run test:wood` fällt einen Baum, bringt das Holz mit dem Schneemobil zum Hackklotz, füllt den Holzkorb und prüft eine kalte und eine warme Nacht.
- `npm run test:touch` spielt auf einem simulierten Handy und prüft Ladebalken, Daumenstick, Umsehen, Ausrüstung, Pause und Hochformat.
- `npm run bench` misst nach dem Build den ersten Aufruf, das Neuladen und die Bildabstände in Millisekunden bei 1920 × 1080 in Edge oder Chromium. `npm run bench -- pfad/zum/alten/dist` misst zuerst den angegebenen Vergleichsbuild. Die Zahlen hängen von Grafikkarte, Treiber und Bildschirmfrequenz ab.
- `npm run test:dist` prüft nach dem Build den Unterpfad und die Einzeldatei bei abgeschaltetem Netzwerk. Die Browsertests verwenden unter Windows Edge. Auf anderen Systemen verwenden sie Playwright Chromium, installierbar mit `npx playwright install chromium`. `BROWSER_CHANNEL` kann den Browser wählen.

[Audit und Architektur](docs/AUDIT.md) · [Materialien und Prompts](docs/art.md) · [Klangquellen und Mischung](docs/audio.md) · [Menschen und ihre Lizenz](docs/people.md) · [Bedienoberfläche und Karte](docs/diary.jpg)
