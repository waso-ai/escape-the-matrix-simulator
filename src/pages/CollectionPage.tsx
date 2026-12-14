import { ArrowLeft, Check, Shirt, Trophy } from 'lucide-react';
import { useState } from 'react';
import { CosmeticsPanel, Figure } from '../components/CosmeticsPanel';
import { TokenIcon } from '../components/TokenIcon';
import { useSolo } from '../hooks/useCasino';
import { savedPlayerName } from '../session/RemoteSession';
import { ACHIEVEMENTS } from '../shared/achievements';
import { CATALOG, getSkin, titleText, type CosmeticKind } from '../shared/cosmetics';
import { sfx } from '../systems/SoundSystem';

const KIND_LABEL: Record<CosmeticKind, string> = { skin: 'Skin', table: 'Tischdesign', title: 'Titel' };

function rewardName(key: string) {
  const [kind, id] = key.split(':') as [CosmeticKind, string];
  return `${KIND_LABEL[kind]}: ${CATALOG[kind].find((x) => x.id === id)?.name ?? ''}`;
}

/** Achievements and looks. */
export function CollectionPage({ onBack }: { onBack: () => void }) {
  const p = useSolo().getProfile();
  const [tab, setTab] = useState<'achievements' | 'look'>('achievements');
  const done = ACHIEVEMENTS.filter((a) => p.achievements[a.id]?.done).length;
  // Started ones first, then the untouched, finished ones last.
  const order = (id: string) => (p.achievements[id]?.done ? 2 : (p.achievements[id]?.progress ?? 0) > 0 ? 0 : 1);
  const list = [...ACHIEVEMENTS].sort((a, b) => order(a.id) - order(b.id));
  const title = titleText(p.look.title);

  return (
    <div className="mx-auto max-w-5xl px-4 pb-20 pt-4 sm:px-6 sm:pt-6">
      <button onClick={onBack} className="mb-4 flex items-center gap-2 rounded-xl border border-line bg-white/[0.03] py-2 pl-2.5 pr-4 text-sm font-semibold text-muted transition hover:border-gold/40 hover:text-gold-bright sm:mb-6">
        <ArrowLeft size={18} /> Hauptmenü
      </button>
      <div className="gold-border flex items-center gap-4 rounded-[28px] p-4 sm:gap-6 sm:p-6">
        <Figure skin={getSkin(p.look.skin)} size={88} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-2xl font-black text-gold-gradient sm:text-4xl">{savedPlayerName() || 'Du'}</h1>
          {title && <div className="text-sm font-semibold text-[#9eefff]">{title}</div>}
          <div className="mt-1 text-sm text-muted">
            {done} von {ACHIEVEMENTS.length} Erfolgen
          </div>
          <div className="mt-2 h-1.5 max-w-sm overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-gold" style={{ width: `${(done / ACHIEVEMENTS.length) * 100}%` }} />
          </div>
        </div>
        <span className="flex items-center gap-1.5 self-start font-mono text-lg font-bold text-[#e9dcff]">
          {p.tokens} <TokenIcon size={18} />
        </span>
      </div>

      <div role="tablist" aria-label="Sammlung" className="mt-5 grid grid-cols-2 gap-1 rounded-2xl border border-line bg-black/30 p-1 sm:inline-grid">
        {(
          [
            ['achievements', 'Erfolge', Trophy],
            ['look', 'Aussehen', Shirt],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => {
              sfx.click();
              setTab(id);
            }}
            className={`flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition sm:px-8 ${tab === id ? 'bg-gold/15 text-gold-bright' : 'text-muted hover:text-text'}`}
          >
            <Icon size={16} /> {label}
          </button>
        ))}
      </div>

      <div className="mt-4">
        {tab === 'look' ? (
          <CosmeticsPanel />
        ) : (
          <ul className="grid gap-2.5 sm:grid-cols-2">
            {list.map((a) => {
              const s = p.achievements[a.id];
              return (
                <li key={a.id} className={`flex gap-3 rounded-2xl border p-3.5 ${s?.done ? 'border-gold/40 bg-gold/[0.07]' : 'border-line bg-white/[0.025]'}`}>
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${s?.done ? 'bg-gold text-ink' : 'bg-white/[0.06] text-muted'}`}>{s?.done ? <Check size={20} /> : <Trophy size={18} />}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-semibold">{a.title}</span>
                      {a.goal > 1 && !s?.done && (
                        <span className="shrink-0 font-mono text-xs text-muted">
                          {s?.progress ?? 0} / {a.goal}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-sm text-muted">{a.description}</p>
                    {a.unlocks && <p className={`mt-1 text-xs font-semibold ${s?.done ? 'text-gold-bright' : 'text-[#c7b0ff]'}`}>{rewardName(a.unlocks)}</p>}
                    {a.goal > 1 && !s?.done && (
                      <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10">
                        <div className="h-full rounded-full bg-[#a67cff]" style={{ width: `${((s?.progress ?? 0) / a.goal) * 100}%` }} />
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
