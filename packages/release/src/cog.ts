import { dirname } from "node:path";

/** The Hatsu versioning group that versions every core package together. */
export const CORE_PACKAGE = "core";

export interface ReleaseGroup {
    name: string;
    path: string;
    include: string[];
}

interface HatsuLockGroup {
    versionSource?: string;
    trigger?: {
        from?: string;
        include?: string[];
    };
}

interface HatsuLock {
    config?: {
        versioning?: {
            groups?: Record<string, HatsuLockGroup>;
        };
    };
}

/**
 * Reads `config.versioning.groups` from `hatsu.config.lock.json`: each group's
 * name, directory path (derived from `versionSource`), and `trigger.include` globs.
 */
export function parseHatsuGroups(json: string): ReleaseGroup[] {
    const parsed = JSON.parse(json) as HatsuLock;
    const groups = parsed.config?.versioning?.groups ?? {};
    return Object.entries(groups).map(([name, group]) => ({
        name,
        path: group.versionSource ? dirname(group.versionSource) : ".",
        include: group.trigger?.include ?? [],
    }));
}

/**
 * The directories of the core's packages, from its `include` globs (each one
 * `<dir>/**`). Throws when a glob has another shape.
 */
export function corePackagesPaths(packages: readonly ReleaseGroup[]): string[] {
    const corePackage = packages.find((entry) => entry.name === CORE_PACKAGE);
    if (!corePackage)
        throw new Error(`hatsu.config.lock.json has no ${CORE_PACKAGE} group`);
    return corePackage.include.map((glob) => {
        const match = /^(.+)\/\*\*$/.exec(glob);
        if (!match?.[1]) {
            throw new Error(
                `${CORE_PACKAGE} includes "${glob}"; use "<package dir>/**"`,
            );
        }
        return match[1];
    });
}
