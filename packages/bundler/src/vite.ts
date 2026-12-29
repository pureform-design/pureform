// The pureform plugin for Vite:
//
//   import pureform from "@pureform/bundler/vite";
//   pureform({ target: "panda", options: { prefix: "pf" } });

import { pureform as plugin } from "./plugin";
import { pureformScanner as scannerPlugin } from "./scanner";

export type { PureformPluginOptions } from "./options";
export type { PureformScannerOptions } from "./scanner";

/** The pureform plugin for Vite. */
export const pureform = plugin.vite;

/** The pureform library usage scanner plugin for Vite. */
export const pureformScanner = scannerPlugin.vite;

export default pureform;
