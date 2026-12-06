import { v4 as uuidv4 } from 'uuid';

import { Rarity } from '../assets/themes/exilence-theme';
import { IItem } from '../interfaces/item.interface';
import { IPricedItem } from '../interfaces/priced-item.interface';
import { IProperty } from '../interfaces/property.interface';
import { ISocket } from '../interfaces/socket.interface';
import { IStashTabSnapshot } from '../interfaces/stash-tab-snapshot.interface';
import { ICompactTab, IStashTab } from '../interfaces/stash.interface';
import {
  getBasePriceKey,
  getCraftingBaseInfluences,
  getStashPlainBaseMatch,
  normalizeBaseInfluences,
} from './base-price.utils';
import { getStashClusterPriceKey } from './cluster-price.utils';
import { getStashCommodityName, getStashFrameType } from './commodity-price.utils';
import { getStashFoulbornPriceKey } from './foulborn-price.utils';
import { getStashGemStats } from './gem-price.utils';
import { getModifierText } from './item-text.utils';
import { getPriceCheckModifiers } from './manual-price.utils';
import {
  getBlightMapName,
  getMapGeneration,
  getOpenTempleRooms,
  getTomeAreaLevel,
} from './map-price.utils';
import { getAbyssUniqueVariant } from './unique-price.utils';
import { getStashVisceraPriceKey, isViscera } from './viscera-price.utils';

export function mergeItemStacks(
  items: IPricedItem[],
  onMerge?: (stack: IPricedItem, member: IPricedItem) => void
) {
  const mergedItems: IPricedItem[] = [];

  items.forEach((item) => {
    const clonedItem = { ...item };
    const foundItem = findItem(mergedItems, clonedItem);

    if (!foundItem) {
      mergedItems.push(clonedItem);
    } else {
      onMerge?.(foundItem, item);
      const foundStackIndex = mergedItems.indexOf(foundItem);
      mergedItems[foundStackIndex].stackSize += item.stackSize;
      mergedItems[foundStackIndex].total =
        mergedItems[foundStackIndex].stackSize * mergedItems[foundStackIndex].calculated;
      if (mergedItems[foundStackIndex].tab !== undefined && item.tab !== undefined) {
        mergedItems[foundStackIndex].tab = [...mergedItems[foundStackIndex].tab, ...item.tab];
        mergedItems[foundStackIndex].tab = mergedItems[foundStackIndex].tab.filter(
          (v, i, a) => a.findIndex((t) => t.id === v.id) === i
        );
      }
    }
  });

  return mergedItems;
}

export function formatSnapshotsForTable(stashTabSnapshots: IStashTabSnapshot[]) {
  let mergedStashTabs: IPricedItem[] = [];

  stashTabSnapshots.forEach((snapshot) => {
    mergedStashTabs = mergedStashTabs.concat(snapshot.pricedItems);
  });

  return mergeItemStacks(mergedStashTabs);
}

export function parseTabNames(tabs: ICompactTab[]) {
  return tabs.map((t) => t.name).join(', ');
}

