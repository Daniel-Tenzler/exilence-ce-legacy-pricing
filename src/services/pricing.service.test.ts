// @vitest-environment jsdom

import { expect, test, vi } from 'vitest';
import { IExternalPrice } from '../interfaces/external-price.interface';
import { IItem } from '../interfaces/item.interface';
import { IPoeNinjaItemOverviewLine } from '../interfaces/poe-ninja/poe-ninja-item-overview-line.interface';
import { getBasePriceInfo, getBasePriceKey, getPlainBasePriceKey } from '../utils/base-price.utils';
import { getClusterPriceKey } from '../utils/cluster-price.utils';
import { addCurrencyConversions } from '../utils/commodity-price.utils';
import { getFoulbornPriceKey } from '../utils/foulborn-price.utils';
import { mapItemsToPricedItems, mergeItemStacks } from '../utils/item.utils';
import { readManualPrices, saveManualPrice } from '../utils/manual-price.utils';
import {
  dedupePrices,
  excludeLegacyMaps,
  findPrice,
  getExternalPriceFromNinjaExchangeLine,
} from '../utils/price.utils';
import { auditSnapshot, formatUnpricedReport } from '../utils/pricing-audit.utils';
import {
  getSuggestedTradeModifiers,
  getTomeSearchGroups,
  getTradeSearchUrl,
} from '../utils/trade-search.utils';
import { getVisceraPriceKey } from '../utils/viscera-price.utils';
import { pricingService } from './pricing.service';

vi.mock('../index', () => ({}));

const regalia = {
  id: 'item',
  baseType: 'Vaal Regalia',
  typeLine: 'Vaal Regalia',
  name: 'Fate Mantle',
  frameType: 2,
  ilvl: 86,
  influences: { shaper: true, elder: true },
} as unknown as IItem;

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
    0, 0, 0, 0,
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

test('reports confidence and rejected items without counting exclusions in net worth', () => {
  const [shaper, unsupported, chaos, expensive, ambiguous] = mapItemsToPricedItems([
    regalia,
    { ...regalia, ilvl: 85 },
    { ...regalia, name: '', typeLine: 'Chaos Orb', frameType: 5, stackSize: 10 },
    { ...regalia, name: '', typeLine: 'Chromatic Orb', frameType: 5 },
    { ...regalia, name: '', typeLine: 'Regal Orb', frameType: 5 },
  ]);
  const prices = [
    { ...basePrice, count: 4, listingCount: 15 },
    { name: 'Chromatic Orb', count: 15, calculated: 0.1, icon: '' },
    { name: 'Regal Orb', count: 15, calculated: 3, icon: '' },
    { name: 'Regal Orb', count: 15, calculated: 4, icon: '' },
  ];
  const tabs = [
    {
      stashTabId: 'tab',
      value: 0,
      pricedItems: [shaper, unsupported, chaos, expensive, ambiguous],
    },
  ];
  const settings = { lowConfidencePricing: false, totalPriceThreshold: 0, priceThreshold: 1 };
  const result = auditSnapshot(
    tabs,
    prices,
    settings,
    'Standard',
    pricingService.priceItem,
    mergeItemStacks
  );
  expect(result.pricedTabs[0].value).toBe(10);
  expect(result.audit).toMatchObject({
    higherConfidence: 10,
    includedLowConfidence: 0,
    excludedLowConfidence: 125,
    groups: {
      'low-confidence': { stacks: 1, rows: [{ count: 4, listingCount: 15 }] },
      threshold: { stacks: 1 },
      ambiguous: { stacks: 1 },
      'no-match': { stacks: 1 },
    },
  });
  const included = auditSnapshot(
    tabs,
    prices,
    { ...settings, lowConfidencePricing: true },
    'Standard',
    pricingService.priceItem,
    mergeItemStacks
  );
  expect(included.pricedTabs[0].value).toBe(135);
  expect(included.audit.includedLowConfidence).toBe(125);
});

test('reports separate pricing durations and original priced stack counts per tab', () => {
  const tabs = [
    {
      stashTabId: 'equipment',
      value: 0,
      pricedItems: mapItemsToPricedItems([
        regalia,
        { ...regalia, id: 'matching-stack' },
        { ...regalia, id: 'manual-stack', ilvl: 85, stackSize: 2 },
        { ...regalia, id: 'unpriced-stack', ilvl: 84 },
      ]),
    },
    { stashTabId: 'empty', value: 0, pricedItems: [] },
  ];
  const settings = { lowConfidencePricing: false, totalPriceThreshold: 0, priceThreshold: 0 };
  const onTabPriced = vi.fn();
  let time = 0;
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => time);

  try {
    const { pricedTabs } = auditSnapshot(
      tabs,
      [basePrice],
      settings,
      'Standard',
      (...args) => {
        time += 10;
        return pricingService.priceItem(...args);
      },
      (...args) => {
        time += args[0].length;
        return mergeItemStacks(...args);
      },
      { league: 'Standard', prices: new Map([['manual-stack', 5]]) },
      onTabPriced
    );

    expect(onTabPriced.mock.calls).toEqual([
      [tabs[0], 35, 3],
      [tabs[1], 0, 0],
    ]);
    expect(pricedTabs[0].pricedItems).toHaveLength(2);
    expect(pricedTabs.map((tab) => tab.value)).toEqual([260, 0]);
  } finally {
    clock.mockRestore();
  }
});

