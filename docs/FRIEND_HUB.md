# Friend Hub in Visual Client 1.10.8

## Gemeinsam spielen

1. Beide Spieler öffnen **Freunde** und wählen denselben Modus. Im gleichen Heimnetz passt **WLAN / LAN**. Bei verschiedenen Anschlüssen wählen beide **Internet (Beta)** und bestätigen die Hinweise.
2. Beide klicken auf **Verbinden**. Die Kontaktliste ist schon vorher lokal sichtbar. Der Hub bleibt beim Start, beim Öffnen der Seite und beim Kontowechsel offline, bis du dich bewusst verbindest.
3. Einer öffnet **Freund hinzufügen** oder **+**, klickt auf **Code kopieren** und sendet den gesamten Einmalcode privat. Der Code läuft nach zehn Minuten ab und gilt für eine Anfrage. Die andere Person kann den kopierten Code mit **Einfügen & senden** übernehmen.
4. Vergleicht die angezeigte Geräte-ID über einen bekannten Kanal, zum Beispiel im Gespräch. Der Absender des Codes prüft die Anfrage und bestätigt sie. Beim nächsten Treffen reicht **Verbinden** im selben Modus. Jede Seite erkennt den bekannten Geräteschlüssel wieder.
5. Der Gastgeber wählt sein Profil, klickt beim gewünschten Kontakt auf **Mitnehmen** und dann auf **Welt starten**. In Java lässt sich eine passende gespeicherte Welt vorab wählen. Andernfalls öffnet der Gastgeber eine Einzelspielerwelt im Spiel. Erst die geöffnete Welt löst die Einladung aus. Weitere Kontakte kann der Gastgeber einzeln einladen.
6. Der Gast wählt **Beitreten** und ein Profil mit derselben Spielversion und derselben Engine. Falls die Ersteinrichtung des Spiels erscheint, zuerst abschließen. Während des Spiels lassen beide den Launcher offen.

Der PC des Gastgebers betreibt die Welt. Es gibt keinen durchgehend laufenden Mietserver. Nach dem Schließen der Welt oder des Launchers endet die Verbindung. **Zugang entziehen** trennt den Gast von der aktuellen Freigabe. Die Freundschaft bleibt bestehen. **Offline gehen** trennt den Hub, sobald die laufende Freigabe beendet ist.

## Profile und Grenzen

- Rust 26.3 sowie Java 1.21.2 bis 1.21.11 mit dem integrierten Visual-Menü auf unterstützten Fabric- und Vanilla-Profilen. Falls es ausgeschaltet ist, kann es über den Hub aktiviert werden. Es werden keine zusätzlichen Community-Mods für den Hub benötigt.
- Bis zu 32 Kontakte und sieben gleichzeitig eingeladene Gäste. Die Spielwelt selbst kann weitere Grenzen setzen. Wählt unterschiedliche Spielernamen. Es gibt kein gemeinsames Spiel zwischen Java und Rust im selben Raum.
- Lokale Launcher-Konten funktionieren für private Welten mit kompatiblen Spieldaten. Der Hub ändert weder die Anmeldeprüfung öffentlicher Server noch die Voraussetzungen des Spiels.
- Die Freigabe gilt für die erste lokale Welt dieses Starts. Ein Serverbeitritt veröffentlicht keinen fremden Server. Zum Freigeben einer anderen Welt das Profil aus dem Friend Hub neu starten.

## Lokale Anmeldung und Datenschutz

