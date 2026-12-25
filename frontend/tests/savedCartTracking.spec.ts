import { beforeEach, describe, expect, it, vi } from "vitest";

const offline = vi.hoisted(() => ({ isOffline: vi.fn(() => false) }));
vi.mock("../src/offline/index", () => ({ ...offline, saveCustomerBalance: vi.fn() }));
vi.mock("../src/posapp/stores/toastStore", () => ({ useToastStore: () => ({ show: vi.fn() }) }));

import { load_invoice } from "../src/posapp/components/pos/invoice_utils/loader";
import { useBatchSerial } from "../src/posapp/composables/pos/shared/useBatchSerial";

const batches = [
	{ batch_no: "LATE", batch_qty: 24, expiry_date: "2099-09-30", is_expired: false },
	{ batch_no: "EARLY", batch_qty: 6, expiry_date: "2099-06-30", is_expired: false },
];
const uoms = [{ uom: "Unit/Tab", conversion_factor: 1 }, { uom: "Piece", conversion_factor: 24 }];
const flt = (v: unknown, p = 2) => Number(Number(v || 0).toFixed(p));
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const makeContext = (): any => {
	const context: any = {
		pos_profile: { name: "Retail - Bawaleshie", posa_auto_set_batch: 1, currency: "GHS" },
		items: [], packed_items: [], invoiceTypes: [], delivery_charges: [], flt, currency_precision: 2,
		clear_invoice: vi.fn(), eventBus: { emit: vi.fn() }, toastStore: { show: vi.fn() },
	};
	context.set_batch_qty = (item: any, value: any, update: boolean) =>
		useBatchSerial().setBatchQty(item, value, update, context);
	return context;
};
const cart = (item = {}, doc = {}) => ({
	customer: "C", packed_items: [],
	items: [{ item_code: "1688", item_name: "Tylenol", posa_row_id: "r1", qty: 1, uom: "Piece", rate: 45, price_list_rate: 50, discount_percentage: 10, ...item }],
	...doc,
});

describe("saved cart batch and UOM details", () => {
	let call: any;
	beforeEach(() => {
		offline.isOffline.mockReturnValue(false);
		call = vi.fn(async () => ({
			message: [{ posa_row_id: "r1", item_code: "1688", has_batch_no: 1, batch_no_data: batches, item_uoms: uoms, price_list_rate: 99 }],
		}));
		Object.assign(globalThis as any, {
			__: (v: string) => v, flt, frappe: { call, datetime: { nowdate: () => "2026-12-25" } },
		});
	});

	it("restores UOMs and picks the earliest expiry, leaving the saved price alone", async () => {
		const context = makeContext();
		await load_invoice(context, cart());
		await flush();
		expect(context.items[0]).toMatchObject({
			has_batch_no: 1, item_uoms: uoms, batch_no: "EARLY", batch_no_expiry_date: "2099-06-30",
			uom: "Piece", rate: 45, price_list_rate: 50, discount_percentage: 10,
		});
	});

	it("keeps the batch saved on the cart", async () => {
		const context = makeContext();
		await load_invoice(context, cart({ batch_no: "LATE" }));
		await flush();
		expect(context.items[0]).toMatchObject({ batch_no: "LATE", batch_no_expiry_date: "2099-09-30", rate: 45 });
	});

	it("does nothing offline or for a return against an invoice", async () => {
		await load_invoice(makeContext(), cart({}, { is_return: 1, return_against: "SINV-1" }));
		offline.isOffline.mockReturnValue(true);
		await load_invoice(makeContext(), cart());
		await flush();
		expect(call).not.toHaveBeenCalled();
	});

	it("does not touch the next sale if the reply is late", async () => {
		const context = makeContext();
		await load_invoice(context, cart());
		context.items = [{ item_code: "2634", posa_row_id: "r2" }];
		await flush();
		expect(context.items).toEqual([{ item_code: "2634", posa_row_id: "r2" }]);
	});
});
