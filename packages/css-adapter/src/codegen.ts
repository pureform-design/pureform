// The CSS adapter's codegen, which `@pureform/generate` loads for the `css` target: a
// `ClassFactory` module per component with its classes written out, and the stylesheet for
// those components. The bundler plugin (`@pureform/bundler`) and `pureform generate` run it.

import type { CoreConfig } from "@pureform/core/types";
import {
    collectCssIconManifest,
    instanceSpringVars,
} from "@pureform/css-lowering";
import { defineCodegen, narrowConfig } from "@pureform/generate";
import type {
    CodegenContext,
    ComponentModule,
    TokenPruning,
    VariantUsage,
} from "@pureform/generate";

import { manifestOf } from "./classes";
import { factoryModule, tokenVars } from "./codegen/factory";
import { themeAttributeOf } from "./options";
import type { CssOptions } from "./options";
import { compileCss } from "./stylesheet";

export { classExpression, factoryModule, tokenVars } from "./codegen/factory";
export type { FactoryModuleInput } from "./codegen/factory";

/** The CSS target's build options: the stylesheet's (`compileCss`'s). `classPrefix` names the
 *  classes and `prefix` the instance tokens' vars, in the factories too. */
export type CssCodegenOptions = CssOptions;

/** The stylesheet's file, relative to `.pureform/`. */
export const STYLESHEET_FILE = "styles.css";

/** The config with only the given components, in that order, each narrowed to the variant
 *  values a pruned build uses, and the themes and tokens it leaves out (`narrowConfig` from
 *  `@pureform/generate`). */
export const subsetConfig = (
    config: CoreConfig,
    components: readonly string[],
    variants?: VariantUsage,
    pruning?: TokenPruning,
): CoreConfig => narrowConfig(config, components, variants, pruning);

/** `web/<name>.ts` for each of the context's components: its `ClassFactory`, classed as the
 *  stylesheet names them. Other web adapters over this stylesheet reuse it. */
export const componentModules = (
    context: CodegenContext<
        Pick<CssOptions, "classPrefix" | "prefix" | "tokenPrefix">
    >,
): ComponentModule[] =>
    context.components.map((name) => {
        const spec = context.config.components[name]!;
        return {
            name,
            path: `web/${name}.ts`,
            contents: factoryModule({
                name,
                manifest: manifestOf(spec, context.options),
                vars: tokenVars(name, spec, context.options.prefix),
                springs: instanceSpringVars(
                    context.shape(name).springs,
                    context.options.tokenPrefix,
                ),
            }),
        };
    });

/** The CSS adapter's codegen: `web/<name>.ts` per component, and `styles.css` for them. The
 *  registry scopes named themes with the stylesheet's `themeAttribute`. */
export const codegen = defineCodegen<CssCodegenOptions>({
    name: "css",
    platform: "web",
    codegen: (context) => {
        const subset = subsetConfig(
            context.config,
            context.components,
            context.variants,
            context.pruning,
        );
        const cssIcons = collectCssIconManifest(subset);
        return {
            components: componentModules(context),
            files: [
                {
                    path: STYLESHEET_FILE,
                    contents: compileCss(subset, context.options),
                },
            ],
            themeAttribute: themeAttributeOf(context.options),
            vars: {
                prefix: context.options.prefix,
                tokenPrefix: context.options.tokenPrefix,
            },
            ...(cssIcons ? { cssIcons } : {}),
        };
    },
});

export default codegen;
