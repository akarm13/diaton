import { idb } from '../data/trackCache.ts';

/**
 * Persistent Set Builder and Set Planner drafts stored in IndexedDB (`crate-tracks` meta store)
 * with an in-memory session fallback so closing the drawer never loses a set in progress.
 */

const BUILDER_DRAFT_KEY = 'draft:builder';
const PLANNER_DRAFT_PREFIX = 'draft:planner:';

export interface BuilderDraft {
  anchorUri: string;
  pickedUris: string[];
  bias: string;
  sourceUris?: string[];
  updatedAt: number;
}

export interface PlannerDraft {
  contextKey: string;
  orderedUris: string[];
  arc: string;
  harmonicStyle: string;
  targetMinutes: number | null;
  artistWindow: number;
  moodDirection: string;
  excludeOutliers: boolean;
  excludedUris?: string[];
  startUri: string | null;
  endUri: string | null;
  lockedUris: string[];
  manual: boolean;
  updatedAt: number;
}

const memoryDrafts = new Map<string, any>();

async function readMetaRecord(key: string): Promise<any> {
  const fromIdb: any = await idb.getMeta(key);
  if (fromIdb && fromIdb.draft) {
    memoryDrafts.set(key, fromIdb.draft);
    return fromIdb.draft;
  }
  return memoryDrafts.get(key) ?? null;
}

async function writeMetaRecord(key: string, draft: any): Promise<void> {
  if (draft == null) {
    memoryDrafts.delete(key);
    await idb.setMeta(key, { draft: null });
    return;
  }
  memoryDrafts.set(key, draft);
  await idb.setMeta(key, { draft });
}

export async function saveBuilderDraft(draft: Omit<BuilderDraft, 'updatedAt'>): Promise<void> {
  if (!Array.isArray(draft.pickedUris) || draft.pickedUris.length < 2) {
    await clearBuilderDraft();
    return;
  }
  await writeMetaRecord(BUILDER_DRAFT_KEY, {
    ...draft,
    pickedUris: draft.pickedUris.slice(),
    sourceUris: Array.isArray(draft.sourceUris) ? draft.sourceUris.slice() : undefined,
    updatedAt: Date.now(),
  });
}

export async function loadBuilderDraft(): Promise<BuilderDraft | null> {
  const draft = await readMetaRecord(BUILDER_DRAFT_KEY);
  if (!draft || !Array.isArray(draft.pickedUris) || draft.pickedUris.length < 2) return null;
  return draft as BuilderDraft;
}

export async function clearBuilderDraft(): Promise<void> {
  await writeMetaRecord(BUILDER_DRAFT_KEY, null);
}

export function isPlannerStateCustomized(state: any): boolean {
  if (!state) return false;
  return Boolean(
    state.manual ||
    state.startUri ||
    state.endUri ||
    (state.lockedUris && state.lockedUris.size > 0) ||
    (state.arc && state.arc !== 'smooth') ||
    (state.harmonicStyle && state.harmonicStyle !== 'classic') ||
    state.targetMinutes != null ||
    (typeof state.artistWindow === 'number' && state.artistWindow !== 1) ||
    (state.moodDirection && state.moodDirection !== 'off') ||
    state.excludeOutliers,
  );
}

export async function savePlannerDraft(contextKey: string, state: any): Promise<void> {
  if (!contextKey) return;
  const key = `${PLANNER_DRAFT_PREFIX}${contextKey}`;
  if (
    !isPlannerStateCustomized(state) ||
    !Array.isArray(state.ordered) ||
    state.ordered.length < 2
  ) {
    await clearPlannerDraft(contextKey);
    return;
  }
  const payload: PlannerDraft = {
    contextKey,
    orderedUris: state.ordered.map((t: any) => t.uri).filter(Boolean),
    arc: state.arc || 'smooth',
    harmonicStyle: state.harmonicStyle || 'classic',
    targetMinutes: state.targetMinutes ?? null,
    artistWindow: typeof state.artistWindow === 'number' ? state.artistWindow : 1,
    moodDirection: state.moodDirection || 'off',
    excludeOutliers: Boolean(state.excludeOutliers),
    excludedUris: Array.from(state.excludedUris ?? []),
    startUri: state.startUri ?? null,
    endUri: state.endUri ?? null,
    lockedUris: state.lockedUris ? Array.from(state.lockedUris) : [],
    manual: Boolean(state.manual),
    updatedAt: Date.now(),
  };
  await writeMetaRecord(key, payload);
}

export async function loadPlannerDraft(contextKey: string): Promise<PlannerDraft | null> {
  if (!contextKey) return null;
  const draft = await readMetaRecord(`${PLANNER_DRAFT_PREFIX}${contextKey}`);
  if (!draft || !Array.isArray(draft.orderedUris) || draft.orderedUris.length < 2) return null;
  return draft as PlannerDraft;
}

export async function clearPlannerDraft(contextKey: string): Promise<void> {
  if (!contextKey) return;
  await writeMetaRecord(`${PLANNER_DRAFT_PREFIX}${contextKey}`, null);
}

export function resetMemoryDraftsForTests() {
  memoryDrafts.clear();
}
