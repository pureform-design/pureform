import {
    askingDismissProps,
    closeAsker,
    sheetPartialOffset,
    sheetRelease,
} from "@pureform/binding-core";
import { afterEach, describe, expect, it, vi } from "vitest";

import { settleOnSpring, settleTransition } from "./settle";
import { dragToDismiss } from "./sheet-drag";

const pointer = (
    type: string,
    clientY: number,
    timeStamp?: number,
): PointerEvent => {
    const event = new PointerEvent(type, {
        clientY,
        pointerId: 1,
        button: 0,
        bubbles: true,
    });
    if (timeStamp !== undefined) {
        Object.defineProperty(event, "timeStamp", { value: timeStamp });
    }
    return event;
};

describe("dragToDismiss", () => {
    let stop: (() => void) | undefined;
    afterEach(() => {
        stop?.();
        document.body.replaceChildren();
    });

    const setup = (
        onClose?: () => boolean | Promise<boolean>,
        asker = closeAsker(),
    ) => {
        const sheet = document.createElement("div");
        sheet.style.height = "400px";
        const handle = document.createElement("button");
        sheet.append(handle);
        document.body.append(sheet);
        // As a binding does: once it has rendered the close, a sheet still open was kept.
        const dismiss = vi.fn<(kept: () => void) => void>((kept) =>
            queueMicrotask(() => {
                if (sheet.getAttribute("data-state") !== "closed") kept();
            }),
        );
        const click = vi.fn<(event: Event) => void>();
        document.addEventListener("click", click);
        stop = dragToDismiss(handle, () => sheet, dismiss, onClose, asker);
        return { sheet, handle, dismiss, click };
    };

    it("follows the pointer down, not up, and puts the sheet back after a short drag", () => {
        const { sheet, handle, dismiss } = setup();
        handle.dispatchEvent(pointer("pointerdown", 100, 0));
        handle.dispatchEvent(pointer("pointermove", 150, 500));
        expect(sheet.style.translate).toBe("0px 50px");
        handle.dispatchEvent(pointer("pointermove", 50, 600));
        expect(sheet.style.translate).toBe("0px");
        handle.dispatchEvent(pointer("pointerup", 140, 1000));
        expect(dismiss).not.toHaveBeenCalled();
        expect(sheet.style.translate).toBe("");
    });

    it("closes after a drag let go nearer gone than open, and swallows the click that ends it", () => {
        const { handle, dismiss, click } = setup();
        handle.dispatchEvent(pointer("pointerdown", 100, 0));
        handle.dispatchEvent(pointer("pointermove", 350, 1000));
        handle.dispatchEvent(pointer("pointerup", 350, 2000));
        expect(dismiss).toHaveBeenCalledTimes(1);
        handle.click();
        expect(click).not.toHaveBeenCalled();
        document.removeEventListener("click", click);
    });

    const frame = () =>
        new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    const nextChange = () =>
        new Promise<void>((resolve) => queueMicrotask(resolve));

    it("leaves from where the drag let it go, and is back at rest when it opens again", async () => {
        const { sheet, handle, dismiss } = setup();
        sheet.setAttribute("data-state", "open");
        dismiss.mockImplementation(() =>
            sheet.setAttribute("data-state", "closed"),
        );
        handle.dispatchEvent(pointer("pointerdown", 100, 0));
        handle.dispatchEvent(pointer("pointermove", 350, 1000));
        handle.dispatchEvent(pointer("pointerup", 350, 2000));
        expect(dismiss).toHaveBeenCalledTimes(1);
        expect(sheet.style.translate).toBe("0px 250px");
        await frame();
        expect(sheet.style.translate).toBe("0px 250px");
        sheet.setAttribute("data-state", "open");
        await nextChange();
        expect(sheet.style.translate).toBe("");
        expect(sheet.style.transition).toBe("");
    });

    it("settles back once the binding has rendered a close the app refused", async () => {
        const { sheet, handle, dismiss } = setup();
        sheet.setAttribute("data-state", "open");
        handle.dispatchEvent(pointer("pointerdown", 100, 0));
        handle.dispatchEvent(pointer("pointermove", 350, 1000));
        handle.dispatchEvent(pointer("pointerup", 350, 2000));
        expect(dismiss).toHaveBeenCalledTimes(1);
        expect(sheet.style.translate).toBe("0px 250px");
        await nextChange();
        expect(sheet.style.translate).toBe("");
        expect(sheet.style.transition).toBe("");
    });

    it("asks onClose first: false settles it back without closing", () => {
        const onClose = vi.fn<() => boolean>(() => false);
        const { sheet, handle, dismiss } = setup(onClose);
        handle.dispatchEvent(pointer("pointerdown", 100, 0));
        handle.dispatchEvent(pointer("pointermove", 350, 1000));
        handle.dispatchEvent(pointer("pointerup", 350, 2000));
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(dismiss).not.toHaveBeenCalled();
        expect(sheet.style.translate).toBe("");
    });

    it("holds where it was let go until onClose's promise settles, then leaves or settles back", async () => {
        let answer: (yes: boolean) => void = () => {};
        const { sheet, handle, dismiss } = setup(
            () =>
                new Promise<boolean>((resolve) => {
                    answer = resolve;
                }),
        );
        const release = () => {
            handle.dispatchEvent(pointer("pointerdown", 100, 0));
            handle.dispatchEvent(pointer("pointermove", 350, 1000));
            handle.dispatchEvent(pointer("pointerup", 350, 2000));
        };
        release();
        await frame();
        expect(sheet.style.translate).toBe("0px 250px");
        answer(false);
        await nextChange();
        expect(dismiss).not.toHaveBeenCalled();
        expect(sheet.style.translate).toBe("");

        sheet.setAttribute("data-state", "open");
        // Opening places it where it rests, once the change is seen.
        await nextChange();
        dismiss.mockImplementation(() =>
            sheet.setAttribute("data-state", "closed"),
        );
        release();
        answer(true);
        await nextChange();
        expect(dismiss).toHaveBeenCalledTimes(1);
        await frame();
        // Closed: it leaves from where it was let go.
        expect(sheet.style.translate).toBe("0px 250px");
    });

    it("ignores an answer that comes after another drag", async () => {
        let answer: (yes: boolean) => void = () => {};
        const { handle, dismiss } = setup(
            () =>
                new Promise<boolean>((resolve) => {
                    answer = resolve;
                }),
        );
        handle.dispatchEvent(pointer("pointerdown", 100, 0));
        handle.dispatchEvent(pointer("pointermove", 350, 1000));
        handle.dispatchEvent(pointer("pointerup", 350, 2000));
        handle.dispatchEvent(pointer("pointerdown", 250, 3000));
        answer(true);
        await nextChange();
        expect(dismiss).not.toHaveBeenCalled();
    });

    it("ignores a drag's answer once another way of closing asks", async () => {
        let answer: (yes: boolean) => void = () => {};
        const asker = closeAsker();
        const { handle, dismiss } = setup(
            () =>
                new Promise<boolean>((resolve) => {
                    answer = resolve;
                }),
            asker,
        );
        handle.dispatchEvent(pointer("pointerdown", 100, 0));
        handle.dispatchEvent(pointer("pointermove", 350, 1000));
        handle.dispatchEvent(pointer("pointerup", 350, 2000));
        const first = answer;
        const escape = vi.fn<() => void>();
        asker.ask(() => new Promise<boolean>(() => {}), escape, escape);
        first(true);
        await nextChange();
        expect(dismiss).not.toHaveBeenCalled();
    });

    it("closes on a quick flick however short", () => {
        const { handle, dismiss } = setup();
        handle.dispatchEvent(pointer("pointerdown", 100, 0));
        handle.dispatchEvent(pointer("pointermove", 140, 20));
        handle.dispatchEvent(pointer("pointerup", 140, 40));
        expect(dismiss).toHaveBeenCalledTimes(1);
    });

    it("leaves a press alone: no drag, and its click goes through", () => {
        const { handle, dismiss, click } = setup();
        handle.dispatchEvent(pointer("pointerdown", 100, 0));
        handle.dispatchEvent(pointer("pointerup", 101, 100));
        handle.click();
        expect(dismiss).not.toHaveBeenCalled();
        expect(click).toHaveBeenCalledTimes(1);
        document.removeEventListener("click", click);
    });
});

