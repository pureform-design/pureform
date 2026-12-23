import { hydrate } from "@solidjs/web";
import { flush } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { commands } from "vitest/browser";

import { settle } from "./testing/mount";
import { SsrFixture, type SsrFixtureName } from "./testing/ssr-fixtures";

let disposers: (() => void)[] = [];

afterEach(() => {
    for (const dispose of disposers) dispose();
    disposers = [];
    document.body.innerHTML = "";
});

const applyHead = (head: string): void => {
    const template = document.createElement("template");
    template.innerHTML = head;
    for (const node of template.content.children) {
        if (node.tagName === "SCRIPT") {
            const script = document.createElement("script");
            script.textContent = node.textContent;
            document.head.append(script);
            script.remove();
        }
    }
};

const hydrateFixture = async (name: SsrFixtureName) => {
    const server = await commands.renderOnServer(name);
    applyHead(server.head);
    const host = document.createElement("div");
    host.innerHTML = server.html;
    document.body.append(host);

    const warnings: unknown[][] = [];
    const errors: unknown[][] = [];
    const warnSpy = vi
        .spyOn(console, "warn")
        .mockImplementation((...args) => warnings.push(args));
    const errorSpy = vi
        .spyOn(console, "error")
        .mockImplementation((...args) => errors.push(args));

    const clientCounts: Record<string, number> = {};
    try {
        const dispose = hydrate(
            () => <SsrFixture name={name} counts={clientCounts} />,
            host,
        );
        disposers.push(dispose);
        flush();
        await settle();
    } finally {
        warnSpy.mockRestore();
        errorSpy.mockRestore();
    }
    return {
        host,
        serverCounts: server.counts,
        clientCounts,
        warnings,
        errors,
    };
};

describe("SSR hydration with JSX element props", () => {
    it("renders SideSheet JSX props once and hydrates without key misses", async () => {
        const { host, serverCounts, clientCounts, warnings, errors } =
            await hydrateFixture("side-sheet");

        expect(serverCounts).toEqual({
            headline: 1,
            backIcon: 1,
            closeIcon: 1,
            body: 1,
            actions: 1,
        });
        expect(clientCounts).toEqual({
            headline: 1,
            backIcon: 1,
            closeIcon: 1,
            body: 1,
            actions: 1,
        });
        expect(warnings).toEqual([]);
        expect(errors).toEqual([]);
        expect(
            host.querySelector('[data-testid="counted-body"]')?.textContent,
        ).toBe("Sidebar");
    });

    it("renders Dialog JSX props once and hydrates without key misses", async () => {
        const { host, serverCounts, clientCounts, warnings, errors } =
            await hydrateFixture("dialog");

        expect(serverCounts).toEqual({
            icon: 1,
            headline: 1,
            body: 1,
            actions: 1,
        });
        expect(clientCounts).toEqual({
            icon: 1,
            headline: 1,
            body: 1,
            actions: 1,
        });
        expect(warnings).toEqual([]);
        expect(errors).toEqual([]);
        expect(
            host.querySelector('[data-testid="counted-body"]')?.textContent,
        ).toBe("Your changes will be lost.");
    });

    it("hydrates Dialog without an icon slot cleanly across consecutive hydrations", async () => {
        const { host, serverCounts, clientCounts, warnings, errors } =
            await hydrateFixture("dialog-no-icon");

        expect(serverCounts).toEqual({
            headline: 1,
            body: 1,
            actions: 1,
        });
        expect(clientCounts).toEqual({
            headline: 1,
            body: 1,
            actions: 1,
        });
        expect(warnings).toEqual([]);
        expect(errors).toEqual([]);
        expect(
            host.querySelector('[data-testid="counted-body"]')?.textContent,
        ).toBe("Your changes will be lost.");
    });
});
