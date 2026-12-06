# Hanabira

Ein ruhiges, kooperatives Legespiel im Kirschblütental. Ihr legt gemeinsam Sechseck-Plättchen mit Kirschhainen, Reisfeldern, Dörfern, Wasser, Zengärten und Schreinen an eine wachsende Landschaft. Spielbar im Browser auf Handy und PC.

## Spielen

- **Allein:** Seite öffnen, „Allein spielen“.
- **Zusammen:** Eine Person erstellt ein Spiel und teilt den Code oder den Einladungslink. Alle anderen öffnen die Seite und treten mit dem Code bei. Kein Konto nötig.

## Technik

- Statische Seite ohne Build-Schritt. Spielmechanik und Darstellung sind getrennt:
  - `index.html`: Spielregeln, Spielstand, Kampagne, Mehrspieler und Bedienelemente.
  - `js/art.js`: die Malerei der Plättchen (Farben, Bäume, Häuser …).
  - `js/view2d.js`: flache Ansicht auf Canvas.
  - `js/view3d.js`: 3D-Landschaft mit [three.js](https://threejs.org) (liegt in `vendor/three/`, MIT-Lizenz).
  - Die Ansichten kennen keine Regeln. Sie lesen den Zustand über das Objekt `HB` (Brett, freie Felder, aktuelles Plättchen, Marker) und melden Eingaben über `HB.tap` und `HB.rotate`. Eine weitere Ansicht registriert sich als `HBViews[name]=(HB,HBArt)=>({show,hide,reset})`.
  - Die Ansicht (3D oder 2D) wählt man im Spiel unter ⚙ Einstellungen.
- Multiplayer läuft direkt zwischen den Browsern (WebRTC) über [Trystero](https://github.com/dmotz/trystero). Zum Finden der Mitspieler nutzt Trystero öffentliche Nostr-Relays; es gibt keinen eigenen Server. Die Bibliothek liegt gebündelt in `vendor/` (MIT-Lizenz).
- Wer das Spiel erstellt, hält den Spielstand und verteilt ihn. Verlässt diese Person das Spiel, übernimmt automatisch jemand anderes. Jeder Browser speichert den Stand, damit man später weiterspielen kann.
- Veröffentlicht über GitHub Pages (`.github/workflows/pages.yml`).

Lokal testen: `python3 -m http.server` im Ordner und `http://localhost:8000` öffnen.
