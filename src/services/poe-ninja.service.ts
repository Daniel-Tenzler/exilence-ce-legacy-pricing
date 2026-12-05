import axios, { AxiosError, AxiosResponse } from 'axios';
import { RateLimiter } from 'limiter';
import { defer, forkJoin, Observable, of, throwError } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { IExternalPrice } from '../interfaces/external-price.interface';
import {
  IPoeNinjaExchangeOverview,
  IPoeNinjaExchangeOverviewItem,
} from '../interfaces/poe-ninja/poe-ninja-exchange-overview.interface';
import { IPoeNinjaItemOverview } from '../interfaces/poe-ninja/poe-ninja-item-overview.interface';
import { getBasePriceInfo, getBasePriceKey, getPlainBasePriceKey } from '../utils/base-price.utils';
import { getClusterPriceKey } from '../utils/cluster-price.utils';
import { addCurrencyConversions } from '../utils/commodity-price.utils';
import { getFoulbornPriceKey } from '../utils/foulborn-price.utils';
import { getVisceraPriceKey } from '../utils/viscera-price.utils';
import {
  getExternalPriceFromNinjaCurrencyItem,
  getExternalPriceFromNinjaExchangeLine,
  getExternalPriceFromNinjaItem,
} from '../utils/price.utils';
import { IPoeNinjaCurrencyOverview } from './../interfaces/poe-ninja/poe-ninja-currency-overview.interface';

const rateLimiter = new RateLimiter({ tokensPerInterval: 1, interval: 1 });
const apiUrl = 'https://poe.ninja/poe1/api/economy';

export const poeninjaService = {
  getCurrencyCategories,
  getItemCategories,
  getExchangeCategories,
  getItemCategoryOverview,
  getCurrencyCategoryOverview,
  getExchangeCategoryOverview,
  getItemPrices,
  getCurrencyPrices,
  getExchangePrices,
};

// a category being dropped by poe.ninja (removed league mechanic) surfaces as a 404;
// treat it as "no prices" instead of failing the entire price fetch
function ignoreRemovedCategory<T>() {
  return catchError<AxiosResponse<T>, Observable<AxiosResponse<T>>>((e: AxiosError) =>
    e.response && e.response.status === 404
      ? of(({ data: undefined } as unknown) as AxiosResponse<T>)
      : throwError(() => e)
  );
}

function getCurrencyCategories() {
  const categories = ['Currency', 'Fragment'];
  return categories;
}

// categories that poe.ninja serves through the currency-exchange overview.
// Currency and Fragment are also fetched here since the stash overview only
// covers a subset of them (e.g no Exalted Orb); duplicates are removed in
// the price store, preferring the stash overview entry
function getExchangeCategories() {
  const categories = [
    'Currency',
    'Fragment',
    'DivinationCard',
    'Scarab',
    'Essence',
    'Oil',
    'Fossil',
    'Resonator',
    'DeliriumOrb',
    'Artifact',
    'Tattoo',
    'Omen',
    'AllflameEmber',
    'Runegraft',
    'DjinnCoin',
    'Astrolabe',
    'Thread',
    'EnshroudingCrystal',
  ];
  return categories;
}

function getItemCategories() {
  // commented categories are mostly in accuracy pricing
  const categories = [
    'Incubator',
    'SkillGem',
    'UniqueMap',
    'Map',
    'BlightedMap',
    'BlightRavagedMap',
    'UniqueJewel',
    'UniqueFlask',
    'UniqueWeapon',
    'UniqueArmour',
    'UniqueRelic',
    'UniqueAccessory',
    'UniqueTincture',
    'Beast',
    'Vial',
    'Invitation',
    'Memory',
    'BaseType',
    'ClusterJewel',
    'IncursionTemple',
    'Viscera',
    //'ForbiddenJewel', overlaps with UniqueJewel
    //'ValdoMap',
  ];
  return categories;
}

function getOverview<T>(path: string, league: string, type: string) {
  const parameters = `?league=${league}&type=${type}`;
  return defer(() => rateLimiter.removeTokens(1)).pipe(
    switchMap(() => axios.get<T>(`${apiUrl}/${path}${parameters}`))
  );
}

function getItemCategoryOverview(league: string, type: string) {
  return getOverview<IPoeNinjaItemOverview>('stash/current/item/overview', league, type);
}

