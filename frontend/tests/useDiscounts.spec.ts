import { beforeEach, describe, expect, it, vi } from "vitest";

const toastShow = vi.fn();

vi.mock("../src/posapp/stores/toastStore", () => ({
	useToastStore: () => ({
		show: toastShow,
	}),
}));

import { useDiscounts } from "../src/posapp/composables/pos/shared/useDiscounts";

const makeContext = () => ({
	pos_profile: { currency: "USD" },
	price_list_currency: "USD",
	selected_currency: "USD",
	conversion_rate: 1,
	currency_precision: 2,
	float_precision: 4,
	forceUpdate: vi.fn(),
	calc_stock_qty: vi.fn(),
	flt(value: unknown, precision = 2) {
		const numeric = Number(value);
		if (!Number.isFinite(numeric)) {
			return 0;
		}
		return Number(numeric.toFixed(precision));
	},
});

const makeOfferItem = (overrides: Record<string, unknown> = {}) => ({
	rate: 100,
	base_rate: 100,
	price_list_rate: 100,
	base_price_list_rate: 100,
	discount_amount: 0,
	base_discount_amount: 0,
	discount_percentage: 0,
	qty: 1,
	_manual_rate_set: false,
	_manual_rate_set_from_uom: false,
	_offer_constraints: {},
	...overrides,
});

describe("useDiscounts offer price enforcement", () => {
	beforeEach(() => {
		toastShow.mockReset();
		(globalThis as any).__ = (text: string) => text;
		(globalThis as any).flt = (value: unknown, precision = 2) => {
			const numeric = Number(value);
			if (!Number.isFinite(numeric)) {
				return 0;
			}
			return Number(numeric.toFixed(precision));
		};
	});

	it("clamps rate edits to the floor derived from max discount amount", () => {
		const context = makeContext();
		const item = makeOfferItem({
			_offer_constraints: {
				max_base_discount_amount: 20,
			},
		});

		const { calcPrices } = useDiscounts();
		calcPrices(item, 60, { target: { id: "rate" } }, context);

		expect(item.base_rate).toBeCloseTo(80);
		expect(item.rate).toBeCloseTo(80);
		expect(item.base_discount_amount).toBeCloseTo(20);
		expect(item.discount_amount).toBeCloseTo(20);
		expect(item.discount_percentage).toBeCloseTo(20);
		expect(toastShow).toHaveBeenCalledWith(
			expect.objectContaining({
				title: "Rate adjusted to maximum allowed discount",
			}),
		);
	});

	it("restores previous values when discount amount exceeds offer criteria", () => {
		const context = makeContext();
		const item = makeOfferItem({
			_offer_constraints: {
				max_base_discount_amount: 20,
			},
		});

		const { calcPrices } = useDiscounts();
		calcPrices(item, 35, { target: { id: "discount_amount" } }, context);

		expect(item.base_rate).toBeCloseTo(100);
		expect(item.rate).toBeCloseTo(100);
		expect(item.base_discount_amount).toBeCloseTo(0);
		expect(item.discount_amount).toBeCloseTo(0);
		expect(toastShow).toHaveBeenCalledWith(
			expect.objectContaining({
				title: "Offer criteria exceeded",
			}),
		);
	});

	describe("profile maximum on line discounts", () => {
		const edit = (field: string, value: number, max: unknown, overrides = {}) => {
			const context: any = { ...makeContext(), ...overrides };
			context.pos_profile = { currency: "USD", posa_max_discount_allowed: max };
			const item: any = makeOfferItem({ qty: 2, _offer_constraints: undefined });
			useDiscounts().calcPrices(item, value, { target: { id: field } }, context);
			return item;
		};
		const limited = expect.objectContaining({ title: "Discount limited by POS Profile" });

		it.each(["discount_percentage", "discount_amount"])("caps %s", (field) => {
			const item = edit(field, 95, 70);
			expect(item.discount_percentage).toBeCloseTo(70);
			expect(item.discount_amount).toBeCloseTo(70);
			expect(item.rate).toBeCloseTo(30);
			expect(item.amount).toBeCloseTo(60);
			expect(toastShow).toHaveBeenCalledWith(limited);
		});

		it.each(["discount_percentage", "discount_amount"])(
			"accepts %s at the limit without a warning",
			(field) => {
				expect(edit(field, 70, 70).rate).toBeCloseTo(30);
				expect(toastShow).not.toHaveBeenCalled();
			},
		);

		it.each([0, undefined])("leaves discounts unlimited when the maximum is %s", (max) => {
			expect(edit("discount_percentage", 95, max).rate).toBeCloseTo(5);
			expect(toastShow).not.toHaveBeenCalled();
		});
	});
});
