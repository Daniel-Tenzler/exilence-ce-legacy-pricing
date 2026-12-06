import { IItem } from '../interfaces/item.interface';
import { getModifierText, stripItemMarkup } from './item-text.utils';

type Modifier = string | { description?: string; text?: string };

export function isViscera(item: Pick<IItem, 'frameType' | 'frameTypeId'>) {
  return item.frameType === 15 || item.frameTypeId?.toLowerCase() === 'viscera';
}

export function getVisceraPriceKey(name: string, modifiers: Modifier[]) {
  const normalized = modifiers
    .map((modifier) => stripItemMarkup(getModifierText(modifier)))
    .map((text) =>
      text
        .normalize('NFKC')
        .toLowerCase()
        .replace(/[’‘]/g, "'")
        .replace(/\(\s*\d+(?:\.\d+)?\s*[-–—]\s*\d+(?:\.\d+)?\s*\)/g, '#')
        .replace(/\d+(?:\.\d+)?/g, '#')
        .replace(/\s+/g, ' ')
        .trim()
    )
    .filter(Boolean)
    .sort();
  if (name?.trim() && normalized.length > 0) {
    return `viscera:${JSON.stringify([
      name.trim().toLowerCase().replace(/[’‘]/g, "'"),
      normalized,
    ])}`;
  }
}

export function getStashVisceraPriceKey(item: IItem) {
  if (isViscera(item) && !item.lockedToAccount && !item.lockedToCharacter) {
    return getVisceraPriceKey(
      item.typeLine?.trim() || item.baseType || item.name,
      item.implicitMods ?? []
    );
  }
}
