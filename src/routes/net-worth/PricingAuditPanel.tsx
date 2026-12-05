import React from 'react';
import { readManualPrices, saveManualPrice } from '../../utils/manual-price.utils';
import {
  formatUnpricedReport,
  isUnpricedIssue,
  PricingAudit,
  PricingAuditRow,
  PricingIssue,
} from '../../utils/pricing-audit.utils';
import {
  getSuggestedTradeModifiers,
  getTomeSearchGroups,
  getTradeModifierFilters,
  getTradeSearchUrl,
} from '../../utils/trade-search.utils';

const groups: [PricingIssue, string][] = [
  ['manual', 'Manually priced items'],
  ['included', 'Low-confidence items included'],
  ['low-confidence', 'Excluded: low confidence'],
  ['threshold', 'Excluded: price threshold'],
  ['ambiguous', 'Unpriced: multiple matches'],
  ['no-match', 'Unpriced: no usable match'],
];

const money = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const accent = '#e2b574';
const actionStyle: React.CSSProperties = {
  color: accent,
  background: 'transparent',
  border: '1px solid rgba(226,181,116,.45)',
  borderRadius: 4,
  padding: '4px 8px',
  marginLeft: 8,
  cursor: 'pointer',
};

type Props = {
  audit?: PricingAudit;
  rate?: number;
  unit?: string;
  openLink: (url: string) => void;
  copyText: (text: string) => void;
};

