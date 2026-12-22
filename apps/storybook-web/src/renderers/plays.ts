// The play tests a story gets from its component's case (`@pureform/component-cases`): the
// state's (read gives `from`, one `act`, read gives `to`) and each key's (focus, press, then the
// key's effect). The cases act through `storybook/test`'s `userEvent`, so the Interactions panel
// shows their steps.

import { createCases } from "@pureform/component-cases";
import type { ComponentCase, KeyCase } from "@pureform/component-cases";
import type { StoryObj } from "@storybook/html-vite";
import { expect, waitFor } from "storybook/test";

import { userEvent } from "#user-event";

import { reachesWindow } from "./reaches-window";

const CASES = createCases(userEvent);

/** The case for a component, by its export name (`Switch`). */
export const caseFor = (component: string): ComponentCase => {
    const found = CASES.find((c) => c.component === component);
    if (!found) throw new Error(`no component case for ${component}`);
    return found;
};

/** The prop that starts the state uncontrolled: `checked` gives `defaultChecked`. */
export const defaultProp = (prop: string): string =>
    `default${prop[0]!.toUpperCase()}${prop.slice(1)}`;

/** The canvas, once the component is drawn in it: its root, or for a renderer that draws no
 *  element for a composite's root (React Native's closed dialog is its trigger alone), any part. */
const mounted = async (c: ComponentCase, canvas: HTMLElement) => {
    await waitFor(() =>
        expect(
            canvas.querySelector(`[data-testid="${c.root}"]`) ??
                canvas.querySelector("[data-testid]"),
        ).not.toBeNull(),
    );
    return canvas;
};

type Play = NonNullable<StoryObj["play"]>;

/** One `act` moves the state from `from` to `to`. */
export const statePlay =
    (c: ComponentCase): Play =>
    async ({ canvasElement }) => {
        const state = c.state!;
        const host = await mounted(c, canvasElement);
        await expect(state.read(host)).toEqual(state.from);
        await state.act(host);
        await waitFor(() => expect(state.read(host)).toEqual(state.to));
    };

/** A key on the focused component does what the case says. */
export const keyPlay =
    (
        c: ComponentCase,
        key: KeyCase,
        onClick: Parameters<typeof expect>[0],
    ): Play =>
    async ({ args, canvasElement, globals }) => {
        const host = await mounted(c, canvasElement);
        const keyboard = c.keyboard!;
        const { focused } = keyboard;
        const element = keyboard.focusable(host);
        // A component that opens on focus does so for the keyboard only: a key press first, as
        // the case's own focus does, so a pointer from an earlier story doesn't leave it closed.
        if (focused !== undefined) {
            element.blur();
            await userEvent.keyboard("a");
        }
        element.focus();
        // Focus can open it a moment later (a tooltip), and a key pressed first would find it
        // closed. React Native doesn't open on a programmatic focus, so it gets only a short wait.
        if (focused !== undefined) {
            const native = globals["renderer"] === "native";
            const opened = waitFor(
                () => expect(c.state!.read(host)).toEqual(focused),
                { timeout: native ? 500 : 3000 },
            );
            if (native) await opened.catch(() => undefined);
            else await opened;
        }
        await userEvent.keyboard(key.key);
        const clicks = args["onClick"] === undefined ? undefined : onClick;
        if (key.does === "click") {
            await waitFor(() => expect(clicks).toHaveBeenCalledOnce());
            // The Actions panel logs the spy's calls: a plain summary, nothing reaching window.
            await expect(clicks).toHaveBeenCalledWith(
                expect.objectContaining({ type: "click" }),
            );
            await expect(
                reachesWindow(
                    (onClick as { mock: { calls: unknown } }).mock.calls,
                ),
            ).toBe(false);
        } else if (key.does === "change") {
            const to = key.to ?? c.state!.to;
            await waitFor(() => expect(c.state!.read(host)).toEqual(to));
        } else {
            if (c.state) await expect(c.state.read(host)).toEqual(c.state.from);
            if (clicks) await expect(clicks).not.toHaveBeenCalled();
        }
    };
