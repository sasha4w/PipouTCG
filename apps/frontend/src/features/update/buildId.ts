/** Commit du front compilé (voir vite.config.ts) ; « dev » en local et en test. */
export const BUILD_ID =
  typeof __BUILD_ID__ === "undefined" ? "dev" : __BUILD_ID__;
