const toKebab = (s: string) =>
    s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);

// The splitter's parts: the preset's `root`, `panel` (a pane), `resizeTrigger` (the divider a
// drag or the arrow keys move) and `resizeTriggerIndicator` (Material's drag handle pill on it).
const KEYS = [
    "root",
    "panel",
    "resizeTrigger",
    "resizeTriggerIndicator",
] as const;

export const anatomy = {
    keys: (): string[] => [...KEYS],
};

export const parts = Object.fromEntries(
    KEYS.map((key) => [
        key,
        {
            attrs: {
                "data-scope": "splitter",
                "data-part": toKebab(key),
            },
        },
    ]),
) as Record<
    (typeof KEYS)[number],
    {
        readonly attrs: {
            readonly "data-scope": "splitter";
            readonly "data-part": string;
        };
    }
>;
