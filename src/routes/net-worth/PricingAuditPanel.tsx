import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import PriceCheckIcon from '@mui/icons-material/PriceCheck';
import {
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  Link,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
} from '../../components/expansion-panel/ExpansionPanel';
import { compactTableStyles } from '../../components/table-wrapper/TableWrapper.styles';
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
import { useStyles } from './NetWorth.styles';

const groups: [PricingIssue, string][] = [
  ['manual', 'Manually priced items'],
  ['included', 'Low-confidence items included'],
  ['low-confidence', 'Excluded: low confidence'],
  ['threshold', 'Excluded: price threshold'],
  ['ambiguous', 'Unpriced: multiple matches'],
  ['no-match', 'Unpriced: no usable match'],
];

const money = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const columnCount = 5;

type Props = {
  audit?: PricingAudit;
  rate?: number;
  unit?: string;
  openLink: (url: string) => void;
  copyText: (text: string) => void;
};

export default function PricingAuditPanel({
  audit,
  rate = 1,
  unit = 'c',
  openLink,
  copyText,
}: Props) {
  const classes = useStyles();
  const { t } = useTranslation();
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
        `${value === undefined ? 'Removed the manual price for' : 'Saved a manual price for'} ${
          row.name
        }. Take a new snapshot to update Net Worth.`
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
  const handleOpenLink = (event: React.MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    openLink(event.currentTarget.href);
  };

  const renderRow = (row: PricingAuditRow, issue: PricingIssue) => {
    const activeEditor = editor?.league === league && editor?.id === row.id ? editor : undefined;
    const tradeModifiers = activeEditor?.tradeModifiers ?? getSuggestedTradeModifiers(row);
    const tradeUrl =
      audit && editable(issue) ? getTradeSearchUrl(audit.league, row, tradeModifiers) : undefined;
    const priceAction = issue === 'manual' ? 'Edit price' : 'Set price';

    return (
      <React.Fragment key={row.id}>
        <TableRow hover>
          <TableCell component="th" scope="row">
            {row.name || 'Unnamed item'}
            {row.match && (
              <Typography component="div" variant="caption" color="text.secondary">
                {row.match}
              </Typography>
            )}
          </TableCell>
          <TableCell align="right">{row.quantity.toLocaleString()}</TableCell>
          <TableCell>{row.tabs || '—'}</TableCell>
          <TableCell align="right">
            {row.value > 0 ? format(row.value) : '—'}
            {row.manualUnitPrice !== undefined && (
              <Typography component="div" variant="caption" color="text.secondary">
                {format(row.manualUnitPrice)} each
              </Typography>
            )}
            {row.exchangeVolume !== undefined ? (
              <Typography component="div" variant="caption" color="text.secondary">
                {Number(row.exchangeVolume.toPrecision(3)).toLocaleString()}c exchange volume
              </Typography>
            ) : (
              row.count !== undefined && (
                <Typography component="div" variant="caption" color="text.secondary">
                  {row.count} observations
                </Typography>
              )
            )}
            {row.listingCount !== undefined && (
              <Typography component="div" variant="caption" color="text.secondary">
                {row.listingCount} listings
              </Typography>
            )}
          </TableCell>
          <TableCell align="right">
            <Box
              display="flex"
              justifyContent="flex-end"
              alignItems="center"
              flexWrap="wrap"
              gap={0.5}
            >
              {row.detailsUrl && (
                <Button href={row.detailsUrl} size="small" color="info" onClick={handleOpenLink}>
                  Check on poe.ninja
                </Button>
              )}
              {tradeUrl && (
                <Button
                  href={tradeUrl}
                  size="small"
                  color="info"
                  aria-label={`Price check ${row.name} on PoE Trade`}
                  onClick={handleOpenLink}
                >
                  Price check
                </Button>
              )}
              {league && row.itemId && editable(issue) && (
                <Button
                  size="small"
                  color="info"
                  aria-label={`${priceAction} for ${row.name}`}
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
                  {priceAction}
                </Button>
              )}
            </Box>
          </TableCell>
        </TableRow>
        {league && activeEditor && (
          <TableRow>
            <TableCell colSpan={columnCount} sx={{ bgcolor: 'background.default' }}>
              <Box
                component="form"
                aria-label={`Manual price for ${row.name}`}
                sx={{ py: 1 }}
                onSubmit={(event: React.FormEvent<HTMLFormElement>) => {
                  event.preventDefault();
                  save(row, Number(activeEditor.value));
                }}
              >
                <Typography variant="body2">
                  {row.baseType || row.name}
                  {row.ilvl ? ` · ilvl ${row.ilvl}` : ''}
                </Typography>
                {!!row.modifiers?.length && (
                  <Box component="fieldset" sx={{ border: 0, p: 0, mx: 0, my: 1, minWidth: 0 }}>
                    <Typography component="legend" variant="caption" color="text.secondary">
                      Modifiers · select rolls to require in the trade search
                    </Typography>
                    {[...new Set(row.modifiers)].map((mod) => (
                      <Box key={mod}>
                        {tradeUrl && getTradeModifierFilters(mod).length ? (
                          <FormControlLabel
                            label={<Typography variant="caption">{mod}</Typography>}
                            control={
                              <Checkbox
                                size="small"
                                checked={activeEditor.tradeModifiers.includes(mod)}
                                onChange={(_, checked) =>
                                  setEditor({
                                    ...activeEditor,
                                    tradeModifiers: checked
                                      ? [...activeEditor.tradeModifiers, mod]
                                      : activeEditor.tradeModifiers.filter(
                                          (selected) => selected !== mod
                                        ),
                                  })
                                }
                              />
                            }
                          />
                        ) : (
                          <Typography component="p" variant="caption" sx={{ pl: 3.5 }}>
                            {mod}
                          </Typography>
                        )}
                      </Box>
                    ))}
                    <Typography variant="caption" color="text.secondary">
                      Selected rolls are minimum values. Add other modifiers on the trade site.
                    </Typography>
                  </Box>
                )}
                <Typography component="p" variant="caption" color="text.secondary" sx={{ my: 1 }}>
                  Applies to this item or stack in {league}.{' '}
                  {tradeUrl && (
                    <Link href={tradeUrl} className={classes.inlineLink} onClick={handleOpenLink}>
                      Search listings in {audit?.league}
                    </Link>
                  )}
                </Typography>
                <Box display="flex" flexWrap="wrap" alignItems="flex-start" gap={1}>
                  <TextField
                    label="Chaos per item"
                    size="small"
                    type="number"
                    inputProps={{ step: 'any', min: 0 }}
                    required
                    autoFocus
                    value={activeEditor.value}
                    error={!!error}
                    helperText={error}
                    FormHelperTextProps={error ? { role: 'alert' } : undefined}
                    onChange={(event) => {
                      setEditor({ ...activeEditor, value: event.target.value });
                      setError('');
                    }}
                  />
                  <Button type="submit" size="small" variant="contained">
                    Save price
                  </Button>
                  {activeEditor.saved && (
                    <Button size="small" color="info" onClick={() => save(row)}>
                      Remove price
                    </Button>
                  )}
                  <Button
                    size="small"
                    color="info"
                    onClick={() => {
                      setEditor(undefined);
                      setError('');
                    }}
                  >
                    {t('action.cancel')}
                  </Button>
                </Box>
              </Box>
            </TableCell>
          </TableRow>
        )}
      </React.Fragment>
    );
  };
  if (!audit) {
    return (
      <Typography variant="body2" color="text.secondary" sx={{ p: 1 }}>
        Take a new snapshot to see price confidence and unpriced items.
      </Typography>
    );
  }

  const summary = [
    { label: 'Higher-confidence + fixed/custom', value: audit.higherConfidence },
    { label: 'Low confidence included', value: audit.includedLowConfidence },
    { label: 'Low confidence excluded', value: audit.excludedLowConfidence },
    ...(audit.manualValue !== undefined ? [{ label: 'Manually priced', value: manualValue }] : []),
    {
      label: 'Combined included',
      value: audit.higherConfidence + audit.includedLowConfidence + manualValue,
    },
  ];

  return (
    <Accordion defaultExpanded>
      <AccordionSummary
        expandIcon={<ExpandMoreIcon />}
        id="snapshot-pricing-header"
        aria-controls="snapshot-pricing-content"
      >
        <Box display="flex" alignItems="center" gap={1}>
          <PriceCheckIcon fontSize="small" />
          <Typography variant="overline">Snapshot pricing</Typography>
        </Box>
      </AccordionSummary>
      <AccordionDetails sx={{ bgcolor: 'background.default' }}>
        <Box display="flex" flexWrap="wrap" columnGap={2} rowGap={0.5} mb={0.5}>
          {summary.map(({ label, value }) => (
            <Typography key={label} variant="body2" color="text.secondary">
              {label}:{' '}
              <Box
                component="span"
                sx={{ color: 'text.primary', fontWeight: 500, whiteSpace: 'nowrap' }}
              >
                {format(value)}
              </Box>
            </Typography>
          ))}
        </Box>
        <Typography component="p" variant="caption" color="text.secondary" sx={{ mb: 2 }}>
          Low confidence includes approximate matches, thin card or essence exchange activity, and
          quotes with 10 or fewer poe.ninja observations. The history shows the combined included
          value.
        </Typography>
        <Typography role="status" variant="body2">
          {message}
        </Typography>
        {groups.map(([key, title]) => {
          const group = audit.groups[key];
          if (!group?.stacks) return null;
          const rowsToShow = group.rows.slice(0, visibleRows[key] ?? 100);
          const tomes = isUnpricedIssue(key) ? getTomeSearchGroups(audit.league, group.rows) : [];
          const headerId = `snapshot-pricing-${key}-header`;
          return (
            <Accordion key={key} TransitionProps={{ mountOnEnter: true }}>
              <AccordionSummary
                expandIcon={<ExpandMoreIcon />}
                id={headerId}
                aria-controls={`snapshot-pricing-${key}-content`}
              >
                <Typography variant="body2">
                  {title} ({group.stacks} stacks)
                </Typography>
              </AccordionSummary>
              <AccordionDetails sx={{ bgcolor: 'background.default' }}>
                {isUnpricedIssue(key) && group.rows.length > 0 && (
                  <Box display="flex" alignItems="center" gap={1} mb={1}>
                    <Button
                      size="small"
                      variant="contained"
                      aria-label={`Copy ${title.toLowerCase()}`}
                      onClick={() => {
                        try {
                          copyText(formatUnpricedReport(audit, key));
                          setCopyStatus({
                            issue: key,
                            text: `Copied ${group.rows.length} stacks.`,
                          });
                        } catch {
                          setCopyStatus({ issue: key, text: 'Could not copy the report.' });
                        }
                      }}
                    >
                      Copy list
                    </Button>
                    <Typography role="status" variant="caption" color="text.secondary">
                      {copyStatus?.issue === key ? copyStatus.text : ''}
                    </Typography>
                  </Box>
                )}
                {tomes.length > 0 && (
                  <Box display="flex" flexWrap="wrap" gap={1} mb={1}>
                    <Typography variant="body2">Forbidden Tomes by area level</Typography>
                    {tomes.map(({ areaLevel, quantity, url }) => (
                      <Link
                        key={areaLevel}
                        variant="body2"
                        href={url}
                        className={classes.inlineLink}
                        onClick={handleOpenLink}
                      >
                        {areaLevel} (×{quantity})
                      </Link>
                    ))}
                  </Box>
                )}
                <TableContainer sx={{ maxHeight: 300 }}>
                  <Table
                    size="small"
                    stickyHeader
                    aria-labelledby={headerId}
                    sx={compactTableStyles}
                  >
                    <TableHead>
                      <TableRow>
                        <TableCell>{t('tables:header.name')}</TableCell>
                        <TableCell align="right">{t('tables:header.stacksize')}</TableCell>
                        <TableCell>{t('tables:header.tab_names')}</TableCell>
                        <TableCell align="right">Value</TableCell>
                        <TableCell align="right">Actions</TableCell>
                      </TableRow>
                    </TableHead>
                    {group.categories ? (
                      Object.entries(group.categories)
                        .sort(
                          ([a, first], [b, second]) =>
                            second.quantity - first.quantity || a.localeCompare(b)
                        )
                        .map(([category, totals]) => {
                          const rows = rowsToShow.filter((row) => row.category === category);
                          return (
                            <TableBody key={category}>
                              <TableRow>
                                <TableCell
                                  component="th"
                                  scope="rowgroup"
                                  colSpan={columnCount}
                                  sx={{ bgcolor: 'secondary.main', fontWeight: 500 }}
                                >
                                  {category} · {totals.quantity.toLocaleString()} items in{' '}
                                  {totals.stacks} stacks
                                </TableCell>
                              </TableRow>
                              {rows.map((row) => renderRow(row, key))}
                              {rows.length < totals.stacks && (
                                <TableRow>
                                  <TableCell colSpan={columnCount} sx={{ color: 'text.secondary' }}>
                                    {totals.stacks - rows.length} more stacks outside the top{' '}
                                    {rowsToShow.length} by quantity.
                                  </TableCell>
                                </TableRow>
                              )}
                            </TableBody>
                          );
                        })
                    ) : (
                      <TableBody>{rowsToShow.map((row) => renderRow(row, key))}</TableBody>
                    )}
                  </Table>
                </TableContainer>
                {rowsToShow.length < group.rows.length && (
                  <Button
                    size="small"
                    color="info"
                    sx={{ mt: 1 }}
                    onClick={() =>
                      setVisibleRows({ ...visibleRows, [key]: rowsToShow.length + 100 })
                    }
                  >
                    Show more stacks
                  </Button>
                )}
                {group.rows.length < group.stacks && (
                  <Typography component="p" variant="caption" color="text.secondary" sx={{ mt: 1 }}>
                    This snapshot only recorded the first {group.rows.length} stacks.
                  </Typography>
                )}
              </AccordionDetails>
            </Accordion>
          );
        })}
        <Typography component="p" variant="caption" color="text.secondary" sx={{ mt: 1 }}>
          Listings are asking prices, not sales. Use Set price or Edit price to include item
          modifiers in a search.{' '}
          <Link
            href={`https://www.pathofexile.com/trade/search/${encodeURIComponent(audit.league)}`}
            className={classes.inlineLink}
            onClick={handleOpenLink}
          >
            Open official trade search
          </Link>
        </Typography>
      </AccordionDetails>
    </Accordion>
  );
}
