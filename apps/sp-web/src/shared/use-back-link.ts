import { computed } from 'vue';
import { useRoute, useRouter, type RouteLocationRaw } from 'vue-router';
import { readParam } from './route-query';

const LABELS: [prefix: string, label: string][] = [
  ['/home', 'Back to Home'],
  ['/scenes', 'Back to Scenes'],
  ['/scene/', 'Back to Scene'],
  ['/acquisition', 'Back to Acquisition'],
  ['/library', 'Back to Library'],
  ['/performers', 'Back to Performers'],
  ['/performer/', 'Back to Performer'],
  ['/studios', 'Back to Studios'],
  ['/studio/', 'Back to Studio'],
];

/** The page in the `returnTo` parameter, or `fallback`. Links to other sites are ignored. */
export function useBackLink(fallback: { to: string; label: string }) {
  const route = useRoute();
  const router = useRouter();

  return computed<{ to: RouteLocationRaw; label: string }>(() => {
    const returnTo = readParam(route.query, 'returnTo')?.trim() ?? '';
    if (!/^\/(?![/\\])/.test(returnTo)) {
      return fallback;
    }
    const { path, query } = router.resolve(returnTo);
    const label = LABELS.find(([prefix]) => path.startsWith(prefix))?.[1];
    return label ? { to: { path, query }, label } : fallback;
  });
}