export function mapItemsToPricedItems(items: IItem[], tab?: IStashTab) {
  return items.map((stashItem) => {
    const frameType = getStashFrameType(stashItem);
    const item = stashItem.frameType === frameType ? stashItem : { ...stashItem, frameType };
    const mapTier =
      item.properties !== null && item.properties !== undefined ? getMapTier(item.properties) : 0;
    const blighted = item.typeLine.indexOf('Blighted ') > -1;
    const necropolisCoffin = item.typeLine.indexOf('Filled Coffin') > -1;
    const beast = item.descrText === 'Right-click to add this to your bestiary.';
    const blightMapName = getBlightMapName(item, mapTier);
    const viscera = isViscera(item);
    const baseInfluences =
      viscera || blightMapName ? undefined : getCraftingBaseInfluences(item, mapTier);
    const templeRooms = getOpenTempleRooms(item);
    const gemStats = item.frameType === 4 ? getStashGemStats(item) : undefined;
    const plainBase =
      !viscera && !blightMapName && !baseInfluences ? getStashPlainBaseMatch(item, mapTier) : {};

    let name =
      mapTier && item.frameType !== 3 && item.frameType !== 10
        ? item.baseType
        : getItemName(
            item.name,
            item.frameType !== 3 && item.frameType !== 10 ? item.typeLine : undefined
          );

    if (necropolisCoffin && item.implicitMods !== undefined && item.implicitMods.length > 0)
      name = item.implicitMods[0];

    const mappedItem = {
      uuid: uuidv4(),
      itemId: item.id,
      name:
        (viscera ? item.typeLine?.trim() || item.baseType : blightMapName) ??
        getStashCommodityName(item, frameType) ??
        name,
      typeLine: item.typeLine,
      baseType: item.baseType,
      identified: item.identified,
      priceCheckModifiers: getPriceCheckModifiers(item),
      basePriceKey: viscera
        ? getStashVisceraPriceKey(item)
        : item.frameType === 3 && name.startsWith('Foulborn ')
        ? getStashFoulbornPriceKey(item, name, getLinks((item.sockets ?? []).map((s) => s.group)))
        : baseInfluences
        ? getBasePriceKey(item.baseType, item.ilvl, baseInfluences)
        : getStashClusterPriceKey(item) ?? plainBase.key,
      basePriceRejection: plainBase.reason,
      mapGeneration: blightMapName ? getMapGeneration(item.icon) : undefined,
      templeRooms,
      tomeAreaLevel: getTomeAreaLevel(item),
      frameType: viscera ? 15 : item.frameType,
      calculated: 0,
      inventoryId: item.inventoryId,
      elder:
        Boolean(item.elder) ||
        (!viscera && !blightMapName && templeRooms === undefined && isElderMap(item.implicitMods)),
      shaper:
        Boolean(item.shaper) ||
        (!viscera && !blightMapName && templeRooms === undefined && isShaperMap(item.implicitMods)),
      blighted: blighted,
      coffin: necropolisCoffin,
      beast: beast,
      icon: item.icon,
      ilvl:
        item.typeLine.indexOf(' Seed') > -1 && item.frameType === 5
          ? getSeedTier(item.properties)
          : item.ilvl,
      tier: mapTier || (blightMapName ? Number(/\d+/.exec(blightMapName)?.[0]) : 0),
      corrupted: item.corrupted || false,
      links:
        item.sockets !== undefined && item.sockets !== null
          ? getLinks(item.sockets.map((t) => t.group))
          : 0,
      sockets: item.sockets !== undefined && item.sockets !== null ? item.sockets.length : 0,
      quality: gemStats?.quality ?? (item.properties ? getQuality(item.properties) : 0),
      level: gemStats?.level ?? (item.properties ? getLevel(item.properties) : 0),
      stackSize: item.stackSize || 1,
      totalStacksize: item.maxStackSize || 1,
      variant:
        baseInfluences ??
        (!viscera && !blightMapName && templeRooms === undefined
          ? getItemVariant(item.sockets ?? [], item.explicitMods, name)
          : ''),
      tab: tab
        ? [
            {
              name: tab.name,
              index: tab.index,
              id: tab.id,
              color: tab.metadata.colour,
            } as ICompactTab,
          ]
        : [],
    } as IPricedItem;
    return mappedItem;
  });
}

export function findItem<T extends IPricedItem>(array: T[], itemToFind: T) {
  // The snapshot API preserves variant and ilvl, even if it drops the local price key.
  const baseInfluences =
    itemToFind.frameType < 3 ? normalizeBaseInfluences(itemToFind.variant) : undefined;
  return array.find(
    (x) =>
      x.name === itemToFind.name &&
      ((!x.manualUnitPrice && !itemToFind.manualUnitPrice) ||
        (x.itemId === itemToFind.itemId && x.manualUnitPrice === itemToFind.manualUnitPrice)) &&
      x.mapGeneration === itemToFind.mapGeneration &&
      x.templeRooms?.join('\n') === itemToFind.templeRooms?.join('\n') &&
      x.tomeAreaLevel === itemToFind.tomeAreaLevel &&
      (x.basePriceKey === itemToFind.basePriceKey ||
        (!x.basePriceKey && itemToFind.basePriceKey?.startsWith('[')) ||
        (!itemToFind.basePriceKey && x.basePriceKey?.startsWith('['))) &&
      (x.frameType >= 3 || normalizeBaseInfluences(x.variant) === baseInfluences) &&
      (!baseInfluences || x.ilvl === itemToFind.ilvl) &&
      (x.typeLine.indexOf(' Map') > -1 || x.quality === itemToFind.quality) &&
      x.links === itemToFind.links &&
      x.level === itemToFind.level &&
      x.corrupted === itemToFind.corrupted &&
      (x.typeLine.indexOf(' Seed') === -1 ||
        x.typeLine.indexOf(' Map') > -1 ||
        x.ilvl === itemToFind.ilvl) &&
      // ignore frameType for all maps except unique ones
      (x.frameType === itemToFind.frameType || (x.name.indexOf(' Map') > -1 && x.frameType !== 3))
  );
}

