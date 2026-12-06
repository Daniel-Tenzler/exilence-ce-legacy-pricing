import { IExternalPrice } from '../interfaces/external-price.interface';
import { IPricedItem } from '../interfaces/priced-item.interface';
import { IStashTabSnapshot } from '../interfaces/stash-tab-snapshot.interface';
import { normalizeBaseInfluences } from './base-price.utils';
import { matchCommodityPrices } from './commodity-price.utils';
import { getGemPriceName, matchGemPrices } from './gem-price.utils';
import { matchSpecialMapPrices } from './map-price.utils';
import { matchUniquePrices } from './unique-price.utils';

export type PricingIssue =
  | 'manual'
  | 'included'
  | 'low-confidence'
  | 'threshold'
  | 'ambiguous'
  | 'no-match';
export interface PricingAuditRow {
  id: string;
  name: string;
  quantity: number;
  value: number;
  tabs: string;
  match?: string;
  count?: number;
  listingCount?: number;
  exchangeVolume?: number;
  detailsUrl?: string;
  category?: string;
  itemId?: string;
  baseType?: string;
  ilvl?: number;
  modifiers?: string[];
  itemDetails?: string[];
  manualUnitPrice?: number;
  tradeItem?: {
    frameType: number;
    typeLine: string;
    identified?: boolean;
    corrupted: boolean;
    links: number;
    level: number;
    quality: number;
    mapTier: number;
    tomeAreaLevel?: number;
    influences?: string;
  };
}

export interface PricingAuditCategory {
  stacks: number;
  quantity: number;
}

export interface PricingAudit {
  higherConfidence: number;
  includedLowConfidence: number;
  excludedLowConfidence: number;
  manualValue?: number;
  manualPriceLeague?: string;
  groups: Record<
    PricingIssue,
    { stacks: number; rows: PricingAuditRow[]; categories?: Record<string, PricingAuditCategory> }
  >;
  league: string;
}

type Settings = {
  lowConfidencePricing: boolean;
  totalPriceThreshold: number;
  priceThreshold: number;
};

type PriceItem = (
  item: IPricedItem,
  prices: IExternalPrice[],
  basePrices: ReadonlyMap<string, IExternalPrice>
) => IPricedItem;

function getAuditCategory(item: IPricedItem) {
  if (item.frameType === 15) return 'Viscera';
  if (item.templeRooms !== undefined) return 'Chronicles';
  if (item.tier) return 'Maps';
  if (item.beast) return 'Beasts';
  if (item.frameType === 4) return 'Gems';
  if (item.frameType === 5) return 'Currency and fragments';
  if (item.frameType === 6) return 'Divination cards';
  const type = `${item.baseType ?? ''} ${item.typeLine ?? ''}`;
  if (/\bflask\b/i.test(type)) return 'Flasks';
  if (/\bjewel\b/i.test(type)) return 'Jewels';
  if ([3, 9, 10].includes(item.frameType)) return 'Uniques';
  if (item.frameType >= 0 && item.frameType <= 2) return 'Equipment and bases';
  return 'Other items';
}

export function isUnpricedIssue(issue: PricingIssue): issue is 'ambiguous' | 'no-match' {
  return issue === 'ambiguous' || issue === 'no-match';
}

export function formatUnpricedReport(audit: PricingAudit, issue: 'ambiguous' | 'no-match') {
  const { rows, stacks } = audit.groups[issue];
  const reason = issue === 'ambiguous' ? 'Multiple matches' : 'No usable match';
  const lines = [
    `Unpriced items — ${reason}`,
    `Stash league: ${audit.manualPriceLeague || audit.league} | Price league: ${audit.league}`,
    rows.length === stacks ? `Stacks: ${stacks}` : `Recorded stacks: ${rows.length} of ${stacks}`,
    '',
  ];

  for (const row of rows) {
    const details = [
      row.category,
      row.baseType && row.baseType !== row.name ? `Base: ${row.baseType}` : '',
      row.ilvl ? `ilvl ${row.ilvl}` : '',
      ...(row.itemDetails ?? []),
      row.match,
      row.tabs ? `Tab: ${row.tabs}` : '',
    ];
    lines.push(
      [`${row.name?.trim() || 'Unnamed item'} ×${row.quantity}`, ...details]
        .filter(Boolean)
        .join(' | ')
    );
    for (const modifier of row.modifiers ?? []) {
      lines.push(`  - ${modifier.replace(/\s+/g, ' ').trim()}`);
    }
  }
  return lines.join('\n');
}

