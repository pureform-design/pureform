// The Query layer: every read the app makes, declared once as typed queryOptions.
// Route loaders prefetch these and components read them with useQuery.
import type { FetchQueryOptions } from "@tanstack/solid-query";
import { QueryClient, queryOptions } from "@tanstack/solid-query";

import {
    getCategories,
    getOverview,
    getTransactions,
} from "./budget-functions";
import { getSettings } from "./settings-functions";

// The settings are shell state every page reads. After initial read from the
// cookie, the browser updates them in the cache and cookie together.
export const settingsQuery = () =>
    queryOptions({
        queryKey: ["settings"],
        queryFn: () => getSettings(),
        staleTime: Infinity,
    });

// The budget app's reads, all under `budget`: its mutations invalidate that key.
export const budgetOverviewQuery = () =>
    queryOptions({
        queryKey: ["budget", "overview"],
        queryFn: () => getOverview(),
    });

export const budgetCategoriesQuery = () =>
    queryOptions({
        queryKey: ["budget", "categories"],
        queryFn: () => getCategories(),
    });

export const budgetTransactionsQuery = () =>
    queryOptions({
        queryKey: ["budget", "transactions"],
        queryFn: () => getTransactions(),
    });

export function createQueryClient() {
    return new QueryClient({
        defaultOptions: {
            queries: {
                staleTime: 30_000,
            },
        },
    });
}

// Fire-and-forget prefetch hint for route loaders.
export function prefetch(
    queryClient: QueryClient,
    options: FetchQueryOptions<any, any, any, any>,
) {
    void queryClient.prefetchQuery(options);
}
