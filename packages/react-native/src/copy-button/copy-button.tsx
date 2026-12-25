// The copy button: an icon button that copies `value` and shows it did. React Native has no
// clipboard of its own, so the app passes `copy` (`Clipboard.setString` from
// `@react-native-clipboard/clipboard`, or expo's `setStringAsync`); without one, React Native Web's
// `navigator.clipboard` is used. Once written, for `timeout` ms the icon is a check, the name says
// copied, and the screen reader announces it; a `copy` that throws or rejects calls `onCopyError`.

import type { TestIdOverride } from "@pureform/anatomy";
import { COPIED_LABEL, COPY_LABEL, warnOnce } from "@pureform/binding-core";
import type {
    CopyButtonBehaviorProps,
    CopyButtonContentProps,
    CopyButtonVariantProps,
    IconButtonPart,
    InteractiveProps,
} from "@pureform/binding-core";
import { useMachine } from "@pureform/fsm-react-native";
import * as clipboard from "@pureform/machines/clipboard";
import { useId, useRef } from "react";
import type { ReactNode } from "react";
import { AccessibilityInfo } from "react-native";
import type { GestureResponderEvent } from "react-native";

import { IconButton } from "../icon-button";
import type { IconButtonHosts } from "../icon-button/icon-button";
import { useIcon } from "../icons";
import type { NativeSlotProps } from "../slot-props";

export interface CopyButtonProps
    extends
        CopyButtonVariantProps,
        CopyButtonBehaviorProps,
        CopyButtonContentProps<ReactNode>,
        InteractiveProps,
        NativeSlotProps<IconButtonHosts> {
    /** Puts the text on the platform's clipboard. */
    readonly copy?: ((value: string) => void | Promise<void>) | undefined;
    readonly disabled?: boolean | undefined;
    readonly onPress?: ((event: GestureResponderEvent) => void) | undefined;
    readonly testId?: TestIdOverride<IconButtonPart> | undefined;
}

const DEFAULT_TIMEOUT = 3000;

const webClipboard = (value: string): void | Promise<void> => {
    const nativeClipboard = (
        globalThis as { navigator?: { clipboard?: Clipboard } }
    ).navigator?.clipboard;
    if (!nativeClipboard) {
        warnOnce(
            "pureform: CopyButton has no clipboard. Pass `copy`, for example `Clipboard.setString` from @react-native-clipboard/clipboard.",
        );
        throw new Error("no clipboard");
    }
    return nativeClipboard.writeText(value);
};

function CopyButtonIcon(props: { readonly copied: boolean }): ReactNode {
    return useIcon("copyButton", props.copied ? "copied" : "copy", {
        semantic: props.copied ? "check" : "copy",
        fallback: props.copied ? "✓" : "⧉",
    });
}

/** An icon button that copies `value` and confirms it:
 *  `<CopyButton value={token} copy={Clipboard.setString} />`. */
export function CopyButton(props: CopyButtonProps): ReactNode {
    const {
        value,
        timeout = DEFAULT_TIMEOUT,
        onCopy,
        onCopyError,
        label = COPY_LABEL,
        copiedLabel = COPIED_LABEL,
        icon,
        copiedIcon,
        copy = webClipboard,
        onPress,
        ...rest
    } = props;
    const machineId = useId();
    const copiedValue = useRef(value);
    const service = useMachine(clipboard.machine, {
        id: machineId,
        value,
        timeout,
        copy: async (text) => {
            copiedValue.current = text;
            await copy(text);
        },
        onCopyError,
        onStatusChange: ({ copied }) => {
            if (copied) {
                onCopy?.(copiedValue.current);
                AccessibilityInfo.announceForAccessibility(copiedLabel);
            }
        },
    });
    const api = clipboard.createApi(service);
    const copied = api.copied;
    return (
        <IconButton
            {...rest}
            aria-label={copied ? copiedLabel : label}
            icon={
                copied
                    ? (copiedIcon ?? <CopyButtonIcon copied />)
                    : (icon ?? <CopyButtonIcon copied={false} />)
            }
            onPress={(event: GestureResponderEvent) => {
                onPress?.(event);
                api.copy();
            }}
        />
    );
}
