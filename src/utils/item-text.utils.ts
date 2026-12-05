export function getModifierText(modifier: string | { description?: string; text?: string }) {
  return typeof modifier === 'string' ? modifier : modifier?.description ?? modifier?.text ?? '';
}

export function stripItemMarkup(text: string) {
  return text.replace(/\[([^[\]]+)\]/g, (_, content: string) => {
    const parts = content.split('|');
    return parts[parts.length - 1];
  });
}