test('prices cluster jewels by enchant, passive count and item-level bracket', () => {
  const baseType = 'Large Cluster Jewel';
  const jewel = {
    ...regalia,
    baseType,
    typeLine: baseType,
    influences: undefined,
    ilvl: 86,
    enchantMods: [
      'Adds 8 Passive Skills',
      'Added Small Passive Skills grant: 10% increased Attack Damage',
    ],
  };
  const key = getClusterPriceKey(baseType, '10% increased Attack Damage', '8 passives', 84)!;
  const prices = new Map([
    [
      key,
      {
        ...basePrice,
        basePriceKey: key,
        name: '10% increased Attack Damage',
        variant: '8 passives',
        ilvl: 84,
      },
    ],
  ]);
  const [matching, lowerLevel, corrupted] = mapItemsToPricedItems([
    jewel,
    { ...jewel, ilvl: 83 },
    { ...jewel, corrupted: true },
  ]);
  expect(mergeItemStacks([matching, lowerLevel, corrupted])).toHaveLength(3);
  expect(pricingService.priceItem(matching, [], prices).total).toBe(125);
  expect(pricingService.priceItem(lowerLevel, [], prices).total).toBe(0);
  expect(pricingService.priceItem(corrupted, [], prices).total).toBe(0);
});

test('matches gem aliases without choosing a broader quote over the exact variant', () => {
  const [gem] = mapItemsToPricedItems([
    {
      ...regalia,
      name: '',
      typeLine: 'Automation Support',
      frameType: 4,
      properties: [
        { name: 'Level', values: [['14', 0]] },
        { name: 'Quality', values: [['+10%', 0]] },
      ] as IItem['properties'],
    },
  ]);
  const baseline: IExternalPrice = {
    name: 'Automation',
    frameType: 4,
    level: 1,
    quality: 0,
    count: 25,
    calculated: 3,
    icon: '',
  };
  const exact = { ...baseline, level: 14, quality: 10, count: 4, calculated: 35 };
  const corrupted = { ...exact, corrupted: true, count: 25, calculated: 350 };
  const tabs = [{ stashTabId: 'gems', value: 0, pricedItems: [gem] }];
  const settings = { lowConfidencePricing: false, totalPriceThreshold: 0, priceThreshold: 0 };
  const run = (prices: IExternalPrice[]) =>
    auditSnapshot(tabs, prices, settings, 'Standard', pricingService.priceItem, mergeItemStacks);

  const excluded = run([baseline, exact, corrupted]);
  expect(excluded.pricedTabs[0].value).toBe(0);
  expect(excluded.audit.excludedLowConfidence).toBe(35);
  const approximate = run([baseline, corrupted]);
  expect(approximate.pricedTabs[0].pricedItems[0]).toMatchObject({
    name: 'Automation Support',
    level: 14,
    quality: 10,
    calculated: 3,
    priceMatchLabel: 'Market comparison: level 1, 0% quality',
  });
  expect(run([baseline, { ...exact, count: 18 }, corrupted]).pricedTabs[0].value).toBe(35);
});

test('does not use a different level to price Empower or a corrupted gem', () => {
  const [gem] = mapItemsToPricedItems([
    {
      ...regalia,
      name: '',
      typeLine: 'Empower Support',
      frameType: 4,
      properties: [{ name: 'Level', values: [['3', 0]] }] as IItem['properties'],
    },
  ]);
  const quote: IExternalPrice = {
    name: 'Empower Support',
    frameType: 4,
    level: 1,
    quality: 0,
    count: 25,
    calculated: 3,
    icon: '',
  };
  expect(pricingService.priceItem(gem, [quote], new Map()).total).toBe(0);
  expect(
    pricingService.priceItem(
      { ...gem, name: 'Absolution', corrupted: true },
      [{ ...quote, name: 'Absolution', corrupted: true }],
      new Map()
    ).total
  ).toBe(0);
});

