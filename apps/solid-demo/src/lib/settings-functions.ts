// Reads the demo's settings from the browser cookie.

import { readSettings } from "./settings";

export async function getSettings() {
    return readSettings(
        typeof document === "undefined" ? null : document.cookie,
    );
}