export function auditSnapshot(
  tabs: IStashTabSnapshot[],
  prices: IExternalPrice[],
  settings: Settings,
  league: string,
  priceItem: PriceItem,
  mergeItemStacks: (
    items: IPricedItem[],
    onMerge?: (stack: IPricedItem, member: IPricedItem) => void
  ) => IPricedItem[],
  manual?: { league: string; prices: ReadonlyMap<string, number> },
  onTabPriced?: (tab: IStashTabSnapshot, durationMs: number, pricedStacks: number) => void
) {
  const audit: PricingAudit = {
    higherConfidence: 0,
    includedLowConfidence: 0,
    excludedLowConfidence: 0,
    manualPriceLeague: manual?.league,
    groups: {
      manual: { stacks: 0, rows: [] },
      included: { stacks: 0, rows: [] },
      'low-confidence': { stacks: 0, rows: [] },
      threshold: { stacks: 0, rows: [] },
      ambiguous: { stacks: 0, rows: [] },
      'no-match': { stacks: 0, rows: [] },
    },
    league,
  };
  const allQuotes = new Map<string, IExternalPrice>();
  const eligibleQuotes = new Map<string, IExternalPrice>();
  const allByName = new Map<string, IExternalPrice[]>();
  const eligibleByName = new Map<string, IExternalPrice[]>();
  const templeQuotes: IExternalPrice[] = [];
  const isEligible = (price: IExternalPrice) =>
    (settings.lowConfidencePricing || price.count > 10) &&
    (settings.totalPriceThreshold !== 0 ||
      (!!price.calculated && price.calculated >= settings.priceThreshold));
  for (const price of prices) {
    if (price.priceCategory === 'IncursionTemple') {
      templeQuotes.push(price);
      continue;
    }
    const eligible = isEligible(price);
    if (price.basePriceKey) {
      allQuotes.set(price.basePriceKey, price);
      if (eligible) eligibleQuotes.set(price.basePriceKey, price);
    } else {
      const name = price.frameType === 4 ? getGemPriceName(price.name) : price.name;
      const all = allByName.get(name) ?? [];
      all.push(price);
      allByName.set(name, all);
      if (eligible) {
        const selected = eligibleByName.get(name) ?? [];
        selected.push(price);
        eligibleByName.set(name, selected);
      }
    }
  }

  function record(issue: PricingIssue, item: IPricedItem, tab: IStashTabSnapshot) {
    const group = audit.groups[issue];
    group.stacks++;
    const category = isUnpricedIssue(issue) ? getAuditCategory(item) : undefined;
    if (category) {
      const categories = (group.categories ??= {});
      const totals = (categories[category] ??= { stacks: 0, quantity: 0 });
      totals.stacks++;
      totals.quantity += item.stackSize;
    }
    let baseReason;
    if (issue === 'no-match') {
      if (item.basePriceKey?.startsWith('plain:') && !allQuotes.has(item.basePriceKey)) {
        baseReason = 'No market quote for this base at its exact item level';
      } else if (!item.basePriceKey) {
        baseReason = item.basePriceRejection;
      }
    }
    group.rows.push({
      id: item.uuid,
      name: item.name?.trim() || item.typeLine?.trim() || item.baseType?.trim() || 'Unnamed item',
      category,
      quantity: item.stackSize,
      value: item.total || 0,
      tabs:
        item.tab?.map((t) => t.name).join(', ') ||
        (tab.stashTabId === 'Character' ? 'Character' : ''),
      match:
        item.priceMatchLabel ??
        baseReason ??
        (item.templeRooms?.length === 0 ? 'Open room data unavailable' : undefined) ??
        (item.basePriceInfo
          ? `${item.basePriceInfo.baseName} · ilvl ${item.basePriceInfo.exact.ilvl} · ${
              item.basePriceInfo.exact.influence ?? 'Uninfluenced'
            }`
          : undefined),
      count: item.priceObservationCount,
      listingCount: item.priceListingCount,
      exchangeVolume: item.priceObservationCount === undefined ? undefined : item.exchangeVolume,
      detailsUrl: item.detailsUrl,
      ...((category || issue === 'manual') && {
        itemId: item.itemId || undefined,
        baseType: item.baseType || item.typeLine,
        ilvl: item.ilvl,
        modifiers: item.priceCheckModifiers,
        tradeItem: {
          frameType: item.frameType,
          typeLine: item.typeLine,
          identified: item.identified,
          corrupted: item.corrupted,
          links: item.links,
          level: item.level,
          quality: item.quality,
          mapTier: item.tier,
          tomeAreaLevel: item.tomeAreaLevel,
          influences:
            item.frameType < 3 && !item.tier ? normalizeBaseInfluences(item.variant) : undefined,
        },
        itemDetails: category
          ? [
              item.frameType === 4
                ? `Gem level ${item.level || 'unknown'}, quality ${item.quality}%`
                : '',
              item.tier ? `Map tier ${item.tier}` : '',
              item.mapGeneration ? `Atlas generation ${item.mapGeneration}` : '',
              item.tomeAreaLevel ? `Sanctum area level ${item.tomeAreaLevel}` : '',
              item.templeRooms?.length ? `Open rooms: ${item.templeRooms.join(', ')}` : '',
              item.corrupted ? 'Corrupted' : '',
              item.variant ? `Variant: ${item.variant}` : '',
            ].filter(Boolean)
          : undefined,
        manualUnitPrice: item.manualUnitPrice,
      }),
    });
  }

  let manualValue = 0;
  const pricedTabs = tabs.map((tab) => {
    const startedAt = onTabPriced ? performance.now() : 0;
    let pricedStacks = 0;
    const included: IPricedItem[] = [];
    const marketItems: IPricedItem[] = [];
    for (const item of tab.pricedItems) {
      const manualUnitPrice = manual?.prices.get(item.itemId);
      const total = (manualUnitPrice ?? 0) * item.stackSize;
      if (manualUnitPrice !== undefined && Number.isFinite(total) && total > 0) {
        const priced = { ...item, calculated: manualUnitPrice, total, manualUnitPrice };
        included.push(priced);
        pricedStacks++;
        manualValue += total;
        record('manual', priced, tab);
      } else {
        marketItems.push(item);
      }
    }

    // Keep the existing per-tab threshold behavior for market quotes, while retaining
    // the original item identities for rows that need a manual price.
    const members = new Map<string, IPricedItem[]>();
    const itemsByUuid = new Map(marketItems.map((item) => [item.uuid, item]));
    const stacks = mergeItemStacks(marketItems, (stack, member) => {
      const merged = members.get(stack.uuid) ?? [itemsByUuid.get(stack.uuid)!];
      merged.push(member);
      members.set(stack.uuid, merged);
    });
    for (const item of stacks) {
      const isGem = item.frameType === 4;
      const rawName = item.beast ? item.typeLine : item.name;
      const name = isGem ? getGemPriceName(rawName) : rawName;
      const candidates = allByName.get(name) ?? [];
      // Pick the closest market variant before applying confidence or price thresholds.
      const specificMatches = isGem
        ? matchGemPrices(item, candidates)
        : (item.frameType === 3 || item.frameType === 10) &&
          !item.basePriceKey &&
          !item.name.startsWith('Foulborn ')
        ? matchUniquePrices(item, candidates)
        : matchSpecialMapPrices(item, item.templeRooms ? templeQuotes : candidates) ??
          matchCommodityPrices(item, candidates);
      const eligible = specificMatches
        ? specificMatches.length === 1
          ? specificMatches.filter(isEligible)
          : specificMatches
        : eligibleByName.get(name) ?? [];
      const priced = priceItem({ ...item }, eligible, eligibleQuotes);
      if (priced.total > 0 && priced.priceIsEstimate && !settings.lowConfidencePricing) {
        audit.excludedLowConfidence += priced.total;
        record('low-confidence', priced, tab);
        continue;
      }
      if (priced.total > 0 && priced.total >= settings.totalPriceThreshold) {
        included.push(priced);
        pricedStacks += members.get(item.uuid)?.length ?? 1;
        if (priced.priceIsEstimate || (priced.priceObservationCount ?? Infinity) <= 10) {
          audit.includedLowConfidence += priced.total;
          record('included', priced, tab);
        } else {
          audit.higherConfidence += priced.total;
        }
        continue;
      }
      if (priced.total > 0) {
        record('threshold', priced, tab);
        continue;
      }
      const candidate = priceItem({ ...item }, specificMatches ?? candidates, allQuotes);
      if (candidate.total > 0) {
        if (
          !settings.lowConfidencePricing &&
          (candidate.priceIsEstimate || (candidate.priceObservationCount ?? Infinity) <= 10)
        ) {
          audit.excludedLowConfidence += candidate.total;
          record('low-confidence', candidate, tab);
        } else {
          record('threshold', candidate, tab);
        }
      } else {
        const issue = candidate.priceAmbiguous ? 'ambiguous' : 'no-match';
        for (const member of members.get(item.uuid) ?? [item]) {
          record(issue, member, tab);
        }
      }
    }
    const pricedTab = {
      ...tab,
      pricedItems: mergeItemStacks(included).map(
        ({ priceCheckModifiers, basePriceRejection, ...item }) => item
      ),
      value: included.reduce((sum, item) => sum + item.total, 0),
    };
    onTabPriced?.(tab, performance.now() - startedAt, pricedStacks);
    return pricedTab;
  });

  for (const issue of Object.keys(audit.groups) as PricingIssue[]) {
    const group = audit.groups[issue];
    group.rows.sort((a, b) =>
      isUnpricedIssue(issue)
        ? b.quantity - a.quantity || a.name.localeCompare(b.name)
        : b.value - a.value || a.name.localeCompare(b.name)
    );
    if (issue !== 'manual' && !isUnpricedIssue(issue)) {
      group.rows = group.rows.slice(0, 100);
    }
  }
  return { pricedTabs, audit: { ...audit, manualValue } };
}
