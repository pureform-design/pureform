// Client-side budget store operations for the SPA demo.

import type { TransactionInput } from "./budget";
import {
    deleteTransaction as remove,
    listCategories,
    listTransactions,
    overview,
    resetStore,
    saveTransaction as save,
    setBudget,
} from "./budget-store";

export async function getOverview() {
    return overview();
}

export async function getCategories() {
    return listCategories();
}

export async function getTransactions() {
    return listTransactions();
}

export async function saveTransaction(input: TransactionInput) {
    return save(input);
}

export async function deleteTransaction(id: string) {
    return remove(id);
}

export async function setCategoryBudget(input: {
    categoryId: string;
    budget: number;
}) {
    return setBudget(input.categoryId, input.budget);
}

export async function resetBudget() {
    resetStore();
}