describe("a sheet that rests partly open", () => {
    let stop: (() => void) | undefined;
    afterEach(() => {
        stop?.();
        document.body.replaceChildren();
    });
    const frame = () =>
        new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

    const setup = async (tall: boolean) => {
        const viewport = document.documentElement.clientHeight;
        const sheet = document.createElement("div");
        sheet.style.height = `${tall ? viewport - 20 : viewport / 4}px`;
        const handle = document.createElement("button");
        sheet.append(handle);
        document.body.append(sheet);
        const dismiss = vi.fn<(kept: () => void) => void>();
        const rests: string[] = [];
        stop = dragToDismiss(
            handle,
            () => sheet,
            dismiss,
            undefined,
            closeAsker(),
            {
                partial: () => true,
                onRest: (rest, movable, byUser) =>
                    rests.push(`${rest} ${movable}${byUser ? " by user" : ""}`),
            },
        );
        sheet.setAttribute("data-state", "open");
        await frame();
        const partial = sheetPartialOffset(
            sheet.getBoundingClientRect().height,
            viewport,
        );
        return { sheet, handle, dismiss, rests, partial };
    };
    const drag = (handle: HTMLElement, by: number, ms = 1000) => {
        handle.dispatchEvent(pointer("pointerdown", 300, 0));
        handle.dispatchEvent(pointer("pointermove", 300 + by / 2, ms / 2));
        handle.dispatchEvent(pointer("pointermove", 300 + by, ms));
        handle.dispatchEvent(pointer("pointerup", 300 + by, ms + 1));
    };

    it("opens with its top at half the screen, and drags between partly and fully open", async () => {
        const { sheet, handle, dismiss, rests, partial } = await setup(true);
        expect(partial).toBeGreaterThan(0);
        expect(sheet.style.translate).toBe(`0px ${partial}px`);
        expect(rests).toEqual(["partial true"]);
        drag(handle, -partial);
        expect(sheet.style.translate).toBe("");
        expect(rests).toEqual(["partial true", "expanded true by user"]);
        drag(handle, partial * 0.8);
        expect(sheet.style.translate).toBe(`0px ${partial}px`);
        expect(dismiss).not.toHaveBeenCalled();
        // From partly open, let go nearer gone than partly open, it closes.
        drag(handle, (sheet.getBoundingClientRect().height - partial) * 0.6);
        expect(dismiss).toHaveBeenCalledTimes(1);
    });

    it("moves where a controlled expanded asks, and opens where it says", async () => {
        const { sheet, rests, partial } = await setup(true);
        const control = stop as unknown as { rest: (rest: string) => void };
        control.rest("expanded");
        expect(sheet.style.translate).toBe("");
        expect(rests).toEqual(["partial true", "expanded true"]);
        control.rest("expanded");
        expect(rests).toHaveLength(2);
        control.rest("partial");
        expect(sheet.style.translate).toBe(`0px ${partial}px`);
    });

    it("is placed again when it's resized while partly open", async () => {
        const { sheet, rests } = await setup(true);
        const viewport = document.documentElement.clientHeight;
        sheet.style.height = `${viewport - 120}px`;
        await frame();
        await frame();
        const partial = sheetPartialOffset(viewport - 120, viewport);
        expect(sheet.style.translate).toBe(`0px ${partial}px`);
        sheet.style.height = `${viewport / 4}px`;
        await frame();
        await frame();
        expect(sheet.style.translate).toBe("");
        expect(rests.at(-1)).toBe("expanded false");
    });

    it("moves on to the next place with a flick, and a press toggles it", async () => {
        const { sheet, handle, dismiss, partial } = await setup(true);
        drag(handle, -20, 20);
        expect(sheet.style.translate).toBe("");
        drag(handle, 20, 20);
        expect(sheet.style.translate).toBe(`0px ${partial}px`);
        expect(dismiss).not.toHaveBeenCalled();
        const click = vi.fn<(event: Event) => void>();
        sheet.addEventListener("click", click);
        // A press: the drag's own click came and went.
        const press = () => {
            handle.dispatchEvent(pointer("pointerdown", 300, 0));
            handle.dispatchEvent(pointer("pointerup", 300, 50));
            handle.click();
        };
        press();
        expect(sheet.style.translate).toBe("");
        press();
        expect(sheet.style.translate).toBe(`0px ${partial}px`);
        // The press moved it rather than closing it.
        expect(click).not.toHaveBeenCalled();
    });

    it("rests fully open when it's no taller than half the screen", async () => {
        const { sheet, handle, rests } = await setup(false);
        expect(sheet.style.translate).toBe("");
        expect(rests).toEqual(["expanded false"]);
        const click = vi.fn<(event: Event) => void>();
        sheet.addEventListener("click", click);
        handle.click();
        expect(click).toHaveBeenCalledTimes(1);
    });
});

