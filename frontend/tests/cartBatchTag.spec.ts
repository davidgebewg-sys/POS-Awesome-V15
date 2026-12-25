// @vitest-environment jsdom

import { mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h } from "vue";
import CartItemRow from "../src/posapp/components/pos/invoice/CartItemRow.vue";
import { formatBatchExpiry, isBatchExpiringSoon } from "../src/posapp/utils/batchExpiry";

const ChipStub = defineComponent({
	props: ["color"],
	setup: (props, { slots }) => () => h("b", { "data-color": props.color }, slots.default?.()),
});

const mountRow = (item: Record<string, unknown>, listeners = {}) =>
	mount(CartItemRow as any, {
		props: {
			item: { posa_row_id: "r", item_code: "1688", item_name: "Tylenol", qty: 1, has_batch_no: 1, ...item },
			visibleColumns: [{ key: "item_name" }],
			...listeners,
		},
		shallow: true,
		global: {
			mocks: { __: (v: string) => v },
			components: { VChip: ChipStub },
			stubs: { VChip: ChipStub },
		},
	});
const chip = (wrapper: any) => wrapper.get('[data-test="cart-batch-chip"]');
const text = (wrapper: any) => chip(wrapper).text().replace(/\s+/g, " ");

describe("cart batch tag", () => {
	beforeEach(() => {
		vi.useFakeTimers({ now: new Date(2026, 11, 25), toFake: ["Date"] });
		return () => vi.useRealTimers();
	});

	it("shows the batch with its expiry and opens the selector", async () => {
		const onOpenBatchSerial = vi.fn();
		const wrapper = mountRow({ batch_no: "B2", batch_no_expiry_date: "2027-09-30" }, { onOpenBatchSerial });
		expect(text(wrapper)).toContain("Batch: B2");
		expect(text(wrapper)).toContain("Exp 30 Sep 2027");
		expect(chip(wrapper).attributes("data-color")).toBe("info");
		await chip(wrapper).trigger("click");
		expect(onOpenBatchSerial).toHaveBeenCalledWith(expect.objectContaining({ batch_no: "B2" }));
	});

	it("updates when only the expiry changes and warns when it is close", async () => {
		const wrapper = mountRow({ batch_no: "B1", batch_no_expiry_date: "2027-09-30" });
		await wrapper.setProps({ item: { ...(wrapper.props() as any).item, batch_no_expiry_date: "2027-02-28" } });
		expect(text(wrapper)).toContain("Exp 28 Feb 2027");
		expect(chip(wrapper).attributes("data-color")).toBe("warning");
	});

	it("handles a missing batch, missing expiry and an expired batch", () => {
		const none = mountRow({ batch_no: null });
		expect(text(none)).toContain("Select Batch");
		expect(chip(none).attributes("data-color")).toBe("error");
		const noExpiry = mountRow({ batch_no: "B3", batch_no_expiry_date: null });
		expect(text(noExpiry)).not.toContain("Exp");
		expect(chip(noExpiry).attributes("data-color")).toBe("info");
		const expired = mountRow({ batch_no: "B0", batch_no_is_expired: true, batch_no_expiry_date: "2026-01-01" });
		expect(chip(expired).attributes("data-color")).toBe("error");
	});

	it("uses calendar months for the three-month limit", () => {
		expect(isBatchExpiringSoon("2027-03-25")).toBe(true);
		expect(isBatchExpiringSoon("2027-03-26")).toBe(false);
		expect(isBatchExpiringSoon(null)).toBe(false);
		expect(formatBatchExpiry("not a date")).toBe("");
	});
});

describe("batch window", () => {
	let onSave = vi.fn();
	const open = async (qty: number) => {
		onSave = vi.fn();
		const { default: Dialog } = await import(
			"../src/posapp/components/pos/invoice/BatchSerialSelectionDialog.vue"
		);
		const Slot = defineComponent({ setup: (_p, { slots }) => () => h("div", slots.default?.()) });
		const components = Object.fromEntries(
			["VDialog", "VCard", "VCardTitle", "VCardText", "VCardActions", "VTable", "VBtn"].map((n) => [n, Slot]),
		);
		return mount(Dialog as any, {
			props: {
				modelValue: true,
				onSave,
				item: {
					posa_row_id: "r", item_name: "Tylenol", qty, has_batch_no: 1, batch_no: "B1",
					batch_no_data: [
						{ batch_no: "B1", batch_qty: 6, expiry_date: "2027-06-30" },
						{ batch_no: "B2", batch_qty: 4, expiry_date: "2027-09-30" },
					],
				},
			},
			global: { mocks: { __: (v: string) => v }, components },
		});
	};
	const saved = (wrapper: any) => {
		wrapper.vm.$.setupState.save();
		return onSave.mock.calls[0]?.[0]?.allocations;
	};

	it("moves the whole line to the tapped batch", async () => {
		const wrapper = await open(2);
		await wrapper.findAll('[data-test="batch-option"]')[1].trigger("click");
		expect(saved(wrapper)).toEqual([{ batchNo: "B2", stockQty: 2 }]);
	});

	it("does not save when the tapped batch cannot cover the line", async () => {
		const wrapper = await open(5);
		await wrapper.findAll('[data-test="batch-option"]')[1].trigger("click");
		expect(saved(wrapper)).toBeUndefined();
		expect(wrapper.text()).toContain("4 / 5");
	});
});
