import { IItem } from '../interfaces/item.interface';
import { getModifierText, stripItemMarkup } from './item-text.utils';

const clusterBases = ['Small Cluster Jewel', 'Medium Cluster Jewel', 'Large Cluster Jewel'];
const levelBuckets = [84, 75, 68, 50, 1];

export function getClusterPriceKey(base: string, enchant: string, variant: string, level: number) {
  if (
    !clusterBases.includes(base) ||
    !enchant ||
    !/^\d+ passives$/.test(variant) ||
    !levelBuckets.includes(level)
  ) {
    return undefined;
  }
  const bonuses = stripItemMarkup(enchant)
    .split(/,|\r?\n/)
    .map((bonus) => bonus.trim().replace(/\s+/g, ' ').toLowerCase())
    .filter(Boolean)
    .sort();
  return bonuses.length ? `cluster:${JSON.stringify([base, bonuses, variant, level])}` : undefined;
}

export function getStashClusterPriceKey(item: IItem) {
  if (
    item.frameType > 2 ||
    !clusterBases.includes(item.baseType) ||
    item.corrupted ||
    item.duplicated ||
    item.unmodifiable ||
    item.unmodifiableExceptChaos ||
    item.lockedToAccount ||
    item.lockedToCharacter
  ) {
    return undefined;
  }
  const enchants = (item.enchantMods ?? []).map(getModifierText);
  const addedPassives = enchants
    .map((mod) => /^Adds (\d+) Passive Skills?$/.exec(mod))
    .find(Boolean);
  const smallPassive = enchants
    .join('\n')
    .split(/Added Small Passive Skills grant:\s*/i)
    .slice(1)
    .map((mod) => mod.split('\n')[0].trim())
    .filter(Boolean);
  const level = levelBuckets.find((bucket) => item.ilvl >= bucket);
  if (addedPassives && smallPassive.length && level !== undefined) {
    return getClusterPriceKey(
      item.baseType,
      smallPassive.join('\n'),
      `${addedPassives[1]} passives`,
      level
    );
  }
}
