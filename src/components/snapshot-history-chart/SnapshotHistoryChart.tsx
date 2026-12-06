import RestartAltIcon from '@mui/icons-material/RestartAlt';
import ZoomInIcon from '@mui/icons-material/ZoomIn';
import { Box, Button, Typography } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { LineChart, LineSeriesOption } from 'echarts/charts';
import {
  AriaComponent,
  BrushComponent,
  GridComponent,
  LegendScrollComponent,
  ToolboxComponent,
  TooltipComponent,
} from 'echarts/components';
import { EChartsType, init, use } from 'echarts/core';
import { SVGRenderer } from 'echarts/renderers';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { chartColors } from '../../assets/themes/exilence-theme';
import { IConnectionChartSeries } from '../../interfaces/connection-chart-series.interface';
import { IGroupChartSeries } from '../../interfaces/group-chart-series.interface';

use([
  AriaComponent,
  BrushComponent,
  GridComponent,
  LegendScrollComponent,
  LineChart,
  SVGRenderer,
  ToolboxComponent,
  TooltipComponent,
]);

type SnapshotHistoryChartProps = {
  height: number;
  playerData?: IConnectionChartSeries[];
  groupData?: IGroupChartSeries[];
  showIndividualTabs?: boolean;
  divineRate?: number;
};

const timeZoomId = 'snapshot-time-zoom';

