// @vitest-environment jsdom

import { expect, test, vi } from 'vitest';
import { IExternalPrice } from '../interfaces/external-price.interface';
import { IItem } from '../interfaces/item.interface';
import { IPoeNinjaItemOverviewLine } from '../interfaces/poe-ninja/poe-ninja-item-overview-line.interface';
import { getBasePriceInfo, getBasePriceKey, getPlainBasePriceKey } from '../utils/base-price.utils';
import { mapItemsToPricedItems, mergeItemStacks } from '../utils/item.utils';
import { dedupePrices, findPrice } from '../utils/price.utils';
import { pricingService } from './pricing.service';

vi.mock('../index', () => ({}));

const regalia = ({
  id: 'item',
  baseType: 'Vaal Regalia',
  typeLine: 'Vaal Regalia',
  name: 'Fate Mantle',
  frameType: 2,
  ilvl: 86,
  influences: { shaper: true, elder: true },
} as unknown) as IItem;

const basePrice: IExternalPrice = {
  name: 'Vaal Regalia',
  basePriceKey: getBasePriceKey('Vaal Regalia', 86, 'Elder/Shaper'),
  calculated: 125,
  icon: '',
  count: 15,
};
const basePrices = new Map([[basePrice.basePriceKey!, basePrice]]);

test('prices a named rare by its exact base, influence set and item level', () => {
  const [item] = mapItemsToPricedItems([regalia]);
  const result = pricingService.priceItem(item, [], basePrices);
  expect(result).toMatchObject({
    name: 'Fate Mantle Vaal Regalia',
    frameType: 2,
    ilvl: 86,
    total: 125,
  });

  const mismatches = mapItemsToPricedItems([
    { ...regalia, ilvl: 85 },
    { ...regalia, influences: { shaper: true } },
    { ...regalia, corrupted: true },
    { ...regalia, frameType: 3 },
  ]);
  expect(mismatches.map((item) => pricingService.priceItem(item, [], basePrices).total)).toEqual([
    0,
    0,
    0,
    0,
  ]);
});

test('keeps otherwise identical items with different influences or item levels separate', () => {
  const items = mapItemsToPricedItems([
    regalia,
    { ...regalia, ilvl: 85 },
    { ...regalia, influences: undefined, shaper: true },
    { ...regalia, influences: undefined },
    { ...regalia },
  ]);
  const reloaded = items.map((item) => ({ ...item, basePriceKey: undefined }));
  expect(mergeItemStacks(items).map((item) => item.stackSize)).toEqual([2, 1, 1, 1]);
  expect(mergeItemStacks(reloaded).map((item) => item.stackSize)).toEqual([2, 1, 1, 1]);
});

test('keeps base pricing isolated from ordinary prices and matches overrides by base key', () => {
  const ordinary = { ...basePrice, basePriceKey: undefined };
  const override = { ...basePrice, variant: 'Shaper/Elder', customPrice: 100 };
  expect(dedupePrices([ordinary, basePrice, { ...override, count: 1 }])).toEqual([
    ordinary,
    basePrice,
  ]);
  expect(findPrice([ordinary, basePrice], override)).toBe(basePrice);

  const [item] = mapItemsToPricedItems([regalia]);
  const overrides = new Map([[basePrice.basePriceKey!, override]]);
  expect(pricingService.priceItem(item, [ordinary], overrides).total).toBe(100);
});

test('compares quotes that change only item level or only influence', () => {
  const quote = (levelRequired: number, variant: string, chaosValue: number, count: number) =>
    ({
      name: 'Vaal Regalia',
      levelRequired,
      variant,
      chaosValue,
      count,
    } as IPoeNinjaItemOverviewLine);
  const exact = quote(86, 'Elder/Shaper', 125, 4);
  const bare = quote(86, '', 15, 5);
  const info = getBasePriceInfo([
    exact,
    quote(83, 'Elder/Shaper', 22, 30),
    quote(85, 'Shaper/Elder', 35, 7),
    quote(86, 'Hunter', 45, 50),
    bare,
    { ...bare, name: 'Widowsilk Robe', count: 100 },
  ]);
  expect(info.get(exact)).toMatchObject({
    baseName: 'Vaal Regalia',
    exact: { ilvl: 86, influence: 'shaper/elder', chaos: 125, count: 4 },
    otherItemLevel: { ilvl: 85, influence: 'shaper/elder', chaos: 35, count: 7 },
    otherInfluence: { ilvl: 86, influence: undefined, chaos: 15, count: 5 },
  });
  expect(info.get(bare)?.exact).toMatchObject({ ilvl: 86, chaos: 15 });
  const [item] = mapItemsToPricedItems([regalia]);
  const prices = new Map([
    [basePrice.basePriceKey!, { ...basePrice, basePriceInfo: info.get(exact) }],
  ]);
  expect(pricingService.priceItem(item, [], prices).basePriceInfo).toBe(info.get(exact));
});

test('prices clean uninfluenced bases only at their exact item level', () => {
  const name = 'Amethyst Ring';
  const item = { ...regalia, name: '', baseType: name, typeLine: name, frameType: 0, influences: {} };
  const key = getPlainBasePriceKey(name, 86)!;
  const prices = new Map([[key, { ...basePrice, name, basePriceKey: key, calculated: 18 }]]);
  const [normal, lower, rare, eldritch] = mapItemsToPricedItems([
    item, { ...item, ilvl: 85 }, { ...item, frameType: 2 }, { ...item, searing: true },
  ]);
  const totals = [normal, lower, rare, eldritch].map((base) =>
    pricingService.priceItem(base, [], prices).total
  );
  expect(totals).toEqual([18, 0, 0, 0]);
});
