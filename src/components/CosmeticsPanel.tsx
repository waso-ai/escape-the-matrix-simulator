import { Check, Lock, Trophy } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useSolo } from '../hooks/useCasino';
import { savedPlayerName } from '../session/RemoteSession';
import { owns } from '../session/profile';
import { ACHIEVEMENT_BY_COSMETIC } from '../shared/achievements';
import { CATALOG, SKINS, TABLE_DESIGNS, cosmeticKey, getSkin, titleText, type CosmeticKind, type Skin, type TableDesign } from '../shared/cosmetics';
import { sfx } from '../systems/SoundSystem';
import { Button } from './Button';
import { Modal } from './Modal';
import { TokenIcon } from './TokenIcon';

/** Standing figure like the one the partners see in the 3D casino. */
export function Figure({ skin, color = '#e9c46a', size = 72 }: { skin: Skin; color?: string; size?: number }) {
  const body = skin.body ?? color;
  const id = `fig-${skin.id}`;
  return (
    <svg width={size * 0.62} height={size} viewBox="0 0 62 100" aria-hidden style={skin.glow >= 0.4 ? { filter: `drop-shadow(0 0 6px ${skin.id === 'code' ? '#3dff8b' : body}88)` } : undefined}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={skin.metal > 0.5 ? '#ffffff' : body} />
          <stop offset="0.45" stopColor={body} />
          <stop offset="1" stopColor={skin.body ? skin.sleeve : '#7a5c1f'} />
        </linearGradient>
      </defs>
      <g fill={`url(#${id})`} stroke="#ffffff" strokeOpacity="0.22" strokeWidth="1.5" opacity={Math.max(0.55, skin.opacity)}>
        <rect x="11" y="34" width="40" height="62" rx="20" />
        <circle cx="31" cy="18" r="16" />
      </g>
      <rect x="18" y="13" width="26" height="7" rx="3.5" fill={skin.visor} />
    </svg>
  );
}

function TableSwatch({ design }: { design: TableDesign }) {
  const felt = design.felt ?? '#145a41';
  return (
    <span className={`relative block h-12 w-20 overflow-hidden rounded-[50%] border-[3px] border-gold/60 ${design.code ? 'felt-code' : ''}`} style={{ background: design.code ? undefined : `radial-gradient(ellipse at 50% 30%, color-mix(in oklab, ${felt} 80%, white 12%), ${felt} 60%, color-mix(in oklab, ${felt} 60%, black))` }} aria-hidden />
  );
}

const TABS: { kind: CosmeticKind; label: string }[] = [
  { kind: 'skin', label: 'Skins' },
  { kind: 'table', label: 'Tische' },
  { kind: 'title', label: 'Titel' },
];

/** Choose and buy skins, table designs and titles. */
export function CosmeticsPanel() {
  const solo = useSolo();
  const p = solo.getProfile();
  const [kind, setKind] = useState<CosmeticKind>('skin');

  const preview = (id: string): ReactNode =>
    kind === 'skin' ? (
      <Figure skin={SKINS.find((s) => s.id === id)!} />
    ) : kind === 'table' ? (
      <TableSwatch design={TABLE_DESIGNS.find((t) => t.id === id)!} />
    ) : null;

  return (
    <div>
      <div role="tablist" aria-label="Aussehen" className="mb-4 grid grid-cols-3 gap-1 rounded-2xl border border-line bg-black/30 p-1">
        {TABS.map((t) => (
          <button
            key={t.kind}
            role="tab"
            aria-selected={kind === t.kind}
            onClick={() => {
              sfx.click();
              setKind(t.kind);
            }}
            className={`h-11 rounded-xl text-sm font-semibold transition ${kind === t.kind ? 'bg-gold/15 text-gold-bright' : 'text-muted hover:text-text'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <ul className={`grid gap-2.5 ${kind === 'title' ? 'sm:grid-cols-2' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'}`}>
        {CATALOG[kind].map((item) => {
          const owned = owns(p, kind, item.id);
          const worn = p.look[kind] === item.id;
          const from = ACHIEVEMENT_BY_COSMETIC[cosmeticKey(kind, item.id)];
          return (
            <li
              key={item.id}
              className={`flex gap-3 rounded-2xl border p-3 ${kind === 'title' ? 'items-center justify-between' : 'flex-col items-center text-center'} ${worn ? 'border-gold/70 bg-gold/10' : 'border-line bg-white/[0.025]'}`}
            >
              {kind !== 'title' && <div className={`flex h-[76px] items-center justify-center ${owned ? '' : 'opacity-70'}`}>{preview(item.id)}</div>}
              <div className="min-w-0">
                <div className="font-semibold">{item.name}</div>
                {!owned && from && (
                  <div className="mt-0.5 flex items-center justify-center gap-1 text-xs text-muted" title={from.description}>
                    <Trophy size={11} className="shrink-0" /> {from.title}
                  </div>
                )}
              </div>
              <div className={kind === 'title' ? 'shrink-0' : 'mt-auto w-full'}>
                {worn ? (
                  <span className="flex h-11 items-center justify-center gap-1.5 text-sm font-semibold text-gold-bright md:h-9">
                    <Check size={15} /> Aktiv
                  </span>
                ) : owned ? (
                  <Button size="sm" className={kind === 'title' ? '' : 'w-full'} onClick={() => (sfx.click(), solo.wear(kind, item.id))}>
                    Auswählen
                  </Button>
                ) : item.cost ? (
                  <Button size="sm" variant="gold" className={kind === 'title' ? '' : 'w-full'} disabled={p.tokens < item.cost} onClick={() => solo.buyCosmetic(kind, item.id)} aria-label={`${item.name} für ${item.cost} Tokens kaufen`}>
                    {item.cost} <TokenIcon size={15} />
                  </Button>
                ) : (
                  <span className="flex h-11 items-center justify-center gap-1.5 text-xs text-muted md:h-9">
                    <Lock size={13} /> Erfolg
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-xs leading-relaxed text-muted">
        Alles rein optisch. Skin und Titel sehen auch deine Mitspieler im Koop, das Tischdesign siehst nur du. Tokens bekommst du für Quests im Solo-Spiel.
      </p>
    </div>
  );
}

/** Current look in one line, e.g. in the co-op lobby. */
export function LookButton() {
  const p = useSolo().getProfile();
  const [open, setOpen] = useState(false);
  const title = titleText(p.look.title);
  return (
    <>
      <button onClick={() => setOpen(true)} className="panel flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left transition hover:border-gold/40">
        <Figure skin={getSkin(p.look.skin)} size={44} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{savedPlayerName() || 'Du'}</span>
          <span className="block truncate text-xs text-muted">
            {title ? `${title} · ` : ''}
            {getSkin(p.look.skin).name}
          </span>
        </span>
        <span className="text-sm font-semibold text-gold-bright">Ändern</span>
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Dein Aussehen" width="max-w-3xl">
        <CosmeticsPanel />
      </Modal>
    </>
  );
}
