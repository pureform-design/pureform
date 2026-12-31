// Web DOM connector for the pure @pureform/machines/clipboard state machine.

import { dataAttr } from "@pureform/fsm-web";
import * as clipboard from "@pureform/machines/clipboard";

import type { WebNormalizeProps } from "./button";

const identityNormalize: WebNormalizeProps = (props) => props;

const selectAndCopy = (doc: Document, text: string): boolean => {
    const node = doc.createElement("pre");
    Object.assign(node.style, {
        width: "1px",
        height: "1px",
        position: "fixed",
        top: "5px",
    });
    node.textContent = text;
    doc.body.appendChild(node);
    const selection = doc.defaultView?.getSelection();
    let copied = false;
    if (selection) {
        selection.removeAllRanges();
        const range = doc.createRange();
        range.selectNodeContents(node);
        selection.addRange(range);
        copied = doc.execCommand("copy");
        selection.removeAllRanges();
    }
    doc.body.removeChild(node);
    return copied;
};

/** Writes `text` to the browser clipboard via the Async Clipboard API, falling back to
 *  selection + `execCommand("copy")`. Rejects with the original error if both fail. */
export async function copyTextWeb(text: string): Promise<void> {
    let error: Error;
    try {
        const navClipboard = globalThis.navigator?.clipboard;
        if (navClipboard?.writeText === undefined) {
            throw new Error("no clipboard");
        }
        await navClipboard.writeText(text);
        return;
    } catch (cause) {
        error = cause instanceof Error ? cause : new Error(String(cause));
    }
    try {
        if (
            typeof document !== "undefined" &&
            document.body &&
            selectAndCopy(document, text)
        ) {
            return;
        }
    } catch {
        // Nothing else to try.
    }
    throw error;
}

export interface ClipboardWebApi extends clipboard.Api {
    readonly getRootProps: () => Record<string, unknown>;
    readonly getLabelProps: () => Record<string, unknown>;
    readonly getControlProps: () => Record<string, unknown>;
    readonly getInputProps: () => Record<string, unknown>;
    readonly getTriggerProps: () => Record<string, unknown>;
    readonly getIndicatorProps: (
        props: clipboard.IndicatorProps,
    ) => Record<string, unknown>;
}

/** Connects a running clipboard FSM service to Web DOM attribute/event props. */
export function connectClipboardWeb(
    service: clipboard.Service,
    normalize: WebNormalizeProps = identityNormalize,
): ClipboardWebApi {
    const api = clipboard.createApi(service);
    const id = service.prop("id");
    const ids = service.prop("ids");
    const translations = service.prop("translations");

    const rootId = ids?.root ?? `clipboard:${id}`;
    const labelId = ids?.label ?? `clipboard:${id}:label`;
    const inputId = ids?.input ?? `clipboard:${id}:input`;
    const triggerId = ids?.trigger ?? `clipboard:${id}:trigger`;

    return {
        ...api,

        getRootProps() {
            return normalize({
                id: rootId,
                "data-scope": "clipboard",
                "data-part": "root",
                "data-copied": dataAttr(api.copied),
            });
        },

        getLabelProps() {
            return normalize({
                id: labelId,
                htmlFor: inputId,
                "data-scope": "clipboard",
                "data-part": "label",
                "data-copied": dataAttr(api.copied),
            });
        },

        getControlProps() {
            return normalize({
                "data-scope": "clipboard",
                "data-part": "control",
                "data-copied": dataAttr(api.copied),
            });
        },

        getInputProps() {
            return normalize({
                id: inputId,
                readOnly: true,
                value: api.value,
                "data-scope": "clipboard",
                "data-part": "input",
                "data-copied": dataAttr(api.copied),
                "data-readonly": "",
                onFocus(event: FocusEvent) {
                    const target =
                        event.currentTarget as HTMLInputElement | null;
                    target?.select?.();
                },
                onCopy() {
                    service.send({ type: "COPY.WRITTEN" });
                },
            });
        },

        getTriggerProps() {
            return normalize({
                id: triggerId,
                type: "button",
                "aria-label": translations?.triggerLabel?.(api.copied),
                "data-scope": "clipboard",
                "data-part": "trigger",
                "data-copied": dataAttr(api.copied),
                onClick(event: MouseEvent) {
                    if (event.defaultPrevented) return;
                    api.copy();
                },
            });
        },

        getIndicatorProps(props) {
            return normalize({
                hidden: props.copied !== api.copied,
                "data-scope": "clipboard",
                "data-part": "indicator",
                "data-copied": dataAttr(api.copied),
            });
        },
    };
}
