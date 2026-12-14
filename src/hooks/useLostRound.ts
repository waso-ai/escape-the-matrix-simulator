import { useEffect, type RefObject } from 'react';
import { useCasino } from './useCasino';

/**
 * A multi-step round can disappear under the player: the level ended or the connection was
 * gone for too long. Then the game has to return to its betting state instead of hanging.
 */
export function useLostRound(tx: RefObject<string | null>, active: boolean, onLost: () => void) {
  const { run } = useCasino();
  useEffect(() => {
    if (active && tx.current && !run.open[tx.current]) onLost();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run.open, active]);
}