describe("sheetRelease", () => {
    const at = (offset: number, velocity = 0, partial?: number) =>
        sheetRelease({ offset, velocity, height: 800, partial });

    it("closes 56px past where it rested, as Compose's sheet", () => {
        // Moving down slowly, from fully open.
        expect(at(50, 0.05)).toBe("expanded");
        expect(at(60, 0.05)).toBe("closed");
        // Let go still, the nearest.
        expect(at(350)).toBe("expanded");
        expect(at(450)).toBe("closed");
        // A flick at 125dp/s or more goes on, however short.
        expect(at(10, 0.13)).toBe("closed");
        expect(at(10, 0.12)).toBe("expanded");
    });

    it("goes to the next place past 56px, or the next one on a flick", () => {
        expect(at(50, 0.05, 400)).toBe("expanded");
        expect(at(60, 0.05, 400)).toBe("partial");
        expect(at(340, -0.05, 400)).toBe("expanded");
        expect(at(350, -0.05, 400)).toBe("partial");
        expect(at(450, 0.05, 400)).toBe("partial");
        expect(at(460, 0.05, 400)).toBe("closed");
        expect(at(150, 0, 400)).toBe("expanded");
        expect(at(250, 0, 400)).toBe("partial");
        expect(at(50, 0.2, 400)).toBe("partial");
        expect(at(420, 0.2, 400)).toBe("closed");
        expect(at(380, -0.2, 400)).toBe("expanded");
        expect(at(500, -0.2, 400)).toBe("partial");
    });
});

