import { observer } from 'mobx-react-lite';
import React from 'react';
import { useStores } from '../..';
import { chartHeight as _chartHeight } from '../../routes/net-worth/NetWorth';
import SnapshotHistoryChart from './SnapshotHistoryChart';

type SnapshotHistoryChartContainerProps = {
  showIndividualTabs?: boolean;
  chartHeight?: number;
  divineRate?: number;
};

const SnapshotHistoryChartContainer = ({
  showIndividualTabs,
  chartHeight,
  divineRate,
}: SnapshotHistoryChartContainerProps) => {
  const { accountStore, signalrStore } = useStores();

  const activeProfile = accountStore!.getSelectedAccount.activeProfile;

  const { activeGroup } = signalrStore!;

  return (
    <SnapshotHistoryChart
      height={chartHeight ?? _chartHeight}
      groupData={showIndividualTabs ? undefined : activeGroup?.chartData}
      playerData={showIndividualTabs ? activeProfile?.tabChartData : activeProfile?.chartData}
      showIndividualTabs={showIndividualTabs}
      divineRate={divineRate}
    />
  );
};

export default observer(SnapshotHistoryChartContainer);
