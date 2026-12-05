import React from 'react';
import { useTheme } from '@mui/material/styles';
import HC from 'highcharts/esm/highcharts.js';

import { primaryDarker } from '../../assets/themes/exilence-theme';
import { IConnectionChartSeries } from '../../interfaces/connection-chart-series.interface';
import { IGroupChartSeries } from '../../interfaces/group-chart-series.interface';
import Highcharts from './../highcharts-base/HighchartsBase';

type SnapshotHistoryChartProps = {
  height: number;
  playerData?: IConnectionChartSeries[];
  groupData?: IGroupChartSeries[];
  showIndividualTabs?: boolean;
  divineRate?: number;
};

type ChartSeries = {
  type: string;
  name: string;
  data: number[][];
};

const SnapshotHistoryChart = ({
  height,
  playerData,
  groupData,
  showIndividualTabs,
  divineRate,
}: SnapshotHistoryChartProps) => {
  const theme = useTheme();

  let seriesData: ChartSeries[] = playerData
    ? playerData.map((pd) => {
        return {
          type: showIndividualTabs ? 'spline' : 'area',
          name: pd.seriesName,
          data: pd.series,
        };
      })
    : [
        {
          type: showIndividualTabs ? 'spline' : 'area',
          name: 'No data',
          data: [],
        },
      ];

  if (groupData) {
    const data: ChartSeries[] = [];

    groupData.map((gd) => {
      gd.connections.map((player) => {
        const playerData = {
          type: showIndividualTabs ? 'spline' : 'area',
          name: player.seriesName,
          data: player.series,
        };
        data.push(playerData);
      });
    });

    seriesData = data;
  }

  const unit = divineRate ? 'd' : 'c';
  const options = {
    chart: {
      height,
      allowMutatingData: false,
      zoomType: 'x',
      resetZoomButton: {
        position: {
          align: 'left',
          verticalAlign: 'top',
          x: 15,
        },
      },
    },
    title: {
      text: '',
    },
    xAxis: {
      type: 'datetime',
    },
    yAxis: {
      labels: {
        formatter(this: HC.AxisLabelsFormatterContextObject) {
          return `${this.axis.defaultLabelFormatter.call(this)} ${unit}`;
        },
      },
    },
    tooltip: {
      valueSuffix: ` ${unit}`,
      valueDecimals: divineRate ? 2 : -1,
    },
    legend: {
      enabled: showIndividualTabs ? true : false,
    },
    plotOptions: {
      area: {
        fillColor: {
          linearGradient: {
            x1: 0,
            y1: 0,
            x2: 0,
            y2: 1,
          },
          stops: showIndividualTabs
            ? []
            : [
                [0, HC.color(theme.palette.primary.main).setOpacity(0.25).get('rgba')],
                [1, HC.color(primaryDarker).setOpacity(0).get('rgba')],
              ],
        },
        marker: {
          radius: 1,
        },
        lineWidth: 2,
        states: {
          hover: {
            lineWidth: 2,
          },
        },
        threshold: null,
      },
      spline: {
        marker: {
          radius: 1,
        },
        lineWidth: 1,
        states: {
          hover: {
            lineWidth: 1,
          },
        },
        threshold: null,
      },
    },
    series: divineRate
      ? seriesData.map((series) => ({
          ...series,
          data: series.data.map(([timestamp, chaos]) => [
            timestamp,
            chaos == null ? chaos : chaos / divineRate,
          ]),
        }))
      : seriesData,
  };

  return (
    <Highcharts
      colors={undefined} //showIndividualTabs ? stashTabColors : undefined
      options={options}
      containerProps={{
        style: {
          width: '100%',
          borderRadius: theme.spacing(0.5),
        },
      }}
    />
  );
};

export default SnapshotHistoryChart;
