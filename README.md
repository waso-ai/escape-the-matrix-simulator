# Escape the Matrix Simulator — Casino Progression Game

Casino-Aufstiegsspiel mit Solo- und Koop-Modus. Coins und Tokens sind rein virtuell: kein Echtgeld, keine Käufe, keine Auszahlungen.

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
node scripts/test-engine.ts   # Tests für Timer, Wirtschaft, Quests, Upgrades, Freischaltungen
node scripts/test-coop.ts     # End-to-End-Test des Koop-Servers mit 2 simulierten Spielern (Server muss laufen)
```

### Mit einem Freund spielen

- **Gleiches WLAN:** `npm run dev` starten. Der Freund öffnet `http://<deine-IP>:5173`, zum Beispiel `http://192.168.0.12:5173`.
- **Übers Internet per Tunnel (ohne Konto):** `npm run online` startet Spiel und Koop-Server plus einen Cloudflare-Tunnel. In der Ausgabe erscheint eine Adresse `https://….trycloudflare.com` – die schickst du deinem Freund, und ihr öffnet sie beide. Die Adresse ist bei jedem Start neu und funktioniert, solange das Fenster offen ist. Nicht gleichzeitig mit `npm run dev` starten (beide nutzen Port 8787).
- **Übers Internet dauerhaft:** `npm start` auf einem Server oder Hoster laufen lassen, der Node.js und WebSockets unterstützt (z. B. Render, Railway, Fly.io oder ein eigener VPS). Den Port gibt die Umgebungsvariable `PORT` vor.

### Veröffentlichen (Vercel)

Schritt-für-Schritt in [ANLEITUNG.md](ANLEITUNG.md). Kurz: Vercel hostet die Seite (Solo komplett spielbar); für Koop läuft `server/index.ts` zusätzlich z. B. auf Render, und `VITE_WS_URL` zeigt darauf.

## Spielablauf

1. Level starten → 5-Minuten-Timer läuft (pausiert im Hauptmenü und im Shop).
2. Durch den Casino-Saal zu einem Tisch laufen und das Zielkapital erreichen:
   **WASD / Pfeiltasten** laufen, **E** (oder Leertaste/Enter) setzt dich an den Tisch – oder einfach auf einen Tisch bzw. den Boden klicken, die Figur läuft automatisch hin (mit Wegfindung um Tische und Pflanzen).
   Frühe Spiele stehen am Eingang, die Haupthalle in der Mitte, die VIP-Lounge hinten. Im Koop siehst du deinen Partner durch den Saal laufen bzw. an seinem Tisch sitzen.
3. Erfolg → Abschluss-Sequenz, Quest-Tokens → Upgrade-Shop → nächstes Level.
   Misserfolg (Zeit abgelaufen oder pleite) → Ergebnis → neuer Versuch.

Jeder Versuch startet mit dem Startkapital des Levels (plus Upgrades). Nach Level 6 geht es endlos weiter (Legend II, III, …).

## Struktur

```
src/shared/     Gemeinsamer Kern für Client UND Server (reines TypeScript)
  levels.ts       Level-Werte, Zeitlimit, Endlos-Generator
  games.ts        Spiel-Metadaten + Freischalt-Tabelle (zentral konfigurierbar)
  run.ts          Run-Engine: Einsatz, Abrechnung (jede Transaktion nur einmal), Timer, Sieg/Niederlage
  quests.ts       Solo- und Koop-Quests, Token-Belohnungen
  upgrades.ts     Shop: Upgrade-Stufen, Verbrauchsgegenstände, Effekte
  protocol.ts     WebSocket-Nachrichten
src/session/    SingleStore (Solo, LocalStorage) und RemoteSession (Koop über WebSocket)
src/games/      10 Spiele, jeweils *Logic.ts (rein) + UI-Komponente
src/world/      Begehbarer Casino-Saal: layout.ts (Tische, Kollision, Wegfindung) + CasinoWorld.tsx
src/pages/      MainMenu, CasinoFloor, GamePage, SoloShop, CoopPages
src/components/ Timer, LevelHud, QuestPanel, UpgradeShop, LevelSummaryOverlay, UnlockOverlay, …
server/index.ts Autoritativer Koop-Server (ws): gemeinsamer Kontostand, Timer, Quests, Shop
```

Die Spiele rufen nur `session.beginRound()`, `raiseRound()` und `settleRound()` auf. Dadurch läuft derselbe Spielcode im Solo-Modus und im Koop-Modus.

## Freischaltungen (`src/shared/games.ts`)

| Spiel | Level | RTP |
|---|---|---|
| Coinflip, Slots | 1 | 98 % / 95,7 % |
| Roulette, Glücksrad | 2 | 97,3 % / 96 % |
| Blackjack, Higher or Lower | 3 | ≈ 99 % / 97 % |
| Dice, Crash | 4 | 99 % / 97 % |
| Plinko | 5 | 97,5 % |
| Mines | 6 | 97 % |

## Koop-Sicherheit

- Der Server verwaltet Kontostand, Timer und Level-Status.
- Jeder Einsatz wird vor dem Spielen serverseitig geprüft und abgebucht.
- Jede Transaktions-ID wird genau einmal abgerechnet. Auszahlungen sind auf das Maximum des jeweiligen Spiels begrenzt.
- Wer die Verbindung verliert, kommt mit seinem Sitzungsschlüssel automatisch wieder in den Raum. Eine Runde, die beim Abbruch offen war, verfällt.
- Gemeinsame Upgrades brauchen die Zustimmung beider Spieler. Die Kosten werden geteilt.

Hinweis: Die Spielergebnisse (Zufall) werden im Browser berechnet. Für zwei befreundete Spieler reicht das. Gegen Manipulation durch einen Spieler schützt es nicht.
