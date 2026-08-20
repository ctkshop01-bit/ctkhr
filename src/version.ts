/**
 * Global CTHR Client Version Source of Truth
 */

import {
  DEFAULT_APP_VERSION,
  DEFAULT_BUILD_ID,
  DEFAULT_DEPLOYED_AT,
} from "../version.constants.mjs";

declare const __APP_VERSION__: string | undefined;
declare const __BUILD_ID__: string | undefined;
declare const __DEPLOYED_AT__: string | undefined;

export const APP_VERSION: string =
  typeof __APP_VERSION__ !== "undefined"
    ? __APP_VERSION__
    : DEFAULT_APP_VERSION;

export const BUILD_ID: string =
  typeof __BUILD_ID__ !== "undefined"
    ? __BUILD_ID__
    : DEFAULT_BUILD_ID;

export const DEPLOYED_AT: string =
  typeof __DEPLOYED_AT__ !== "undefined"
    ? __DEPLOYED_AT__
    : DEFAULT_DEPLOYED_AT;
