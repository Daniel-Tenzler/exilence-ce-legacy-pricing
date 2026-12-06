import { IItem } from '../interfaces/item.interface';
import { getModifierText, stripItemMarkup } from './item-text.utils';

// poe.ninja's variant labels and their corresponding Foulborn modifiers.
const foulbornVariants: Record<string, [string, RegExp][]> = {
  'Foulborn Darkray Vectors': [['Frenzy Accuracy', /increased accuracy rating per frenzy charge/i]],
  "Foulborn Doedre's Scorn": [
    ['Impending Doom', /socketed gems are supported by level 30 impending doom/i],
  ],
  'Foulborn Drillneck': [['Impale', /increased impale effect/i]],
  "Foulborn Kiloava's Bluster": [
    ['DOT Reduction', /reduced damage taken from damage over time/i],
    ['Inverse Resist', /treat enemy monster elemental resistance values as inverted/i],
  ],
  "Foulborn Romira's Banquet": [['Max Power', /to maximum power charges/i]],
  'Foulborn Severed in Sleep': [
    ['Minion Crit', /minions have \+?5% to critical strike chance/i],
    ['Minion Unholy', /minions have .* chance to gain unholy might .* on kill/i],
  ],
  'Foulborn The Anticipation': [
    ['Max Block', /to maximum chance to block attack damage/i],
    [
      'Armour Elemental',
      /of armour applies to fire, cold and lightning damage taken from hits if you have blocked recently/i,
    ],
  ],
  'Foulborn The Infinite Pursuit': [
    ['Bleed Armour', /increased armour while bleeding/i],
    ['Bleed Immune', /immune to elemental ailments while bleeding/i],
  ],
  'Foulborn Tulborn': [
    ['Cold Spell Level', /to level of all cold spell skill gems/i],
    ['Mana Power', /gain a power charge after spending a total of 200 mana/i],
  ],
  'Foulborn Tulfall': [
    ['Cold Multi', /to cold damage over time multiplier per power charge/i],
    ['Mana Power', /gain a power charge after spending a total of 200 mana/i],
  ],
  'Foulborn Voidbringer': [
    ['Corrupted Chaos', /increased chaos damage for each corrupted item equipped/i],
  ],
};

export function getFoulbornPriceKey(name: string, variant?: string, links = 0) {
  const known = foulbornVariants[name];
  if (!known || !variant) return undefined;
  const labels = variant
    .split(',')
    .map((part) => part.trim())
    .sort();
  if (labels.some((label) => !known.some(([knownLabel]) => knownLabel === label))) return undefined;
  return `foulborn:${JSON.stringify([name, labels, links >= 5 ? links : 0])}`;
}

export function getStashFoulbornPriceKey(item: IItem, name: string, links: number) {
  const known = foulbornVariants[name];
  if (!known || item.identified === false || item.lockedToAccount || item.lockedToCharacter)
    return undefined;
  const mods = (item.explicitMods ?? []).map((mod) => stripItemMarkup(getModifierText(mod)));
  const variant = known
    .filter(([, pattern]) => mods.some((mod) => pattern.test(mod)))
    .map(([label]) => label)
    .join(', ');
  return getFoulbornPriceKey(name, variant, links);
}
