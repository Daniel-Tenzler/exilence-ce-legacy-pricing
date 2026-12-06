import { getGemPriceName } from './gem-price.utils';
import { stripItemMarkup } from './item-text.utils';
import type { PricingAuditRow } from './pricing-audit.utils';

type TradeFilter = { option: string } | { min: number; max?: number };
type TradeStat = { id: string; value?: { min: number } };

// Common one-number PoE 1 trade filters. Match whole descriptions so hybrid
// modifiers and unrelated stats never turn into a different search filter.
const statIds: Record<string, string[]> = {
  '+# to maximum Life': ['3299347043'],
  '+# to maximum Energy Shield': ['3489782002'],
  '+#% to Fire Resistance': ['3372524247'],
  '+#% to Cold Resistance': ['4220027924'],
  '+#% to Lightning Resistance': ['1671376347'],
  '+#% to Chaos Resistance': ['2923486259'],
  '+#% to all Elemental Resistances': ['2901986750'],
  '+#% chance to Suppress Spell Damage': ['3680664274', '492027537'],
  '#% increased Movement Speed': ['2250533757'],
  '+# to Strength': ['4080418644'],
  '+# to Dexterity': ['3261801346'],
  '+# to Intelligence': ['328541901'],
  'Minions have #% increased Attack Speed': ['3375935924'],
  'Minions have #% increased Cast Speed': ['4000101551'],
};

const corruptedBlood = 'Implicit: Corrupted Blood cannot be inflicted on you';

export function getTradeModifierFilters(modifier: string): TradeStat[] {
  const description = stripItemMarkup(modifier);
  if (description === corruptedBlood) return [{ id: 'implicit.stat_1658498488' }];
  const [prefix, text] = /^(Fractured|Implicit|Crafted): (.+)$/.exec(description)?.slice(1) ?? [
    'explicit',
    description,
  ];
  const roll = /\d+/.exec(text);
  if (!roll) return [];
  const ids = statIds[text.replace(/\d+/, '#')] ?? [];
  const category = prefix.toLowerCase();
  return ids
    .filter((id) => category !== 'crafted' || id !== '2923486259')
    .map((id) => ({ id: `${category}.stat_${id}`, value: { min: Number(roll[0]) } }));
}

export function getSuggestedTradeModifiers(row: PricingAuditRow) {
  const { frameType, identified } = row.tradeItem ?? {};
  const gear =
    frameType === undefined
      ? row.category === 'Jewels' || row.category === 'Equipment and bases'
      : frameType === 1 || frameType === 2;
  if (!gear || identified === false) return [];
  const supported = (row.modifiers ?? []).filter((mod) => getTradeModifierFilters(mod).length);
  const defining = supported.filter(
    (mod) => mod.startsWith('Fractured: ') || mod === corruptedBlood
  );
  if (defining.length) return defining;
  const speed = supported.find((mod) => /^(?:[3-9]\d|\d{3,})% increased Movement Speed$/.test(mod));
  const life = supported.find((mod) => /^\+(?:[8-9]\d|\d{3,}) to maximum Life$/.test(mod));
  if (!speed || !life) return [];
  const resistances = supported
    .filter((mod) => /^\+[3-9]\d% to (Fire|Cold|Lightning|Chaos) Resistance$/.test(mod))
    .sort((a, b) => Number.parseInt(b, 10) - Number.parseInt(a, 10));
  return [speed, life, ...resistances.slice(0, 2)];
}

function getAuditTomeAreaLevel(row: PricingAuditRow) {
  if (row.name !== 'Forbidden Tome') return undefined;
  return (
    row.tradeItem?.tomeAreaLevel ??
    (row.ilvl && row.ilvl >= 68 ? Math.min(row.ilvl, 83) : undefined)
  );
}

export function getTomeSearchGroups(league: string, rows: PricingAuditRow[]) {
  const byLevel = new Map<number, { areaLevel: number; quantity: number; url: string }>();
  for (const row of rows) {
    const areaLevel = getAuditTomeAreaLevel(row);
    if (!areaLevel) continue;
    const group = byLevel.get(areaLevel);
    if (group) {
      group.quantity += row.quantity;
    } else {
      const url = getTradeSearchUrl(league, row, []);
      if (url) byLevel.set(areaLevel, { areaLevel, quantity: row.quantity, url });
    }
  }
  return [...byLevel.values()].sort((a, b) => b.areaLevel - a.areaLevel);
}