test('matches Blighted Maps by generation and keeps fallback estimates out of Core value', () => {
  const name = 'Blighted Map (Tier 16)';
  const [exact, unknown, missing] = mapItemsToPricedItems(
    [20, undefined, 77].map((generation) => ({
      ...regalia,
      name: '',
      typeLine: name,
      baseType: name,
      icon: generation
        ? `https://web.poecdn.com/gen/image/${btoa(
            JSON.stringify([28, 14, { mn: generation }])
          )}/hash/map.png`
        : 'https://web.poecdn.com/image/map.png',
    }))
  );
  expect(mergeItemStacks([exact, unknown, missing])).toHaveLength(3);
  const prices: IExternalPrice[] = [
    {
      name,
      tier: 16,
      priceCategory: 'BlightedMap',
      variant: ', Gen-20',
      mapGeneration: 20,
      count: 15,
      calculated: 20,
      icon: '',
    },
    {
      name,
      tier: 16,
      priceCategory: 'BlightedMap',
      variant: 'Gen-24',
      mapGeneration: 24,
      count: 40,
      calculated: 24,
      icon: '',
    },
    {
      name,
      tier: 16,
      priceCategory: 'BlightedMap',
      variant: 'Ritual',
      mapGeneration: 10,
      count: 4,
      calculated: 900,
      icon: '',
    },
  ];
  const tabs = [{ stashTabId: 'maps', value: 0, pricedItems: [exact, unknown, missing] }];
  const settings = { lowConfidencePricing: true, totalPriceThreshold: 0, priceThreshold: 0 };
  const run = (lowConfidencePricing: boolean) =>
    auditSnapshot(
      tabs,
      excludeLegacyMaps(prices),
      { ...settings, lowConfidencePricing },
      'Standard',
      pricingService.priceItem,
      mergeItemStacks
    );
  expect(run(true).audit).toMatchObject({ higherConfidence: 20, includedLowConfidence: 24 });
  expect(run(true).audit.groups['no-match'].stacks).toBe(1);
  expect(run(false).audit.excludedLowConfidence).toBe(24);
  expect(run(true).pricedTabs[0].pricedItems[1].mapGeneration).toBeUndefined();
});

test('uses the single highest-priced open room on a Chronicle and excludes blocked rooms', () => {
  const name = 'Chronicle of Atzoatl';
  const [temple, noRoomData, propertyRooms] = mapItemsToPricedItems([
    {
      ...regalia,
      name: '',
      typeLine: name,
      baseType: name,
      frameType: 5,
      explicitMods: [
        'Open Rooms:',
        'Tombs',
        "Doryani's Institute (Tier 3)",
        'Obstructed Rooms:',
        'Locus of Corruption (Tier 3)',
      ],
    },
    {
      ...regalia,
      name: '',
      typeLine: name,
      baseType: name,
      frameType: 5,
      flavourText: ['Locus of Corruption (Tier 3)'],
    },
    {
      ...regalia,
      name: '',
      typeLine: name,
      frameType: 5,
      additionalProperties: [
        {
          name: 'Open Rooms: %0',
          values: [['Tombs\n<default>{Doryani’s Institute}\nBlocked Rooms: Locus of Corruption']],
          type: 0,
          displayMode: 0,
        },
      ],
    },
  ]);
  const prices: IExternalPrice[] = [
    {
      name: 'Locus of Corruption (Tier 3)',
      count: 50,
      calculated: 800,
      icon: '',
      priceCategory: 'IncursionTemple',
    },
    {
      name: "Doryani's Institute (Tier 3)",
      count: 50,
      calculated: 100,
      icon: '',
      priceCategory: 'IncursionTemple',
    },
    { name: 'Tombs', count: 50, calculated: 10, icon: '', priceCategory: 'IncursionTemple' },
  ];
  expect(pricingService.priceItem(temple, prices, new Map())).toMatchObject({
    name,
    total: 100,
    priceIsEstimate: true,
    priceMatchLabel: "Open room estimate: Doryani's Institute (Tier 3)",
  });
  expect(pricingService.priceItem(noRoomData, prices, new Map()).total).toBe(0);
  expect(pricingService.priceItem(propertyRooms, prices, new Map()).total).toBe(100);
});

test('prices normalized exchange items and includes thin trades only when configured', () => {
  const [card, essence] = mapItemsToPricedItems([
    {
      ...regalia,
      name: 'The Warlord',
      typeLine: 'The Warlord',
      frameType: undefined!,
      frameTypeId: 'DivinationCard',
    },
    {
      ...regalia,
      name: '[Woe|Wailing Essence of Woe]',
      typeLine: 'Wailing Essence of Woe',
      frameType: undefined!,
      frameTypeId: 'Currency',
      stackSize: 3,
    },
  ]);
  const quote = (name: string, category: string, value: number, volume: number) =>
    getExternalPriceFromNinjaExchangeLine(
      { id: name, primaryValue: value, volumePrimaryValue: volume },
      { id: name, name },
      category,
      'Covens'
    );
  const prices = [
    quote('The Warlord', 'DivinationCard', 10, 8.33),
    quote('Wailing Essence of Woe', 'Essence', 1, 0.1667),
    { ...quote('Wailing Essence of Woe', 'Currency', 99, 99), priceCategory: undefined },
  ];
  const check = (lowConfidencePricing: boolean) =>
    auditSnapshot(
      [{ stashTabId: 'tab', value: 0, pricedItems: [card, essence] }],
      prices,
      { lowConfidencePricing, totalPriceThreshold: 0, priceThreshold: 0 },
      'Covens',
      pricingService.priceItem,
      mergeItemStacks
    );
  expect(check(false).audit.groups['low-confidence'].rows).toEqual([
    expect.objectContaining({ name: 'The Warlord', value: 10, exchangeVolume: 8.33 }),
    expect.objectContaining({ name: 'Wailing Essence of Woe', value: 3, exchangeVolume: 0.1667 }),
  ]);
  expect(check(true).pricedTabs[0].value).toBe(13);
});

