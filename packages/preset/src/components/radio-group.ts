// A radio group's layout is styled separately from its radios. Orientation is shared with the
// binding's accessibility and keyboard behavior; the group is vertical unless requested otherwise.
import { typed } from "@pureform/core";
import {
    center,
    column,
    flex,
    pointer,
    row,
    start,
    wrap,
} from "@pureform/core/ast";
import { spacing, textStyle } from "@pureform/theme";

import { sys } from "./shared";

const pf = typed();

export const radioGroup = pf.slotComponent({
    name: "radioGroup",
    $meta: {
        description:
            "A group of radios laid out vertically by default, or in a wrapping horizontal row.",
    },
    slots: ["root", "item", "label"],
    structure: { root: ["item"], item: ["label"] },
    variants: { orientation: ["vertical", "horizontal"] },
    recipe: () => ({
        base: {
            root: { display: flex, alignItems: start },
            item: {
                display: flex,
                flexDirection: row,
                alignItems: center,
                gap: spacing("2"),
                cursor: pointer,
            },
            label: {
                textStyle: textStyle("bodyLarge"),
                color: sys("onSurface"),
            },
        },
        variants: {
            orientation: {
                vertical: { root: { flexDirection: column } },
                horizontal: { root: { flexDirection: row, flexWrap: wrap } },
            },
        },
        defaultVariants: { orientation: "vertical" },
    }),
});
