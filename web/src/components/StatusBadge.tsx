import type { RequestStatus } from '../api/types';
import { STATUS_LABEL, STATUS_TONE } from '../lib/format';

export function StatusBadge({ status }: { status: RequestStatus }) {
  return <span className={`badge badge-${STATUS_TONE[status]}`}>{STATUS_LABEL[status]}</span>;
}