test('values shards from live parent quotes without displacing an observed shard price', () => {
  const [shard, fragment] = mapItemsToPricedItems([
    { ...regalia, name: '', typeLine: 'Transmutation Shard', frameType: 5, stackSize: 10 },
    { ...regalia, name: '', typeLine: 'Scroll Fragment', frameType: 5 },
  ]);
  const prices = addCurrencyConversions([
    { name: 'Orb of Transmutation', calculated: 0.07, icon: '', count: 100 },
    { name: 'Scroll of Wisdom', calculated: 0.02, icon: '', count: 100 },
  ]);
  expect(pricingService.priceItem({ ...shard }, prices, new Map())).toMatchObject({
    total: 0.035,
    priceIsEstimate: true,
    priceMatchLabel: 'Conversion estimate: 20 → 1 Orb of Transmutation',
  });
  expect(pricingService.priceItem(fragment, prices, new Map()).total).toBe(0.004);
  const direct = { name: shard.name, calculated: 0.01, icon: '', count: 35, frameType: 5 };
  expect(pricingService.priceItem(shard, [...prices, direct], new Map()).total).toBe(0.1);
});

test('matches alternate gem names and identified Lightpoacher socket variants', () => {
  const property = (name: string, value: string) => ({
    name,
    values: [[value]],
    type: 0,
    displayMode: 0,
  });
  const [rune, thunder, lightpoacher, unknown] = mapItemsToPricedItems([
    {
      ...regalia,
      name: '',
      baseType: 'Stormbind',
      typeLine: 'Rune Blast',
      frameType: 4,
      properties: [property('Level', '1'), property('Quality', '+20%')],
    },
    {
      ...regalia,
      name: '',
      baseType: 'Thunderstorm',
      typeLine: 'Thunderburst',
      frameType: 4,
      properties: [property('Level', '1'), property('Quality', '+23%')],
      corrupted: true,
    },
    {
      ...regalia,
      name: 'Lightpoacher',
      typeLine: 'Great Crown',
      baseType: 'Great Crown',
      frameType: 3,
      identified: true,
      explicitMods: ['Has 1 Abyssal Socket'],
    },
    {
      ...regalia,
      name: '',
      typeLine: 'Heavy Belt',
      baseType: 'Heavy Belt',
      frameType: 3,
      identified: false,
    },
  ]);
  const prices: IExternalPrice[] = [
    { name: 'Stormbind', frameType: 4, level: 1, quality: 20, calculated: 2, count: 40, icon: '' },
    {
      name: 'Thunderstorm',
      frameType: 4,
      level: 1,
      quality: 23,
      corrupted: true,
      calculated: 1,
      count: 40,
      icon: '',
    },
    { name: 'Lightpoacher', frameType: 3, variant: '1 Jewel', calculated: 4, count: 100, icon: '' },
    {
      name: 'Lightpoacher',
      frameType: 3,
      variant: '2 Jewels',
      calculated: 19,
      count: 100,
      icon: '',
    },
    { name: 'Heavy Belt', frameType: 3, calculated: 9999, count: 100, icon: '' },
  ];
  const { pricedTabs } = auditSnapshot(
    [{ stashTabId: 'tab', value: 0, pricedItems: [rune, thunder, lightpoacher, unknown] }],
    prices,
    { lowConfidencePricing: false, totalPriceThreshold: 0, priceThreshold: 0 },
    'Covens',
    pricingService.priceItem,
    mergeItemStacks
  );
  expect(pricedTabs[0].pricedItems.map(({ name, total }) => [name, total])).toEqual([
    ['Rune Blast', 2],
    ['Thunderburst', 1],
    ['Lightpoacher', 4],
  ]);
});

