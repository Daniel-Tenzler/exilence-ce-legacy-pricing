import { IExternalPrice } from '../interfaces/external-price.interface';
import { IItem } from '../interfaces/item.interface';
import { IPricedItem } from '../interfaces/priced-item.interface';
import { getModifierText, stripItemMarkup } from './item-text.utils';

const blightMapName = /^(Blighted|Blight-ravaged) Map \(Tier (\d+)\)$/i;
const chronicle = 'Chronicle of Atzoatl';
const tome = 'Forbidden Tome';

export function getTomeAreaLevel(
  item: Pick<
    IItem,
    | 'name'
    | 'baseType'
    | 'typeLine'
    | 'ilvl'
    | 'properties'
    | 'notableProperties'
    | 'additionalProperties'
  >
) {
  if (![item.name, item.baseType, item.typeLine].includes(tome)) return undefined;
  for (const property of [
    ...(item.properties ?? []),
    ...(item.notableProperties ?? []),
    ...(item.additionalProperties ?? []),
  ]) {
    const text = stripItemMarkup(property.name ?? '').trim();
    const match = /^Area Level\b\s*:?\s*(\d+)?/i.exec(text);
    if (!match) continue;
    const level = Number.parseInt(property.values?.[0]?.[0] ?? match[1] ?? '', 10);
    if (level >= 68 && level <= 83) return level;
  }
  // The actual area is capped at 83, even for tomes dropped above that level.
  return Number.isInteger(item.ilvl) && item.ilvl >= 68 ? Math.min(item.ilvl, 83) : undefined;
}

function cleanRoomName(text: string) {
  return stripItemMarkup(text.replace(/<\w+>\{([^{}]*)\}/g, '$1'))
    .replace(/[’‘]/g, "'")
    .trim();
}

function roomKey(text: string) {
  return cleanRoomName(text)
    .replace(/\s+\(Tier [1-3]\)$/i, '')
    .toLowerCase();
}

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
    return `${
      type.toLowerCase() === 'blighted' ? 'Blighted' : 'Blight-ravaged'
    } Map (Tier ${tier})`;
  }
}

export function getOpenTempleRooms(item: IItem) {
  if (![item.baseType, item.typeLine, item.name].includes(chronicle)) return undefined;
  const rooms = new Set<string>();
  const blocked = new Set<string>();
  const properties = [
    ...(item.properties ?? []),
    ...(item.notableProperties ?? []),
    ...(item.additionalProperties ?? []),
  ];
  const header = /^(Open|Obstructed|Closed|Blocked) Rooms\b\s*:?\s*/i;
  const readBlock = (block: string) => {
    let section: Set<string> | undefined;
    for (const line of block.split(/\r?\n/)) {
      const text = cleanRoomName(line);
      const match = header.exec(text);
      if (match) section = /^open$/i.test(match[1]) ? rooms : blocked;
      if (!text || /^-{3,}$/.test(text)) {
        section = undefined;
        continue;
      }
      const room = text.slice(match?.[0].length ?? 0);
      if (room && !/^%?\d+$/.test(room)) section?.add(room);
    }
  };
  for (const property of properties) {
    const title = cleanRoomName(property.name ?? '');
    const match = header.exec(title);
    if (!match) continue;
    const values = (property.values ?? []).map(([value]) => value).filter(Boolean);
    readBlock([title, ...values].join('\n'));
  }
  for (const block of [
    item.secDescrText,
    item.descrText,
    item.explicitMods?.map(getModifierText).join('\n'),
    item.implicitMods?.map(getModifierText).join('\n'),
  ]) {
    if (block) readBlock(block);
  }
  const blockedKeys = new Set([...blocked].map(roomKey));
  return [...rooms].filter((room) => !blockedKeys.has(roomKey(room))).sort();
}

export function matchSpecialMapPrices(item: IPricedItem, prices: IExternalPrice[]) {
  if (item.templeRooms !== undefined) {
    const rooms = new Set(item.templeRooms.map(roomKey));
    const matches = prices.filter(
      (price) =>
        price.priceCategory === 'IncursionTemple' &&
        Number.isFinite(price.calculated) &&
        (price.calculated ?? 0) > 0 &&
        rooms.has(roomKey(price.name))
    );
    return matches
      .sort((a, b) => (b.calculated ?? 0) - (a.calculated ?? 0) || b.count - a.count)
      .slice(0, 1);
  }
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
