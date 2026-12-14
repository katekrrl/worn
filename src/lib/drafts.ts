/**
 * Work-in-progress forms (a look being logged, a look being planned) live here,
 * so they survive a trip to another screen, such as choosing a reference.
 */
import type { PlanSpot, Swatch } from './db';

export type LogDraft = {
  editingId?: string;
  date: string;
  time: string;
  photo?: Blob;
  photoId?: string;
  palette: Swatch[];
  title: string;
  titleEdited: boolean;
  rating: number;
  mood: number;
  tags: string[];
  itemIds: string[];
  referenceId?: string;
  lookRefId?: string;
};

export type PlanDraft = {
  editingId?: string;
  date: string;
  itemIds: string[];
  layout: Record<string, PlanSpot>;
  referenceId?: string;
  lookRefId?: string;
  /** Editing an outfit saved without a day ("for fun"). */
  forFun?: boolean;
};

let logDraft: LogDraft | null = null;
let planDraft: PlanDraft | null = null;

export const getLogDraft = () => logDraft;
export const setLogDraft = (d: LogDraft | null) => {
  logDraft = d;
};
export const getPlanDraft = () => planDraft;
export const setPlanDraft = (d: PlanDraft | null) => {
  planDraft = d;
};
