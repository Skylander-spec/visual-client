# Visual Blood für Minecraft 26.3

## Spielen

1. Im Launcher **Profile → Neues Profil → Blood Beta** wählen.
2. Einen Namen vergeben und **Erstellen** wählen. Über **Starten** öffnet sich die Spielausgabe.
3. Beim ersten Start prüft der Launcher die Minecraft-Dateien und bereitet die Spielressourcen vor. Das kann einige Minuten dauern. Dafür benötigt er gegebenenfalls eine Internetverbindung und richtet Java 25 für den Export ein. Wer bereits aktuelle Visual-Rust-Ressourcen hat, kann sie direkt weiterverwenden.
4. Über **Einzelspieler** eine Welt anlegen oder über **Mehrspieler** einen kompatiblen Server auswählen. Für Online-Server gelten die Anmeldevorgaben des jeweiligen Servers.
5. In der Welt öffnet die rechte Umschalttaste das Visual-Menü. Mit **Esc** lässt es sich wieder schließen. **C** halten und mit dem Mausrad zoomen.

### Nachtsicht und Bildrate

Mit **rechter Umschalttaste → Nachtsicht** oder **N** im offenen Visual-Menü kannst du dunkle Flächen aufhellen. Das funktioniert in der kompakten und der großen Ansicht. Blood startet mit aktiver Nachtsicht. Rust bietet denselben Schalter zum Einschalten. Die Einstellung wird je Profil gespeichert. Ein aktiver Blindheits- oder Dunkelheitseffekt setzt die Aufhellung vorübergehend aus. Helle Bereiche bleiben erkennbar, und die Beleuchtung in der Welt bleibt unverändert.

Der Launcher setzt bei Blood nur fehlende Einstellungen für VSync und das FPS-Limit. Standardmäßig ist VSync aus und die Bildrate unbegrenzt. Bereits gewählte Werte bleiben bestehen. Unter den Grafikeinstellungen kannst du bei Bedarf wieder ein eigenes Limit einstellen.

Drücke im Spiel **rechte Umschalttaste → U** oder klicke oben auf die FPS-Anzeige. **FPS MAX** hebt das eingestellte Limit auf und schaltet VSync, erzwungenes FIFO und den Energiesparmodus des Spiels ab. Das funktioniert in beiden Menügrößen. Drücke erneut **U**, um die alten Werte wiederherzustellen. Waren noch keine Werte gespeichert, setzt der Schalter 240 FPS. Die Auflösung und die Sichtweite bleiben gleich. Eine höhere Bildrate kann den Stromverbrauch erhöhen. Das Display und der Grafiktreiber können die Ausgabe weiterhin begrenzen.

### Sichtweite im Spiel ändern

Mit **rechter Shift → V** öffnet sich die große Ansicht. Unten regelt **Details** den Bereich mit vollständigen Blöcken. Über **Ferne − / +** wechselst du zwischen den Fernstufen bis **MAX**. Unter **Grafik → Fernsicht** heißt die höchste Stufe **Weltgrenze**. Beide Einstellungen lassen sich unabhängig ändern. Mit **Esc** zurück ins Spiel.

Zum Betrachten einer weit entfernten Insel **C** gedrückt halten und das Mausrad drehen. Der Zoom vergrößert das anvisierte Gelände. Wenn du bereits die ganze Insel im Blick hast, zeigt stärkeres Zoomen Ausschnitte davon. Bei extremer Vergrößerung bleibt das Muster des End-Himmels im Hintergrund fein.

### Eine vorhandene Welt ausprobieren

Spiel schließen und am Rust-Profil **⋯ → Für Blood kopieren** wählen. Der Dialog erstellt ein eigenes Profil mit einer Kopie der Welten, Grafik- und Spieleinstellungen, Ressourcen- und Shaderpakete. Beide Kopien entwickeln sich unabhängig. Die Rückrichtung ist über **Für Rust kopieren** möglich. Achte auf ausreichend Speicherplatz für die Weltkopie.

Anmeldedaten des Launchers, das Laufzeitverzeichnis und installierte Mod-Pakete werden nicht in die Kopie übernommen. Java-Welten werden durch diese Funktion weder geöffnet noch konvertiert. Spielstände aus einer bereits gespielten Version vor großen Änderungen separat sichern.

### Kompatibilität

| Teil | Blood Beta |
| --- | --- |
| Spiel und Welten | Gemeinsame native Visual-Rust-Basis für Minecraft 26.3 |
| Gelände | Kompiliertes Blood-Modul für Nahsicht, Fernsicht, Ladeplanung und Sortierung bei Bewegung |
| Mehrspieler | Dasselbe Protokoll und dieselben Anmeldebedingungen wie Visual Rust 26.3 |
| Erweiterungen | Native `.hmod`-Pakete und passende native Shader. Java-Mods und Iris-Pakete benötigen ein kompatibles Java-Profil. |
| Einstellungen | Getrenntes Profil pro Ausgabe, gemeinsamer Bestand an vorbereiteten Spieldateien |

