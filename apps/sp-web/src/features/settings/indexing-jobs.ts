import type {
  IndexingJobStatus,
  IndexingJobStatusResponse,
  IndexingStatusResponse,
  ManualIndexingSyncJob,
} from '../../core/api/indexing.types';

interface JobDefinition {
  label: string;
  purpose: string;
  cadence: string;
  /** Set for jobs that someone may start by hand. */
  triggerJob: Exclude<ManualIndexingSyncJob, 'all'> | null;
}

export type IndexingJob = IndexingJobStatusResponse & JobDefinition;

export const JOB_STATUS_LABELS: Record<IndexingJobStatus, string> = {
  IDLE: 'Idle',
  RUNNING: 'Running',
  SUCCEEDED: 'Succeeded',
  FAILED: 'Failed',
};

const JOB_DEFINITIONS: Record<string, JobDefinition> = {
  'scene-index-bootstrap': {
    label: 'Bootstrap',
    purpose:
      'Seeds request rows and downstream projections when the app starts or a full catch-up is needed.',
    cadence: 'On startup and during Sync All',
    triggerJob: null,
  },
  'scene-index-request-rows': {
    label: 'Request Rows',
    purpose: 'Projects request table status into indexed scene state used across the app.',
    cadence: 'Runs during full syncs and targeted refreshes',
    triggerJob: null,
  },
  'scene-index-whisparr-queue': {
    label: 'Whisparr Queue',
    purpose: 'Refreshes active queue state so download and import overlays stay current.',
    cadence: 'Every 30 seconds',
    triggerJob: 'queue',
  },
  'scene-index-whisparr-movies': {
    label: 'Whisparr Movies',
    purpose: 'Refreshes Whisparr movie presence and file state for indexed scenes.',
    cadence: 'Every 15 minutes',
    triggerJob: 'movies',
  },
  'scene-index-library-projection': {
    label: 'Library Projection',
    purpose: 'Projects the local library and availability bridge that powers the Library view.',
    cadence: 'Every 5 minutes',
    triggerJob: 'library',
  },
  'scene-index-stash-availability': {
    label: 'Stash Availability',
    purpose: 'Updates availability bridging after local-library changes and targeted refreshes.',
    cadence: 'Runs with library projection and targeted refreshes',
    triggerJob: null,
  },
  'scene-index-metadata-backfill': {
    label: 'Metadata Backfill',
    purpose: 'Hydrates missing titles, images, studios, and related metadata over time.',
    cadence: 'Every 10 seconds with backlog, otherwise every 30 minutes',
    triggerJob: 'metadata',
  },
  'studio-index-stashdb': {
    label: 'StashDB Studios',
    purpose:
      'Copies the studios of StashDB with their scene counts, so that empty ones can be hidden.',
    cadence: 'Once a day, or an hour after a failure',
    triggerJob: null,
  },
  'studio-index-fansdb': {
    label: 'FansDB Studios',
    purpose:
      'Copies the studios of FansDB with their scene counts, so that empty ones can be hidden.',
    cadence: 'Once a day, or an hour after a failure',
    triggerJob: null,
  },
  'studio-auto-request': {
    label: 'Automatic Requests',
    purpose: 'Finds new scenes of the studios that you chose and requests them from Whisparr.',
    cadence: 'Once an hour, while it is on for a studio',
    triggerJob: null,
  },
};

export function describeJob(job: IndexingJobStatusResponse): IndexingJob {
  const definition = JOB_DEFINITIONS[job.jobName] ?? {
    label: humanizeJobName(job.jobName),
    purpose: 'Background job details are available, but no specific description is defined yet.',
    cadence: 'Internal cadence',
    triggerJob: null,
  };
  return { ...job, ...definition };
}

function humanizeJobName(jobName: string): string {
  return jobName
    .replace(/^scene-index-/, '')
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function freshnessChecks({ freshness }: IndexingStatusResponse) {
  return [
    { label: 'Request rows are fresh', ok: freshness.requestRowsFresh },
    { label: 'Whisparr movie snapshots are fresh', ok: freshness.whisparrMoviesFresh },
    { label: 'Library availability is fresh', ok: freshness.stashAvailabilityFresh },
    {
      label: 'Unknown scenes can resolve to not requested',
      ok: freshness.canResolveUnknownScenesAsNotRequested,
    },
  ];
}

export function indexHealth({ freshness, jobs }: IndexingStatusResponse) {
  if (jobs.some((job) => job.status === 'RUNNING')) {
    return {
      label: 'Sync In Progress',
      tone: 'tone-info',
      description:
        'One or more jobs are running. Refresh after the current pass completes for the latest snapshot.',
    };
  }
  if (
    freshness.requestRowsFresh &&
    freshness.whisparrMoviesFresh &&
    freshness.stashAvailabilityFresh
  ) {
    return {
      label: 'Fresh',
      tone: 'tone-good',
      description: 'Acquisition, Library, and status overlays are backed by recent sync data.',
    };
  }
  return {
    label: 'Needs Attention',
    tone: 'tone-warn',
    description: 'At least one freshness signal is stale.',
  };
}

export function formatDuration(milliseconds: number | null): string {
  if (milliseconds === null) {
    return 'n/a';
  }
  if (milliseconds < 1_000) {
    return `${milliseconds} ms`;
  }

  const seconds = Math.round(milliseconds / 1_000);
  if (seconds < 60) {
    return `${seconds}s`;
  }
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) {
    return seconds % 60 ? `${minutes}m ${seconds % 60}s` : `${minutes}m`;
  }
  const hours = Math.floor(minutes / 60);
  return minutes % 60 ? `${hours}h ${minutes % 60}m` : `${hours}h`;
}

export function formatRunReason(reason: string | null): string {
  return reason ? reason.replaceAll('-', ' ').replaceAll(':', ' / ') : 'n/a';
}
