# Escape the Matrix Simulator — Casino Progression Game

Casino-Aufstiegsspiel im Matrix-Stil: allein, im Koop mit bis zu 4 Spielern oder in der Tages-Challenge mit Rangliste. Coins und Tokens sind rein virtuell: kein Echtgeld, keine Käufe, keine Auszahlungen.

## Starten

```bash
npm install
npm run dev        # Koop-Server (Port 8787) + Vite-Client (http://localhost:5173)
```

Weitere Befehle:

```bash
npm run build                 # Typecheck + Produktions-Build nach dist/
npm start                     # Build und dann Server, der Spiel + Multiplayer auf Port 8787 ausliefert
node scripts/verify-math.ts   # exakte Auszahlungsquoten aller Spiele
node scripts/test-engine.ts   # Tests für Rundenlogik, Timer, Glitches, Quests, Upgrades, Tages-Challenge, Erfolge, Spielstände
node scripts/test-coop.ts     # End-to-End-Test des Koop-Servers mit bis zu 4 simulierten Spielern (Server muss laufen)
```

### Mit Freunden spielen

Im Koop-Raum gibt es einen Einladungslink. Wer ihn öffnet, muss nur noch seinen Namen eingeben. Damit der Link bei anderen funktioniert, muss das Spiel für sie erreichbar sein:

- **Gleiches WLAN:** `npm run dev` starten. Der Freund öffnet `http://<deine-IP>:5173`, zum Beispiel `http://192.168.0.12:5173`.
- **Übers Internet per Tunnel (ohne Konto):** `npm run online` startet Spiel und Koop-Server plus einen Cloudflare-Tunnel. In der Ausgabe erscheint eine Adresse `https://….trycloudflare.com` – die schickst du deinem Freund, und ihr öffnet sie beide. Die Adresse ist bei jedem Start neu und funktioniert, solange das Fenster offen ist. Nicht gleichzeitig mit `npm run dev` starten (beide nutzen Port 8787).
- **Übers Internet dauerhaft:** `npm start` auf einem Server oder Hoster laufen lassen, der Node.js und WebSockets unterstützt (z. B. Render, Railway, Fly.io oder ein eigener VPS). Den Port gibt die Umgebungsvariable `PORT` vor.

### Veröffentlichen (Vercel)

Schritt-für-Schritt in [ANLEITUNG.md](ANLEITUNG.md). Kurz: Vercel hostet die Seite (Solo komplett spielbar); für Koop und die Tages-Challenge läuft `server/index.ts` zusätzlich z. B. auf Render, und `VITE_WS_URL` zeigt darauf.

**Wichtig:** Vercel baut bei jedem Push auf `main` automatisch neu, der Render-Server nur, wenn dort Auto-Deploy eingeschaltet ist. Beide müssen denselben Stand haben. Passt die Protokoll-Version nicht zusammen, zeigt die Seite eine entsprechende Meldung.

## Spielablauf

1. Level starten → 5-Minuten-Timer läuft (pausiert im Hauptmenü und im Shop).
2. Durch den Casino-Saal zu einem Tisch laufen und das Zielkapital erreichen:
   **WASD / Pfeiltasten** laufen, **E** (oder Leertaste/Enter) setzt dich an den Tisch – oder einfach auf einen Tisch bzw. den Boden klicken, die Figur läuft automatisch hin (mit Wegfindung um Tische und Pflanzen).
   Frühe Spiele stehen am Eingang, die Haupthalle in der Mitte, die VIP-Lounge hinten. Im Koop siehst du deine Mitspieler durch den Saal laufen bzw. an ihren Tischen sitzen.
3. Erfolg → Abschluss-Sequenz, Quest-Tokens → Upgrade-Shop → nächstes Level.
   Misserfolg (Zeit abgelaufen oder pleite) → Ergebnis → neuer Versuch.

Jeder Versuch startet mit dem Startkapital des Levels (plus Upgrades). Nach Level 6 verlässt du die Simulation. Danach startet sie neu und geht endlos weiter (Legend II, III, …).

- **Pillen:** Mit der blauen Pille wiederholst du ein gescheitertes Level. Mit der roten beginnst du wieder bei Level 1 und bekommst dafür 50 % mehr Tokens. Im Koop ist die rote Pille nur vor Level 1 wählbar.
- **Glitches:** Ab und zu bricht für kurze Zeit die Simulation, zum Beispiel mit doppelten Gewinnen oder angehaltener Uhr. Eine Runde behält den Bonus, der beim Setzen aktiv war. Die Zusatzgewinne sind begrenzt.
- **Koop:** Bis zu 4 Spieler teilen sich Konto, Uhr und Ziel. Zu dritt und zu viert gibt es mehr Startkapital und ein höheres Ziel. Käufe im Shop entscheidet die Mehrheit.
- **Tages-Challenge:** Jeden Tag ein Level mit festen Werten und demselben Zufall für alle. Pro Name zählt ein Versuch am Tag. Der Tag wechselt um Mitternacht (Wien).
- **Erfolge und Aussehen:** 28 Erfolge. Skins, Tischdesigns und Titel gibt es über Erfolge oder für Tokens. Sie sind rein optisch.

