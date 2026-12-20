import { describe, expect, it, vi } from "vitest";

import { createDropdownGroup } from "./dropdown-group";

describe("createDropdownGroup", () => {
    it("closes an open sibling when another dropdown opens", () => {
        const group = createDropdownGroup();
        const a = Symbol("a");
        const b = Symbol("b");
        const closeA = vi.fn<() => void>(() => group.close(a));
        const closeB = vi.fn<() => void>(() => group.close(b));

        group.open({ id: a, close: closeA });
        group.open({ id: b, close: closeB });

        expect(closeA).toHaveBeenCalledTimes(1);
        expect(closeB).not.toHaveBeenCalled();
    });

    it("keeps ancestor dropdowns open when a nested child opens, and closes sibling children", () => {
        const group = createDropdownGroup();
        const popover = Symbol("popover");
        const selectA = Symbol("select-a");
        const selectB = Symbol("select-b");
        const closePopover = vi.fn<() => void>(() => group.close(popover));
        const closeA = vi.fn<() => void>(() => group.close(selectA));
        const closeB = vi.fn<() => void>(() => group.close(selectB));

        group.open({ id: popover, close: closePopover });
        group.open({ id: selectA, parentId: popover, close: closeA });
        expect(closePopover).not.toHaveBeenCalled();

        group.open({ id: selectB, parentId: popover, close: closeB });
        expect(closePopover).not.toHaveBeenCalled();
        expect(closeA).toHaveBeenCalledTimes(1);
        expect(closeB).not.toHaveBeenCalled();
    });

    it("closes nested children before their parent when an outside dropdown opens", () => {
        const group = createDropdownGroup();
        const order: string[] = [];
        const popover = Symbol("popover");
        const child = Symbol("child");
        const outside = Symbol("outside");

        group.open({
            id: popover,
            close: () => {
                order.push("popover");
                group.close(popover);
            },
        });
        group.open({
            id: child,
            parentId: popover,
            close: () => {
                order.push("child");
                group.close(child);
            },
        });
        group.open({ id: outside, close: () => group.close(outside) });

        expect(order).toEqual(["child", "popover"]);
    });

    it("keeps requesting close on a controlled dropdown that stays open", () => {
        const group = createDropdownGroup();
        const controlled = Symbol("controlled");
        const other1 = Symbol("other-1");
        const other2 = Symbol("other-2");
        // Controlled dropdown does not unregister because its owner kept `open={true}`.
        const requestClose = vi.fn<() => void>();

        group.open({ id: controlled, close: requestClose });
        group.open({ id: other1, close: () => group.close(other1) });
        group.open({ id: other2, close: () => group.close(other2) });

        expect(requestClose).toHaveBeenCalledTimes(2);
    });

    it("keeps already-registered descendants open when their ancestor opens", () => {
        const group = createDropdownGroup();
        const outside = Symbol("outside");
        const parent = Symbol("parent");
        const child = Symbol("child");
        const closeOutside = vi.fn<() => void>(() => group.close(outside));
        const closeParent = vi.fn<() => void>(() => group.close(parent));
        const closeChild = vi.fn<() => void>(() => group.close(child));

        group.open({ id: outside, close: closeOutside });
        // Child effect runs before parent effect on initial mount (e.g. React useLayoutEffect).
        group.open({ id: child, parentId: parent, close: closeChild });
        group.open({ id: parent, close: closeParent });

        expect(closeOutside).toHaveBeenCalledTimes(1);
        expect(closeChild).not.toHaveBeenCalled();
        expect(closeParent).not.toHaveBeenCalled();
    });

    it("does not close an already-unregistered dropdown", () => {
        const group = createDropdownGroup();
        const a = Symbol("a");
        const b = Symbol("b");
        const closeA = vi.fn<() => void>();

        group.open({ id: a, close: closeA });
        group.close(a);
        group.open({ id: b, close: vi.fn<() => void>() });

        expect(closeA).not.toHaveBeenCalled();
    });
});