test('groups Forbidden Tomes by displayed area level and chooses defining rare rolls', () => {
  const tome = {
    ...regalia,
    name: '',
    baseType: 'Forbidden Tome',
    typeLine: 'Forbidden Tome',
    frameType: 5,
  };
  const items = mapItemsToPricedItems([
    { ...tome, ilvl: 85 },
    { ...tome, ilvl: 83 },
    {
      ...tome,
      ilvl: 85,
      properties: [{ name: 'Area Level', values: [['76']], type: 0, displayMode: 0 }],
    },
    {
      ...regalia,
      name: 'Gale Butcher',
      typeLine: 'Viridian Jewel',
      baseType: 'Viridian Jewel',
      corrupted: true,
      implicitMods: ['Corrupted Blood cannot be inflicted on you'],
    },
    {
      ...regalia,
      name: 'Onslaught Road',
      typeLine: 'Titan Greaves',
      baseType: 'Titan Greaves',
      explicitMods: [
        '30% increased Movement Speed',
        '+90 to maximum Life',
        '+39% to Cold Resistance',
        '+40% to Lightning Resistance',
      ],
      craftedMods: ['+13% to Fire and Chaos Resistances'],
    },
  ]);
  const { audit } = auditSnapshot(
    [{ stashTabId: 'tab', value: 0, pricedItems: items }],
    [],
    { lowConfidencePricing: true, totalPriceThreshold: 0, priceThreshold: 0 },
    'Covens',
    pricingService.priceItem,
    mergeItemStacks
  );
  const rows = audit.groups['no-match'].rows;
  const groups = getTomeSearchGroups('Covens', rows);
  expect(groups.map(({ areaLevel, quantity }) => [areaLevel, quantity])).toEqual([
    [83, 2],
    [76, 1],
  ]);
  const query = JSON.parse(new URL(groups[0].url).searchParams.get('q')!).query;
  expect(query).toMatchObject({
    type: 'Forbidden Tome',
    filters: {
      map_filters: { filters: { area_level: { min: 83 } } },
    },
  });
  expect(query.filters.misc_filters).toBeUndefined();
  const lowerQuery = JSON.parse(new URL(groups[1].url).searchParams.get('q')!).query;
  expect(lowerQuery.filters.map_filters.filters.area_level).toEqual({ min: 76, max: 76 });
  const jewel = rows.find((row) => row.name.startsWith('Gale Butcher'))!;
  const jewelQuery = JSON.parse(
    new URL(
      getTradeSearchUrl('Covens', jewel, getSuggestedTradeModifiers(jewel))!
    ).searchParams.get('q')!
  ).query;
  expect(jewelQuery.stats).toEqual([
    { type: 'and', filters: [{ id: 'implicit.stat_1658498488' }] },
  ]);
  const boots = rows.find((row) => row.name.startsWith('Onslaught Road'))!;
  expect(getSuggestedTradeModifiers(boots)).toEqual([
    '30% increased Movement Speed',
    '+90 to maximum Life',
    '+40% to Lightning Resistance',
    '+39% to Cold Resistance',
  ]);
});

test('prices clean uninfluenced bases only at their exact item level', () => {
  const name = 'Amethyst Ring';
  const item = {
    ...regalia,
    name: '',
    baseType: name,
    typeLine: name,
    frameType: 0,
    influences: {},
  };
  const key = getPlainBasePriceKey(name, 86)!;
  const prices = new Map([[key, { ...basePrice, name, basePriceKey: key, calculated: 18 }]]);
  const [normal, lower, rare, eldritch] = mapItemsToPricedItems([
    item,
    { ...item, ilvl: 85 },
    { ...item, frameType: 2 },
    { ...item, searing: true },
  ]);
  const totals = [normal, lower, rare, eldritch].map(
    (base) => pricingService.priceItem(base, [], prices).total
  );
  expect(totals).toEqual([18, 0, 0, 0]);
});

test('matches Viscera by full name and distinct implicit modifiers, not roll values', () => {
  const name = "Coven Queen's Crown";
  const item = {
    ...regalia,
    frameType: 15,
    name: '',
    typeLine: name,
    baseType: name,
    implicitMods: ['12% more Maximum Lightning Damage', '+1 to maximum number of Spectres'],
  };
  const key = getVisceraPriceKey(name, [
    { text: '+1 to maximum number of Spectres' },
    { text: '(10-12)% more Maximum Lightning Damage' },
  ])!;
  const quote = { ...basePrice, name, basePriceKey: key, calculated: 99 };
  const [matching, wrongMod, wrongGrade, missingMods, newerPayload] = mapItemsToPricedItems([
    item,
    { ...item, implicitMods: ['12% more Maximum Fire Damage', item.implicitMods[1]] },
    { ...item, typeLine: `Greater ${name}` },
    { ...item, implicitMods: [] },
    { ...item, frameType: undefined!, frameTypeId: 'Viscera' },
  ]);
  expect(mergeItemStacks([matching, wrongMod])).toHaveLength(2);
  const market = new Map([[key, quote]]);
  expect(
    [matching, wrongMod, wrongGrade, missingMods, newerPayload].map(
      (row) => pricingService.priceItem(row, [quote], market).total
    )
  ).toEqual([99, 0, 0, 0, 99]);
  expect(pricingService.priceItem(matching, [], new Map()).total).toBe(0);
});

