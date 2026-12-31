import { createService } from "@pureform/fsm-core";
import * as selectionList from "@pureform/machines/selection-list";
import { describe, expect, it, vi } from "vitest";

import { connectSelectionListWeb } from "./selection-list";

describe("connectSelectionListWeb 2D GridCollection", () => {
    it("routes ArrowUp/Down/Left/Right for 2D grid navigation", () => {
        const grid = selectionList.gridCollection({
            items: ["0", "1", "2", "3", "4", "5"],
            columnCount: 3,
        });
        const svc = createService(selectionList.machine, {
            props: { id: "grid-list", collection: grid },
        });
        svc.start();

        const sendKey = (key: string) => {
            const props = connectSelectionListWeb(svc).getContentProps();
            (props.onKeyDown as (e: KeyboardEvent) => void)({
                key,
                preventDefault: vi.fn(),
                ctrlKey: false,
                metaKey: false,
                altKey: false,
                repeat: false,
            } as unknown as KeyboardEvent);
        };

        connectSelectionListWeb(svc).highlightFirst();
        expect(connectSelectionListWeb(svc).highlightedValue).toBe("0");

        sendKey("ArrowRight");
        expect(connectSelectionListWeb(svc).highlightedValue).toBe("1");

        sendKey("ArrowDown");
        expect(connectSelectionListWeb(svc).highlightedValue).toBe("4");

        sendKey("ArrowLeft");
        expect(connectSelectionListWeb(svc).highlightedValue).toBe("3");

        sendKey("ArrowUp");
        expect(connectSelectionListWeb(svc).highlightedValue).toBe("0");

        svc.stop();
    });
});
