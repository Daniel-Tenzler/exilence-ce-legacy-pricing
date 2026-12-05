import { observer } from 'mobx-react-lite';
import React from 'react';
import { useStores } from '../..';
import { chartHeight as _chartHeight } from '../../routes/net-worth/NetWorth';
import SnapshotHistoryChart from './SnapshotHistoryChart';

type SnapshotHistoryChartContainerProps = {
  showIndividualTabs?: boolean;
  chartHeight?: number;
};

const SnapshotHistoryChartContainer = ({
  showIndividualTabs,
  chartHeight,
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
    />
  );
};

export default observer(SnapshotHistoryChartContainer);