test('counts all unpriced categories and keeps the largest stacks with a fallback name', () => {
  const [gem, flask, unnamed, viscera] = mapItemsToPricedItems([
    { ...regalia, name: '', typeLine: 'Absolution', frameType: 4, stackSize: 7 },
    { ...regalia, name: '', typeLine: 'Aquamarine Flask', frameType: 0 },
    { ...regalia, name: '', typeLine: '', baseType: '', frameType: 0, influences: {} },
    { ...regalia, name: '', typeLine: "Baran's Head", frameType: 15, stackSize: 12 },
  ]);
  gem.name = ' ';
  const smallStacks = Array.from({ length: 100 }, (_, id) => ({ ...flask, uuid: `${id}` }));
  const { audit } = auditSnapshot(
    [{ stashTabId: 'tab', value: 0, pricedItems: [...smallStacks, unnamed, gem, viscera] }],
    [],
    { lowConfidencePricing: true, totalPriceThreshold: 0, priceThreshold: 0 },
    'Standard',
    pricingService.priceItem,
    mergeItemStacks
  );
  const group = audit.groups['no-match'];
  expect(group.stacks).toBe(103);
  expect(group.rows).toHaveLength(103);
  expect(group.rows.slice(0, 2).map((row) => row.name)).toEqual(["Baran's Head", 'Absolution']);
  expect(group.categories).toMatchObject({
    Flasks: { stacks: 100, quantity: 100 },
    Gems: { stacks: 1, quantity: 7 },
    Viscera: { stacks: 1, quantity: 12 },
    'Equipment and bases': { stacks: 1, quantity: 1 },
  });
  const copied = formatUnpricedReport(audit, 'no-match');
  expect(copied).toContain('Unpriced items — No usable match');
  expect(copied).toContain('Stacks: 103');
  expect(copied).toContain("Baran's Head ×12 | Viscera");
  expect(copied).toContain('Absolution ×7 | Gems');
  expect(copied.match(/Aquamarine Flask ×1/g)).toHaveLength(100);
  expect(copied).toContain('Unnamed item ×1');
  expect(copied).not.toContain('Recorded stacks:');
  const truncated = {
    ...audit,
    groups: { ...audit.groups, 'no-match': { ...group, rows: group.rows.slice(0, 100) } },
  };
  expect(formatUnpricedReport(truncated, 'no-match')).toContain('Recorded stacks: 100 of 103');
});

test('applies a saved price only to the exact stash item in its league', () => {
  const [rare, another] = mapItemsToPricedItems([
    { ...regalia, id: 'manual-rare', fracturedMods: ['+45% to Fire Resistance'] },
    { ...regalia, id: 'other-rare', fracturedMods: ['+20% to Cold Resistance'] },
  ]);
  const settings = { lowConfidencePricing: false, totalPriceThreshold: 100, priceThreshold: 0 };
  const tabs = [{ stashTabId: 'tab', value: 0, pricedItems: [rare, another] }];
  const run = (league: string) =>
    auditSnapshot(tabs, [], settings, 'Standard', pricingService.priceItem, mergeItemStacks, {
      league,
      prices: readManualPrices(league),
    });

  const unpriced = run('Covens');
  expect(unpriced.audit.groups['no-match'].rows).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        itemId: 'manual-rare',
        modifiers: ['Fractured: +45% to Fire Resistance'],
      }),
      expect.objectContaining({
        itemId: 'other-rare',
        modifiers: ['Fractured: +20% to Cold Resistance'],
      }),
    ])
  );
  const copied = formatUnpricedReport(unpriced.audit, 'no-match');
  expect(copied).toContain('Stash league: Covens | Price league: Standard');
  expect(copied).toContain('Fractured: +45% to Fire Resistance');
  expect(copied).not.toContain('manual-rare');

  saveManualPrice('Covens', 'manual-rare', 70);
  const priced = run('Covens');
  expect(priced.audit).toMatchObject({
    manualPriceLeague: 'Covens',
    manualValue: 70,
    higherConfidence: 0,
  });
  expect(priced.pricedTabs[0].value).toBe(70);
  expect(priced.pricedTabs[0].pricedItems[0]).toMatchObject({
    itemId: 'manual-rare',
    manualUnitPrice: 70,
  });
  expect(priced.pricedTabs[0].pricedItems[0]).not.toHaveProperty('priceCheckModifiers');
  expect(priced.audit.groups['no-match'].rows).toHaveLength(1);
  expect(run('Standard').audit.manualValue).toBe(0);
  expect(unpriced.pricedTabs[0].value).toBe(0);

  saveManualPrice('Covens', 'manual-rare', 85);
  expect(run('Covens').audit.manualValue).toBe(85);
  saveManualPrice('Covens', 'manual-rare');
  expect(run('Covens').audit.manualValue).toBe(0);
  expect(() => saveManualPrice('Covens', 'manual-rare', 0)).toThrow();
});

