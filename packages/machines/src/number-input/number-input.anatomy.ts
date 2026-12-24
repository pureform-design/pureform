const toKebab = (s: string) =>
    s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);

const KEYS = [
    "root",
    "label",
    "input",
    "control",
    "valueText",
    "incrementTrigger",
    "decrementTrigger",
    "scrubber",
    "container",
    "leadingIcon",
    "prefixText",
    "suffixText",
    "supportingText",
] as const;

export const anatomy = {
    keys: (): string[] => [...KEYS],
};

export const parts = Object.fromEntries(
    KEYS.map((key) => [
        key,
        {
            attrs: {
                "data-scope": "number-input",
                "data-part": toKebab(key),
            },
        },
    ]),
) as Record<
    (typeof KEYS)[number],
    {
        readonly attrs: {
            readonly "data-scope": "number-input";
            readonly "data-part": string;
        };
    }
>;
