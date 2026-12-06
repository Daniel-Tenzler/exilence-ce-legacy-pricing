import type { IExternalPrice } from '../interfaces/external-price.interface';
import type { IItem } from '../interfaces/item.interface';
import type { IPricedItem } from '../interfaces/priced-item.interface';
import { stripItemMarkup } from './item-text.utils';

const frameTypes: Record<string, number> = {
  normal: 0,
  magic: 1,
  rare: 2,
  unique: 3,
  gem: 4,
  skillgem: 4,
  currency: 5,
  divinationcard: 6,
  foil: 9,
  supporterfoil: 10,
};

export function getStashFrameType(item: Pick<IItem, 'frameType' | 'frameTypeId'>) {
  const frameTypeId = item.frameTypeId?.replace(/[^a-z]/gi, '').toLowerCase();
  return item.frameType ?? (frameTypeId ? frameTypes[frameTypeId] : undefined) ?? 0;
}

export function getStashCommodityName(item: IItem, frameType: number) {
  if (frameType !== 5 && frameType !== 6) return undefined;
  const names = [item.name, item.typeLine, item.baseType].map((name) =>
    stripItemMarkup(name ?? '').trim()
  );
  if (frameType === 6) return names.find((name) => name && name !== 'Divination Card');
  return names.find((name) => /\bEssence of\b/i.test(name));
}

const conversions = [
  { name: 'Transmutation Shard', parent: 'Orb of Transmutation', units: 20 },
  { name: 'Scroll Fragment', parent: 'Scroll of Wisdom', units: 5 },
];

export function matchCommodityPrices(item: IPricedItem, prices: IExternalPrice[]) {
  const category =
    item.frameType === 6
      ? 'DivinationCard'
      : item.frameType === 5 && /\bEssence of\b/i.test(item.name)
      ? 'Essence'
      : undefined;
  const conversion = item.frameType === 5 && conversions.some(({ name }) => name === item.name);
  if (!category && !conversion) return undefined;
  const named = prices.filter(
    (price) =>
      price.name === item.name && Number.isFinite(price.calculated) && (price.calculated ?? 0) > 0
  );
  if (conversion) {
    const direct = named.filter((price) => price.priceCategory !== 'CurrencyConversion');
    return direct.length ? direct : named;
  }
  const exact = named.filter((price) => price.priceCategory === category);
  if (exact.length || category === 'DivinationCard') return exact;
  return named.filter((price) => !price.priceCategory && price.frameType === 5);
}

export function addCurrencyConversions(prices: IExternalPrice[]) {
  const derived = conversions.flatMap(({ name, parent, units }) => {
    if (prices.some((price) => price.name === name && (price.calculated ?? 0) > 0)) return [];
    const market = prices.find((price) => price.name === parent);
    if (!market?.calculated || !Number.isFinite(market.calculated) || market.calculated <= 0) {
      return [];
    }
    return [
      {
        ...market,
        name,
        calculated: market.calculated / units,
        totalStacksize: units,
        priceCategory: 'CurrencyConversion',
        priceMatchLabel: `Conversion estimate: ${units} → 1 ${parent}`,
      },
    ];
  });
  return prices.concat(derived);
}

export function getExchangeObservationCount(
  category: string,
  value: number,
  volume: number | undefined
) {
  if (!Number.isFinite(value) || value <= 0) return 0;
  const units =
    volume !== undefined && Number.isFinite(volume) ? Math.round(Math.max(0, volume) / value) : 0;
  // For thin card and essence trades, let the audit apply the confidence setting.
  return category === 'DivinationCard' || category === 'Essence' ? units : Math.max(11, units);
}
