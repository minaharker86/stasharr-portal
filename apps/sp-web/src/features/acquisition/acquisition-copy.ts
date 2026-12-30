import type {
  AcquisitionLifecycleFilter,
  AcquisitionLifecycleState,
  AcquisitionSceneItem,
} from '../../core/api/acquisition.types';
import { firstUseEmptyStateCopy } from '../../shared/readiness/readiness';

interface LifecycleCopy {
  state: AcquisitionLifecycleState;
  label: string;
  /** Selects the colors. */
  tone: 'attention' | 'pending' | 'active' | 'passive';
  /** On the summary card. */
  summary: string;
  /** Above the scenes. */
  description: string;
  /** On each scene. */
  helper: string;
  empty: { title: string; message: string };
}

/** In the order in which someone should look at them. */
export const LIFECYCLES: LifecycleCopy[] = [
  {
    state: 'FAILED',
    label: 'Failed',
    tone: 'attention',
    summary: 'Problems that need recovery or a retry in Whisparr.',
    description:
      'These scenes are blocked. Open Whisparr, inspect the failure, and retry or repair the job there.',
    helper: 'This item stopped progressing and needs manual attention.',
    empty: {
      title: 'No failed scenes right now',
      message:
        'There is nothing to recover in Whisparr at the moment. Switch back to the full pipeline or request something new from Scenes.',
    },
  },
  {
    state: 'IMPORT_PENDING',
    label: 'Awaiting Import',
    tone: 'pending',
    summary: 'Downloaded in Whisparr and waiting to show up in Stash.',
    description:
      'Whisparr finished downloading these scenes, but they have not shown up in Stash yet.',
    helper: 'Whisparr has the file. Stash still needs to surface it in your library.',
    empty: {
      title: 'Nothing is waiting on import',
      message: 'Downloads are not waiting on the final Stash handoff right now.',
    },
  },
  {
    state: 'DOWNLOADING',
    label: 'Downloading',
    tone: 'active',
    summary: 'Active queue work currently in progress.',
    description: 'These scenes are actively working through the acquisition queue right now.',
    helper: 'Whisparr is actively pulling this scene right now.',
    empty: {
      title: 'Nothing is downloading right now',
      message: 'Whisparr does not have any active acquisition work in progress right now.',
    },
  },
  {
    state: 'REQUESTED',
    label: 'Requested',
    tone: 'passive',
    summary: 'Tracked in Whisparr and still waiting to start.',
    description: 'These scenes are tracked in Whisparr but have not started downloading yet.',
    helper: 'Waiting for Whisparr to pick up this request.',
    empty: {
      title: 'No queued requests are waiting to start',
      message: 'Whisparr is not holding any queued requests that have not started yet.',
    },
  },
];

export const copyFor = (lifecycle: AcquisitionLifecycleFilter): LifecycleCopy | undefined =>
  LIFECYCLES.find(({ state }) => state === lifecycle);

export const sceneCount = (count: number): string => `${count} scene${count === 1 ? '' : 's'}`;

/** What Whisparr says about a scene, or what to do next. */
export function operationalDetail(item: AcquisitionSceneItem): string | null {
  const queueStatus = humanize(item.queueStatus);
  const queueState = humanize(item.queueState);

  switch (item.status.state) {
    case 'FAILED':
      if (item.errorMessage?.trim()) {
        return `Whisparr reported: ${item.errorMessage.trim()}`;
      }
      return queueStatus
        ? `Whisparr marked this item as ${queueStatus}.`
        : 'Open Whisparr to inspect the failed queue item and retry or repair it there.';
    case 'IMPORT_PENDING':
      return queueState
        ? `Whisparr is in ${queueState} while Stash catches up.`
        : 'If this lingers, check Stash and the indexing sync for the import handoff.';
    case 'DOWNLOADING':
      return queueStatus && queueStatus !== 'downloading'
        ? `Whisparr currently reports ${queueStatus}.`
        : 'Use Whisparr when you need queue-level progress or worker details.';
    case 'REQUESTED':
      return queueStatus ? `Whisparr currently reports ${queueStatus}.` : null;
    default:
      return null;
  }
}

export function emptyStateCopy(
  lifecycle: AcquisitionLifecycleFilter,
  degraded: boolean,
): { title: string; message: string } {
  const copy = copyFor(lifecycle);
  if (copy) {
    return copy.empty;
  }
  const firstUse = firstUseEmptyStateCopy('acquisition');
  return degraded
    ? {
        ...firstUse,
        message:
          'Acquisition may look empty because Whisparr or Stash is degraded. Repair integrations, then run Sync All from Indexing & Sync if tracked requests still do not appear.',
      }
    : firstUse;
}

function humanize(value: string | null): string {
  return (value ?? '')
    .replace(/[_\s-]+/g, ' ')
    .trim()
    .toLowerCase();
}
