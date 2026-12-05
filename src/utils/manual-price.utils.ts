type Modifier = string | { description?: string; text?: string; flags?: { fractured?: boolean; crafted?: boolean } };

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