function getCurrencyCategoryOverview(league: string, type: string) {
  return getOverview<IPoeNinjaCurrencyOverview>('stash/current/currency/overview', league, type);
}

function getExchangeCategoryOverview(league: string, type: string) {
  return getOverview<IPoeNinjaExchangeOverview>('exchange/current/overview', league, type);
}

function getItemPrices(league: string) {
  return forkJoin(
    getItemCategories().map((type) => {
      return getItemCategoryOverview(league, type).pipe(
        ignoreRemovedCategory<IPoeNinjaItemOverview>(),
        map((response: AxiosResponse<IPoeNinjaItemOverview>) => {
          if (response.data) {
            const infoByLine =
              type === 'BaseType' ? getBasePriceInfo(response.data.lines) : undefined;
            return response.data.lines.flatMap((line) => {
              const price = getExternalPriceFromNinjaItem(line, type, league);
              if (line.itemClass === 3 && line.name.startsWith('Foulborn ')) {
                const basePriceKey = getFoulbornPriceKey(line.name, price.variant, price.links);
                return [{ ...price, basePriceKey }];
              }
              if (type === 'Viscera') {
                const basePriceKey = getVisceraPriceKey(line.name, line.implicitModifiers ?? []);
                return basePriceKey && Number.isFinite(line.chaosValue) && line.chaosValue > 0
                  ? [{ ...price, basePriceKey }]
                  : [];
              }
              if (type === 'ClusterJewel') {
                const basePriceKey = getClusterPriceKey(
                  line.baseType,
                  line.name,
                  line.variant,
                  line.levelRequired
                );
                return basePriceKey && Number.isFinite(line.chaosValue) && line.chaosValue > 0
                  ? [{ ...price, basePriceKey }]
                  : [];
              }
              if (!infoByLine) {
                return [price];
              }
              const basePriceInfo = infoByLine.get(line);
              const basePriceKey = basePriceInfo
                ? basePriceInfo.exact.influence
                  ? getBasePriceKey(line.name, line.levelRequired, basePriceInfo.exact.influence)
                  : getPlainBasePriceKey(line.name, line.levelRequired)
                : undefined;
              return basePriceKey ? [{ ...price, basePriceKey, basePriceInfo }] : [];
            });
          } else {
            return []; // no prices found on ninja
          }
        })
      );
    })
  ).pipe(map((arrays) => arrays.reduce((acc, array) => [...acc, ...array], [])));
}

function getCurrencyPrices(league: string) {
  return forkJoin(
    getCurrencyCategories().map((type) => {
      return getCurrencyCategoryOverview(league, type).pipe(
        ignoreRemovedCategory<IPoeNinjaCurrencyOverview>(),
        map((response: AxiosResponse<IPoeNinjaCurrencyOverview>) => {
          if (response.data) {
            return response.data.lines.map((lines) => {
              const currencyDetail = response.data.currencyDetails.find(
                (detail) => detail.name === lines.currencyTypeName
              );
              return getExternalPriceFromNinjaCurrencyItem(
                lines,
                currencyDetail,
                type,
                league
              ) as IExternalPrice;
            });
          } else {
            return []; // no prices found on ninja
          }
        })
      );
    })
  ).pipe(map((arrays) => arrays.reduce((acc, array) => [...acc, ...array], [])));
}

function getExchangePrices(league: string) {
  return forkJoin(
    getExchangeCategories().map((type) => {
      return getExchangeCategoryOverview(league, type).pipe(
        ignoreRemovedCategory<IPoeNinjaExchangeOverview>(),
        map((response: AxiosResponse<IPoeNinjaExchangeOverview>) => {
          if (response.data) {
            const itemsById: { [id: string]: IPoeNinjaExchangeOverviewItem } = {};
            (response.data.items ?? []).forEach((item) => {
              itemsById[item.id] = item;
            });
            const prices = response.data.lines.map((line) => {
              return getExternalPriceFromNinjaExchangeLine(
                line,
                itemsById[line.id],
                type,
                league
              ) as IExternalPrice;
            });
            return type === 'Currency' ? addCurrencyConversions(prices) : prices;
          } else {
            return []; // no prices found on ninja
          }
        })
      );
    })
  ).pipe(map((arrays) => arrays.reduce((acc, array) => [...acc, ...array], [])));
}