Visual erzeugt bei der ersten Aktivierung des Launcher-Kontos ein eigenes Schlüsselpaar. Der private Schlüssel und die Kontaktliste liegen verschlüsselt in `friend-hub/<Kontokennung>.vault` im Datenverzeichnis. Der [Systemschlüsselspeicher von Electron](https://www.electronjs.org/docs/latest/api/safe-storage) schützt den Zugriff. Bei fehlendem Schlüsselspeicher oder unlesbarer Datei bleibt der Hub gesperrt. Unter Linux ist ein echter Schlüsselbund nötig.

Ein neu eingegebener Spielername lädt keine bestehende Liste. Eine Neuinstallation auf einem anderen Gerät braucht eine neue Kopplung. Das Löschen und erneute Anlegen des Launcher-Kontos erzeugt ebenfalls eine neue Identität. Freunde müssen den alten Kontakt vor einer erneuten Aufnahme mit identischem Namen entfernen. Die Liste wird weder über Git noch über einen zentralen Freundesdienst synchronisiert.

Wer dasselbe entsperrte Betriebssystemkonto nutzt, kann ein bereits gespeichertes Launcher-Konto auswählen. Bei gemeinsam genutzten PCs dafür getrennte Betriebssystemkonten verwenden. Verteile nur den Installer. Die lokalen Benutzerdaten, Einmalcodes und Schlüsseldateien gehören in keine öffentliche Freigabe.

Die Verbindung authentifiziert den vollständigen Geräteschlüssel über [iroh](https://docs.rs/iroh/latest/iroh/endpoint/struct.Connection.html#method.remote_id). Die kurze Geräte-ID im Fenster dient zum persönlichen Vergleich. Der private Schlüssel gelangt nur über eine lokale Prozessleitung an das geprüfte Verbindungsprogramm. Bei der Kontaktaufnahme sehen die jeweiligen Teilnehmer ihren Spielnamen, die Geräte-ID und den Verbindungsstatus des anderen. Die Freundesliste bleibt privat. Ein gespeicherter Kontakt braucht für jede Welt eine gesonderte Einladung.

## Netzwerk und Windows

Im lokalen Modus verwendet der Hub private IPv4-Adressen und keine öffentlichen Vermittlungsdienste. Bei vorhandenen Kontakten sendet der Helfer im lokalen Netz einen wechselnden Erkennungshinweis. Dieser enthält weder Namen noch Kontaktliste oder Anmeldegeheimnisse. Die Verbindung erfordert auch nach der Erkennung den gespeicherten Geräteschlüssel.

Der optionale Internetmodus verwendet die [öffentliche iroh-Infrastruktur](https://docs.iroh.computer/add-a-relay). Verbindungen laufen möglichst direkt, bei Bedarf über einen Relay-Dienst. Die Beteiligten und der Dienst können Verbindungsdaten wie IP-Adresse und Geräte-ID sehen. Die Verfügbarkeit hängt vom Netz und vom Dienst ab. Der Modus ist eine Beta ohne Verfügbarkeitsgarantie.

Windows kann beim ersten **Verbinden** für `visual-friends.exe` eine Firewallabfrage zeigen. Der Pfad unter dem Benutzerverzeichnis der App bleibt bei einem Update gleich. Windows ordnet [Anwendungsregeln dem Programmpfad](https://learn.microsoft.com/en-us/windows/security/operating-system-security/network-security/windows-firewall/rules) zu. Bei einer blockierten Verbindung kann das gemeinsame Spielen eingeschränkt sein. Der Launcher ändert keine Firewallregeln. In einem nicht vertrauten Netzwerk keine Freigabe erteilen.

Wenn eine Einladung ausbleibt, prüft zuerst den Modus auf beiden Geräten, den Status **Verbunden** und die Versionen. Bei einem abgelaufenen oder bereits verwendeten Code einen neuen erzeugen. Falls der Router im Gast-WLAN direkte Verbindungen zwischen Geräten blockiert, ein gemeinsames vertrauenswürdiges Netz oder den Internetmodus verwenden. Nach einem Verbindungsabbruch erneut einladen.

## Build und Tests

Der Build im Ordner `launcher` erzeugt das native Verbindungsprogramm über `npm run build:friends` als Teil von `npm run build`. Dazu wird das Cargo-Projekt in `rust-engine/friend-hub` samt Lockdatei benötigt. Das Paket enthält die Prüfsumme und genau das Programm für die gebaute Plattform. Das normale Spiel und die lokale Liste öffnen keine Netzwerkports für den Hub.

- Mit `node --test scripts/test-friends.cjs` werden der Speicher, die Kontaktbestätigung, die Spielauswahl, die Freigabe, der feste Programmpfad und das Startverhalten ohne echtes Netzwerk getestet.
- `npx electron scripts/smoke-friends.cjs` testet den echten Systemschlüsselspeicher mit simulierten Verbindungen.
- Die echten Verbindungstests sind nur nach bewusster Freigabe in der Testumgebung über `VISUAL_FRIEND_NETWORK_TEST=1` aktiv. Sie können Windows-Firewallabfragen auslösen. Für Internettests ist zusätzlich `--internet` beim Smoke-Test nötig. Diese Option gehört nicht in Standardtests.
- Die Rust-Tests im Ordner `rust-engine/friend-hub` laufen mit `cargo test --locked --release` ohne Öffnen von Netzwerkports. `cargo fmt --check` und `cargo clippy --release --locked --no-deps -- -D warnings` prüfen den Quellstand.