## Struktur

```
src/shared/     Gemeinsamer Kern für Client UND Server (reines TypeScript)
  levels.ts       Level-Werte, Zeitlimit, Endlos-Generator
  games.ts        Spiel-Metadaten + Freischalt-Tabelle (zentral konfigurierbar)
  rounds.ts       Runden-Engine: entscheidet jedes Spielergebnis (Solo im Browser, sonst auf dem Server)
  runtime.ts      Laufendes Level: Einsätze, offene Runden, Glitches
  logic/          Reine Spiellogik der 10 Spiele
  glitch.ts       Glitch-Ereignisse
  team.ts         Koop-Regeln für 2 bis 4 Spieler, Abstimmung, Schnellnachrichten
  daily.ts        Tages-Challenge: Werte des Tages, Zufall, Sortierung der Rangliste
  achievements.ts Erfolge
  cosmetics.ts    Skins, Tischdesigns, Titel
  run.ts          Run-Engine: Einsatz, Abrechnung (jede Transaktion nur einmal), Timer, Sieg/Niederlage
  quests.ts       Solo- und Koop-Quests, Token-Belohnungen
  upgrades.ts     Shop: Upgrade-Stufen, Verbrauchsgegenstände, Effekte
  protocol.ts     WebSocket-Nachrichten
src/session/    profile.ts (Spielstand + Übernahme alter Stände), SingleStore (Solo) und RemoteSession (Server über WebSocket)
src/games/      Oberflächen der 10 Spiele
src/world/      Casino-Saal: layout.ts (Tische, Kollision, Wegfindung) + CasinoWorld.tsx (2D-Karte)
src/world3d/    Casino-Saal in Ego-Perspektive (three.js)
src/pages/      MainMenu, CasinoFloor, GamePage, SoloShop, CoopPages, DailyPage, CollectionPage
src/components/ Timer, LevelHud, QuestPanel, UpgradeShop, LevelSummaryOverlay, UnlockOverlay, …
server/index.ts Autoritativer Server (ws): Räume, Ergebnisse, Kontostand, Timer, Quests, Shop
server/leaderboard.ts  Speicher der Tages-Rangliste
```

Die Spiele rufen nur `session.play()`, `act()` und `finish()` auf. Dadurch läuft derselbe Spielcode im Solo-Modus, im Koop und in der Tages-Challenge.

Der Server und die Skripte laufen direkt mit `node datei.ts`. In `server/`, `scripts/`, `src/shared/` und `src/session/profile.ts` deshalb kein `enum`, kein `namespace`, keine Parameter-Properties, und relative Importe mit der Endung `.ts`.

## Freischaltungen (`src/shared/games.ts`)

| Spiel | Level | RTP |
|---|---|---|
| Coinflip, Slots | 1 | 98 % / 95,7 % |
| Roulette, Glücksrad | 2 | 97,3 % / 96 % |
| Blackjack, Higher or Lower | 3 | ≈ 99 % / 97 % |
| Dice, Crash | 4 | 99 % / 97 % |
| Plinko | 5 | 97,5 % |
| Mines | 6 | 97 % |

## Sicherheit im Koop und in der Tages-Challenge

- Der Server entscheidet jedes Ergebnis. Der Browser schickt nur Einsatz und Entscheidungen und bekommt verdeckte Informationen (Karte des Dealers, Minen, Crash-Punkt) erst nach der Runde.
- Der Server verwaltet Kontostand, Timer und Level-Status.
- Jeder Einsatz wird vor dem Spielen serverseitig geprüft und abgebucht.
- Jede Transaktions-ID wird genau einmal abgerechnet.
- Wer die Verbindung verliert, kommt mit seinem Sitzungsschlüssel automatisch wieder in den Raum. Eine Runde, die beim Abbruch offen war, verfällt.
- Gemeinsame Upgrades brauchen die Mehrheit der verbundenen Spieler. Die Kosten werden geteilt.

Im Solo-Modus läuft alles im Browser, auch der Spielstand und die Erfolge. Wer dort schummelt, schummelt nur bei sich selbst. Für die Rangliste zählt der Browser nicht. Sie erkennt Spieler aber nur am Namen: Wer sich anders nennt, bekommt einen weiteren Versuch.

## Rangliste dauerhaft speichern

Die Rangliste liegt im Arbeitsspeicher des Servers und ist nach jedem Neustart leer. Im kostenlosen Render-Tarif passiert das, sobald der Server einschläft. Für eine dauerhafte Rangliste:

1. Eine Datenbank anlegen. Gut passt Upstash Redis (kostenloser Tarif, Abruf über HTTPS, kein zusätzliches Paket nötig).
2. In `server/leaderboard.ts` eine Klasse mit den vier Methoden von `DailyStore` schreiben (`claim`, `save`, `top`, `find`) und in `createStore()` zurückgeben. Sonst ändert sich nichts.
3. Auf Render die Zugangsdaten als Umgebungsvariablen eintragen, dazu `DAILY_SECRET` mit einem langen, geheimen Zufallstext. Ohne diese Variable würfelt der Server den Tageszufall nach jedem Neustart neu aus.
