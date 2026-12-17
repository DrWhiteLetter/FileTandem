# FileTandem installieren, verwenden und warten

Ab 0.0.21: [Ausschlussregeln und Löschsicherungen](ausschlussregeln-und-sicherungen.md) beachten. Remote-Löschungen werden standardmäßig als `.bak` aufbewahrt; Aussagen über endgültige Löschungen gelten nur bei deaktivierter Sicherungsoption.

Stand: 23.11.2026, Version **1.0.6** als stabile Ausgabe des getesteten Funktionsstands der 1.0.5 Beta. Plattformnachweise und verbleibende Grenzen stehen in der [README](../README.de.md#getestete-desktop-umgebungen) und im [Release-Nachweis](nachweise/Release-1.0.6.md). Seit Version 1.0.3 lautet die Extension-ID `RootShellForge.filetandem`; der Veröffentlichungsstatus steht im Release-Nachweis. Siehe [Identitätswechsel](identitaetswechsel-filetandem.md).

## Installation und erster Transfer

1. VS Code Desktop ab 1.140.0 öffnen. Die konkret geprüften VS-Code-Versionen stehen im Release-Nachweis. Anwender benötigen kein separat installiertes Node/npm, Docker oder lokales SCP-Programm.
2. In den Erweiterungen nach `@id:RootShellForge.filetandem` suchen und FileTandem von RootShellForge installieren. Alternativ eine verfügbare VSIX aus [GitHub Releases](https://github.com/DrWhiteLetter/FileTandem/releases/latest) über **Aus VSIX installieren…** auswählen; deren Version kann abweichen.
3. FileTandem in der Activity Bar öffnen. Der Logo-Button oben in **Verbindungen** öffnet den Dateimanager; alternativ **FileTandem: Dateimanager öffnen** in der Befehlspalette.
4. **Profil anlegen** wählen: Host, Port, Benutzer, lokalen und entfernten Startordner sowie Anmeldung eintragen. **SFTP** ist voreingestellt. Ein leerer lokaler Startordner verwendet dein Home-Verzeichnis.
5. **Profil verbinden** wählen. Den SHA-256-Fingerprint des Host-Keys mit einer unabhängig beschafften Angabe vergleichen und ausdrücklich bestätigen. Ein geänderter bekannter Host-Key blockiert die Verbindung.
6. Links lokale Dateien, rechts Serverdateien auswählen. Zielordner öffnen und **Hochladen →** oder **← Herunterladen** wählen. Ordner werden rekursiv übertragen, Symlinks/Spezialdateien übersprungen und im Ergebnis angezeigt.
7. Bei Zielkonflikten bewusst Ersetzen, Überspringen, Beide behalten oder Abbrechen wählen. Für jeden hinzugefügten Auftrag zeigt FileTandem die Vorbereitung und die Anzahl der hinzugefügten Einträge. Die Queue zeigt Fortschritt und Teilfehler; Tab-Schließen stoppt einen begonnenen Transfer nicht.

Passwort, Schlüssel mit optionaler Passphrase, expliziter SSH-Agent und Keyboard-Interactive werden unterstützt. Secrets werden in VS Code SecretStorage abgelegt, nicht in Webview-Nachrichten oder Profilexporten. Windows-Agent und konkrete MFA-/Hardwareverfahren benötigen eigene Abnahmen.

FileTandem migriert alte `xscp`-Einstellungen automatisch nach `filetandem`; bereits gesetzte neue Werte bleiben erhalten. Für Commander-Tasten in den VS-Code-Einstellungen nach `@id:filetandem.commanderKeys` suchen. Alte Befehl-IDs bleiben für eigene Tastenkürzel kompatibel. Die neue Extension-ID übernimmt keinen Speicher der bisherigen Identität; nach dem Update offene Remote-Editoren erneut aus dem Dateimanager öffnen.

Die Vorabversion 1.0.13 mit `npm run package -- --pre-release` bauen. Das Paket liegt unter `out/FileTandem-1.0.13.vsix` und lässt sich über **Aus VSIX installieren…** testen. Die veröffentlichte Vorabversion 1.0.13 gibt es im [GitHub Pre-Release](https://github.com/DrWhiteLetter/FileTandem/releases/tag/v1.0.13).

Stabile VSIX: [GitHub Release 1.0.6](https://github.com/DrWhiteLetter/FileTandem/releases/tag/v1.0.6). Im Marketplace die stabile Version installieren oder aktualisieren; ein Wechsel zur Vorabversion ist nicht erforderlich. Der Veröffentlichungsnachweis steht im verlinkten Release-Nachweis.

## Installation prüfen und aktualisieren

Nach der Installation in der Erweiterungsansicht den Titel **FileTandem – SFTP/SCP File Manager** und Version **1.0.6** als stabile Ausgabe prüfen. Den Dateimanager öffnen und eine eigene kleine Testdatei in einen dafür angelegten Serverordner hochladen, wieder unter anderem lokalen Namen herunterladen und den Inhalt vergleichen. Erst danach mit wichtigen Dateien arbeiten. Die Queue muss den Auftrag als erfolgreich anzeigen; bei einem Fehler zunächst die Diagnose unten verwenden.

Für ein Update laufende Transfers abschließen oder bewusst abbrechen, die neue VSIX über **Aus VSIX installieren…** installieren und den angebotenen Reload ausführen. Version und Testtransfer erneut prüfen. Ein Reload nimmt unterbrochene Aufträge nicht automatisch wieder auf. Eine ältere geprüfte VSIX aufbewahren; ein Downgrade ist keine Zusage der Kompatibilität zukünftiger Profil-/Journalformate.

Zur Deinstallation FileTandem in der Erweiterungsansicht deinstallieren und gegebenenfalls neu laden. Dies löscht keine übertragenen Serverdateien. Gespeicherte Zugangsdaten zuvor über **FileTandem: Gespeicherte Anmeldung vergessen** entfernen, falls gewünscht; ein Profil löschen entfernt ebenfalls dessen gespeicherte Zugangsdaten. Keine vollständigen VS-Code-Datenverzeichnisse als vermeintliche FileTandem-Bereinigung löschen.

## Protokolle und Bearbeitung

SFTP benötigt ein SFTP-Subsystem auf dem Server, keine Shell und keinen VS Code Server. Bestehende SFTP-Dateien bis 10 MiB öffnen zunächst schreibgeschützt. Erst nach **Bearbeitung freigeben** schreibt Speichern beziehungsweise Auto Save zurück. Konflikte erfordern Review/Diff; ohne geeignete atomare Rename-Erweiterung ist der sichere Ersatzweg Download und expliziter Upload in ein neues Ziel.

SCP muss ausdrücklich gewählt werden. Der Zielserver benötigt POSIX-Shell, `scp` und das implementierte GNU/Linux-Werkzeugprofil: GNU `find`, `stat`, `mv`, `ln`, `chmod`, `touch`, `rm`, `rmdir`, `mkdir`, `sha256sum` sowie `grep`. BSD/macOS/BusyBox/Windows-Zielserver sind für SCP nicht zugesagt; SFTP verwenden, sofern verfügbar. Es gibt keinen stillen Protokoll-Fallback. Unsicher darstellbare SCP-Namen werden abgelehnt.

SCP-Bearbeitung verwendet eine lokale private Kopie. Auto Save speichert diese ausschließlich lokal. **Lokale SCP-Kopie hochladen** ist ein eigener ausdrücklicher Auftrag mit Prüfung auf zwischenzeitliche Serveränderungen.

## Abbruch, Wiederanlauf und Datenintegrität

**Queue pausieren** verhindert neue Starts, stoppt aber keine aktiven Streams. **Abbrechen** betrifft den gewählten Auftrag. Nach Reload/Neustart werden frühere laufende oder wartende Aufträge als unterbrochen wiederhergestellt und starten nicht automatisch. **Erneut starten** beginnt bewusst neu; **Fortsetzen** ist nur für geprüfte SFTP-Teil-Dateien verfügbar. Geänderte Quelle, falsches Präfix oder geändertes Profil blockieren Fortsetzung. SCP startet eine Datei neu.

Übertragungen schreiben zunächst eigene `.filetandem-<id>.part`-Dateien. Je nach Transferart werden Größe oder SHA-256 geprüft, bevor das endgültige Ziel veröffentlicht wird. Manuelle SFTP-Uploads verwenden standardmäßig SSH + Größe; SHA-256 ist optional. Fortsetzungen, automatische Uploads und geprüfte Editor-Uploads verwenden SHA-256. Bei Fehlern können eigene Teil-Dateien zurückbleiben. **Teil-Datei bereinigen** prüft die Auftrags-/Profilzuordnung; fremde Teil-Dateien werden nicht pauschal gelöscht. Bei beschädigtem Journal bleibt eine `.corrupt-…`-Sicherung erhalten. Die Integrität des produktiven Journals wird mit einem SecretStorage-Schlüssel geprüft.

Serveroperationen bieten kein globales Undo. Manuelles Remote-Löschen verlangt eine Bestätigung von Zielpfad/Umfang. Standardmäßig werden `.bak`-Sicherungen angelegt; ohne Sicherungsoption ist die Löschung endgültig. Lokal wird nach Möglichkeit der Papierkorb verwendet. Server-CAS, Erhalt von Eigentümer/ACLs/Xattrs/Hardlinks und Remote-fsync-Dauerhaftigkeit sind nicht zugesagt. Gleichzeitige externe Schreiber können zwischen Abschlussprüfung und Rename eingreifen.

## Diagnose und Troubleshooting

| Beobachtung | Vorgehen |
| --- | --- |
| Erweiterung in Restricted Mode deaktiviert | Workspace-Vertrauen in VS Code prüfen; nur selbst geprüfte Inhalte freigeben. |
| Host-Key geändert | Verbindung bleibt gesperrt. Änderung mit dem Serverbetreiber klären und den neuen Schlüssel bestätigen. Alternativ ist ausdrückliches Vertrauen ohne Prüfung möglich. |
| SFTP funktioniert, SCP nicht | Protokollauswahl und GNU/Linux-Werkzeuge prüfen. SCP ist kein Ersatz für einen fehlenden SFTP-Zugang auf einem beliebigen SSH-Server. |
| Profil in Remote-SSH-Fenster nicht lokal ausgeführt | FileTandem auf dem Desktop installieren; eine `remote.extensionKind`-Übersteuerung entfernen. Linke Dateiquelle bleibt immer der Desktop. |
| Transfer fehlgeschlagen / Datenträger voll | Quelle/Ziel, freien Speicher und Rechte prüfen. Bisheriges Ziel und eigene Teil-Datei prüfen; gezielt neu starten oder SFTP-Fortsetzung wählen. |
| Journal nicht verfügbar | Betriebssystem-/VS-Code-SecretStorage prüfen. Keine gespeicherten Aufträge werden automatisch gestartet. |
| Langsame kleine Dateien | Vollständige Hashprüfung und viele Serveroperationen kosten zusätzliche Zeit. Messwerte unter [M6-Nachweisen](nachweise/M6-Lokal.md) sind keine Internet-Performancezusage. |

Für einen Fehlerbericht Versionsnummer, Desktop-OS/Architektur, VS-Code-Version, Protokoll und reproduzierbare Schritte angeben. Generische Queue-Fehlercodes dürfen geteilt werden. Pfade, Hostnamen und Benutzernamen vor Weitergabe kürzen/anonymisieren. Keine Passwörter, Passphrases, privaten Schlüssel, Agent-Sockets, SecretStorage-/Journal-Schlüssel oder Originaldateiinhalte anhängen. **Lokalen Dateizugriff nachweisen** liest nur eine selbst ausgewählte Testdatei und protokolliert Pfad, Host und SHA-256, keinen Inhalt; auch diese Metadaten vor Weitergabe prüfen.

## Wartung und reproduzierbare Abnahme

Entwicklung mit Node 22.13.1 und npm 10.9.2, `npm ci` und Lockfile. Abhängigkeiten sind fixiert; Updates verlangen erneute Regression und Drittanbieterhinweise. `npm audit` ist eine Momentaufnahme, kein vollständiger Sicherheitsnachweis.

```sh
nvm use
npm ci
npm run quality
# Docker/Colima zuerst bereitstellen: siehe verlinkte Fixture-Anleitung unten.
# Nur die eigenen lokalen SSH-Fixtures starten:
DOCKER_CONTEXT=colima-xscp npm run fixtures:start
DOCKER_CONTEXT=colima-xscp \
  FILETANDEM_STABLE_VERSION=1.145.0 \
  npm run test:release
# Benchmark separat ausführen; nicht parallel zu Protokolltests mit Host-Key-Rotation:
DOCKER_CONTEXT=colima-xscp npm run benchmark:release
DOCKER_CONTEXT=colima-xscp npm run fixtures:stop
```

Voraussetzungen und Start des isolierten Colima-Profils stehen in der [Fixture-Anleitung](../test/fixtures/ssh/README.md) im Quellrepository. Nach den Tests mit `fixtures:stop` eigene Container entfernen und ein eigens gestartetes Colima-Profil mit `colima stop xscp` wieder stoppen. Der Ordner `test/` wird nicht in die VSIX aufgenommen; diese Wartungsschritte gelten nur für das Quellrepository.

Gezielt nur Fehler-/Integritätsfälle erneut prüfen: mit laufenden eigenen Fixtures `DOCKER_CONTEXT=colima-xscp npm run test:faults`. Der Runner prüft Protokoll-/Symlinkregeln, Netzabbruch, Finalisierungsabbruch, volle Datenträger und Restart/Reload/zwei Fenster auf Mindestversion und Stable. Er versetzt den Desktop nicht in Ruhezustand; die erfolgreiche manuelle macOS-Abnahme ist in [M6-03](nachweise/M6-03.md) dokumentiert. Ergebnisse unter `out/m6/faults/results.json`.

Seit 0.0.11 führt der M6-Runner zusätzlich den installierten Migrationstest aus (seit 0.0.11 zusätzlich native F5-Prüfung je VS-Code-Version; 26 Schritte auf macOS). `npm run test:migration` kann ihn separat in eigenen Profilen wiederholen.

Für eine Vorabversion `npm run test:release -- --pre-release` verwenden. Der M6-Runner erzeugt `out/m6/regression.json` und Schrittlogs; mit `FILETANDEM_RELEASE_REPORT_DIRECTORY` kann ein eigener Nachweisordner gewählt werden. Der Benchmark erzeugt `out/m6/performance.json`. Die tatsächlichen Installationsversionen werden vor dem Lauf geprüft und im Ergebnis erfasst; ein zwischenzeitlich aktualisierter Mindestversions-Cache wird abgelehnt. Stable wird isoliert unter `.vscode-test/` heruntergeladen. `FILETANDEM_STABLE_VERSION` erlaubt einen reproduzierbaren konkreten Stable-Stand; `FILETANDEM_STABLE_EXECUTABLE` eine bereits vorhandene Testinstallation. Die Runner verändern keine persönlichen VS-Code- oder SSH-Einstellungen. Protokolltests mit Host-Key-Rotation und Benchmarks müssen nacheinander laufen. Benchmarks benötigen mindestens 5 GiB freien Platz im Fixture-Dateisystem und etwa 10 GiB lokalen Arbeitsraum; Auftragsgröße 4 GiB plus 1 MiB, 1.000 kleine Dateien und 10.000 Einträge.

`npm run package` baut die VSIX und prüft ihren ZIP-Inhalt unabhängig. Für Anwender ist nur die VSIX erforderlich; test-only SSH-/Docker-/hdiutil-Helfer werden nicht mitgeliefert. Quelltexte enthalten keine produktiven Zugangsdaten. [MIT-Lizenz](../LICENSE) und [Drittanbieterhinweise](../THIRD_PARTY_NOTICES.md) gehören zum Paket.

## Änderungen warten und Fehler melden

Vor Änderungen `npm ci` mit dem eingecheckten Lockfile verwenden. Bei Bibliotheksupdates Versionen und Lockfile gemeinsam ändern, `npm audit`, `npm run quality` sowie die betroffenen realen Protokoll-/Editorprüfungen ausführen und `THIRD_PARTY_NOTICES.md` mit den tatsächlich gebündelten Lizenzen abgleichen. Vor einem neuen Kandidaten die komplette M6-Regression ausführen, `CHANGELOG.md` und Versionsnummer in Manifest/Lockfile aktualisieren und mit `npm run package` neu paketieren. Die SHA-256-Datei neben der VSIX muss zum ausgelieferten Paket passen; nach jeder mitpaketierten Dokumentationsänderung neu bauen.

Fehler über [GitHub Issues](https://github.com/DrWhiteLetter/FileTandem/issues) mit den oben genannten anonymisierten Angaben melden. Vertrauliche Sicherheitsmeldungen: [SECURITY.md](../SECURITY.md). Die Publisher-ID für neu gebaute Pakete lautet `RootShellForge`, die Extension-ID `RootShellForge.filetandem`. Beim Wechsel von bisherigen Erweiterungsidentitäten werden Profile und gespeicherte Zugangsdaten nicht automatisch übernommen; siehe [Identitätswechsel](identitaetswechsel-filetandem.md). `private: true` im npm-Manifest verhindert versehentliche npm-Veröffentlichungen und betrifft nicht die Sichtbarkeit des GitHub-Repositorys.

## Bewusste Grenzen

Manueller Ordnerabgleich über „Ordner abgleichen …“: Richtung wählen, rekursive Vorschau und Transferauswahl bestätigen. Vergleich nach Größe und Änderungszeit (Sekundenauflösung), kein Inhalts-/Hashvergleich; gleiche Metadaten können unterschiedliche Inhalte verdecken. Zusätzliche Zieldateien werden nicht gelöscht. Symlinks, Spezialdateien und Typkonflikte werden übersprungen. Vor dem Start wird die Vorschau erneut geprüft; spätere externe Änderungen unterliegen den bestehenden Transfer-Konfliktprüfungen. Maximal 10.000 Einträge je Seite, Tiefe 100 und 1.000 Transferauswahlen. Die manuellen Windows-/Linux-Rückmeldungen enthalten keine gesonderte Testmatrix des Ordnerabgleichs. Ab 0.0.14 ergänzt „Remote-Ordner aktuell halten …“ einen ausdrücklich aktivierten automatischen Upload lokaler Dateiänderungen, einschließlich Unterordnern und Speichern aus externen Programmen. Manuelle Transfers für dasselbe Profil sind währenddessen gesperrt. Ab 0.0.15 wird der Remote-Ordner beim Start vollständig an den lokalen Stand angeglichen; überzählige Remote-Dateien und -Ordner werden entfernt, unter Beachtung der Ausschluss- und Sicherungsregeln. Weitere lokale Löschungen werden automatisch übernommen. Kein automatischer Neustart nach Sitzungsende oder Verbindungswechsel. [Bedienung, Grenzen und Tests](automatischer-upload.md). Kein Terminal, kein ProxyJump und keine Browser-Ausführung. Editorlimit 10 MiB; höchstens 32 gehaltene Editorressourcen und 64 private SCP-Kopien. Das Journal hält maximal 10.000 Aufträge / 32 MiB. Vollständige Screenreader-Abnahme bleibt separat nachzuweisen; echter macOS-Suspend/Resume ist in [M6-03](nachweise/M6-03.md) nachgewiesen. Weitere, nicht dokumentierte Plattformkombinationen bleiben offen.


## Serverumzug: geänderter SSH-Host-Key

Ab 0.0.18 zeigt FileTandem beim Verbinden einen nativen Dialog mit altem und neuem SHA256-Fingerprint. Ein Serverumzug kann den Wechsel erklären; den neuen Schlüssel trotzdem über einen unabhängigen Weg prüfen, etwa über die Serverkonsole im Kundenbereich des Hosters (nicht über die ungeprüfte SSH-Verbindung).

Auf dem neuen Linux-Server zeigt beispielsweise `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub -E sha256` den Ed25519-Fingerprint. Für andere im Dialog angezeigte Algorithmen die zugehörige öffentliche Host-Key-Datei prüfen, etwa `ssh_host_ecdsa_key.pub` oder `ssh_host_rsa_key.pub`.

Im Dialog „Neuen Schlüssel prüfen …“ wählen und den unabhängig geprüften SHA256-Fingerprint eingeben. Bei exakter Übereinstimmung ersetzt FileTandem den gespeicherten Schlüssel für diesen Host und Port und fährt mit der Verbindung fort. Alternativ bestätigt „Ohne Prüfung vertrauen und verbinden“ den neuen Schlüssel direkt, ohne Fingerprint-Eingabe. Dabei besteht das Risiko, Zugangsdaten an einen fremden Server zu senden. Abbrechen erhält den bisherigen Schlüssel. Andere Hosts und Ports bleiben unverändert. Keine Schlüsseldateien oder known_hosts-Einträge müssen gelöscht werden; FileTandem verwaltet seinen eigenen lokalen Vertrauensspeicher.
