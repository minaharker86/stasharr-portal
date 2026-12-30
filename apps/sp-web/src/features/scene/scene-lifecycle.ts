import type { SceneDetails } from '../../core/api/discover.types';
import { integrationLabel } from '../../core/api/integrations.types';

type State = SceneDetails['status']['state'];

interface LifecycleStep {
  system: string;
  title: string;
  detail: string;
}

export function lifecycleSummary({ source, status }: SceneDetails): string {
  const summaries: Record<State, string> = {
    NOT_REQUESTED: `Discovered in ${integrationLabel(source)} and not yet sent into your local acquisition pipeline.`,
    REQUESTED: 'Requested in Whisparr and waiting for acquisition to begin.',
    DOWNLOADING: 'Whisparr is actively acquiring this scene.',
    IMPORT_PENDING: 'Whisparr has the file, but Stash has not imported it yet.',
    AVAILABLE: 'Imported into Stash and available in your local library.',
    FAILED:
      'The last known acquisition attempt failed in Whisparr. Resolve or retry this download in Whisparr.',
  };
  return summaries[status.state];
}

/** What each service knows about the scene, in the order that a scene passes through them. */
export function lifecycleSteps(scene: SceneDetails): LifecycleStep[] {
  const provider = integrationLabel(scene.source);
  return [
    {
      system: provider,
      title: 'Discovered',
      detail: `Metadata, credits, and source links on this page come from ${provider}.`,
    },
    { system: 'Whisparr', ...whisparrStep(scene) },
    { system: 'Stash', ...stashStep(scene) },
  ];
}

function whisparrStep({ status, whisparr }: SceneDetails): Omit<LifecycleStep, 'system'> {
  switch (status.state) {
    case 'NOT_REQUESTED':
      return {
        title: 'Not requested',
        detail: 'No Whisparr request or tracked acquisition is linked yet.',
      };
    case 'REQUESTED':
      return {
        title: 'Requested',
        detail: 'Whisparr knows about this scene, but acquisition has not started.',
      };
    case 'DOWNLOADING':
      return {
        title: 'Downloading',
        detail: 'Whisparr is actively pulling the asset into your pipeline.',
      };
    case 'IMPORT_PENDING':
      return {
        title: 'Ready for import',
        detail: 'Whisparr has finished acquisition and is waiting for Stash to pick it up.',
      };
    case 'AVAILABLE':
      return {
        title: 'Handled',
        detail: whisparr?.exists
          ? 'Whisparr has a linked record for this scene.'
          : 'The request pipeline has already handed this scene off to your library.',
      };
    case 'FAILED':
      return {
        title: 'Failed',
        detail:
          'The last known acquisition attempt failed. Resolve or retry this download in Whisparr because Stasharr does not remediate failed Whisparr jobs.',
      };
  }
}

function stashStep({ status }: SceneDetails): Omit<LifecycleStep, 'system'> {
  switch (status.state) {
    case 'AVAILABLE':
      return { title: 'In library', detail: 'A linked local scene is available in Stash.' };
    case 'IMPORT_PENDING':
      return { title: 'Awaiting import', detail: 'Stash has not linked a local copy yet.' };
    default:
      return { title: 'Not in library', detail: 'No linked Stash scene is available yet.' };
  }
}
