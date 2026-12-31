import { createService } from "@pureform/fsm-core";
import { describe, expect, it, vi } from "vitest";

import { createApi, machine } from "./index";

describe("avatar machine", () => {
    it("transitions from loading to loaded or error and resets on src change", () => {
        const onStatusChange = vi.fn();
        const service = createService(machine, {
            props: {
                id: "av",
                onStatusChange,
            },
        });
        service.start();

        expect(createApi(service).status).toBe("loading");
        expect(createApi(service).loaded).toBe(false);

        createApi(service).setLoaded();
        expect(createApi(service).status).toBe("loaded");
        expect(createApi(service).loaded).toBe(true);
        expect(onStatusChange).toHaveBeenLastCalledWith({ status: "loaded" });

        createApi(service).setSrcChange();
        expect(createApi(service).status).toBe("loading");
        expect(createApi(service).loaded).toBe(false);

        createApi(service).setError();
        expect(createApi(service).status).toBe("error");
        expect(createApi(service).loaded).toBe(false);
        expect(onStatusChange).toHaveBeenLastCalledWith({ status: "error" });

        createApi(service).setSrc("https://example.com/avatar.png");
        expect(createApi(service).status).toBe("loading");
        expect(createApi(service).loaded).toBe(false);

        createApi(service).setLoaded();
        expect(createApi(service).status).toBe("loaded");

        createApi(service).setSrc(undefined);
        expect(createApi(service).status).toBe("loading");
        expect(createApi(service).loaded).toBe(false);

        service.stop();
    });
});
