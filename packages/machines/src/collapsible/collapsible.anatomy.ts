const toKebab = (s: string) =>
    s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);

const KEYS = ["root", "trigger", "content", "indicator"] as const;

export const anatomy = {
    keys: (): string[] => [...KEYS],
};

export const parts = Object.fromEntries(
    KEYS.map((key) => [
        key,
        {
            attrs: {
                "data-scope": "collapsible",
                "data-part": toKebab(key),
            },
        },
    ]),
) as Record<
    (typeof KEYS)[number],
    {
        readonly attrs: {
            readonly "data-scope": "collapsible";
            readonly "data-part": string;
        };
    }
>;