export default function PricingAuditPanel({ audit, rate = 1, unit = 'c', openLink, copyText }: Props) {
  const [editor, setEditor] = React.useState<{
    id: string;
    league: string;
    value: string;
    saved: boolean;
    tradeModifiers: string[];
  }>();
  const [message, setMessage] = React.useState('');
  const [error, setError] = React.useState('');
  const [visibleRows, setVisibleRows] = React.useState<Partial<Record<PricingIssue, number>>>({});
  const [copyStatus, setCopyStatus] = React.useState<{ issue: PricingIssue; text: string }>();
  const league = audit?.manualPriceLeague;
  const manualValue = audit?.manualValue ?? 0;
  const editable = (issue: PricingIssue) =>
    issue === 'no-match' || issue === 'ambiguous' || issue === 'manual';
  const save = (row: PricingAuditRow, value?: number) => {
    try {
      if (!league || !row.itemId) return;
      saveManualPrice(league, row.itemId, value);
      setEditor(undefined);
      setError('');
      setMessage(
        `${value === undefined ? 'Removed the manual price for' : 'Saved a manual price for'} ${row.name}. Take a new snapshot to update Net Worth.`
      );
    } catch {
      setError(
        value !== undefined && (!Number.isFinite(value) || value <= 0)
          ? 'Enter a positive price in chaos per item.'
          : 'Could not save the manual price locally.'
      );
    }
  };
  const format = (chaos: number) => `${money.format(chaos / rate)} ${unit}`;
  const renderRow = (row: PricingAuditRow, issue: PricingIssue) => {
    const activeEditor = editor?.league === league && editor?.id === row.id ? editor : undefined;
    const tradeModifiers = activeEditor?.tradeModifiers ?? getSuggestedTradeModifiers(row);
    const tradeUrl =
      audit && editable(issue)
        ? getTradeSearchUrl(audit.league, row, tradeModifiers)
        : undefined;
    return <div
      key={row.id}
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        gap: '4px 12px',
        padding: '5px 0',
      }}
    >
      <span>
        <strong>{row.name || 'Unnamed item'}</strong> ×{row.quantity}
        {row.tabs && <span style={{ opacity: 0.8 }}> · {row.tabs}</span>}
        {row.match && <div style={{ opacity: 0.8 }}>{row.match}</div>}
      </span>
      <span style={{ fontVariantNumeric: 'tabular-nums' }}>
        {row.value > 0 && <strong>{format(row.value)}</strong>}
        {row.manualUnitPrice !== undefined && <> · {format(row.manualUnitPrice)} each</>}
        {row.exchangeVolume !== undefined
          ? <> · {Number(row.exchangeVolume.toPrecision(3)).toLocaleString()}c exchange volume</>
          : row.count !== undefined && <> · {row.count} observations</>}
        {row.listingCount !== undefined && <> · {row.listingCount} listings</>}
        {row.detailsUrl && (
          <>
            {' · '}
            <a
              href={row.detailsUrl}
              style={{ color: accent }}
              onClick={(event) => {
                event.preventDefault();
                openLink(event.currentTarget.href);
              }}
            >
              Check on poe.ninja
            </a>
          </>
        )}
        {tradeUrl && (
          <a
            href={tradeUrl}
            style={actionStyle}
            aria-label={`Price check ${row.name} on PoE Trade`}
            onClick={(event) => {
              event.preventDefault();
              openLink(event.currentTarget.href);
            }}
          >
            Price check ↗
          </a>
        )}
        {league && row.itemId && editable(issue) && (
          <button
            type="button"
            style={actionStyle}
            aria-label={`${issue === 'manual' ? 'Edit price for' : 'Set price for'} ${row.name}`}
            onClick={() => {
              const stored = readManualPrices(league).get(row.itemId!);
              setEditor({
                id: row.id,
                league,
                value: stored?.toString() ?? '',
                saved: stored !== undefined,
                tradeModifiers: getSuggestedTradeModifiers(row),
              });
              setError('');
              setMessage('');
            }}
          >
            {issue === 'manual' ? 'Edit price' : 'Set price'}
          </button>
        )}
      </span>
      {league && activeEditor && (
        <form
          aria-label={`Manual price for ${row.name}`}
          style={{ flexBasis: '100%', padding: 10, borderLeft: `2px solid ${accent}` }}
          onSubmit={(event) => {
            event.preventDefault();
            save(row, Number(activeEditor.value));
          }}
        >
          <div>
            <strong>{row.baseType || row.name}</strong>
            {row.ilvl ? ` · ilvl ${row.ilvl}` : ''}
          </div>
          {!!row.modifiers?.length && (
            <fieldset style={{ border: 0, margin: '8px 0', padding: 0 }}>
              <legend style={{ fontSize: '0.85rem' }}>Modifiers · select rolls to require in the trade search</legend>
              <ul style={{ paddingLeft: 18, margin: '4px 0', opacity: 0.9, listStyle: 'none' }}>
                {[...new Set(row.modifiers)].map((mod) => (
                  <li key={mod}>
                    {tradeUrl && getTradeModifierFilters(mod).length ? (
                      <label>
                        <input
                          type="checkbox"
                          checked={activeEditor.tradeModifiers.includes(mod)}
                          onChange={(event) => setEditor({
                            ...activeEditor,
                            tradeModifiers: event.target.checked
                              ? [...activeEditor.tradeModifiers, mod]
                              : activeEditor.tradeModifiers.filter((selected) => selected !== mod),
                          })}
                        />{' '}
                        {mod}
                      </label>
                    ) : (
                      <span style={{ paddingLeft: 22 }}>{mod}</span>
                    )}
                  </li>
                ))}
              </ul>
              <span style={{ fontSize: '0.85rem', opacity: 0.8 }}>
                Selected rolls are minimum values. Add other modifiers on the trade site.
              </span>
            </fieldset>
          )}
          <div style={{ margin: '7px 0', fontSize: '0.85rem' }}>
            Applies to this item or stack in {league}.{' '}
            {tradeUrl && (
              <a
                href={tradeUrl}
                style={{ color: accent }}
                onClick={(event) => {
                  event.preventDefault();
                  openLink(event.currentTarget.href);
                }}
              >
                Search listings in {audit?.league} ↗
              </a>
            )}
          </div>
          <label>
            Chaos per item{' '}
            <input
              type="number"
              step="any"
              min="0"
              required
              autoFocus
              value={activeEditor.value}
              onChange={(event) => {
                setEditor({ ...activeEditor, value: event.target.value });
                setError('');
              }}
              style={{ width: 100, padding: 4, color: 'inherit', background: 'rgba(255,255,255,.07)' }}
            />
          </label>
          <button type="submit" style={actionStyle}>Save price</button>
          {activeEditor.saved && <button type="button" style={actionStyle} onClick={() => save(row)}>Remove price</button>}
          <button
            type="button"
            style={actionStyle}
            onClick={() => {
              setEditor(undefined);
              setError('');
            }}
          >
            Cancel
          </button>
          {error && <div role="alert">{error}</div>}
        </form>
      )}
    </div>;
  };
  if (!audit) {
    return <p style={{ opacity: 0.8 }}>Take a new snapshot to see price confidence and unpriced items.</p>;
  }

  return (
    <section
      aria-label="Snapshot pricing"
      style={{ background: 'rgba(255,255,255,.045)', borderLeft: `3px solid ${accent}`, padding: '12px 16px' }}
    >
      <div style={{ fontSize: '0.75rem', letterSpacing: '.08em', textTransform: 'uppercase' }}>
        Latest snapshot · {audit.league}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 26px', margin: '6px 0' }}>
        <span>Higher-confidence + fixed/custom: <strong>{format(audit.higherConfidence)}</strong></span>
        <span>Low confidence included: <strong style={{ color: accent }}>{format(audit.includedLowConfidence)}</strong></span>
        <span>Low confidence excluded: <strong>{format(audit.excludedLowConfidence)}</strong></span>
        {audit.manualValue !== undefined && <span>Manually priced: <strong>{format(manualValue)}</strong></span>}
        <span>Combined included: <strong>{format(audit.higherConfidence + audit.includedLowConfidence + manualValue)}</strong></span>
      </div>
      <div style={{ opacity: 0.8, fontSize: '0.85rem' }}>
        Low confidence includes approximate matches, thin card or essence exchange activity, and
        quotes with 10 or fewer poe.ninja observations. The history shows the combined included value.
      </div>
      <div role="status">{message}</div>
      {groups.map(([key, title]) => {
        const group = audit.groups[key];
        if (!group?.stacks) return null;
        const rowsToShow = group.rows.slice(0, visibleRows[key] ?? 100);
        const tomes = isUnpricedIssue(key) ? getTomeSearchGroups(audit.league, group.rows) : [];
        return (
          <details key={key} style={{ borderTop: '1px solid rgba(255,255,255,.15)', marginTop: 8, paddingTop: 6 }}>
            <summary style={{ cursor: 'pointer' }}>{title} ({group.stacks} stacks)</summary>
            {isUnpricedIssue(key) && group.rows.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0' }}>
                <button
                  type="button"
                  style={{ ...actionStyle, marginLeft: 0 }}
                  aria-label={`Copy ${title.toLowerCase()}`}
                  onClick={() => {
                    try {
                      copyText(formatUnpricedReport(audit, key));
                      setCopyStatus({ issue: key, text: `Copied ${group.rows.length} stacks.` });
                    } catch {
                      setCopyStatus({ issue: key, text: 'Could not copy the report.' });
                    }
                  }}
                >
                  Copy list
                </button>
                <span role="status">{copyStatus?.issue === key ? copyStatus.text : ''}</span>
              </div>
            )}
            {tomes.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: '6px 0' }}>
                <strong>Forbidden Tomes by area level</strong>
                {tomes.map(({ areaLevel, quantity, url }) => (
                  <a
                    key={areaLevel}
                    href={url}
                    style={{ color: accent }}
                    onClick={(event) => {
                      event.preventDefault();
                      openLink(event.currentTarget.href);
                    }}
                  >
                    {areaLevel} (×{quantity}) ↗
                  </a>
                ))}
              </div>
            )}
            <div style={{ maxHeight: 300, overflow: 'auto', padding: '4px 0' }}>
              {group.categories
                ? Object.entries(group.categories)
                    .sort(([a, first], [b, second]) => second.quantity - first.quantity || a.localeCompare(b))
                    .map(([category, totals]) => {
                      const rows = rowsToShow.filter((row) => row.category === category);
                      return (
                        <div key={category} style={{ margin: '8px 0 12px' }}>
                          <div style={{ color: accent, fontWeight: 600 }}>
                            {category} · {totals.quantity.toLocaleString()} items in {totals.stacks} stacks
                          </div>
                          {rows.map((row) => renderRow(row, key))}
                          {rows.length < totals.stacks && (
                            <div style={{ opacity: 0.8 }}>
                              {totals.stacks - rows.length} more stacks outside the top {rowsToShow.length} by quantity.
                            </div>
                          )}
                        </div>
                      );
                    })
                : rowsToShow.map((row) => renderRow(row, key))}
              {rowsToShow.length < group.rows.length && (
                <button
                  type="button"
                  style={actionStyle}
                  onClick={() => setVisibleRows({ ...visibleRows, [key]: rowsToShow.length + 100 })}
                >
                  Show more stacks
                </button>
              )}
              {group.rows.length < group.stacks && (
                <div>This snapshot only recorded the first {group.rows.length} stacks.</div>
              )}
            </div>
          </details>
        );
      })}
      <div style={{ opacity: 0.8, fontSize: '0.85rem', marginTop: 6 }}>
        Listings are asking prices, not sales.{' '}
        Use Set price or Edit price to include item modifiers in a search.{' '}
        <a
          href={`https://www.pathofexile.com/trade/search/${encodeURIComponent(audit.league)}`}
          style={{ color: accent }}
          onClick={(event) => {
            event.preventDefault();
            openLink(event.currentTarget.href);
          }}
        >Open official trade search</a>
      </div>
    </section>
  );
}
