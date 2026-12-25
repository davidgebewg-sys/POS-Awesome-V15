// @vitest-environment jsdom

import { createPinia, setActivePinia } from "pinia";
import { mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, ref } from "vue";

vi.mock("vuetify", async (load) => ({
	...(await load<any>()),
	useDisplay: () => ({ width: ref(1366), smAndDown: ref(false), mdAndDown: ref(false), xs: ref(false), mobile: ref(false) }),
}));

const item = { posa_row_id: "row-1", item_code: "1688", item_name: "Tylenol", qty: 1 };

const mountTable = async (counterGrid: boolean) => {
	const { default: ItemsTable } = await import(
		"../src/posapp/components/pos/invoice/ItemsTable.vue"
	);
	const noop = () => undefined;
	const props: Record<string, unknown> = {
		counterGrid,
		headers: [{ title: "Name", key: "item_name" }],
		pos_profile: { name: "Retail - Bawaleshie" },
		stock_settings: {},
		isNumber: noop,
	};
	for (const name of [
		"formatFloat", "formatCurrency", "currencySymbol", "setFormatedQty", "setFormatedCurrency",
		"calcPrices", "calcUom", "setSerialNo", "setBatchQty", "validateDueDate", "removeItem",
		"subtractOne", "addOne", "toggleOffer", "changePriceListRate", "isNegative",
	])
		props[name] = noop;
	const { useInvoiceStore } = await import("../src/posapp/stores/invoiceStore");
	useInvoiceStore().setItems([{ ...item }]);
	const TableStub = defineComponent({
		props: { items: { type: Array, default: () => [] } },
		setup: (table, { slots }) => () =>
			h("table", (table.items as any[]).filter((row) => row.item_code).map((row) => slots.item?.({ item: row }))),
	});
	return mount(ItemsTable as any, {
		props,
		shallow: true,
		global: {
			mocks: { __: (v: string) => v },
			components: { VDataTableVirtual: TableStub },
			stubs: { VDataTableVirtual: TableStub, CartItemRow: false },
		},
	});
};

const NAME_CELL = 'td[data-column-key="item_name"]';
const HISTORY_BUTTON = ".posa-cart-table__expand-btn";
const historyOpen = (wrapper: any) =>
	wrapper.findComponent({ name: "ItemSalesHistoryModal" }).props("modelValue");

describe("cart line clicks", () => {
	beforeEach(() => {
		window.matchMedia = (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as any;
		vi.stubGlobal("__", (value: string) => value);
		vi.stubGlobal("frappe", { datetime: { nowdate: () => "2026-12-25" }, session: { user: "x" }, _: (v: string) => v });
		setActivePinia(createPinia());
	});

	it("only selects the line in Counter Grid, leaving history to its button", async () => {
		const wrapper = await mountTable(true);
		await wrapper.get(NAME_CELL).trigger("click");
		expect(historyOpen(wrapper)).toBe(false);
		await wrapper.get(HISTORY_BUTTON).trigger("click");
		expect(historyOpen(wrapper)).toBe(true);
	});

	it("still opens history from a click in the Classic layout", async () => {
		const wrapper = await mountTable(false);
		await wrapper.get(NAME_CELL).trigger("click");
		expect(historyOpen(wrapper)).toBe(true);
	});
});
