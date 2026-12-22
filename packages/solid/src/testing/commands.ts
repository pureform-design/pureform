// Commands the browser tests run in Node, through Playwright.

import { fileURLToPath } from "node:url";

import solid from "@solidjs/vite-plugin";
import { createServer, type Plugin, type ViteDevServer } from "vite";
import type { BrowserCommand } from "vitest/node";

import type { SsrFixtureName } from "./ssr-fixtures";
import type { SsrRenderResult } from "./ssr-render";

const root = fileURLToPath(new URL("../..", import.meta.url));

let ssrServer: Promise<ViteDevServer> | undefined;

const getSsrServer = (): Promise<ViteDevServer> => {
    if (!ssrServer) {
        ssrServer = createServer({
            configFile: false,
            root,
            logLevel: "error",
            appType: "custom",
            cacheDir: "node_modules/.vite/ssr-test",
            server: { middlewareMode: true, hmr: false, ws: false },
            plugins: [solid({ ssr: true })],
            oxc: {},
            ssr: {
                noExternal: [/^@pureform\//],
            },
            resolve: {
                dedupe: ["solid-js", "@solidjs/web"],
            },
        });
    }
    return ssrServer;
};

// Emulated on the whole page.
const emulateReducedMotion: BrowserCommand<
    [value: "reduce" | "no-preference"]
> = (context, value) => context.page.emulateMedia({ reducedMotion: value });

const renderOnServer: BrowserCommand<[name: SsrFixtureName]> = async (
    _context,
    name,
) => {
    const server = await getSsrServer();
    const mod = (await server.ssrLoadModule("/src/testing/ssr-render.tsx")) as {
        renderFixture: (fixture: SsrFixtureName) => SsrRenderResult;
    };
    return mod.renderFixture(name);
};

export const commands = { emulateReducedMotion, renderOnServer };

/** Closes the server-rendering Vite server with the test server, so the run can exit. */
export const closeSsrServer: Plugin = {
    name: "pureform:close-ssr-server",
    async closeBundle() {
        if (!ssrServer) return;
        const server = ssrServer;
        ssrServer = undefined;
        await (await server).close();
    },
};

declare module "vitest/browser" {
    interface BrowserCommands {
        /** Emulates `prefers-reduced-motion` on the page. */
        emulateReducedMotion: (
            value: "reduce" | "no-preference",
        ) => Promise<void>;
        /** Renders a Solid SSR fixture with `renderToString`. */
        renderOnServer: (name: SsrFixtureName) => Promise<SsrRenderResult>;
    }
}
