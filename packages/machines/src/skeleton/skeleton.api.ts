import type { SkeletonApi, SkeletonService } from "./skeleton.types";

/** Creates the portable, platform-agnostic semantic API for a skeleton service. */
export function createSkeletonApi(service: SkeletonService): SkeletonApi {
    return {
        loading: service.context.get("loading"),
        label: service.prop("label"),
        setLoading(next) {
            service.send({ type: "LOADING.SET", loading: next });
        },
        toggleLoading() {
            service.send({ type: "LOADING.TOGGLE" });
        },
    };
}
