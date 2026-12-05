import { IconButton, Tooltip } from '@mui/material';
import React from 'react';
import { IBasePriceQuote } from '../../interfaces/base-price-info.interface';
import { IExternalPrice } from '../../interfaces/external-price.interface';
import { normalizeBaseInfluences } from '../../utils/base-price.utils';

type Props = {
  item: Pick<IExternalPrice, 'basePriceInfo' | 'frameType' | 'ilvl' | 'name' | 'tier' | 'variant'>;
  className: string;
};

function influenceLabel(influence?: string) {
  return influence
    ? influence.replace(
        /(^|\/)([a-z])/g,
        (_, separator, initial) => separator + initial.toUpperCase()
      )
    : 'Uninfluenced';
}

const chaosFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

function Quote({ quote }: { quote: IBasePriceQuote }) {
  return (
    <span style={{ fontVariantNumeric: 'tabular-nums' }}>
      <strong>{chaosFormat.format(quote.chaos)} c</strong>
      <span style={{ opacity: 0.8 }}>
        {' · '}
        {quote.count} {quote.count === 1 ? 'observation' : 'observations'}
      </span>
    </span>
  );
}

function Comparison({ label, quote }: { label: string; quote?: IBasePriceQuote }) {
  return (
    <div>
      <div style={{ fontWeight: 600 }}>{label}</div>
      {quote ? (
        <div>
          ilvl {quote.ilvl} · {influenceLabel(quote.influence)} · <Quote quote={quote} />
        </div>
      ) : (
        <span style={{ opacity: 0.8 }}>No comparable estimate</span>
      )}
    </div>
  );
}

export default function BasePriceInfo({ item, className }: Props) {
  const info = item.basePriceInfo;
  const influence = info?.exact.influence ?? normalizeBaseInfluences(item.variant);
  if (!info && (!influence || !item.ilvl || item.tier || (item.frameType ?? 3) > 2)) {
    return null;
  }

  const title = (
    <div style={{ display: 'grid', gap: 7, padding: '4px 3px', lineHeight: 1.45 }}>
      <div>
        <div style={{ fontSize: '0.8rem', fontWeight: 700 }}>{info?.baseName ?? item.name}</div>
        <div>
          ilvl {info?.exact.ilvl ?? item.ilvl} · {influenceLabel(influence)}
        </div>
        {info && <Quote quote={info.exact} />}
      </div>
      {info ? (
        <>
          <div style={{ borderTop: '1px solid rgba(255,255,255,0.25)' }} />
          <Comparison label="Same influence, different item level" quote={info.otherItemLevel} />
          <Comparison label="Same item level, different influence" quote={info.otherInfluence} />
          <div style={{ opacity: 0.8 }}>poe.ninja crafting-base estimates</div>
        </>
      ) : (
        <div style={{ opacity: 0.8 }}>Refresh prices and take a new snapshot for comparisons.</div>
      )}
    </div>
  );

  return (
    <Tooltip describeChild title={title} placement="bottom" arrow>
      <IconButton
        size="small"
        className={className}
        aria-label="Base price details"
        sx={{ flexShrink: 0 }}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
          focusable="false"
        >
          <circle cx="8" cy="8" r="6.25" stroke="currentColor" strokeWidth="1.5" />
          <path d="M8 7.3v3.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="8" cy="5.1" r=".85" fill="currentColor" />
        </svg>
      </IconButton>
    </Tooltip>
  );
}
