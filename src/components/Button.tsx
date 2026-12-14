import { motion, type HTMLMotionProps } from 'framer-motion';
import { sfx } from '../systems/SoundSystem';

type Variant = 'gold' | 'ghost' | 'dark' | 'danger' | 'success';

const styles: Record<Variant, string> = {
  gold: 'bg-gradient-to-b from-gold-bright via-gold to-gold-deep text-ink font-extrabold shadow-[0_8px_24px_-8px_rgb(233_196_106/0.6),inset_0_1px_0_rgb(255_255_255/0.6)] hover:brightness-110',
  ghost: 'bg-white/[0.04] text-text border border-line hover:bg-white/[0.08] hover:border-white/15',
  dark: 'bg-surface-3 text-text border border-line hover:border-gold/40',
  danger: 'bg-lose/15 text-lose border border-lose/30 hover:bg-lose/25',
  success: 'bg-win/15 text-win border border-win/30 hover:bg-win/25',
};

const sizes = {
  sm: 'h-9 max-md:h-11 px-3 text-sm rounded-lg',
  md: 'h-11 px-5 text-sm rounded-xl',
  lg: 'h-14 max-md:h-12 px-8 max-md:px-4 text-base rounded-2xl tracking-wide',
};

interface ButtonProps extends HTMLMotionProps<'button'> {
  variant?: Variant;
  size?: keyof typeof sizes;
  silent?: boolean;
}

export function Button({ variant = 'ghost', size = 'md', className = '', silent, onClick, disabled, ...rest }: ButtonProps) {
  return (
    <motion.button
      type="button"
      whileHover={disabled ? undefined : { y: -1 }}
      whileTap={disabled ? undefined : { scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 500, damping: 30 }}
      disabled={disabled}
      onClick={(e) => {
        if (!silent) sfx.click();
        onClick?.(e);
      }}
      className={`inline-flex select-none items-center justify-center gap-2 font-semibold transition-[filter,background-color,border-color,opacity] disabled:cursor-not-allowed disabled:opacity-40 ${styles[variant]} ${sizes[size]} ${className}`}
      {...rest}
    />
  );
}
