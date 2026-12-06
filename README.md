# Hanabira

Ein ruhiges, kooperatives Legespiel im Kirschblütental. Ihr legt gemeinsam Sechseck-Plättchen mit Kirschhainen, Reisfeldern, Dörfern, Wasser, Zengärten und Schreinen an eine wachsende Landschaft. Spielbar im Browser auf Handy und PC.

## Spielen

- **Allein:** Seite öffnen, „Allein spielen“.
- **Zusammen:** Eine Person erstellt ein Spiel und teilt den Code oder den Einladungslink. Alle anderen öffnen die Seite und treten mit dem Code bei. Kein Konto nötig.

## Technik

- Eine einzige statische Seite (`index.html`), gezeichnet mit Canvas.
- Multiplayer läuft direkt zwischen den Browsern (WebRTC) über [Trystero](https://github.com/dmotz/trystero). Zum Finden der Mitspieler nutzt Trystero öffentliche Nostr-Relays; es gibt keinen eigenen Server. Die Bibliothek liegt gebündelt in `vendor/` (MIT-Lizenz).
- Wer das Spiel erstellt, hält den Spielstand und verteilt ihn. Verlässt diese Person das Spiel, übernimmt automatisch jemand anderes. Jeder Browser speichert den Stand, damit man später weiterspielen kann.
- Veröffentlicht über GitHub Pages (`.github/workflows/pages.yml`).

Lokal testen: `python3 -m http.server` im Ordner und `http://localhost:8000` öffnen.
