import { IExternalPrice } from '../interfaces/external-price.interface';
import { IPricedItem } from '../interfaces/priced-item.interface';
import { matchCommodityPrices } from '../utils/commodity-price.utils';
import { matchGemPrices } from '../utils/gem-price.utils';
import { matchSpecialMapPrices } from '../utils/map-price.utils';
import { mapPriceToItem } from '../utils/price.utils';
import { matchUniquePrices } from '../utils/unique-price.utils';

export const pricingService = {
  priceItem,
};

function priceItem(
  item: IPricedItem,
  prices: IExternalPrice[],
  basePrices: ReadonlyMap<string, IExternalPrice>
) {
  let price: IExternalPrice | undefined;
  item.total = 0;
  if (item.basePriceKey) {
    const basePrice = basePrices.get(item.basePriceKey);
    if (basePrice) {
      mapPriceToItem(item, basePrice, basePrice.customPrice);
      item.total = item.stackSize * item.calculated;
      item.basePriceInfo = basePrice.basePriceInfo;
      item.priceObservationCount = basePrice.customPrice ? undefined : basePrice.count;
      item.priceListingCount = basePrice.listingCount;
      if (item.basePriceKey.startsWith('cluster:')) {
        item.priceMatchLabel = `${basePrice.name} · ${basePrice.variant} · ilvl ${basePrice.ilvl} bracket`;
      } else if (item.basePriceKey.startsWith('viscera:')) {
        item.priceMatchLabel = `Viscera modifier: ${basePrice.variant}`;
      } else if (item.basePriceKey.startsWith('foulborn:')) {
        item.priceMatchLabel = `Foulborn variant: ${basePrice.variant}`;
      }
    }
    if (basePrice || !item.basePriceKey.startsWith('plain:')) return item;
    item.basePriceKey = undefined;
  }
  if (item.frameType === 15 || (item.frameType === 3 && item.name.startsWith('Foulborn '))) {
    return item;
  }
  const specialMapPrices = matchSpecialMapPrices(item, prices);
  if (item.name === 'Chaos Orb') {
    price = {
      max: 1,
      min: 1,
      median: 1,
      mean: 1,
      calculated: 1,
      name: item.name,
      icon: item.icon,
      count: 0,
      detailsUrl: undefined,
    };
  } else {
    let matchedPrices: (IExternalPrice | undefined)[] | undefined =
      specialMapPrices ?? matchCommodityPrices(item, prices);
    if (!matchedPrices)
      switch (item.frameType) {
        case 0: // normal
        case 1: // magic
        case 2: // rare
          if (item.name.indexOf(' Map') > -1) {
            item.frameType = 0;
            item.corrupted = false;
            matchedPrices = prices.filter((p) => p.name === item.name && p.tier === item.tier);
          } else if (item.beast) {
            matchedPrices = prices.filter((p) => p.name === item.typeLine);
          } else {
            // other (e.g fragments, scarabs)
            matchedPrices = prices.filter((p) => p.name === item.name);
          }
          break;
        case 3: // unique
        case 10: // supporter foil
          matchedPrices = matchUniquePrices(item, prices);
          break;
        case 4: // gem
          matchedPrices = matchGemPrices(item, prices);
          break;
        case 5: // currency, including seeds
          if (item.name.indexOf(' Seed') > -1) {
            if (item.ilvl > 0 && item.ilvl < 76) {
              matchedPrices = prices.filter(
                (p) => p.name === item.name && p.ilvl && p.ilvl > 0 && p.ilvl < 76
              );
            } else {
              matchedPrices = prices.filter(
                (p) => p.name === item.name && p.ilvl && (p.ilvl === 76 || p.ilvl > 76)
              );
            }
          } else if (item.coffin) {
            const allMatchedPrices = prices
              .filter((p) => p.name === item.name)
              .sort((a, b) => a.ilvl! - b.ilvl!);
            if (allMatchedPrices.length >= 0) {
              matchedPrices = [allMatchedPrices.pop()];
            }
          } else {
            matchedPrices = prices.filter((p) => p.name === item.name);
          }
          break;
        case 8: {
          // prophecy
          matchedPrices = prices.filter(
            (p) => p.name === item.name && p.icon.indexOf('Prophecy') > -1
          );
          break;
        }
        case 9: {
          // relic
          matchedPrices = prices.filter((p) => p.name === item.name);
          break;
        }
        case 11: {
          // allflame-ember
          // only match against the highest possible item.ilvl
          const allMatchedPrices = prices
            .filter((p) => p.name === item.name && p.ilvl !== undefined && p.ilvl <= item.ilvl)
            .sort((a, b) => a.ilvl! - b.ilvl!);
          if (allMatchedPrices.length >= 0) {
            matchedPrices = [allMatchedPrices.pop()];
          }
          break;
        }
        default: {
          matchedPrices = prices.filter((p) => p.name === item.name);
        }
      }
    // only assign price if we find one item in the price list
    if (matchedPrices && matchedPrices.length === 1) {
      price = matchedPrices[0];
    }
    item.priceAmbiguous = !price && (matchedPrices?.length ?? 0) > 1;
  }

  let modifiedPrice;
  if (price) {
    const { customPrice, ...rest } = price;
    modifiedPrice = rest;
    modifiedPrice.calculated = customPrice || modifiedPrice.calculated;
    item.total = item.stackSize * (modifiedPrice.calculated || 0);
    item.priceObservationCount = customPrice || item.name === 'Chaos Orb' ? undefined : price.count;
    item.priceListingCount = price.listingCount;
    if (item.frameType === 4 && (item.level !== price.level || item.quality !== price.quality)) {
      item.priceMatchLabel = `Market comparison: level ${price.level}, ${
        price.quality ?? 0
      }% quality`;
    }
    if (item.frameType === 3 && price.frameType === 10) {
      item.priceIsEstimate = !customPrice;
      item.priceMatchLabel = 'Price comparison: supporter foil';
    } else if (item.frameType === 10 && price.frameType === 3) {
      item.priceIsEstimate = !customPrice;
      item.priceMatchLabel = 'Price comparison: regular unique';
    } else if (price.priceCategory === 'IncursionTemple') {
      item.priceIsEstimate = true;
      item.priceMatchLabel = `Open room estimate: ${price.name}`;
    } else if (price.priceCategory === 'CurrencyConversion') {
      item.priceIsEstimate = !customPrice;
      item.priceMatchLabel = price.priceMatchLabel;
    } else if (specialMapPrices) {
      item.priceIsEstimate = item.mapGeneration === undefined;
      item.priceMatchLabel = item.priceIsEstimate
        ? `Atlas generation unknown; estimated using ${price.variant}`
        : `Atlas generation ${item.mapGeneration}`;
    }
    item = mapPriceToItem(item, modifiedPrice);
  }

  const data: IPricedItem = {
    ...item,
    ...modifiedPrice,
    ...(item.frameType === 4 && { name: item.name, level: item.level, quality: item.quality }),
    ...(specialMapPrices && {
      name: item.name,
      tier: item.tier,
      ilvl: item.ilvl,
      variant: item.variant,
      mapGeneration: item.mapGeneration,
    }),
    corrupted: item.corrupted,
    icon: item.icon,
    frameType: item.frameType,
  };
  return data;
}
