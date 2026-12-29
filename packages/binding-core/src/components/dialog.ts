// The dialog's contract, shared by every binding: the props Root takes for itself, how they map
// onto the selection and Zag's dialog machine, and the layout the preset leaves to the app. The
// bindings render Root (an unstyled element around the trigger and the dialog), the trigger, the
// backdrop (drawn by the scrim), Zag's positioner, and the dialog's surface (`Content`), in place
// rather than in a portal: fixed to the viewport, with Zag hiding the rest of the page from
// assistive technology and trapping focus while it's open.

import type {
    dialogOverlayAnatomy,
    PartName,
    TestIdOverride,
} from "@pureform/anatomy";
import type { InstanceTokens, Selection } from "@pureform/styling";

import type { Controllable } from "../controllable";
import type { Unstyled } from "../parts";
import type { ReadyMadeActions, ReadyMadeTrigger } from "../trigger";

/** The dialog's parts: `"root" | "trigger" | "positioner" | "content"` (the surface) `| "icon" |
 *  "headline" | "body" | "actions" | "closeTrigger"`, and `"backdrop"`. */
export type DialogPart = PartName<typeof dialogOverlayAnatomy> | "backdrop";

/** The dialog's variant groups and instance tokens. `icon` centers the icon and headline; the
 *  ready-made dialog sets it when it renders an icon. */
export interface DialogVariantProps {
    readonly icon?: boolean | undefined;
    /** Whether the dialog's body scrolls when its content overflows the viewport. Set `false`
     *  when rendering your own scroll container (such as a virtualized list) or to avoid clipping.
     *  @default true
     *  @control */
    readonly scrollable?: boolean | undefined;
    readonly tokens?: InstanceTokens<"dialog"> | undefined;
}

/** The ids of the dialog's elements, for composition. */
export interface DialogElementIds {
    readonly trigger?: string | undefined;
    readonly backdrop?: string | undefined;
    readonly positioner?: string | undefined;
    readonly content?: string | undefined;
    /** The headline, which names the dialog. */
    readonly headline?: string | undefined;
    /** The body, which describes it. */
    readonly body?: string | undefined;
    readonly closeTrigger?: string | undefined;
}

/** What the dialog machine takes from Root's props. `open` is the dialog's. */
export interface DialogBehaviorProps extends Controllable<"open", boolean> {
    /** Whether the rest of the page is out of reach while it's open: focus stays inside, the page
     *  doesn't scroll, and assistive technology reads only the dialog. @default true
     *  @control */
    readonly modal?: boolean | undefined;
    /** `alertdialog` for one that interrupts with an urgent question; a click outside doesn't
     *  close it. @default "dialog"
     *  @control */
    readonly role?: "dialog" | "alertdialog" | undefined;
    /** Whether a click outside closes it. @default true for a modal dialog @control */
    readonly closeOnInteractOutside?: boolean | undefined;
    /** @default true @control */
    readonly closeOnEscape?: boolean | undefined;
    /** Whether focus goes back to the trigger once it closes. @default true */
    readonly restoreFocus?: boolean | undefined;
    /** The dialog's name, when it has no headline. */
    readonly "aria-label"?: string | undefined;
    readonly ids?: DialogElementIds | undefined;
}

/** Asked before an overlay closes: `true` closes it, `false` keeps it open. It may answer
 *  later, with a promise (a rejection keeps it open). */
export type CloseQuestion = () => boolean | Promise<boolean>;

/** What a dialog, full-screen dialog, side sheet or bottom sheet asks before it closes. */
export interface OverlayCloseProps {
    /** Asked whenever the overlay would close by itself: Escape (or the back button), a press on
     *  the scrim, or a close trigger (`CloseTrigger`, which is also how an app's own Cancel
     *  button asks: render it as one); on a bottom sheet, also a press on the drag handle or a
     *  drag down on it. `true` closes it, `false` keeps it open. Given a promise, it stays open
     *  until the promise settles (a rejection keeps it open), a dragged bottom sheet holding
     *  where the drag let go of it, then leaves or springs back. Without, each of these closes
     *  it. Closing it through a controlled `open` doesn't ask, by design (as in Radix and MUI):
     *  the app has already decided. In React Native, a dialog, full-screen dialog or side sheet
     *  shown as a surface alone (no trigger or `onOpenChange`) accepts `onClose` but never calls
     *  it: nothing closes it by itself. */
    readonly onClose?: CloseQuestion | undefined;
}

/** Everything Root takes for itself, besides the element's own props and `as`. */
export interface DialogRootOwnProps
    extends DialogVariantProps, DialogBehaviorProps, OverlayCloseProps {
    /** A prefix for every part's test id (`discard` → `discard-trigger`, `discard-content`), or
     *  ids by part. */
    readonly testId?: TestIdOverride<DialogPart> | undefined;
    /** Every part, or some, without the registry's styles. */
    readonly unstyled?: Unstyled<DialogPart> | undefined;
}

/** The keys every dialog-machine Root (the dialogs, the sheets) keeps off its element after its
 *  variants, `modal` and `role`: the rest of the behavior, `open`'s, `testId` and `unstyled`. */
export const DIALOG_BEHAVIOR_PROPS = [
    "closeOnInteractOutside",
    "closeOnEscape",
    "restoreFocus",
    "aria-label",
    "ids",
    "open",
    "defaultOpen",
    "onOpenChange",
    "testId",
    "unstyled",
] as const satisfies readonly (keyof DialogRootOwnProps)[];

/** The keys of `DialogRootOwnProps`, which Root keeps off its element. */
export const DIALOG_ROOT_PROPS = [
    "icon",
    "scrollable",
    "tokens",
    "modal",
    "role",
    "onClose",
    ...DIALOG_BEHAVIOR_PROPS,
] as const satisfies readonly (keyof DialogRootOwnProps)[];

/** What the ready-made dialog renders inside Root, in the framework's node type. */
export interface DialogContentProps<Node> {
    /** What opens the dialog: a label/node rendered inside a default `Button`, or a render
     *  function `(props) => Node` receiving the trigger's merged props. `slotProps.trigger.as`
     *  also works even when `trigger` is omitted. */
    readonly trigger?: ReadyMadeTrigger<Node> | undefined;
    /** An icon above the headline; renders only when given, centering the headline. */
    readonly icon?: Node;
    /** Flip the icon under `rtl`, for an icon that points. @control */
    readonly mirrorIcon?: boolean | undefined;
    /** The title, which names the dialog. */
    readonly headline?: Node;
    /** The message, which describes it. */
    readonly body?: Node;
    /** The buttons at the end: text buttons (the confirming one last), or a render function
     *  `({ close }) => Node` receiving the overlay's close handler. */
    readonly actions?: ReadyMadeActions<Node> | undefined;
}

/** The keys of `DialogContentProps`, but for `icon`, which Root takes as a variant too. */
export const DIALOG_CONTENT_PROPS = [
    "trigger",
    "mirrorIcon",
    "headline",
    "body",
    "actions",
] as const satisfies readonly (keyof DialogContentProps<unknown>)[];

/** The dialog's registry selection from Root's props. */
export const dialogSelection = (
    props: DialogVariantProps,
): Selection<"dialog"> => ({
    icon: props.icon,
    scrollable: props.scrollable !== false,
    tokens: props.tokens,
});
