import {
  DEFAULT_APP_VERSION,
  DEFAULT_BUILD_ID,
  DEFAULT_DEPLOYED_AT,
} from "../../version.constants.mjs";

export const APP_VERSION = process.env.APP_VERSION || DEFAULT_APP_VERSION;
export const BUILD_ID = process.env.BUILD_ID || DEFAULT_BUILD_ID;
export const DEPLOYED_AT = process.env.DEPLOYED_AT || DEFAULT_DEPLOYED_AT;
export const IMAGE_DIGEST = process.env.IMAGE_DIGEST || process.env.K_REVISION || null;
export const GIT_COMMIT = process.env.GIT_COMMIT || process.env.COMMIT_SHA || null;
