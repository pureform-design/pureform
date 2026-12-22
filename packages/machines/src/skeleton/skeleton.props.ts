import { createProps } from "@zag-js/types";
import { createSplitProps } from "@zag-js/utils";

import type { SkeletonProps } from "./skeleton.types";

export const props = createProps<SkeletonProps>()([
    "defaultLoading",
    "dir",
    "getRootNode",
    "id",
    "ids",
    "label",
    "loading",
    "onLoadingChange",
]);

export const splitProps = createSplitProps<Partial<SkeletonProps>>(props);