test('builds a browser search from an audited rare and only its selected comparable rolls', () => {
  const [rare] = mapItemsToPricedItems([
    {
      ...regalia,
      identified: true,
      corrupted: false,
      influences: {},
      explicitMods: [
        { description: '+45% to Fire Resistance', flags: { fractured: true } },
        { description: '+91 to maximum Life' },
        { description: '+12% chance to [Spell Suppression|Suppress Spell Damage]' },
        { description: '+22% to Fire and Cold Resistances' },
      ] as unknown as string[],
    },
  ]);
  const { audit } = auditSnapshot(
    [{ stashTabId: 'tab', value: 0, pricedItems: [rare] }],
    [],
    { lowConfidencePricing: true, totalPriceThreshold: 0, priceThreshold: 0 },
    'Standard',
    pricingService.priceItem,
    mergeItemStacks,
    { league: 'Private League', prices: new Map() }
  );
  const [row] = audit.groups['no-match'].rows;
  expect(new URL(getTradeSearchUrl(audit.league, row)!).pathname).toBe('/trade/search/Standard');
  expect(
    JSON.parse(new URL(getTradeSearchUrl(audit.league, row)!).searchParams.get('q')!).query.stats
  ).toEqual([]);
  const url = new URL(
    getTradeSearchUrl(audit.league, row, [row.modifiers![0], row.modifiers![2], row.modifiers![3]])!
  );
  expect(JSON.parse(url.searchParams.get('q')!)).toEqual({
    query: {
      status: { option: 'online' },
      type: 'Vaal Regalia',
      stats: [
        { type: 'and', filters: [{ id: 'fractured.stat_3372524247', value: { min: 45 } }] },
        {
          type: 'count',
          value: { min: 1 },
          filters: [
            { id: 'explicit.stat_3680664274', value: { min: 12 } },
            { id: 'explicit.stat_492027537', value: { min: 12 } },
          ],
        },
      ],
      filters: {
        type_filters: { filters: { rarity: { option: 'rare' } } },
        misc_filters: {
          filters: {
            ilvl: { min: 86 },
            corrupted: { option: 'false' },
            fractured_item: { option: 'true' },
          },
        },
      },
    },
    sort: { price: 'asc' },
  });
});

test('uses the base type from older audit rows without searching for a rare item name', () => {
  const row = {
    id: 'old',
    name: 'Fate Mantle Vaal Regalia',
    baseType: 'Vaal Regalia',
    quantity: 1,
    value: 0,
    tabs: '',
    category: 'Equipment and bases',
    ilvl: 86,
  };
  const url = new URL(getTradeSearchUrl('Hardcore Standard', row)!);
  expect(url.pathname).toBe('/trade/search/Hardcore%20Standard');
  expect(JSON.parse(url.searchParams.get('q')!).query).toEqual({
    type: 'Vaal Regalia',
    status: { option: 'online' },
    stats: [],
    filters: { misc_filters: { filters: { ilvl: { min: 86 } } } },
  });
});

test('keeps the original market stack threshold and never merges it with a manual price', () => {
  const items = mapItemsToPricedItems(
    ['hand-priced', 'market-a', 'market-b'].map((id) => ({
      ...regalia,
      id,
      name: '',
      typeLine: 'Chromatic Orb',
      frameType: 5,
      stackSize: 2,
    }))
  );
  const result = auditSnapshot(
    [{ stashTabId: 'tab', value: 0, pricedItems: items }],
    [{ name: 'Chromatic Orb', count: 15, calculated: 2, icon: '' }],
    { lowConfidencePricing: false, totalPriceThreshold: 5, priceThreshold: 0 },
    'Standard',
    pricingService.priceItem,
    mergeItemStacks,
    { league: 'Standard', prices: new Map([['hand-priced', 5]]) }
  );
  expect(result.pricedTabs[0].pricedItems.map((item) => item.total)).toEqual([10, 8]);
  expect(result.audit).toMatchObject({ manualValue: 10, higherConfidence: 8 });
});

test('prices only the corresponding Foulborn modifier combination and link bracket', () => {
  const name = 'Foulborn Severed in Sleep';
  const crit = 'Minions have +5% to Critical Strike Chance';
  const might = 'Minions have 25% chance to gain [UnholyMight|Unholy Might] for 4 seconds on Kill';
  const item = { ...regalia, name, frameType: 3, typeLine: 'Cutlass', influences: {} };
  const [single, double, unknown, sixLink] = mapItemsToPricedItems([
    { ...item, explicitMods: [crit] },
    { ...item, explicitMods: [crit, might] },
    { ...item, explicitMods: ['Minions have +99% to Chaos Resistance'] },
    {
      ...item,
      explicitMods: [crit],
      sockets: Array.from({ length: 6 }, () => ({ group: 0 })) as IItem['sockets'],
    },
  ]);
  const quotes = [
    { ...basePrice, name, basePriceKey: getFoulbornPriceKey(name, 'Minion Crit'), calculated: 5 },
    {
      ...basePrice,
      name,
      basePriceKey: getFoulbornPriceKey(name, 'Minion Unholy, Minion Crit'),
      calculated: 9,
    },
  ];
  const prices = new Map(quotes.map((quote) => [quote.basePriceKey!, quote]));
  expect(
    [single, double, unknown, sixLink].map(
      (row) => pricingService.priceItem(row, quotes, prices).total
    )
  ).toEqual([5, 9, 0, 0]);
});

