// The skeleton: a loading placeholder with rectangle, text, and circle shapes and pulse,
// shimmer, or static animation.

import { testIds } from "@pureform/anatomy";

import type { ComponentCase } from "../types";

export const skeleton: ComponentCase = {
    component: "Skeleton",
    props: { label: "Loading" },
    root: testIds.skeleton.root,
    examples: {
        rectangle: {},
        text: { shape: "text" },
        circle: { shape: "circle" },
        shimmer: { animation: "shimmer" },
        static: { animation: "none" },
        loaded: { loading: false },
    },
};
