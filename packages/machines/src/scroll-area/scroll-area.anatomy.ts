const toKebab = (s: string) =>
    s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);

const KEYS = [
    "root",
    "viewport",
    "content",
    "scrollbar",
    "thumb",
    "corner",
] as const;

export const anatomy = {
    keys: (): string[] => [...KEYS],
};

export const parts = Object.fromEntries(
    KEYS.map((key) => [
        key,
        {
            attrs: {
                "data-scope": "scroll-area",
                "data-part": toKebab(key),
            },
        },
    ]),
) as Record<
    (typeof KEYS)[number],
    {
        readonly attrs: {
            readonly "data-scope": "scroll-area";
            readonly "data-part": string;
        };
    }
>;
