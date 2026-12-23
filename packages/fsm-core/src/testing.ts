// Pure-Node headless test harness for @pureform/fsm-core.

import { createPartRegistry } from "./part-registry";
import { createService } from "./runtime";
import type { Machine, MachineProps, MachineSchema, SchemaHost } from "./types";

/** Creates and starts a headless FSM service with optional custom host capabilities. */
export function createTestMachine<T extends MachineSchema>(
    machine: Machine<T>,
    props: MachineProps<T> = {},
    host: Partial<SchemaHost<T>> = {},
) {
    const parts = createPartRegistry();
    const service = createService(machine, {
        props,
        host,
        parts,
    });
    service.start();
    return { service, host, parts };
}
