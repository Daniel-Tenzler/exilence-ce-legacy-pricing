import { IExternalPrice } from '../interfaces/external-price.interface';
import { IPricedItem } from '../interfaces/priced-item.interface';
import { getModifierText, stripItemMarkup } from './item-text.utils';

const abyssUniques = new Set([
  'Lightpoacher',
  'Shroud of the Lightless',
  'Bubonic Trail',
  'Tombfist',
  'Hale Negator',
  'Command of the Pit',
]);

export function getAbyssUniqueVariant(
  name: string,
  sockets: { sColour?: string }[],
  modifiers?: Parameters<typeof getModifierText>[0][]
) {
  if (!abyssUniques.has(name)) return undefined;
  const stated = (modifiers ?? [])
    .map(getModifierText)
    .map(stripItemMarkup)
    .map((text) => /^Has ([1-6]) Abyssal Sockets?$/i.exec(text.trim()))
    .find(Boolean);
  const count = stated
    ? Number(stated[1])
    : sockets.filter((socket) => socket.sColour?.toUpperCase() === 'A').length;
  return count ? `${count} ${count === 1 ? 'Jewel' : 'Jewels'}` : '';
}

export function matchUniquePrices(item: IPricedItem, prices: IExternalPrice[]) {
  if (item.identified === false || !item.name) return [];
  const candidates = prices.filter(
    (price) =>
      !price.basePriceKey &&
      price.name === item.name &&
      (price.links === item.links || (item.links < 5 && (price.links ?? 0) < 5)) &&
      (!price.variant || price.variant === item.variant)
  );
  const preferred = candidates.filter((price) => price.frameType === item.frameType);
  const selected = preferred.length
    ? preferred
    : candidates.filter((price) => price.frameType === (item.frameType === 3 ? 10 : 3));
  const compatibleQuality = selected.filter(
    (price) => !price.quality || price.quality === item.quality
  );
  return compatibleQuality.length === 1
    ? compatibleQuality
    : selected.filter((price) => !price.quality);
}