export function getTradeSearchUrl(league: string, row: PricingAuditRow, modifiers: string[] = []) {
  const item = row.tradeItem;
  const frame = item?.frameType;
  const unique = frame === 3 || frame === 9 || frame === 10 || row.category === 'Uniques';
  const gem = frame === 4 || row.category === 'Gems';
  const gear =
    !gem &&
    !item?.mapTier &&
    row.category !== 'Maps' &&
    (unique ||
      frame === 1 ||
      frame === 2 ||
      (frame === 0 && !!row.ilvl) ||
      row.category === 'Equipment and bases' ||
      row.category === 'Flasks' ||
      row.category === 'Jewels');
  const clean = (text?: string) => stripItemMarkup(text ?? '').trim();
  const foulborn = unique && row.name.startsWith('Foulborn ');
  const name =
    unique && item?.identified !== false && row.name !== row.baseType
      ? clean(row.name.replace(/^Foulborn /, ''))
      : '';
  const commodity =
    frame === 5 ||
    frame === 6 ||
    row.category === 'Divination cards' ||
    row.category === 'Currency and fragments';
  let type = gem
    ? getGemPriceName(clean(item?.typeLine || row.name))
    : commodity
    ? clean(row.name)
    : clean(row.baseType || item?.typeLine);
  // Blight is a map filter. The audit's synthetic tiered name is not a trade base.
  const blight = /^(Blighted|Blight-ravaged) Map \(Tier (\d+)\)$/i.exec(row.name);
  if (blight) type = '';
  if (!name && !type && !blight) type = clean(row.name);
  if (!league.trim() || (!name && !type && !blight)) return undefined;

  const rarity =
    frame === 10
      ? 'uniquefoil'
      : unique
      ? 'unique'
      : gear && frame === 2
      ? 'rare'
      : gear && frame === 1
      ? 'magic'
      : gear && frame === 0 && row.ilvl
      ? 'normal'
      : undefined;
  const misc: Record<string, TradeFilter> = {
    ...(gear && !!row.ilvl && !unique && { ilvl: { min: row.ilvl } }),
    ...((gear || gem || item?.mapTier) &&
      item?.corrupted !== undefined && { corrupted: { option: String(item.corrupted) } }),
    ...(gear && item?.identified === false && { identified: { option: 'false' } }),
    ...(row.modifiers?.some((mod) => mod.startsWith('Fractured: ')) && {
      fractured_item: { option: 'true' },
    }),
    ...(foulborn && { foulborn_item: { option: 'true' } }),
    ...(gem && !!item?.level && { gem_level: { min: item.level, max: item.level } }),
    ...(gem && !!item?.quality && { quality: { min: item.quality } }),
  };
  for (const influence of (item?.influences ?? '').split('/').filter(Boolean)) {
    misc[`${influence}_item`] = { option: 'true' };
  }

  const tier = item?.mapTier || Number(blight?.[2]);
  const areaLevel = getAuditTomeAreaLevel(row);
  const map: Record<string, TradeFilter> = {
    ...(tier > 0 && { map_tier: { min: tier, max: tier } }),
    ...(areaLevel && { area_level: { min: areaLevel, ...(areaLevel < 83 && { max: areaLevel }) } }),
    ...(blight && {
      [blight[1].toLowerCase() === 'blighted' ? 'map_blighted' : 'map_uberblighted']: {
        option: 'true',
      },
    }),
  };
  const selected = modifiers.map(getTradeModifierFilters).filter((stats) => stats.length > 0);
  const exact = selected.filter((stats) => stats.length === 1).flat();
  const either = selected.filter((stats) => stats.length > 1);
  const stats = [
    ...(exact.length ? [{ type: 'and', filters: exact }] : []),
    ...either.map((filters) => ({ type: 'count', value: { min: 1 }, filters })),
  ];
  const query = {
    status: { option: 'online' },
    ...(type && { type }),
    ...(name && { name }),
    stats,
    filters: {
      ...(rarity && { type_filters: { filters: { rarity: { option: rarity } } } }),
      ...(Object.keys(misc).length > 0 && { misc_filters: { filters: misc } }),
      ...(Object.keys(map).length > 0 && { map_filters: { filters: map } }),
      ...(gear &&
        item &&
        item.links >= 5 && { socket_filters: { filters: { links: { min: item.links } } } }),
    },
  };
  const json = JSON.stringify({ query, sort: { price: 'asc' } });
  return `https://www.pathofexile.com/trade/search/${encodeURIComponent(
    league
  )}?q=${encodeURIComponent(json)}`;
}
