import { Button } from "@pureform/react-web/button";
import { GridList as ReactGridList } from "@pureform/react-web/grid-list";
import { createToaster, Toaster } from "@pureform/react-web/toast";

import { gridListScene, toastScene } from "./scene-builders";

export const Toast = toastScene({
    createToaster,
    Toaster,
    Button,
    press: "onClick",
});
export const GridList = gridListScene(ReactGridList as never);