export function isDivinationCard(icon: string) {
  return icon.indexOf('/Divination/') > -1;
}

export function getLinks(array: any[]) {
  const numMapping: any = {};
  let greatestFreq = 0;
  array.forEach(function findMode(number) {
    numMapping[number] = (numMapping[number] || 0) + 1;

    if (greatestFreq < numMapping[number]) {
      greatestFreq = numMapping[number];
    }
  });
  return greatestFreq;
}

const rarities: (keyof Rarity)[] = [
  'normal', //0
  'magic', //1
  'rare', //2
  'unique', //3
  'gem', //4
  'currency', //5
  'divination', //6
  'quest', //7
  'unknown', //8
  'legacy', //9
];

export function getRarity(identifier: number): keyof Rarity {
  if (identifier < rarities.length) {
    return rarities[identifier];
  } else {
    return rarities[0];
  }
}

export function getRarityIdentifier(name: string): number {
  return rarities.indexOf(name as keyof Rarity);
}

export function getQuality(props: IProperty[]) {
  const quality = props.find((t) => t.name === 'Quality')
    ? props.find((t) => t.name === 'Quality')!.values[0][0]
    : '0';
  return parseInt(quality, 10);
}

export function getSeedTier(props: IProperty[]) {
  const seedTier = props.find((t) => t.name.indexOf('Spawns a Level') > -1)
    ? props.find((t) => t.name.indexOf('Spawns a Level') > -1)!.values[0][0]
    : '0';
  return parseInt(seedTier, 10);
}

export function getLevel(props: IProperty[]) {
  const levelProp = props.find((p) => p.name === 'Level');
  if (!levelProp) {
    return 0;
  } else {
    const levelStr = levelProp.values[0][0];
    return parseInt(levelStr, 10);
  }
}

export function getMapTier(properties: IProperty[]) {
  for (let i = 0; i < properties.length; i++) {
    const prop = properties[i];
    if (prop.name === 'Map Tier') {
      return +prop.values[0][0];
    }
  }
  return 0;
}

export function getItemName(name: string, typeline?: string) {
  let itemName = name;
  if (typeline) {
    itemName += ' ' + typeline;
  }
  return itemName.replace('<<set:MS>><<set:M>><<set:S>>', '').trim();
}

export function isElderMap(implicitMods: any): boolean {
  if (implicitMods) {
    return implicitMods.some((mod) => getModifierText(mod).includes('Elder'));
  }
  return false;
}

export function isShaperMap(implicitMods: any): boolean {
  if (implicitMods) {
    return implicitMods.some((mod) => getModifierText(mod).includes('Shaper'));
  }
  return false;
}

export function getItemVariant(sockets: ISocket[], explicitMods: any, name: string): string {
  if (explicitMods) {
    const watchStoneUsesMod = explicitMods
      .map(getModifierText)
      .find((mod) => mod.includes('uses remaining'));
    if (watchStoneUsesMod) {
      return watchStoneUsesMod.split(' ')[0];
    }
  }

  if (name === 'Impresence') {
    if (explicitMods.filter((s) => s.includes('Lightning Damage'))) {
      return 'Lightning';
    }
    if (explicitMods.filter((s) => s.includes('Fire Damage'))) {
      return 'Fire';
    }
    if (explicitMods.filter((s) => s.includes('Cold Damage'))) {
      return 'Cold';
    }
    if (explicitMods.filter((s) => s.includes('Physical Damage'))) {
      return 'Physical';
    }
    if (explicitMods.filter((s) => s.includes('Chaos Damage'))) {
      return 'Chaos';
    }
  }

  return getAbyssUniqueVariant(name, sockets, explicitMods) ?? '';
}
