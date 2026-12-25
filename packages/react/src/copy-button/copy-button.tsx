// The copy button: the ready-made icon button, running `@pureform/machines/clipboard` beside it. A
// press copies `value`; once written, for `timeout` ms the icon is a check, the accessible name
// says it copied, and a hidden live region beside the button announces it. A denied write calls
// `onCopyError` instead. It's drawn by the `iconButton` registry entry.

import {
    COPY_BUTTON_OWN_PROPS,
    COPY_LABEL,
    copyAnnouncement,
} from "@pureform/binding-core";
import type {
    CopyButtonBehaviorProps,
    CopyButtonContentProps,
} from "@pureform/binding-core";
import {
    COPY_ANNOUNCEMENT_STYLE,
    connectClipboardWeb,
    copyButtonMachineProps,
    copyTextWeb,
} from "@pureform/binding-web";
import { normalizeReactProps, useMachine } from "@pureform/fsm-react-web";
import * as clipboard from "@pureform/machines/clipboard";
import { type ReactNode, useId } from "react";

import { CheckIcon, CopyIcon } from "../glyphs";
import { IconButton } from "../icon-button";
import type { IconButtonProps } from "../icon-button";
import { useIcon } from "../icons";
import { omitProps } from "../props";

/** The copy button's props: the icon button's, except what a copy button sets itself (the name,
 *  the icon, the toggle and its group `position`), with the value to copy and the icons. */
export type CopyButtonProps = Omit<
    IconButtonProps,
    | "icon"
    | "aria-label"
    | "aria-labelledby"
    | "selected"
    | "defaultSelected"
    | "onSelectedChange"
    | "toggle"
    | "position"
    // The behavior's `onCopy` (the copied value) replaces the DOM's clipboard event handler.
    | "onCopy"
> &
    CopyButtonBehaviorProps &
    CopyButtonContentProps<ReactNode>;

function CopyButtonCopyIcon(): ReactNode {
    return useIcon("copyButton", "copy", {
        semantic: "copy",
        fallback: <CopyIcon />,
    });
}

function CopyButtonCopiedIcon(): ReactNode {
    return useIcon("copyButton", "copied", {
        semantic: "check",
        fallback: <CheckIcon />,
    });
}

/** An icon button that copies `value` and confirms it:
 *  `<CopyButton value={token} onCopy={() => toast("Copied")} />`. */
export function CopyButton(props: CopyButtonProps): ReactNode {
    const id = useId();
    const service = useMachine(clipboard.machine, {
        id,
        copy: copyTextWeb,
        ...copyButtonMachineProps(props),
    });
    const api = connectClipboardWeb(service, normalizeReactProps);
    const { onClick, ...rest } = omitProps(props, COPY_BUTTON_OWN_PROPS);
    const trigger = api.getTriggerProps();
    const triggerLabel =
        typeof trigger["aria-label"] === "string"
            ? trigger["aria-label"]
            : COPY_LABEL;
    return (
        <>
            <IconButton
                {...rest}
                aria-label={triggerLabel}
                data-copied={api.copied ? "" : undefined}
                icon={
                    api.copied
                        ? (props.copiedIcon ?? <CopyButtonCopiedIcon />)
                        : (props.icon ?? <CopyButtonCopyIcon />)
                }
                onClick={(event) => {
                    onClick?.(event);
                    if (!event.defaultPrevented) api.copy();
                }}
            />
            {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a visually hidden live region; <output> would join an enclosing form's elements */}
            <span role="status" style={COPY_ANNOUNCEMENT_STYLE}>
                {copyAnnouncement(props, api.copied)}
            </span>
        </>
    );
}
