# Escape the Matrix Simulator – GitHub & Vercel

## 1. Was in das GitHub-Repository gehört

Lade **den Inhalt** dieses Ordners hoch (nicht den Ordner selbst), sodass `package.json` direkt im obersten Verzeichnis des Repos liegt:

```
.env.example
.gitignore
ANLEITUNG.md
README.md
index.html
package.json
package-lock.json
tsconfig.json
vercel.json
vite.config.ts
scripts/
server/
src/
```

**Nicht** hochladen (sind bewusst nicht dabei bzw. stehen in `.gitignore`): `node_modules/`, `dist/`, `*.tsbuildinfo`, `.env`.

> Hochladen über die GitHub-Webseite: neues Repository anlegen → „uploading an existing file“ → alle Dateien **und** die Ordner `scripts`, `server`, `src` in das Fenster ziehen → „Commit changes“.
> Versteckte Dateien (`.gitignore`, `.env.example`) zeigt der Windows-Explorer nur mit „Ansicht → Ausgeblendete Elemente“. Sie sind nicht zwingend nötig, aber empfohlen.

## 2. Vercel

Vercel erkennt alles automatisch über `vercel.json`:

| Einstellung | Wert |
|---|---|
| Framework | Vite |
| Install Command | `npm ci` |
| Build Command | `npm run build` |
| Output Directory | `dist` |
| Node.js-Version | 22.x (aus `package.json`) |

Ohne weitere Einstellung läuft danach **das komplette Spiel im Solo-Modus** (3D-Casino, alle 10 Spiele, Glitches, Quests, Upgrade-Shop, rote Pille, Erfolge und Skins). Der Spielstand wird im Browser gespeichert. Alte Spielstände werden übernommen.

## 3. Koop und Tages-Challenge – wichtig

Vercel kann **keine dauerhaften WebSocket-Verbindungen** halten. Koop (2 bis 4 Spieler) und die Tages-Challenge brauchen aber einen ständig laufenden Spielserver (`server/index.ts`). Dieser Server entscheidet auch alle Spielergebnisse. Ohne ihn sind Koop und Challenge nicht erreichbar, Solo funktioniert normal.

Wenn du Koop online willst, starte den Server zusätzlich bei einem Anbieter, der Node.js-Server mit WebSockets erlaubt, z. B. **Render** (kostenloser Tarif):

1. Auf render.com mit GitHub anmelden → **New → Web Service** → dasselbe Repository wählen.
2. Einstellungen:
   - Runtime: **Node**
   - Build Command: `npm ci && npm run build`
   - Start Command: `node server/index.ts`
   - Instance Type: Free
   - Environment Variable (empfohlen): `DAILY_SECRET` mit einem langen Zufallstext, den niemand kennt. Dann bleibt der Zufall der Tages-Challenge auch nach einem Neustart gleich.
3. Nach dem Deploy bekommst du eine Adresse wie `https://escape-the-matrix.onrender.com`.
   (Diese Adresse ist übrigens selbst schon ein vollständig spielbares Spiel inkl. Koop.)
4. In **Vercel** → Projekt → **Settings → Environment Variables**:
   - Name: `VITE_WS_URL`
   - Value: `wss://escape-the-matrix.onrender.com/ws` (deine Render-Adresse, mit **wss://** und **/ws** am Ende)
5. In Vercel **neu deployen** (Deployments → … → Redeploy), damit die Variable übernommen wird.

Hinweis zum kostenlosen Render-Tarif: Der Server schläft nach ca. 15 Minuten ohne Besucher ein. Der erste Koop-Versuch danach kann bis zu ~1 Minute dauern; offene Räume **und die Tages-Rangliste** gehen beim Einschlafen verloren. Wie die Rangliste dauerhaft gespeichert wird, steht in der [README](README.md#rangliste-dauerhaft-speichern).

### Bei jedem Update: auch den Render-Server aktualisieren

Vercel baut die Seite nach einem Push auf `main` von selbst neu. Der Render-Server zieht nur nach, wenn du das einstellst oder selbst anstößt. Ist er veraltet, funktionieren Koop und Tages-Challenge nicht.

- **Von Hand:** Render-Dashboard → dein Service → **Manual Deploy → Deploy latest commit**.
- **Automatisch:** Render-Dashboard → dein Service → **Settings → Build & Deploy → Auto-Deploy** auf **On Commit** stellen und prüfen, dass als Branch `main` eingetragen ist.

Am besten deployst du, wenn gerade niemand spielt: Beim Neustart gehen offene Räume verloren.

## 4. Lokal testen (optional)

Voraussetzung: Node.js 22.

```bash
npm install
npm run dev
```

Dann http://localhost:5173 öffnen. Weitere Befehle:

```bash
npm run build               # Produktions-Build nach dist/
node scripts/test-engine.ts # Tests für Spiellogik, Timer, Quests, Upgrades, Erfolge, Spielstände
node scripts/test-coop.ts   # Tests für den Koop-Server (npm run dev muss laufen)
node scripts/verify-math.ts # Auszahlungsquoten aller Spiele
```

Alle Coins und Tokens sind rein virtuell – kein Echtgeld, keine Käufe, keine Auszahlungen.
