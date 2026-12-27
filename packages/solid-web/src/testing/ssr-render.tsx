import { generateHydrationScript, renderToString } from "@solidjs/web";

import { SsrFixture, type SsrFixtureName } from "./ssr-fixtures";

export interface SsrRenderResult {
    readonly html: string;
    readonly head: string;
    readonly counts: Record<string, number>;
}

export const renderFixture = (name: SsrFixtureName): SsrRenderResult => {
    const counts: Record<string, number> = {};
    const html = renderToString(() => (
        <SsrFixture name={name} counts={counts} />
    ));
    return {
        html,
        head: `<script>delete window._$HY</script>${generateHydrationScript()}`,
        counts,
    };
};
