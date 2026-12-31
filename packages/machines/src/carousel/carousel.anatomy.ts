const toKebab = (s: string) =>
    s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);

// The carousel's parts: `root`, `itemGroup` (the scrolling row), `item` (an item's place in the
// row), `mask` (the rounded and clipped item people see), `content`, and additive control /
// indicator / autoplay parts.
const KEYS = [
    "root",
    "itemGroup",
    "item",
    "mask",
    "content",
    "control",
    "prevTrigger",
    "nextTrigger",
    "indicatorGroup",
    "indicator",
    "autoplayTrigger",
] as const;

export const anatomy = {
    keys: (): string[] => [...KEYS],
};

export const parts = Object.fromEntries(
    KEYS.map((key) => [
        key,
        {
            attrs: {
                "data-scope": "carousel",
                "data-part": toKebab(key),
            },
        },
    ]),
) as Record<
    (typeof KEYS)[number],
    {
        readonly attrs: {
            readonly "data-scope": "carousel";
            readonly "data-part": string;
        };
    }
>;
