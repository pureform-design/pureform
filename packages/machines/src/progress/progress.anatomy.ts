const toKebab = (s: string) =>
    s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);

const KEYS = [
    "root",
    "label",
    "track",
    "range",
    "valueText",
    "view",
    "circle",
    "circleTrack",
    "circleRange",
] as const;

export const anatomy = {
    keys: (): string[] => [...KEYS],
};

export const parts = Object.fromEntries(
    KEYS.map((key) => [
        key,
        {
            attrs: {
                "data-scope": "progress",
                "data-part": toKebab(key),
            },
        },
    ]),
) as Record<
    (typeof KEYS)[number],
    {
        readonly attrs: {
            readonly "data-scope": "progress";
            readonly "data-part": string;
        };
    }
>;
