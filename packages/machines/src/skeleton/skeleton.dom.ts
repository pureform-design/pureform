import type { Scope } from "@zag-js/core";

export const getRootId = (scope: Scope): string =>
    scope.ids?.root ?? `skeleton:${scope.id}`;
export const getPlaceholderId = (scope: Scope): string =>
    scope.ids?.placeholder ?? `skeleton:${scope.id}:placeholder`;
export const getShimmerId = (scope: Scope): string =>
    scope.ids?.shimmer ?? `skeleton:${scope.id}:shimmer`;
export const getContentId = (scope: Scope): string =>
    scope.ids?.content ?? `skeleton:${scope.id}:content`;