describe("settleTransition", () => {
    afterEach(() => document.body.replaceChildren());

    it("starts a spring transition at the release's speed, and leaves others alone", () => {
        const element = document.createElement("div");
        document.body.append(element);
        element.style.transition =
            "translate 400ms linear(0, 0.4 10%, 0.8 25%, 0.97 50%, 1)";
        const curve = getComputedStyle(element).transitionTimingFunction;
        element.style.cssText = "";
        const sheet = document.createElement("style");
        sheet.textContent = `.settling { transition: translate 400ms ${curve}; }`;
        document.head.append(sheet);
        element.className = "settling";
        const drop = settleTransition(element, "translate", 100, 2);
        expect(element.style.transition).toMatch(/^translate \d+ms linear\(/);
        drop();
        expect(element.style.transition).toBe("");
        element.className = "";
        expect(
            settleTransition(element, "translate", 100, 2)(),
        ).toBeUndefined();
        expect(element.style.transition).toBe("");
        sheet.remove();
    });
});

describe("closeAsker", () => {
    it("answers yes without onClose, and acts on a boolean at once", () => {
        const asker = closeAsker();
        const yes = vi.fn<() => void>();
        const no = vi.fn<() => void>();
        asker.ask(undefined, yes, no);
        asker.ask(() => false, yes, no);
        expect(yes).toHaveBeenCalledTimes(1);
        expect(no).toHaveBeenCalledTimes(1);
    });

    it("acts on a promise when it settles, a rejection as no, unless cancelled", async () => {
        const asker = closeAsker();
        const yes = vi.fn<() => void>();
        const no = vi.fn<() => void>();
        asker.ask(() => Promise.reject(new Error("no")), yes, no);
        await Promise.resolve();
        await Promise.resolve();
        expect(no).toHaveBeenCalledTimes(1);
        asker.ask(() => Promise.resolve(true), yes, no);
        asker.cancel();
        await Promise.resolve();
        await Promise.resolve();
        expect(yes).not.toHaveBeenCalled();
    });
});

describe("askingDismissProps", () => {
    const event = () => ({ preventDefault: vi.fn<() => void>() });

    it("stops Zag's close on Escape and a press outside, asking first", () => {
        const close = vi.fn<() => void>();
        const onClose = vi.fn<() => boolean>(() => true);
        const props = askingDismissProps(onClose, {}, closeAsker(), close);
        const escape = event();
        props.onEscapeKeyDown!(escape);
        expect(escape.preventDefault).toHaveBeenCalled();
        const outside = event();
        props.onInteractOutside!(outside);
        expect(outside.preventDefault).toHaveBeenCalled();
        expect(onClose).toHaveBeenCalledTimes(2);
        expect(close).toHaveBeenCalledTimes(2);
    });

    it("asks only where Zag would close, and adds nothing without onClose", () => {
        const close = vi.fn<() => void>();
        const onClose = vi.fn<() => boolean>(() => true);
        const props = askingDismissProps(
            onClose,
            { closeOnEscape: false, modal: false },
            closeAsker(),
            close,
        );
        props.onEscapeKeyDown!(event());
        props.onInteractOutside!(event());
        expect(onClose).not.toHaveBeenCalled();
        expect(askingDismissProps(undefined, {}, closeAsker(), close)).toEqual(
            {},
        );
    });

    it("settles elements on a spring of their own, from the release's speed", () => {
        const a = document.createElement("div");
        const b = document.createElement("div");
        document.body.append(a, b);
        const spring = {
            type: "spring",
            damping: 0.8,
            stiffness: 380,
            mass: 1,
        } as const;
        const drop = settleOnSpring([a, b], "flex-grow", spring, 100, 0.5);
        expect(a.style.transition).toMatch(/^flex-grow \d+ms linear\(/);
        expect(b.style.transition).toBe(a.style.transition);
        drop();
        expect(a.style.transition).toBe("");
        expect(b.style.transition).toBe("");
        settleOnSpring([a], "flex-grow", spring, 0.5, 0.5);
        expect(a.style.transition).toBe("");
    });
});

describe("dragToDismiss on sheet surface", () => {
    let stop: (() => void) | undefined;
    afterEach(() => {
        stop?.();
        document.body.replaceChildren();
    });

    const touchPointer = (
        type: string,
        clientX: number,
        clientY: number,
        timeStamp: number,
        pointerType = "touch",
    ): PointerEvent => {
        const event = new PointerEvent(type, {
            clientX,
            clientY,
            pointerId: 1,
            pointerType,
            button: 0,
            bubbles: true,
            cancelable: true,
        });
        Object.defineProperty(event, "timeStamp", { value: timeStamp });
        return event;
    };

    const setupSurface = (options?: {
        readonly height?: number;
        readonly partial?: boolean;
        readonly scrollable?: boolean;
        readonly onClose?: () => boolean | Promise<boolean>;
    }) => {
        const sheet = document.createElement("div");
        sheet.style.height = `${options?.height ?? 400}px`;
        sheet.setAttribute("data-state", "open");
        const handle = document.createElement("button");
        const body = document.createElement("div");
        if (options?.scrollable) {
            body.style.overflowY = "auto";
            body.style.height = "200px";
            const tall = document.createElement("div");
            tall.style.height = "800px";
            body.append(tall);
        }
        sheet.append(handle, body);
        document.body.append(sheet);
        const dismiss = vi.fn<(kept: () => void) => void>(() => {
            sheet.setAttribute("data-state", "closed");
        });
        const drag = dragToDismiss(
            sheet,
            () => sheet,
            dismiss,
            options?.onClose,
            closeAsker(),
            {
                handle: () => handle,
                partial: options?.partial ? () => true : undefined,
            },
        );
        stop = drag;
        return { sheet, handle, body, dismiss, drag };
    };

    it("drags down anywhere on the surface with touch to dismiss, and leaves mouse on the body to select text", () => {
        const { sheet, body, handle, dismiss } = setupSurface();
        // Mouse on body does not drag the sheet.
        body.dispatchEvent(touchPointer("pointerdown", 100, 100, 0, "mouse"));
        body.dispatchEvent(touchPointer("pointermove", 100, 350, 500, "mouse"));
        body.dispatchEvent(touchPointer("pointerup", 100, 350, 600, "mouse"));
        expect(sheet.style.translate).toBe("");
        expect(dismiss).not.toHaveBeenCalled();

        // Touch on body drags down and dismisses.
        body.dispatchEvent(
            touchPointer("pointerdown", 100, 100, 1000, "touch"),
        );
        body.dispatchEvent(
            touchPointer("pointermove", 100, 350, 1500, "touch"),
        );
        expect(sheet.style.translate).toBe("0px 250px");
        body.dispatchEvent(touchPointer("pointerup", 100, 350, 2000, "touch"));
        expect(dismiss).toHaveBeenCalledTimes(1);

        // Mouse on drag handle still drags the sheet.
        sheet.setAttribute("data-state", "open");
        handle.dispatchEvent(
            touchPointer("pointerdown", 100, 100, 3000, "mouse"),
        );
        handle.dispatchEvent(
            touchPointer("pointermove", 100, 350, 3500, "mouse"),
        );
        handle.dispatchEvent(
            touchPointer("pointerup", 100, 350, 4000, "mouse"),
        );
        expect(dismiss).toHaveBeenCalledTimes(2);
    });

    it("yields to body scroll when scrolled down, and drags once back at scrollTop 0", () => {
        const { sheet, body, dismiss } = setupSurface({ scrollable: true });
        body.scrollTop = 100;
        body.dispatchEvent(touchPointer("pointerdown", 100, 100, 0));
        body.dispatchEvent(touchPointer("pointermove", 100, 350, 500));
        expect(sheet.style.translate).toBe("");
        body.dispatchEvent(touchPointer("pointerup", 100, 350, 600));
        expect(dismiss).not.toHaveBeenCalled();

        // Back at the top: downward touch drags the sheet.
        body.scrollTop = 0;
        body.dispatchEvent(touchPointer("pointerdown", 100, 100, 1000));
        body.dispatchEvent(touchPointer("pointermove", 100, 350, 1500));
        expect(sheet.style.translate).toBe("0px 250px");
        body.dispatchEvent(touchPointer("pointerup", 100, 350, 2000));
        expect(dismiss).toHaveBeenCalledTimes(1);
    });

    it("ignores horizontal drags and upward drags when fully open, but expands on upward drag when partly open", async () => {
        const tall = document.documentElement.clientHeight + 200;
        const { sheet, body, drag } = setupSurface({
            height: tall,
            partial: true,
        });
        await new Promise<void>((resolve) => queueMicrotask(resolve));
        // Opens partly open.
        expect(sheet.style.translate).not.toBe("");

        // Horizontal gesture is ignored.
        const initial = sheet.style.translate;
        body.dispatchEvent(touchPointer("pointerdown", 100, 300, 0));
        body.dispatchEvent(touchPointer("pointermove", 200, 305, 100));
        expect(sheet.style.translate).toBe(initial);
        body.dispatchEvent(touchPointer("pointerup", 200, 305, 200));

        // Upward drag from partly open expands the sheet.
        body.dispatchEvent(touchPointer("pointerdown", 100, 300, 1000));
        body.dispatchEvent(touchPointer("pointermove", 100, 220, 1050));
        body.dispatchEvent(touchPointer("pointerup", 100, 200, 1100));
        expect(sheet.style.translate).toBe("");

        // Upward drag while already fully open is left to native scroll.
        body.dispatchEvent(touchPointer("pointerdown", 100, 300, 2000));
        body.dispatchEvent(touchPointer("pointermove", 100, 200, 2100));
        expect(sheet.style.translate).toBe("");
        body.dispatchEvent(touchPointer("pointerup", 100, 200, 2200));

        // toggle() collapses and expands when movable.
        expect(drag.toggle()).toBe(true);
        expect(sheet.style.translate).not.toBe("");
        expect(drag.toggle()).toBe(true);
        expect(sheet.style.translate).toBe("");
    });

    it("ignores range sliders inside the body and swallows trailing click only after a real drag", () => {
        const { sheet, body } = setupSurface();
        const slider = document.createElement("input");
        slider.type = "range";
        const button = document.createElement("button");
        body.append(slider, button);

        slider.dispatchEvent(touchPointer("pointerdown", 100, 100, 0));
        slider.dispatchEvent(touchPointer("pointermove", 100, 250, 100));
        expect(sheet.style.translate).toBe("");
        slider.dispatchEvent(touchPointer("pointerup", 100, 250, 200));

        const clicks = vi.fn<() => void>();
        button.addEventListener("click", clicks);
        // Tap (within slop) lets click through.
        button.dispatchEvent(touchPointer("pointerdown", 100, 100, 1000));
        button.dispatchEvent(touchPointer("pointermove", 100, 103, 1050));
        button.dispatchEvent(touchPointer("pointerup", 100, 103, 1100));
        button.click();
        expect(clicks).toHaveBeenCalledTimes(1);

        // Real drag swallows trailing click.
        button.dispatchEvent(touchPointer("pointerdown", 100, 100, 2000));
        button.dispatchEvent(touchPointer("pointermove", 100, 140, 2100));
        button.dispatchEvent(touchPointer("pointerup", 100, 140, 2200));
        button.click();
        expect(clicks).toHaveBeenCalledTimes(1);
    });

    it("does not swallow subsequent mouse or keyboard clicks after a touch drag with no trailing click", async () => {
        const { body } = setupSurface();
        const button = document.createElement("button");
        body.append(button);
        const clicks = vi.fn<() => void>();
        button.addEventListener("click", clicks);

        // Short touch drag that settles back without firing a trailing click.
        body.dispatchEvent(touchPointer("pointerdown", 100, 100, 0));
        body.dispatchEvent(touchPointer("pointermove", 100, 130, 100));
        body.dispatchEvent(touchPointer("pointerup", 100, 130, 200));

        // Immediate mouse click on a child button clears swallow and fires.
        button.dispatchEvent(pointer("pointerdown", 100, 250));
        button.click();
        expect(clicks).toHaveBeenCalledTimes(1);

        // Another touch drag with no trailing click, followed by a keyboard-style click after a tick.
        body.dispatchEvent(touchPointer("pointerdown", 100, 100, 1000));
        body.dispatchEvent(touchPointer("pointermove", 100, 130, 1100));
        body.dispatchEvent(touchPointer("pointerup", 100, 130, 1200));
        await new Promise((resolve) => setTimeout(resolve, 0));
        button.click();
        expect(clicks).toHaveBeenCalledTimes(2);
    });

    it("allows controlled rest updates after an uncaptured pointer lifts outside the sheet", async () => {
        const { sheet, body, drag } = setupSurface({
            height: 700,
            partial: true,
        });
        await Promise.resolve();

        // Horizontal gesture (uncaptured) whose pointerup happens on window outside Content.
        body.dispatchEvent(touchPointer("pointerdown", 100, 300, 0));
        body.dispatchEvent(touchPointer("pointermove", 200, 302, 100));
        window.dispatchEvent(touchPointer("pointerup", 200, 302, 200));

        // Controlled expansion must still work.
        drag.rest("expanded");
        expect(sheet.style.translate).toBe("");
    });

    it("ignores a second pointer while a surface drag is already active", () => {
        const { sheet, body } = setupSurface();
        const second = (type: string, y: number, timeStamp: number) => {
            const event = touchPointer(type, 120, y, timeStamp);
            Object.defineProperty(event, "pointerId", { value: 2 });
            return event;
        };

        // Finger 1 starts dragging.
        body.dispatchEvent(touchPointer("pointerdown", 100, 100, 0));
        body.dispatchEvent(touchPointer("pointermove", 100, 140, 100));
        expect(sheet.style.translate).toBe("0px 40px");

        // Finger 2 touches down and lifts without dragging; finger 1's drag must stay intact.
        body.dispatchEvent(second("pointerdown", 150, 120));
        body.dispatchEvent(second("pointerup", 150, 140));
        expect(sheet.style.translate).toBe("0px 40px");

        // Finger 1 lifts short of threshold and settles cleanly back to 0.
        body.dispatchEvent(touchPointer("pointerup", 100, 140, 200));
        expect(sheet.style.translate).toBe("");
    });

    it("excludes slider tracks ([data-scope='slider']) and delegated pointerdown.preventDefault()", () => {
        const { sheet, body } = setupSurface();
        const sliderRoot = document.createElement("div");
        sliderRoot.setAttribute("data-scope", "slider");
        const track = document.createElement("div");
        track.setAttribute("data-part", "track");
        sliderRoot.append(track);
        const customControl = document.createElement("div");
        body.append(sliderRoot, customControl);

        // Drag on slider track is ignored.
        track.dispatchEvent(touchPointer("pointerdown", 100, 100, 0));
        track.dispatchEvent(touchPointer("pointermove", 100, 250, 100));
        expect(sheet.style.translate).toBe("");
        track.dispatchEvent(touchPointer("pointerup", 100, 250, 200));

        // A delegated ancestor listener cancelling pointerdown after sheet's onDown prevents drag.
        const cancelDown = (event: PointerEvent) => event.preventDefault();
        document.addEventListener("pointerdown", cancelDown);
        try {
            const down = touchPointer("pointerdown", 100, 100, 1000);
            customControl.dispatchEvent(down);
            expect(down.defaultPrevented).toBe(true);
            customControl.dispatchEvent(
                touchPointer("pointermove", 100, 250, 1100),
            );
            expect(sheet.style.translate).toBe("");
            customControl.dispatchEvent(
                touchPointer("pointerup", 100, 250, 1200),
            );
        } finally {
            document.removeEventListener("pointerdown", cancelDown);
        }
    });

    it("preserves a pending onClose answer on a body tap and ignores nested sheets and pen body drags", async () => {
        let resolveClose!: (allow: boolean) => void;
        const onClose = vi.fn<() => Promise<boolean>>(
            () =>
                new Promise<boolean>((resolve) => {
                    resolveClose = resolve;
                }),
        );
        const { sheet, body, dismiss } = setupSurface({ onClose });
        const nested = document.createElement("div");
        nested.setAttribute("role", "dialog");
        const nestedBody = document.createElement("div");
        nested.append(nestedBody);
        body.append(nested);

        // Pen drag on the body is ignored.
        body.dispatchEvent(touchPointer("pointerdown", 100, 100, 0, "pen"));
        body.dispatchEvent(touchPointer("pointermove", 100, 250, 100, "pen"));
        expect(sheet.style.translate).toBe("");
        body.dispatchEvent(touchPointer("pointerup", 100, 250, 200, "pen"));

        // Nested dialog gesture does not move the parent sheet.
        nestedBody.dispatchEvent(touchPointer("pointerdown", 100, 100, 300));
        nestedBody.dispatchEvent(touchPointer("pointermove", 100, 250, 400));
        expect(sheet.style.translate).toBe("");
        nestedBody.dispatchEvent(touchPointer("pointerup", 100, 250, 500));

        // Verify pending onClose survives a body tap.
        body.dispatchEvent(touchPointer("pointerdown", 100, 100, 1000));
        body.dispatchEvent(touchPointer("pointermove", 100, 350, 1100));
        body.dispatchEvent(touchPointer("pointerup", 100, 350, 1200));
        expect(onClose).toHaveBeenCalledTimes(1);

        // Tap on the body must not cancel the pending onClose promise.
        body.dispatchEvent(touchPointer("pointerdown", 100, 100, 1300));
        body.dispatchEvent(touchPointer("pointerup", 100, 102, 1350));
        resolveClose(true);
        await Promise.resolve();
        await Promise.resolve();
        expect(dismiss).toHaveBeenCalledTimes(1);
    });

    it("rebases a pending press when controlled rest() changes before dragging starts", async () => {
        const { sheet, handle, drag } = setupSurface({
            height: 700,
            partial: true,
        });
        await Promise.resolve();
        expect(sheet.style.translate).not.toBe("");

        // Press on handle while partly open, then controlled rest moves sheet to expanded (0).
        handle.dispatchEvent(pointer("pointerdown", 300, 0));
        drag.rest("expanded");
        expect(sheet.style.translate).toBe("");

        // Moving up by 10px from the rebased 0 origin must stay clamped at 0, not jump back near partial.
        handle.dispatchEvent(pointer("pointermove", 290, 50));
        expect(sheet.style.translate).toBe("0px");
        handle.dispatchEvent(pointer("pointerup", 290, 100));
    });

    it("restricts dragging to the handle when surface() returns false", () => {
        const sheet = document.createElement("div");
        const handle = document.createElement("button");
        const body = document.createElement("div");
        sheet.append(handle, body);
        document.body.append(sheet);
        const dismiss = vi.fn<() => void>();
        vi.spyOn(sheet, "getBoundingClientRect").mockReturnValue(
            new DOMRect(0, 400, 400, 300),
        );
        const stop = dragToDismiss(
            sheet,
            () => sheet,
            dismiss,
            undefined,
            undefined,
            { handle: () => handle, surface: () => false },
        );
        try {
            // Touch drag on content does not move or dismiss the sheet.
            body.dispatchEvent(touchPointer("pointerdown", 100, 100, 0));
            body.dispatchEvent(touchPointer("pointermove", 100, 350, 100));
            expect(sheet.style.translate).toBe("");
            body.dispatchEvent(touchPointer("pointerup", 100, 350, 200));
            expect(dismiss).not.toHaveBeenCalled();

            // Dragging the handle still dismisses the sheet.
            handle.dispatchEvent(pointer("pointerdown", 100, 1000));
            handle.dispatchEvent(pointer("pointermove", 350, 1100));
            handle.dispatchEvent(pointer("pointerup", 350, 1200));
            expect(dismiss).toHaveBeenCalledTimes(1);
        } finally {
            stop();
            sheet.remove();
        }
    });
});
