const storagePrefix = 'exilenceCE:manualItemPrices:';

export function readManualPrices(league: string): Map<string, number> {
  try {
    const raw = localStorage.getItem(storagePrefix + league);
    const values: unknown = raw ? JSON.parse(raw) : null;
    if (values && typeof values === 'object' && !Array.isArray(values)) {
      return new Map(
        Object.entries(values).filter(
          ([id, value]) => id && typeof value === 'number' && Number.isFinite(value) && value > 0
        )
      );
    }
  } catch {
    // Pricing remains available if local storage is unavailable or contains invalid data.
  }
  return new Map();
}

export function saveManualPrice(league: string, itemId: string, value?: number) {
  if (!league || !itemId || (value !== undefined && (!Number.isFinite(value) || value <= 0))) {
    throw new Error('A manual price must be a positive number.');
  }
  const prices = readManualPrices(league);
  if (value === undefined) {
    prices.delete(itemId);
  } else {
    prices.set(itemId, value);
  }
  localStorage.setItem(storagePrefix + league, JSON.stringify(Object.fromEntries(prices)));
}

type Modifier =
  | string
  | { description?: string; text?: string; flags?: { fractured?: boolean; crafted?: boolean } };

export function getPriceCheckModifiers(item: {
  fracturedMods?: Modifier[];
  implicitMods?: Modifier[];
  explicitMods?: Modifier[];
  craftedMods?: Modifier[];
  enchantMods?: Modifier[];
}) {
  const groups = [
    { label: 'Fractured', mods: item.fracturedMods },
    { label: 'Implicit', mods: item.implicitMods },
    { label: '', mods: item.explicitMods },
    { label: 'Crafted', mods: item.craftedMods },
    { label: 'Enchant', mods: item.enchantMods },
  ];
  const modifiers = groups
    .flatMap(({ label, mods }) =>
      (mods ?? []).map((modifier) => {
        const text =
          typeof modifier === 'string' ? modifier : modifier?.description ?? modifier?.text;
        const flags = typeof modifier === 'string' ? undefined : modifier?.flags;
        const kind = label || (flags?.fractured ? 'Fractured' : flags?.crafted ? 'Crafted' : '');
        return text?.trim() ? (kind ? `${kind}: ${text.trim()}` : text.trim()) : '';
      })
    )
    .filter(Boolean);
  return [...new Set(modifiers)];
}
