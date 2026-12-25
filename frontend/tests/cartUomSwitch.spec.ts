import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/offline/index", () => ({
	isOffline: () => false,
	getCachedItemPriceForUom: vi.fn(async () => null),
}));
vi.mock("../src/posapp/stores/toastStore", () => ({ useToastStore: () => ({ show: vi.fn() }) }));

import { useStockUtils } from "../src/posapp/composables/pos/shared/useStockUtils";
import { useDiscounts } from "../src/posapp/composables/pos/shared/useDiscounts";
import { _applyItemDetailPayload } from "../src/posapp/components/pos/invoice_utils/item_updates";

const flt = (value: unknown, precision = 2) => Number((Number(value) || 0).toFixed(precision));
let uomPrices: Record<string, number | null>;

const makeContext = (): any => ({
	pos_profile: { currency: "GHS", warehouse: "Main", posa_max_discount_allowed: 70 },
	company: { default_currency: "GHS" },
	selected_currency: "GHS",
	price_list_currency: "GHS",
	conversion_rate: 1,
	currency_precision: 2,
	float_precision: 2,
	flt,
	get_price_list: () => "Retail Selling",
	calc_stock_qty: (item: any, qty: number) => (item.stock_qty = item.conversion_factor * qty),
	update_qty_limits: vi.fn(),
});
const makeItem = (): any => ({
	item_code: "1688", uom: "Piece", stock_uom: "Piece", conversion_factor: 1, qty: 2,
	item_uoms: [
		{ uom: "Piece", conversion_factor: 1 },
		{ uom: "Tab", conversion_factor: 0.05 },
		{ uom: "Set", conversion_factor: 6 },
	],
	rate: 100, base_rate: 100, price_list_rate: 100, base_price_list_rate: 100,
	discount_percentage: 0, discount_amount: 0, amount: 200,
});
const line = (item: any) => [item.uom, item.price_list_rate, item.discount_percentage, item.rate, item.amount, item.stock_qty];

describe("switching UOM in the cart", () => {
	beforeEach(() => {
		uomPrices = {};
		(globalThis as any).__ = (v: string) => v;
		(globalThis as any).flt = flt;
		(globalThis as any).frappe = {
			call: vi.fn(async ({ args }: any) => ({ message: uomPrices[args.uom] ?? null })),
		};
	});

	it("converts the price when the UOM has none of its own, there and back", async () => {
		const [item, context, { calcUom }] = [makeItem(), makeContext(), useStockUtils()];
		await calcUom(item, "Tab", context);
		expect(line(item)).toEqual(["Tab", 5, 0, 5, 10, 0.1]);
		await calcUom(item, "Set", context);
		expect(line(item)).toEqual(["Set", 600, 0, 600, 1200, 12]);
		await calcUom(item, "Piece", context);
		expect(line(item)).toEqual(["Piece", 100, 0, 100, 200, 2]);
	});

	it("uses the UOM's own price when there is one", async () => {
		uomPrices = { Tab: 6, Piece: 100 };
		const [item, context, { calcUom }] = [makeItem(), makeContext(), useStockUtils()];
		await calcUom(item, "Tab", context);
		expect(line(item)).toEqual(["Tab", 6, 0, 6, 12, 0.1]);
		await calcUom(item, "Piece", context);
		expect(line(item)).toEqual(["Piece", 100, 0, 100, 200, 2]);
	});

	it.each([
		["converted", {}, 5, 4.5],
		["own", { Tab: 6, Piece: 100 }, 6, 5.4],
	])("keeps the cashier's discount on a %s price", async (_name, prices, list, rate) => {
		uomPrices = prices as any;
		const [item, context, { calcUom }] = [makeItem(), makeContext(), useStockUtils()];
		const discount = (pct: number) =>
			useDiscounts().calcPrices(item, pct, { target: { id: "discount_percentage" } }, context);
		discount(10);
		await calcUom(item, "Tab", context);
		expect(line(item)).toEqual(["Tab", list, 10, rate, flt(rate * 2), 0.1]);
		await calcUom(item, "Piece", context);
		expect(line(item)).toEqual(["Piece", 100, 10, 90, 180, 2]);
		discount(0);
		await calcUom(item, "Tab", context);
		expect(line(item)).toEqual(["Tab", list, 0, list, list * 2, 0.1]);
	});

	it("ignores a late reply for the old UOM and batch", async () => {
		const [item, context, { calcUom }] = [makeItem(), makeContext(), useStockUtils()];
		await calcUom(item, "Tab", context);
		Object.assign(item, { batch_no: "B2", _batch_serial_assignment_source: "manual" });
		_applyItemDetailPayload(
			context,
			item,
			{
				uom: "Piece", stock_uom: "Piece", conversion_factor: 1, item_uoms: item.item_uoms,
				batch_no: "B1", has_batch_no: 1, actual_qty: 10, price_list_rate: 100, discount_percentage: 0,
			},
			{ forceUpdate: true },
		);
		expect(line(item)).toEqual(["Tab", 5, 0, 5, 10, 0.1]);
		expect([item.batch_no, item.conversion_factor]).toEqual(["B2", 0.05]);
	});
});
