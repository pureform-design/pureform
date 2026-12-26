// A component export as a binding declares it: binding-core's props through `Omit`, and its own.

import type {
    FixtureProps,
    InvalidKindProps,
    NonEditableBareProps,
    RejectedTagProps,
} from "./binding-core/props";
import type { DomProps } from "./dom/props";

export declare const Fixture: (
    props: Omit<FixtureProps, "never"> & DomProps,
) => unknown;

export declare const RejectedTag: (props: RejectedTagProps) => unknown;
export declare const InvalidKind: (props: InvalidKindProps) => unknown;
export declare const NonEditableBare: (props: NonEditableBareProps) => unknown;
