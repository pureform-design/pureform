// The pureform plugin for Rollup:
//
//   import pureform from "@pureform/bundler/rollup";
//   pureform({ target: "panda", options: { prefix: "pf" } });

import { pureform as plugin } from "./plugin";
import { pureformScanner as scannerPlugin } from "./scanner";

export type { PureformPluginOptions } from "./options";
export type { PureformScannerOptions } from "./scanner";

/** The pureform plugin for Rollup. */
export const pureform = plugin.rollup;

/** The pureform library usage scanner plugin for Rollup. */
export const pureformScanner = scannerPlugin.rollup;

export default pureform;
