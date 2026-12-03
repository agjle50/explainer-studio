/** One Explainer Studio job as tools/render/jobs.mjs writes it (~/.explainer-studio/jobs/<id>.json). */
export type Job = {
  id: string;
  name: string;
  project: string | null;
  step: string | null;
  percent: number | null;
  detail: string | null;
  etaSec: number | null;
  started: string;
  updated: string;
  state: "running" | "done" | "failed";
};

declare module "claude-code" {
  interface PluginState {
    "explainer-jobs": { jobs: Shaped<Job[]> };
  }
}
