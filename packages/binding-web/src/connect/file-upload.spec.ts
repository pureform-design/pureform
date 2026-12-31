import { createTestMachine } from "@pureform/fsm-core/testing";
import * as fileUpload from "@pureform/machines/file-upload";
import { describe, expect, it } from "vitest";

import { connectFileUploadWeb } from "./file-upload";

const identity = <T extends Record<string, unknown>>(props: T) => props;

const dispatchDocumentDrag = (type: "dragover" | "drop") => {
    const event = new Event(type, { bubbles: true, cancelable: true });
    document.dispatchEvent(event);
    return event;
};

describe("connectFileUploadWeb", () => {
    it("prevents document dragover and drop by default and cleans up on service stop", () => {
        const tm = createTestMachine(fileUpload.machine, { id: "fu-doc-drop" });
        connectFileUploadWeb(tm.service, identity);

        expect(dispatchDocumentDrag("dragover").defaultPrevented).toBe(true);
        expect(dispatchDocumentDrag("drop").defaultPrevented).toBe(true);

        tm.service.stop();

        expect(dispatchDocumentDrag("dragover").defaultPrevented).toBe(false);
        expect(dispatchDocumentDrag("drop").defaultPrevented).toBe(false);
    });

    it("cleans up document drop listeners on input unmount and skips them when preventDocumentDrop is false", () => {
        const tm = createTestMachine(fileUpload.machine, { id: "fu-unmount" });
        const api = connectFileUploadWeb(tm.service, identity);
        const input = document.createElement("input");
        const ref = api.getHiddenInputProps().ref as (
            el: HTMLElement | null,
        ) => void;

        ref(input);
        expect(dispatchDocumentDrag("drop").defaultPrevented).toBe(true);

        ref(null);
        expect(dispatchDocumentDrag("dragover").defaultPrevented).toBe(false);
        expect(dispatchDocumentDrag("drop").defaultPrevented).toBe(false);

        tm.service.stop();

        const tmDisabled = createTestMachine(fileUpload.machine, {
            id: "fu-no-prevent",
            preventDocumentDrop: false,
        });
        connectFileUploadWeb(tmDisabled.service, identity);
        expect(dispatchDocumentDrag("dragover").defaultPrevented).toBe(false);
        expect(dispatchDocumentDrag("drop").defaultPrevented).toBe(false);
        tmDisabled.service.stop();
    });

    it("disables hidden input in readOnly mode and uses visually-hidden styles", () => {
        const tm = createTestMachine(fileUpload.machine, {
            id: "fu-ro",
            readOnly: true,
            required: true,
        });
        const api = connectFileUploadWeb(tm.service, identity);
        const inputProps = api.getHiddenInputProps();

        expect(inputProps.disabled).toBe(true);
        expect(inputProps.required).toBe(true);
        expect(inputProps.style).toEqual({
            position: "absolute",
            width: "1px",
            height: "1px",
            padding: 0,
            margin: "-1px",
            overflow: "hidden",
            clip: "rect(0, 0, 0, 0)",
            whiteSpace: "nowrap",
            border: 0,
        });

        tm.service.stop();
    });

    it("supports ItemGroupProps.type and custom itemDeleteTrigger id", () => {
        const tm = createTestMachine(fileUpload.machine, {
            id: "fu-parts",
            ids: {
                itemDeleteTrigger: (key) => `custom-del-${key}`,
            },
        });
        const api = connectFileUploadWeb(tm.service, identity);
        const file = new File(["hello"], "hello.txt", { type: "text/plain" });

        expect(api.getItemGroupProps()["data-type"]).toBe("accepted");
        expect(api.getItemGroupProps({ type: "rejected" })["data-type"]).toBe(
            "rejected",
        );
        expect(api.getItemDeleteTriggerProps({ file }).id).toBe(
            `custom-del-${file.name}-${file.size}-${file.lastModified}`,
        );

        tm.service.stop();
    });
});
