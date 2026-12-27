import { renderToString } from "react-dom/server";

import { SsrFixture, type SsrFixtureName } from "./ssr-fixtures";

export interface SsrRenderResult {
    readonly html: string;
    readonly counts: Record<string, number>;
}

export const renderFixture = (name: SsrFixtureName): SsrRenderResult => {
    const counts: Record<string, number> = {};
    const html = renderToString(<SsrFixture name={name} counts={counts} />);
    return { html, counts };
};
