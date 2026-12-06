export interface SnapshotTabTiming {
  stashTabId: string;
  name: string;
  itemStacks: number;
  pricedStacks?: number;
  parseMs: number;
  pricingMs: number;
}

export interface SnapshotBenchmark {
  elapsedMs: number;
  tabs: SnapshotTabTiming[];
}
