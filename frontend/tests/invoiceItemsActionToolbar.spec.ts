// @vitest-environment jsdom

import { describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { h } from "vue";

const mountToolbar = async (counterGrid: boolean) => {
	vi.stubGlobal("__", (value: string) => value);
	const { default: Toolbar } = await import(
		"../src/posapp/components/pos/invoice/InvoiceItemsActionToolbar.vue"
	);
	return mount(Toolbar, {
		props: { counterGrid },
		global: {
			components: {
				VIcon: () => h("i"),
				VBtn: (_: unknown, { slots }: any) => h("button", slots.default?.()),
				VTextField: () => h("input", { "data-testid": "cart-filter" }),
			},
		},
	});
};

describe("InvoiceItemsActionToolbar", () => {
	it("guides Counter Grid users to the row search instead of an inert filter", async () => {
		const wrapper = await mountToolbar(true);
		expect(wrapper.find('[data-testid="cart-filter"]').exists()).toBe(false);
		const guide = wrapper.get('[data-testid="counter-grid-search-guide"]');
		expect(guide.text()).toContain("search box in the row below");
		expect(guide.get("kbd").text()).toBe("Enter");
		expect(wrapper.text()).toContain("Table options");
	});

	it("keeps the cart filter in the Classic layout", async () => {
		const wrapper = await mountToolbar(false);
		expect(wrapper.find('[data-testid="cart-filter"]').exists()).toBe(true);
		expect(wrapper.find('[data-testid="counter-grid-search-guide"]').exists()).toBe(false);
	});
});