test('matches marked-up gem properties, visceras and multi-line cluster enchants', () => {
  const [gem, viscera, cluster] = mapItemsToPricedItems([
    {
      ...regalia,
      name: '',
      typeLine: 'Avenging Flame',
      baseType: 'Flamewood Support',
      frameType: 4,
      hybrid: {
        properties: [{ name: '[GemLevel|Level]: %0', values: [['1', 0]] }] as IItem['properties'],
      },
    },
    {
      ...regalia,
      name: '',
      typeLine: "Desert Queen's Crown",
      frameType: 15,
      implicitMods: ['36% increased Damage while [Blind]'],
    },
    {
      ...regalia,
      baseType: 'Large Cluster Jewel',
      typeLine: 'Large Cluster Jewel',
      ilvl: 83,
      influences: {},
      enchantMods: [
        'Adds 8 Passive Skills',
        'Added Small Passive Skills grant: Axe Attacks deal 12% increased Damage with Hits and Ailments\nAdded Small Passive Skills grant: Sword Attacks deal 12% increased Damage with Hits and Ailments',
      ],
    },
  ]);
  const gemPrice = {
    ...basePrice,
    basePriceKey: undefined,
    frameType: 4,
    name: 'Flamewood Support',
    level: 1,
    quality: 0,
  };
  expect(pricingService.priceItem(gem, [gemPrice], new Map()).total).toBe(125);
  expect(viscera.basePriceKey).toBe(
    getVisceraPriceKey("Desert Queen's Crown", ['(35-50)% increased Damage while Blind'])
  );
  expect(cluster.basePriceKey).toBe(
    getClusterPriceKey(
      'Large Cluster Jewel',
      'Sword Attacks deal 12% increased Damage with Hits and Ailments, Axe Attacks deal 12% increased Damage with Hits and Ailments',
      '8 passives',
      75
    )
  );
});

test('matches divination cards by category regardless of their icon', () => {
  const [card] = mapItemsToPricedItems([
    { ...regalia, name: '', typeLine: 'Lucky Connections', frameType: 6, stackSize: 3 },
  ]);
  const quote = {
    name: card.name,
    count: 15,
    icon: '',
    calculated: 2,
    priceCategory: 'DivinationCard',
  };
  expect(pricingService.priceItem(card, [quote], new Map()).total).toBe(6);
  expect(
    pricingService.priceItem(
      card,
      [{ ...quote, priceCategory: 'Currency', icon: 'InventoryIcon.png' }],
      new Map()
    ).total
  ).toBe(0);
});

test('uses foil only when the regular unique has no matching quote', () => {
  const [ring] = mapItemsToPricedItems([
    {
      ...regalia,
      name: 'Heartbound Loop',
      typeLine: 'Moonstone Ring',
      frameType: 3,
      identified: true,
    },
  ]);
  const foil = { name: ring.name, count: 50, icon: '', calculated: 1, frameType: 10 };
  const regular = { ...foil, frameType: 3, calculated: 2, count: 4 };
  const tabs = [{ stashTabId: 'tab', value: 0, pricedItems: [ring] }];
  const settings = { lowConfidencePricing: true, totalPriceThreshold: 0, priceThreshold: 0 };
  const run = (prices: IExternalPrice[], lowConfidencePricing: boolean) =>
    auditSnapshot(
      tabs,
      prices,
      { ...settings, lowConfidencePricing },
      'Covens',
      pricingService.priceItem,
      mergeItemStacks
    );
  expect(run([foil], true).pricedTabs[0].pricedItems[0]).toMatchObject({
    calculated: 1,
    priceMatchLabel: 'Price comparison: supporter foil',
    priceIsEstimate: true,
  });
  expect(run([foil], false).audit.excludedLowConfidence).toBe(1);
  expect(run([foil, regular], true).pricedTabs[0].value).toBe(2);
  expect(run([foil, regular], false).audit.excludedLowConfidence).toBe(2);
  expect(pricingService.priceItem({ ...ring, identified: false }, [foil], new Map()).total).toBe(0);
  expect(pricingService.priceItem({ ...ring, links: 6 }, [foil], new Map()).total).toBe(0);
});

test('exports base rejection reasons without changing exact-level matching', () => {
  const item = {
    ...regalia,
    name: '',
    baseType: 'Amethyst Ring',
    typeLine: 'Amethyst Ring',
    frameType: 0,
    influences: {},
  };
  const items = mapItemsToPricedItems([
    item,
    { ...item, frameType: 1 },
    { ...item, duplicated: true },
  ]);
  const { audit } = auditSnapshot(
    [{ stashTabId: 'bases', value: 0, pricedItems: items }],
    [
      {
        ...basePrice,
        name: 'Amethyst Ring',
        basePriceKey: getPlainBasePriceKey('Amethyst Ring', 85),
      },
    ],
    { lowConfidencePricing: true, totalPriceThreshold: 0, priceThreshold: 0 },
    'Covens',
    pricingService.priceItem,
    mergeItemStacks
  );
  const copied = formatUnpricedReport(audit, 'no-match');
  expect(copied).toContain('No market quote for this base at its exact item level');
  expect(copied).toContain('Item is magic, not a normal base');
  expect(copied).toContain('Item is mirrored');
});