Rust und Blood verwenden denselben Sichtweitenregler und dieselbe Kamera. Für nahe Chunks sind 2 bis 64 einstellbar. Für das entfernte Gelände gibt es unter anderem 10.000 und 1.000.000 Chunks. Die höchste Stufe entspricht dem technischen Radius von 3.750.000 Chunks. Auf integrierten Grafikchips außer Apple greift wie in Rust die Grenze von 128 Chunks. Die Projektionsgrenze berücksichtigt die Flughöhe getrennt vom horizontalen Radius. Bei deaktiviertem Nebel bleibt der Blick auf die Inseln im End frei. Einschränkungen beim Eintauchen und durch Statuseffekte bleiben erhalten.

Die Fernsicht zeigt vereinfachtes Gelände außerhalb des nahen Chunk-Bereichs. Beim Zoomen wird ein schmaler Streifen um den Blickpunkt feiner berechnet. Das Nachladen kostet Zeit. In der Ferne bleibt die Darstellung vom verfügbaren Gelände und dem Detailgrad abhängig.

### Auf Servern weit zurückblicken

Stell **Ferne** zum Beispiel auf **256**, bevor du die Gegend erkundest. Während du weiterläufst, merkt sich der Client Gelände, das vom Server geschickt und inzwischen wieder entladen wurde. Die Nahsicht folgt der Reichweite des Servers. Mit **C** und dem Mausrad kannst du einen früher besuchten Ort genauer betrachten.

- Unbesuchte Bereiche bleiben leer. Der Client fordert keine zusätzlichen Chunks an und erweitert weder Interaktionsreichweite noch Simulation.
- Die Ferne zeigt den zuletzt erhaltenen Stand. Bewegliche Objekte und Spieler bleiben auf die aktuelle Serverübertragung beschränkt. Änderungen an Gebäuden erscheinen, sobald der Server den neuen Stand überträgt.
- Das Gelände bleibt nur im Arbeitsspeicher. Der Zwischenspeicher wird beim Verlassen des Servers, beim Wechsel der Dimension, bei einer neuen Weltkennung oder einem anderen vom Server gemeldeten Saatwert sowie beim Abschalten der Fernsicht geleert. Er umfasst höchstens 32.768 Chunkpositionen und ein Budget von 128 MiB für komprimierte Geländedaten einschließlich geschätzter Verwaltungskosten. Das ist keine Grenze für den gesamten Speicherverbrauch des Spiels. Sehr schnelle Teleports oder ein voller Speicher können Lücken hinterlassen.


## Umsetzung

Der Launcher speichert die Profil-IDs `java`, `horizon` für bestehende Rust-Profile und `blood`. Nur bei der Auswahl von Blood aktiviert er `VISUAL_BLOOD=1`. Das Spiel prüft die zum Build gehörige Bibliothek neben dem Programm anhand von SHA-256 und der ABI-Version. Eine fehlende oder falsche Bibliothek verhindert den Blood-Start und lässt die Rust-Auswahl nutzbar. Spieler benötigen keinen Blood-Compiler.

- [sections.blood](../blood-engine/sections.blood) grenzt pro sichtbarer Chunkspalte den Höhenbereich ein. Die Spielbasis wendet weiterhin Verdeckung und Übergänge zwischen detaillierten Chunks und Fernsicht an.
- [geometry.blood](../blood-engine/geometry.blood) prüft Geländeabschnitte gegen die Kamera und ermittelt die Entfernung. Sichtlisten bei unveränderter Kamera werden wiederverwendet, solange die Geometrie und die Verdeckungsentscheidungen passen.
- [streaming.blood](../blood-engine/streaming.blood) wählt aus noch fehlenden Geländebereichen bis zu vier Aufträge pro Durchgang aus. Bereits laufende Aufträge werden übersprungen. Zoom, Blickrichtung und breite Grundabdeckung gehen in die Reihenfolge ein.
- [depth.blood](../blood-engine/depth.blood) sortiert die sichtbaren Geländeabschnitte mit aktuellen Entfernungen und stabilen Koordinaten. Bei kleinen Bewegungen nutzt es die Reihenfolge des vorigen Bildes als Ausgangspunkt. Bei einem schnellen Schwenk oder Teleport begrenzt es die Nacharbeit und übergibt die Liste für eine vollständige Sortierung an die Spielbasis.
- [visual-blood.patch](../rust-engine/visual-blood.patch) verbindet die Funktionen mit Visual Rust. Die Rust-Referenz bleibt zum Vergleich erhalten. Netzwerk, Weltberechnung, Eingabe, Sound, Menüs und GPU-Ausgabe nutzen die bestehende Spielbasis.
- [visual-clarity.patch](../rust-engine/visual-clarity.patch) ergänzt Nachtsicht, Zoom und den serverbezogenen Geländespeicher. Bei Blood prüft die GPU verdeckte feste Fernflächen anhand der Tiefe im laufenden Bild. Beim starken Zoom mit höchstens sechs Grad Sichtfeld lässt Blood auf dedizierten Grafikkarten die zusätzliche Verdeckungsprüfung aus. Die normale Tiefenprüfung bleibt aktiv. Ein Hintergrundthread bestimmt, welche Kacheln neu gezeichnet werden müssen. In Blood gibt er beim Herauszoomen auch die alten Geländedaten frei. Das Spiel verwendet die Modelle gewöhnlicher, unbeschädigter Gegenstände am Boden mehrfach. Das spart Rechenzeit, wenn viele gleiche Gegenstände herumliegen.
- [horizon.ts](../launcher/src/main/horizon.ts) bereitet den gemeinsamen Bestand einmalig vor. Bereits vorhandene Java-Dateien werden anhand der erlaubten Prüfsummen ausgewählt. Abweichende Versionen und Sprachlisten bleiben im Java-Ordner erhalten. Die Bibliotheks- und Ressourcenprüfung arbeitet mit höchstens sechs gleichzeitigen Aufträgen.

