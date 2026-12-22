import { createAnatomy } from "@zag-js/anatomy";

export const anatomy = createAnatomy("skeleton").parts(
    "root",
    "placeholder",
    "shimmer",
    "content",
);
export const parts = anatomy.build();
