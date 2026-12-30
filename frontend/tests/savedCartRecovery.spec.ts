// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { defineComponent, h } from "vue";
import SavedCartRecovery from "../src/posapp/components/pos/invoice/SavedCartRecovery.vue";

const ClosableAlert = defineComponent({
	props: { closable: Boolean },
	emits: ["click:close"],
	setup(props, { slots, emit }) {
		return () =>
			h("section", { class: "v-alert" }, [
				slots.default?.(),
				props.closable &&
					h("div", { class: "v-alert__close" }, [
						h("button", { onClick: () => emit("click:close") }),
					]),
			]);
	},
});

describe("saved cart selection", () => {
	it("shows the saved sale, emits its key and disables adoption over an active cart", async () => {
		const recover = vi.fn(),
			refresh = vi.fn();
		const wrapper = mount(SavedCartRecovery, {
			props: {
				candidates: [
					{
						key: "internal-key",
						snapshot: {
							version: 1,
							scope: {} as any,
							saved_at: "2026-11-10T08:00:00Z",
							invoice: {
								customer_name: "Alice",
								currency: "PKR",
								grand_total: 60,
								items: [{}],
							},
						},
					},
				],
				warning: "",
				busy: false,
				hasItems: false,
				onRecover: recover,
				onRefresh: refresh,
			},
			global: {
				components: {
					VAlert: defineComponent({
						setup(_, { slots }) {
							return () => h("section", slots.default?.());
						},
					}),
					VBtn: defineComponent({
						props: ["disabled"],
						setup(props, { slots, attrs }) {
							return () =>
								h(
									"button",
									{ ...attrs, disabled: props.disabled },
									slots.default?.(),
								);
						},
					}),
				},
			},
		});
		expect(wrapper.text()).toContain("Alice");
		expect(wrapper.text()).toContain("PKR 60");
		expect(wrapper.text()).not.toContain("internal-key");
		expect(
			wrapper.findAll("button")[0]!.attributes("disabled"),
			wrapper.html(),
		).toBeUndefined();
		await wrapper.findAll("button")[0]!.trigger("click");
		expect(recover).toHaveBeenCalledWith("internal-key");
		await wrapper.setProps({ hasItems: true });
		expect(
			wrapper.findAll("button")[0]!.attributes("disabled"),
		).toBeDefined();
		await wrapper.findAll("button")[1]!.trigger("click");
		expect(refresh).toHaveBeenCalledOnce();
		await wrapper.setProps({ busy: true });
		expect(
			wrapper
				.findAll("button")
				.every((button) => button.attributes("disabled") !== undefined),
		).toBe(true);
	});

	it("hides saved carts with the close button, keeps them stored and still offers newer ones", async () => {
		localStorage.clear();
		localStorage.setItem("cart-a", "saved cart");
		const candidate = (key: string, saved_at: string) => ({
			key,
			snapshot: {
				version: 1 as const,
				scope: {} as any,
				saved_at,
				invoice: { customer_name: key, items: [{}] },
			},
		});
		const props = {
			candidates: [candidate("cart-a", "2026-12-26T20:16:21Z")],
			warning: "",
			busy: false,
			hasItems: false,
		};
		const options = { props, global: { components: { VAlert: ClosableAlert, VBtn: defineComponent({ setup: (_, { slots }) => () => h("button", slots.default?.()) }) } } };
		const wrapper = mount(SavedCartRecovery, options);
		expect(wrapper.text()).toContain("cart-a");
		await wrapper.get(".v-alert__close button").trigger("click");
		expect(wrapper.find(".v-alert").exists()).toBe(false);
		expect(localStorage.getItem("cart-a")).toBe("saved cart");

		// Still hidden after a reload, but a newer save is offered again.
		const reloaded = mount(SavedCartRecovery, options);
		expect(reloaded.find(".v-alert").exists()).toBe(false);
		await reloaded.setProps({
			candidates: [...props.candidates, candidate("cart-b", "2026-12-30T10:00:00Z")],
		});
		expect(reloaded.text()).toContain("cart-b");
		expect(reloaded.text()).not.toContain("cart-a");
		await reloaded.get(".v-alert__close button").trigger("click");
		await reloaded.setProps({ candidates: [candidate("cart-a", "2026-12-31T10:00:00Z")] });
		expect(reloaded.text()).toContain("cart-a");
	});
});
