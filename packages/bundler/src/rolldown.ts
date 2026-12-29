// The pureform plugin for Rolldown:
//
//   import pureform from "@pureform/bundler/rolldown";
//   pureform({ target: "panda", options: { prefix: "pf" } });

import { pureform as plugin } from "./plugin";
import { pureformScanner as scannerPlugin } from "./scanner";

export type { PureformPluginOptions } from "./options";
export type { PureformScannerOptions } from "./scanner";

/** The pureform plugin for Rolldown. */
export const pureform = plugin.rolldown;

/** The pureform library usage scanner plugin for Rolldown. */
export const pureformScanner = scannerPlugin.rolldown;

export default pureform;
