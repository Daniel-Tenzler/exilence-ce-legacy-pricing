import { IBasePriceInfo, IBasePriceQuote } from '../interfaces/base-price-info.interface';
import { IItem } from '../interfaces/item.interface';
import { IPoeNinjaItemOverviewLine } from '../interfaces/poe-ninja/poe-ninja-item-overview-line.interface';

const baseInfluences = ['shaper', 'elder', 'crusader', 'redeemer', 'warlord', 'hunter'] as const;

export function normalizeBaseInfluences(variant?: string) {
  if (!variant) {
    return undefined;
  }
  const influences = variant
    .toLowerCase()
    .split('/')
    .map((name) => name.trim());
  const ordered = baseInfluences.filter((name) => influences.includes(name));
  if (ordered.length === influences.length) {
    return ordered.join('/');
  }
}

export function getBasePriceKey(name: string, ilvl: number, variant?: string) {
  const influences = normalizeBaseInfluences(variant);
  if (influences && name.trim() && Number.isInteger(ilvl) && ilvl > 0) {
    return JSON.stringify([name.trim().toLowerCase(), ilvl, influences]);
  }
}

export function getPlainBasePriceKey(name: string, ilvl: number) {
  if (name?.trim() && Number.isInteger(ilvl) && ilvl > 0) {
    return `plain:${JSON.stringify([name.trim().toLowerCase(), ilvl])}`;
  }
}

export function getStashPlainBaseMatch(item: IItem, mapTier: number) {
  if (mapTier || ![0, 1, 2].includes(item.frameType)) return {};
  if (item.corrupted) return { reason: 'Item is corrupted' };
  if (item.duplicated) return { reason: 'Item is mirrored' };
  if (item.fractured) return { reason: 'Item has fractured modifiers' };
  if (item.synthesised) return { reason: 'Item is synthesised' };
  if (item.lockedToAccount || item.lockedToCharacter) return { reason: 'Item is bound' };
  if (item.unmodifiable || item.unmodifiableExceptChaos) {
    return { reason: 'Item cannot be crafted normally' };
  }
  if (
    item.shaper ||
    item.elder ||
    item.searing ||
    item.tangled ||
    Object.values(item.influences ?? {}).some(Boolean)
  ) {
    return { reason: 'Item has influence and needs an influence-specific quote' };
  }
  if (item.frameType !== 0) {
    return { reason: `Item is ${item.frameType === 1 ? 'magic' : 'rare'}, not a normal base` };
  }
  if (item.enchantMods?.length) return { reason: 'Item has an enchantment' };
  if (item.explicitMods?.length || item.craftedMods?.length) {
    return { reason: 'Item has explicit or crafted modifiers' };
  }
  if (!item.baseType?.trim()) return { reason: 'Stash did not report a base type' };
  const key = getPlainBasePriceKey(item.baseType, item.ilvl);
  return key ? { key } : { reason: 'Stash did not report a valid item level' };
}

export function getCraftingBaseInfluences(item: IItem, mapTier: number) {
  if (
    item.frameType > 2 ||
    mapTier ||
    !item.baseType ||
    item.corrupted ||
    item.duplicated ||
    item.fractured ||
    item.synthesised ||
    item.unmodifiable ||
    item.unmodifiableExceptChaos ||
    item.lockedToAccount ||
    item.lockedToCharacter
  ) {
    return undefined;
  }

  const influences = baseInfluences.filter(
    (name) =>
      item.influences?.[name] ||
      (name === 'shaper' && item.shaper) ||
      (name === 'elder' && item.elder)
  );
  return influences.length ? influences.join('/') : undefined;
}

export function getBasePriceInfo(lines: IPoeNinjaItemOverviewLine[]) {
  const quotesByBase = new Map<string, IBasePriceQuote[]>();
  const quotesByLine = new Map<IPoeNinjaItemOverviewLine, IBasePriceQuote>();

  for (const line of lines) {
    const influence =
      typeof line.variant === 'string' ? normalizeBaseInfluences(line.variant) : undefined;
    if (
      (line.variant && !influence) ||
      !Number.isInteger(line.levelRequired) ||
      line.levelRequired <= 0 ||
      !Number.isFinite(line.chaosValue) ||
      line.chaosValue <= 0
    ) {
      continue;
    }

    const quote: IBasePriceQuote = {
      ilvl: line.levelRequired,
      influence,
      chaos: line.chaosValue,
      count: line.count ?? 0,
    };
    const quotes = quotesByBase.get(line.name) ?? [];
    quotes.push(quote);
    quotesByBase.set(line.name, quotes);
    quotesByLine.set(line, quote);
  }

  const infoByLine = new Map<IPoeNinjaItemOverviewLine, IBasePriceInfo>();
  for (const [line, exact] of quotesByLine) {
    let otherItemLevel: IBasePriceQuote | undefined;
    let otherInfluence: IBasePriceQuote | undefined;
    for (const quote of quotesByBase.get(line.name) ?? []) {
      if (quote.influence === exact.influence && quote.ilvl !== exact.ilvl) {
        const distance = Math.abs(quote.ilvl - exact.ilvl);
        const bestDistance = otherItemLevel ? Math.abs(otherItemLevel.ilvl - exact.ilvl) : Infinity;
        if (
          !otherItemLevel ||
          distance < bestDistance ||
          (distance === bestDistance && quote.count > otherItemLevel.count)
        ) {
          otherItemLevel = quote;
        }
      } else if (quote.ilvl === exact.ilvl && quote.influence !== exact.influence) {
        // Prefer an uninfluenced baseline, then the best-supported alternative.
        if (
          !otherInfluence ||
          (!quote.influence && otherInfluence.influence) ||
          (Boolean(quote.influence) === Boolean(otherInfluence.influence) &&
            quote.count > otherInfluence.count)
        ) {
          otherInfluence = quote;
        }
      }
    }
    infoByLine.set(line, { baseName: line.name, exact, otherItemLevel, otherInfluence });
  }
  return infoByLine;
}
