import { IExternalPrice } from '../interfaces/external-price.interface';
import { IItem } from '../interfaces/item.interface';
import { IPricedItem } from '../interfaces/priced-item.interface';
import { stripItemMarkup } from './item-text.utils';

const gemNameAliases = new Map([
  ['Arcanist Brand Support', 'Arcanist Brand'],
  ['Autoexertion Support', 'Autoexertion'],
  ['Automation Support', 'Automation'],
  ["Battlemage's Cry Support", "Battlemage's Cry"],
  ["General's Cry Support", "General's Cry"],
  ['Snipe Support', 'Snipe'],
  ['Spellslinger Support', 'Spellslinger'],
  ['Avenging Flame', 'Flamewood Support'],
  ['Shockwave', 'Shockwave Support'],
  ['Signal Prey', 'Predator Support'],
  ['Rune Blast', 'Stormbind'],
  ['Thunderburst', 'Thunderstorm'],
  ['Windburst', 'Windburst Support'],
]);

const exactLevelGems = new Set(['Empower Support', 'Enhance Support', 'Enlighten Support']);

export function getGemPriceName(name: string) {
  return gemNameAliases.get(name) ?? name;
}

export function getStashGemStats(item: IItem) {
  const properties = [
    ...(item.properties ?? []),
    ...(item.hybrid?.properties ?? []),
    ...(item.notableProperties ?? []),
  ];
  const read = (label: string) => {
    const namePattern = new RegExp(`^${label}\\b`, 'i');
    for (const property of properties) {
      const name = stripItemMarkup(property.name ?? '').trim();
      if (!namePattern.test(name)) continue;
      const content = property.values?.[0]?.[0] ?? name.slice(label.length).replace(/^\s*:\s*/, '');
      const value = Number.parseInt(content, 10);
      if (Number.isFinite(value) && value >= 0) return value;
    }
    return 0;
  };
  return { level: read('Level'), quality: read('Quality') };
}

export function matchGemPrices(item: IPricedItem, prices: IExternalPrice[]) {
  const name = getGemPriceName(item.name);
  const candidates = prices.filter(
    (price) =>
      price.frameType === 4 &&
      getGemPriceName(price.name) === name &&
      Boolean(price.corrupted) === item.corrupted
  );
  const levels =
    !item.corrupted && item.level > 1 && item.level < 20 && !exactLevelGems.has(name)
      ? [item.level, 1]
      : [item.level];
  const qualities = item.quality > 0 && item.quality < 20 ? [item.quality, 0] : [item.quality];

  for (const level of levels) {
    for (const quality of qualities) {
      const matches = candidates.filter(
        (price) => price.level === level && (price.quality ?? 0) === quality
      );
      if (matches.length) {
        return matches;
      }
    }
  }
  return [];
}
