import { motion } from 'framer-motion';
import { isRed, type Card } from '../../shared/logic/blackjack';

interface Props {
  card: Card;
  faceDown?: boolean;
  index: number;
}

/** A dealt card that flies in from the shoe and can flip face up. */
export function PlayingCard({ card, faceDown = false, index }: Props) {
  const red = isRed(card);
  const color = red ? 'text-[#c8283c]' : 'text-[#16131b]';
  return (
    <motion.div
      layout
      initial={{ x: 260, y: -160, rotate: 18, opacity: 0 }}
      animate={{ x: 0, y: 0, rotate: (index % 2 ? 1 : -1) * 1.5, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 260, damping: 26 }}
      className="relative h-[124px] w-[88px] shrink-0 [perspective:800px] sm:h-[140px] sm:w-[100px]"
      style={{ marginLeft: index === 0 ? 0 : -34 }}
    >
      <motion.div
        className="relative h-full w-full [transform-style:preserve-3d]"
        initial={false}
        animate={{ rotateY: faceDown ? 180 : 0 }}
        transition={{ duration: 0.5, ease: [0.3, 0.7, 0.3, 1] }}
      >
        {/* Front */}
        <div className="absolute inset-0 flex flex-col justify-between rounded-xl border border-[#d8ccb0] bg-[linear-gradient(160deg,#fffdf7,#f1eadb)] p-2 shadow-[0_10px_24px_-8px_rgb(0_0_0/0.7)] [backface-visibility:hidden]">
          <div className={`flex flex-col items-start leading-none ${color}`}>
            <span className="font-display text-xl font-black">{card.rank}</span>
            <span className="text-lg">{card.suit}</span>
          </div>
          <span className={`absolute inset-0 flex items-center justify-center text-5xl ${color}`}>{card.suit}</span>
          <div className={`flex rotate-180 flex-col items-start leading-none ${color}`}>
            <span className="font-display text-xl font-black">{card.rank}</span>
            <span className="text-lg">{card.suit}</span>
          </div>
        </div>
        {/* Back */}
        <div className="absolute inset-0 rounded-xl border border-gold/50 bg-[#1a0f24] p-1.5 shadow-[0_10px_24px_-8px_rgb(0_0_0/0.7)] [backface-visibility:hidden] [transform:rotateY(180deg)]">
          <div className="h-full w-full rounded-lg border border-gold/40 bg-[repeating-linear-gradient(45deg,rgb(233_196_106/0.18)_0_6px,transparent_6px_12px),repeating-linear-gradient(-45deg,rgb(233_196_106/0.18)_0_6px,transparent_6px_12px)]">
            <div className="flex h-full items-center justify-center">
              <span className="rounded-full border border-gold/60 bg-[#1a0f24] px-2 py-1 font-display text-xs font-black text-gold">EM</span>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
