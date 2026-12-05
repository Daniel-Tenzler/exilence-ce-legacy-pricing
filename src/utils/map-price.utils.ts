import { IExternalPrice } from '../interfaces/external-price.interface';
import { IItem } from '../interfaces/item.interface';
import { IPricedItem } from '../interfaces/priced-item.interface';

const blightMapName = /^(Blighted|Blight-ravaged) Map \(Tier (\d+)\)$/i;


export function getMapGeneration(icon?: string) {
  const image = icon && /^https:\/\/(?:web|www)\.poecdn\.com\/gen\/image\/([\w-]+=*)\//i.exec(icon);
  if (!image) return undefined;
  try {
    const data = JSON.parse(atob(image[1].replace(/-/g, '+').replace(/_/g, '/')));
    const generation = Array.isArray(data) && data.find((entry) => Number.isInteger(entry?.mn));
    if (generation && generation.mn > 0) return generation.mn as number;
  } catch {
    // Older artwork may use a plain icon URL.
  }
}

export function getBlightMapName(item: IItem, mapTier: number) {
  if (item.frameType > 2) return undefined;
  const tieredBase = blightMapName.exec(item.baseType ?? '') ?? blightMapName.exec(item.typeLine);
  const type = tieredBase?.[1] ?? /^(Blighted|Blight-ravaged)\s/i.exec(item.typeLine)?.[1];
  const tier = mapTier || Number(tieredBase?.[2]);
  if (type && tier >= 1 && tier <= 17) {
    return `${type.toLowerCase() === 'blighted' ? 'Blighted' : 'Blight-ravaged'} Map (Tier ${tier})`;
  }
}

export function matchSpecialMapPrices(item: IPricedItem, prices: IExternalPrice[]) {
  if (!blightMapName.test(item.name) || item.frameType > 2) return undefined;

  const matches = prices.filter(
    (price) =>
      (price.priceCategory === 'BlightedMap' || price.priceCategory === 'BlightRavagedMap') &&
      price.name === item.name &&
      price.tier === item.tier
  );
  if (item.mapGeneration !== undefined) {
    return matches.filter((price) => price.mapGeneration === item.mapGeneration);
  }

  // Use only numbered modern generations for a fallback, never a named legacy variant.
  const modern = matches.filter((price) => /^(?:,\s*)?Gen-\d+$/i.test(price.variant ?? ''));
  const latest = Math.max(0, ...modern.map((price) => price.mapGeneration ?? 0));
  return latest ? modern.filter((price) => price.mapGeneration === latest) : [];
}
