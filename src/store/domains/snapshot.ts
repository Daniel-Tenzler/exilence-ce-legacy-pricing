import { persist } from 'mobx-persist';
import moment from 'moment';
import { v4 as uuidv4 } from 'uuid';

import { SnapshotBenchmark } from '../../interfaces/snapshot-benchmark.interface';
import { ISnapshot } from './../../interfaces/snapshot.interface';
import { PricingAudit } from '../../utils/pricing-audit.utils';
import { StashTabSnapshot } from './stashtab-snapshot';

export class Snapshot implements ISnapshot {
  @persist uuid: string = uuidv4();
  @persist('object') created: Date = moment.utc().toDate();
  @persist('list', StashTabSnapshot) stashTabSnapshots: StashTabSnapshot[] = [];
  @persist('object') pricingAudit?: PricingAudit;
  @persist('object') benchmark?: SnapshotBenchmark;

  constructor(obj?: ISnapshot) {
    Object.assign(this, obj);
  }
}
