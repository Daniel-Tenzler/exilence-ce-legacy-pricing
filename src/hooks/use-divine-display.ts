import { useStores } from '..';
import { useLocalStorage } from './use-local-storage';

export function useDivineDisplay() {
  const { priceStore } = useStores();
  const [useDivines, setUseDivines] = useLocalStorage('exilenceCE:itemTable:useDivines', false);
  const divinePrice = priceStore.divinePrice;
  const availableDivineRate =
    typeof divinePrice === 'number' && Number.isFinite(divinePrice) && divinePrice > 0
      ? divinePrice
      : undefined;

  return { useDivines: useDivines === true, setUseDivines, availableDivineRate };
}
