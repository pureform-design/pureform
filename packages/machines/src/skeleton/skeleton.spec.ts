import { afterEach, describe, expect, it, vi } from "vitest";

import * as skeleton from ".";
import { run, settle } from "../testing/vanilla";

let cleanup: (() => void) | undefined;
afterEach(() => {
    cleanup?.();
    cleanup = undefined;
    document.body.innerHTML = "";
});

function mount(props: Partial<skeleton.Props> = {}) {
    const root = document.createElement("div");
    const placeholder = document.createElement("span");
    const shimmer = document.createElement("span");
    const content = document.createElement("div");
    content.textContent = "Loaded content";
    placeholder.append(shimmer);
    root.append(placeholder, content);
    document.body.append(root);
    const running = run(
        skeleton.machine,
        skeleton.connect,
        { id: "card", ...props },
        (api, spread) => {
            spread(root, api.getRootProps());
            spread(placeholder, api.getPlaceholderProps());
            spread(shimmer, api.getShimmerProps());
            spread(content, api.getContentProps());
        },
    );
    cleanup = running.stop;
    return { ...running, root, placeholder, shimmer, content };
}

describe("skeleton machine", () => {
    it("starts loading by default with aria-busy and hidden content", () => {
        const { api, root, placeholder, content } = mount({
            label: "Loading card",
        });
        expect(api().loading).toBe(true);
        expect(root.getAttribute("data-state")).toBe("loading");
        expect(root.hasAttribute("data-loading")).toBe(true);
        expect(root.getAttribute("aria-busy")).toBe("true");
        expect(root.getAttribute("role")).toBe("status");
        expect(root.getAttribute("aria-label")).toBe("Loading card");
        expect(placeholder.hidden).toBe(false);
        expect(placeholder.getAttribute("aria-hidden")).toBe("true");
        expect(content.getAttribute("aria-hidden")).toBe("true");
        expect(content.hasAttribute("inert")).toBe(true);
    });

    it("transitions between loading and loaded via actions and notifies onLoadingChange", async () => {
        const onLoadingChange =
            vi.fn<(details: { readonly loading: boolean }) => void>();
        const { api, root, placeholder, content } = mount({
            onLoadingChange,
        });

        api().setLoading(false);
        await settle();

        expect(api().loading).toBe(false);
        expect(root.getAttribute("data-state")).toBe("loaded");
        expect(root.hasAttribute("data-loading")).toBe(false);
        expect(root.hasAttribute("aria-busy")).toBe(false);
        expect(root.hasAttribute("role")).toBe(false);
        expect(placeholder.hidden).toBe(true);
        expect(content.hasAttribute("aria-hidden")).toBe(false);
        expect(content.hasAttribute("inert")).toBe(false);
        expect(onLoadingChange).toHaveBeenCalledWith({ loading: false });

        api().toggleLoading();
        await settle();

        expect(api().loading).toBe(true);
        expect(root.getAttribute("data-state")).toBe("loading");
        expect(onLoadingChange).toHaveBeenCalledWith({ loading: true });
    });

    it("supports starting in the loaded state via defaultLoading: false", () => {
        const { api, root, placeholder, content } = mount({
            defaultLoading: false,
        });
        expect(api().loading).toBe(false);
        expect(root.getAttribute("data-state")).toBe("loaded");
        expect(placeholder.hidden).toBe(true);
        expect(content.hasAttribute("aria-hidden")).toBe(false);
    });

    it("follows controlled loading prop updates", async () => {
        const { api, setProps, root } = mount({ loading: true });
        expect(api().loading).toBe(true);
        expect(root.getAttribute("data-state")).toBe("loading");

        setProps({ id: "card", loading: false });
        await settle();

        expect(api().loading).toBe(false);
        expect(root.getAttribute("data-state")).toBe("loaded");
    });
});
