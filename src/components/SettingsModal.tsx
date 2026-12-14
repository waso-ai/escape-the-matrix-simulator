import { Gauge, GraduationCap, Trash2, Volume2, VolumeX } from 'lucide-react';
import { useState } from 'react';
import { useSolo } from '../hooks/useCasino';
import { Button } from './Button';
import { Modal } from './Modal';

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative h-7 min-h-0 w-12 shrink-0 rounded-full after:absolute after:-inset-2.5 after:content-[""] border transition-colors ${on ? 'border-gold/60 bg-gold/30' : 'border-line bg-white/5'}`}
    >
      <span className={`absolute top-0.5 h-5.5 w-5.5 rounded-full transition-all ${on ? 'left-[22px] bg-gold-bright' : 'left-0.5 bg-muted'}`} />
    </button>
  );
}

export function SettingsModal({ open, onClose, onReset, canReset, coop }: { open: boolean; onClose: () => void; onReset: () => void; canReset: boolean; coop: boolean }) {
  const solo = useSolo();
  const profile = solo.getProfile();
  const { settings } = profile;
  const running = profile.run?.status === 'running';
  const [confirm, setConfirm] = useState(false);
  const close = () => {
    setConfirm(false);
    onClose();
  };

  return (
    <Modal open={open} onClose={close} title="Einstellungen" width="max-w-lg">
      <div className="space-y-3">
        <div className="flex items-center justify-between rounded-2xl border border-line bg-white/[0.02] p-4">
          <div className="flex items-center gap-3">
            {settings.sound ? <Volume2 size={18} className="text-gold" /> : <VolumeX size={18} className="text-muted" />}
            <div>
              <div className="font-semibold">Soundeffekte</div>
              <div className="text-xs text-muted">Synthetische Casino-Sounds</div>
            </div>
          </div>
          <Toggle label="Sound" on={settings.sound} onChange={(v) => solo.updateSettings({ sound: v })} />
        </div>
        <div className="flex items-center justify-between rounded-2xl border border-line bg-white/[0.02] p-4">
          <div className="flex items-center gap-3">
            <Gauge size={18} className="text-gold" />
            <div>
              <div className="font-semibold">Schnelle Animationen</div>
              <div className="text-xs text-muted">Kürzere Dreh- und Kartenanimationen – mehr Runden pro Minute</div>
            </div>
          </div>
          <Toggle label="Schnelle Animationen" on={settings.fastAnimations} onChange={(v) => solo.updateSettings({ fastAnimations: v })} />
        </div>

        {!coop && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-white/[0.02] p-4">
            <div className="flex items-center gap-3">
              <GraduationCap size={18} className="text-gold" />
              <div>
                <div className="font-semibold">Tutorial</div>
                <div className="text-xs text-muted">{running ? 'Startet sofort, die Uhr steht solange still' : 'Läuft beim nächsten Level-Start' }</div>
              </div>
            </div>
            <Button
              size="sm"
              disabled={!profile.tutorialDone && !running}
              onClick={() => {
                solo.restartTutorial();
                if (running) close();
              }}
            >
              {!profile.tutorialDone && !running ? 'Vorgemerkt' : 'Nochmal zeigen'}
            </Button>
          </div>
        )}

        <div className="rounded-2xl border border-lose/20 bg-lose/[0.04] p-4">
          {confirm ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm">Solo-Fortschritt, Tokens, Upgrades und Quests werden gelöscht, Erfolge und Aussehen bleiben. Sicher?</span>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => setConfirm(false)}>
                  Abbrechen
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => {
                    solo.newGame();
                    close();
                    onReset();
                  }}
                >
                  Ja, neu starten
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="font-semibold">Neues Solo-Spiel</div>
                <div className="text-xs text-muted">Startet wieder bei Level 1</div>
              </div>
              <Button size="sm" variant="danger" onClick={() => setConfirm(true)} disabled={!canReset}>
                <Trash2 size={14} /> Zurücksetzen
              </Button>
            </div>
          )}
        </div>
        <p className="pt-1 text-center text-xs text-faint">Coins und Tokens sind rein virtuell · keine Echtgeld-Einsätze, Käufe oder Auszahlungen.</p>
      </div>
    </Modal>
  );
}
