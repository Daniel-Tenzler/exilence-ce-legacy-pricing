import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import SpeedIcon from '@mui/icons-material/Speed';
import {
  Box,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { observer } from 'mobx-react-lite';
import moment from 'moment';
import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { appName, useStores, visitor } from '../..';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
} from '../../components/expansion-panel/ExpansionPanel';
import FeatureWrapper from '../../components/feature-wrapper/FeatureWrapper';
import { compactTableStyles } from '../../components/table-wrapper/TableWrapper.styles';

const numericCell = { fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' };

const milliseconds = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const seconds = new Intl.NumberFormat(undefined, {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const chaos = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

function formatDuration(ms: number) {
  if (ms > 0 && ms < 0.1) return `<${milliseconds.format(0.1)} ms`;
  return ms >= 1000 ? `${seconds.format(ms / 1000)} s` : `${milliseconds.format(ms)} ms`;
}

const SnapshotBenchmark = () => {
  const { accountStore, uiStateStore } = useStores();
  const { t } = useTranslation();
  const profile = accountStore.getSelectedAccount.activeProfile;
  const snapshot = profile?.snapshots[0];
  const benchmark = snapshot?.benchmark;
  const loading = !uiStateStore.profilesLoaded || uiStateStore.isValidating;

  useEffect(() => {
    if (!uiStateStore.validated && !uiStateStore.initiated && !uiStateStore.isValidating) {
      accountStore.validateSession('/snapshot-benchmark');
    }
    visitor?.pageview('/snapshot-benchmark', appName).send();
    uiStateStore.setBulkSellView(false);
  }, []);

  const tabValues = new Map(snapshot?.stashTabSnapshots.map((tab) => [tab.stashTabId, tab.value]));
  const rows = (benchmark?.tabs ?? [])
    .map((tab) => ({
      ...tab,
      totalMs: tab.parseMs + tab.pricingMs,
      totalPrice: tabValues.get(tab.stashTabId),
    }))
    .sort((a, b) => b.totalMs - a.totalMs);
  const metrics = benchmark && [
    { key: 'elapsed', ms: benchmark.elapsedMs },
    { key: 'parse', ms: rows.reduce((sum, row) => sum + row.parseMs, 0) },
    { key: 'pricing', ms: rows.reduce((sum, row) => sum + row.pricingMs, 0) },
  ];

  return (
    <FeatureWrapper>
      <Accordion defaultExpanded sx={{ width: '100%', minWidth: 0 }}>
        <AccordionSummary
          expandIcon={<ExpandMoreIcon />}
          id="snapshot-benchmark-header"
          aria-controls="snapshot-benchmark-content"
        >
          <Box display="flex" alignItems="center" justifyContent="space-between" width="100%">
            <Box display="flex" alignItems="center" gap={1}>
              <SpeedIcon fontSize="small" />
              <Typography variant="overline">{t('title.snapshot_benchmark')}</Typography>
            </Box>
            {!loading && snapshot && (
              <Typography variant="body2" color="text.secondary" sx={{ mx: 1 }} noWrap>
                {moment(snapshot.created).format('lll')}
              </Typography>
            )}
          </Box>
        </AccordionSummary>
        <AccordionDetails sx={{ bgcolor: 'background.default' }}>
          {loading ? (
            <Typography variant="body2" color="text.secondary">
              {t('label.loading_title')}
            </Typography>
          ) : !metrics ? (
            <Typography variant="body2" color="text.secondary">
              {t(profile ? 'snapshot_benchmark.no_timings' : 'snapshot_benchmark.no_profile')}
            </Typography>
          ) : (
            <>
              <Box display="flex" flexWrap="wrap" columnGap={2} rowGap={0.5} mb={0.5}>
                {metrics.map(({ key, ms }) => (
                  <Typography key={key} variant="body2" color="text.secondary">
                    {t(`snapshot_benchmark.${key}`)}:{' '}
                    <Box
                      component="span"
                      sx={{ ...numericCell, fontWeight: 500, color: 'text.primary' }}
                    >
                      {formatDuration(ms)}
                    </Box>
                  </Typography>
                ))}
              </Box>
              <Typography component="p" variant="caption" color="text.secondary" sx={{ mb: 2 }}>
                {t('snapshot_benchmark.explanation')}
              </Typography>
              <TableContainer>
                <Table
                  size="small"
                  aria-label={String(t('snapshot_benchmark.tab_timings'))}
                  sx={compactTableStyles}
                >
                  <TableHead>
                    <TableRow sx={{ '& th': { whiteSpace: 'nowrap' } }}>
                      <TableCell>{t('snapshot_benchmark.tab')}</TableCell>
                      <TableCell align="right">{t('snapshot_benchmark.priced_stacks')}</TableCell>
                      <TableCell align="right">{t('snapshot_benchmark.item_stacks')}</TableCell>
                      <TableCell align="right">{t('snapshot_benchmark.total_price')}</TableCell>
                      <TableCell align="right">{t('snapshot_benchmark.parse')}</TableCell>
                      <TableCell align="right">{t('snapshot_benchmark.pricing')}</TableCell>
                      <TableCell align="right" sortDirection="desc">
                        {t('snapshot_benchmark.combined')}
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {rows.map((row) => (
                      <TableRow key={row.stashTabId} hover>
                        <TableCell component="th" scope="row">
                          {row.stashTabId === 'Character'
                            ? t('snapshot_benchmark.character', { name: row.name })
                            : row.name}
                        </TableCell>
                        <TableCell align="right" sx={numericCell}>
                          {row.pricedStacks?.toLocaleString() ?? '—'}
                        </TableCell>
                        <TableCell align="right" sx={numericCell}>
                          {row.itemStacks.toLocaleString()}
                        </TableCell>
                        <TableCell align="right" sx={numericCell}>
                          {row.totalPrice === undefined ? '—' : chaos.format(row.totalPrice)}
                        </TableCell>
                        <TableCell align="right" sx={numericCell}>
                          {formatDuration(row.parseMs)}
                        </TableCell>
                        <TableCell align="right" sx={numericCell}>
                          {formatDuration(row.pricingMs)}
                        </TableCell>
                        <TableCell align="right" sx={numericCell}>
                          {formatDuration(row.totalMs)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </>
          )}
        </AccordionDetails>
      </Accordion>
    </FeatureWrapper>
  );
};

export default observer(SnapshotBenchmark);
