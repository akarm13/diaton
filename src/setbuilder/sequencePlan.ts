import { orderSet, selectAndOrderSubset } from './sequencer.ts';

export type PlanRequest = {
  tracks: any[];
  options: {
    targetMinutes: number | null;
    arc: string;
    harmonicStyle: string;
    artistWindow: number;
    moodDirection: string;
    constraints: {
      startUri: string | null;
      endUri: string | null;
      fixed: { uri: string; index: number }[];
    };
  };
};

export function sequencePlan({ tracks, options }: PlanRequest) {
  if (options.targetMinutes != null) {
    const result = selectAndOrderSubset(tracks, options);
    return {
      order: result.order,
      subsetExcludedCount: result.excluded.length,
      overBudgetFloor: Boolean(result.overBudgetFloor),
    };
  }
  return { order: orderSet(tracks, options), subsetExcludedCount: 0, overBudgetFloor: false };
}

export type PlanResult = ReturnType<typeof sequencePlan>;