Die Diagnose im lokalen Testmodus meldet über `visual-status` die aktive Ausgabe, `bloodRevision`, die Zähler `bloodBatches` für Nahsicht, Fernsicht und Fehler, `bloodOrders` für die Ladeplanung, `bloodReordered` für die inkrementelle Sortierung und `bloodCached` für wiederverwendete Sichtlisten. Ein Eintrag für die Build-Revision allein bedeutet noch keine aktive Blood-Berechnung.

## Bauen und prüfen

Die Schritte zum Einrichten des nativen Quellbaums stehen in der [Build-Anleitung](../rust-engine/README.md). Der Build lädt die festgelegte [Blood-Version 0.0.26](https://github.com/anomalyco/blood/releases/tag/v0.0.26) und prüft das Archiv. Alternativ auf den entpackten Compiler über `BLOOD_BIN` oder auf das Originalarchiv über `BLOOD_ARCHIVE` verweisen. Die Header-Prüfung kontrolliert die fünf exportierten Funktionen und neun Datenstrukturen der Schnittstelle. Beim Start gilt ABI 3.

Im Ordner `launcher` mit eingerichteter Toolchain und vorbereiteten Spieldateien (hier unter Windows) ausführen.

```powershell
node scripts/build-visual-rust.mjs
node scripts/test-visual-play.mjs "$assets" build/rust/visual-client.exe --module-check
node scripts/test-visual-play.mjs "$assets" build/rust/visual-client.exe --play-reload --blood
node scripts/test-visual-play.mjs "$assets" build/rust/visual-client.exe --contacts --blood-guest
node scripts/test-visual-play.mjs "$assets" build/rust/visual-client.exe --contacts --blood-host
node scripts/test-visual-play.mjs "$assets" build/rust/visual-client.exe --distances --blood --extreme
node scripts/test-visual-play.mjs "$assets" build/rust/visual-client.exe --distances --no-shader --extreme
node scripts/test-visual-play.mjs "$assets" build/rust/visual-client.exe --sight --blood
node scripts/test-visual-play.mjs "$assets" build/rust/visual-client.exe --sight --blood --shader-sight
node scripts/test-visual-play.mjs "$assets" build/rust/visual-client.exe --ground-items --blood
node scripts/test-visual-play.mjs "$assets" build/rust/visual-client.exe --server-sight --blood-guest --long-route --server-transition
node scripts/test-visual-play.mjs "$assets" build/rust/visual-client.exe --surface-zoom --blood
node scripts/test-visual-play.mjs "$assets" build/rust/visual-client.exe --depth-visibility --blood
node scripts/test-visual-play.mjs "$assets" build/rust/visual-client.exe --benchmark --threaded --qhd --reduced --blood
node scripts/benchmark-blood.mjs "$assets" build/rust/visual-client.exe --threaded

# Nur Windows. Mit echter Fensterausgabe und regulärer Bildbegrenzung messen.
node scripts/test-visual-play.mjs "$assets" build/rust/visual-client.exe --benchmark --threaded --qhd --reduced --blood --present --paced
node scripts/test-visual-play.mjs "$assets" build/rust/visual-client.exe --benchmark --threaded --qhd --reduced --blood --present --paced --cap60
```

`$assets` ist der Ordner mit den vorbereiteten Ressourcen für 26.3. Die Spieltests verwenden eigene Testordner und lokale Verbindungen. Ohne `--present` rendert der Test ausschließlich in eine Textur. Mit `--present` wird ein verborgenes Windows-Fenster verwendet. Der Test protokolliert die tatsächlich vom Grafiktreiber verwendete Auflösung. `--paced` lässt das Spiel den eingestellten FPS-Wert beachten, `--cap60` setzt diesen Wert im Testprofil auf 60. Nach dem UI-Build prüft `node_modules/.bin/electron.cmd scripts/smoke-native.cjs . "$assets"` die Profilwahl, das Kopieren und beide nativen Spielstarts aus der Anwendung. Statt des Punktes kann der Pfad zur fertigen `app.asar` angegeben werden. Der Leistungsvergleich wechselt in acht Durchläufen die Reihenfolge der beiden Ausgaben, protokolliert Ausgabe, Hardware, Auflösung und Gelände und berechnet die Mediane getrennt für Stillstand und Bewegung. Ein Mikrobenchmark für die Sortierung allein ist kein FPS-Test.