const SnapshotHistoryChart = ({
  height,
  playerData,
  groupData,
  showIndividualTabs,
  divineRate,
}: SnapshotHistoryChartProps) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<EChartsType | null>(null);
  const [zoomEnabled, setZoomEnabled] = useState(true);
  const [zoomed, setZoomed] = useState(false);
  const source = useMemo(
    () => groupData?.flatMap(({ connections }) => connections) ?? playerData ?? [],
    [groupData, playerData]
  );
  const hasData = source.some(({ series }) => series.length > 0);
  const title = t(showIndividualTabs ? 'label.tab_chart' : 'label.net_worth_chart');

  useEffect(() => {
    const element = containerRef.current;
    if (!element || !hasData) return;

    const chart = init(element, theme.palette.mode, { renderer: 'svg' });
    chartRef.current = chart;
    setZoomed(false);
    chart.on('brushEnd', (event) => {
      const { areas } = event as { areas: { coordRange?: [number, number] }[] };
      const range = areas[0]?.coordRange;
      if (!range) return;

      const [startValue, endValue] = range;
      chart.dispatchAction({ type: 'brush', areas: [] });
      if (startValue >= endValue) return;

      chart.dispatchAction({ type: 'dataZoom', dataZoomId: timeZoomId, startValue, endValue });
      setZoomed(true);
    });

    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(element);
    return () => {
      observer.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, [hasData, theme.palette.mode]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;

    const originalNames = new Set(source.map(({ seriesName }) => seriesName));
    const legendNames = new Set<string>();
    const series = source.map(({ seriesName, series }, index): LineSeriesOption => {
      // ECharts toggles entries by name; stash tabs can share a name.
      let name = seriesName;
      if (legendNames.has(name)) {
        let suffix = 2;
        do {
          name = `${seriesName} (${suffix++})`;
        } while (originalNames.has(name) || legendNames.has(name));
      }
      legendNames.add(name);

      const color = chartColors[index % chartColors.length];
      return {
        type: 'line',
        name,
        data: series.map(([timestamp, chaos]) => [
          timestamp,
          chaos == null ? null : chaos / (divineRate || 1),
        ]),
        smooth: showIndividualTabs ? 0.3 : false,
        symbol: 'circle',
        symbolSize: 3,
        lineStyle: { width: showIndividualTabs ? 1 : 2 },
        itemStyle: { color },
        areaStyle: showIndividualTabs
          ? undefined
          : {
              opacity: 1,
              color: {
                type: 'linear',
                x: 0,
                y: 0,
                x2: 0,
                y2: 1,
                colorStops: [
                  { offset: 0, color: alpha(color, 0.25) },
                  { offset: 1, color: alpha(color, 0) },
                ],
              },
            },
      };
    });

    const { background, secondary, text, divider } = theme.palette;
    const unit = divineRate ? 'd' : 'c';
    const axisLabel = { color: text.secondary, hideOverlap: true };
    const formatter = new Intl.NumberFormat(undefined, {
      minimumFractionDigits: divineRate ? 2 : 0,
      maximumFractionDigits: 2,
    });
    chart.setOption(
      {
        animation: false,
        backgroundColor: background.default,
        textStyle: { fontFamily: theme.typography.fontFamily },
        aria: { enabled: true, label: { general: { withoutTitle: `${title} (${unit}). ` } } },
        grid: { top: 34, left: 12, right: 12, bottom: showIndividualTabs ? 42 : 10 },
        xAxis: {
          type: 'time',
          axisLabel: { ...axisLabel, formatter: { month: '{MMM} {yyyy}', day: '{MMM} {d}' } },
        },
        yAxis: {
          type: 'value',
          scale: true,
          axisLabel: { ...axisLabel, formatter: `{value} ${unit}` },
          splitLine: { lineStyle: { color: secondary.light } },
        },
        tooltip: {
          trigger: 'axis',
          confine: true,
          backgroundColor: background.paper,
          borderColor: divider,
          textStyle: { color: text.primary },
          valueFormatter: (value: unknown) =>
            typeof value === 'number' && Number.isFinite(value)
              ? `${formatter.format(value)} ${unit}`
              : '—',
        },
        legend: {
          type: 'scroll',
          show: Boolean(showIndividualTabs),
          bottom: 4,
          textStyle: { color: text.primary },
          pageTextStyle: { color: text.secondary },
        },
        dataZoom: { id: timeZoomId, type: 'select', xAxisIndex: 0 },
        // The toolbox registers selection zoom, but the buttons are rendered below.
        toolbox: { show: false },
        brush: {
          xAxisIndex: 0,
          transformable: false,
          inBrush: {},
          outOfBrush: {},
          brushStyle: {
            color: alpha(theme.palette.primary.light, 0.18),
            borderColor: alpha(theme.palette.primary.light, 0.7),
          },
        },
        series,
      },
      { replaceMerge: ['series'] }
    );
  }, [divineRate, hasData, showIndividualTabs, source, theme, title]);

  useEffect(() => {
    chartRef.current?.dispatchAction({
      type: 'takeGlobalCursor',
      key: 'brush',
      brushOption: { brushType: zoomEnabled ? 'lineX' : false },
    });
  }, [hasData, theme.palette.mode, zoomEnabled]);

  const resetZoom = () => {
    chartRef.current?.dispatchAction({
      type: 'dataZoom',
      dataZoomId: timeZoomId,
      start: 0,
      end: 100,
    });
    setZoomed(false);
  };

  return (
    <Box position="relative" width="100%" height={height} borderRadius={0.5} overflow="hidden">
      {hasData ? (
        <Box key="chart" ref={containerRef} width="100%" height="100%" role="img" />
      ) : (
        <Box key="empty" display="grid" height="100%" sx={{ placeItems: 'center' }}>
          <Typography variant="body2" color="text.secondary">
            {t('label.no_snapshots_title')}
          </Typography>
        </Box>
      )}
      {hasData && (
        <Box display="flex" gap={1} position="absolute" top={0} right={12}>
          <Button
            size="small"
            color={zoomEnabled ? 'primary' : 'inherit'}
            variant={zoomEnabled ? 'contained' : 'text'}
            startIcon={<ZoomInIcon />}
            aria-pressed={zoomEnabled}
            aria-label={`${t('action.zoom')}: ${title}`}
            onClick={() => setZoomEnabled((enabled) => !enabled)}
          >
            {t('action.zoom')}
          </Button>
          <Button
            size="small"
            color="inherit"
            disabled={!zoomed}
            startIcon={<RestartAltIcon />}
            aria-label={`${t('action.reset_zoom')}: ${title}`}
            onClick={resetZoom}
          >
            {t('action.reset_zoom')}
          </Button>
        </Box>
      )}
    </Box>
  );
};

export default SnapshotHistoryChart;
