import { createService } from "@pureform/fsm-core";
import * as paginator from "@pureform/machines/paginator";
import { describe, expect, it } from "vitest";

import { connectPaginatorWeb } from "./paginator";

describe("connectPaginatorWeb", () => {
    it("wires getItemProps and getEllipsisProps for button and link modes", () => {
        const svc = createService(paginator.machine, {
            props: {
                id: "pg",
                count: 100,
                defaultPageSize: 10,
                defaultPage: 5,
                type: "link",
                getPageUrl: ({ page, pageSize }) =>
                    `/items?page=${page}&size=${pageSize}`,
            },
        });
        svc.start();

        const api = connectPaginatorWeb(svc);
        const currentItem = api.getItemProps({ type: "page", value: 5 });
        expect(currentItem["aria-current"]).toBe("page");
        expect(currentItem["data-selected"]).toBe("");
        expect(currentItem.href).toBe("/items?page=5&size=10");
        expect(currentItem.type).toBeUndefined();

        const otherItem = api.getItemProps({ type: "page", value: 6 });
        expect(otherItem["aria-current"]).toBeUndefined();
        (otherItem.onClick as () => void)();
        expect(connectPaginatorWeb(svc).page).toBe(6);

        const ellipsis = api.getEllipsisProps({ index: 0 });
        expect(ellipsis["data-part"]).toBe("ellipsis");
        expect(ellipsis["aria-hidden"]).toBe(true);

        svc.stop();
    });
});
