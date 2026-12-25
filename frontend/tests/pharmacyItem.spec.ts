import { describe, expect, it } from "vitest";

import {
	cleanPharmacyText,
	filterPharmacySearchItems,
	pharmacySearchFieldValue,
	projectPackLooseStock,
	pieceStockLevel,
	pieceStockParts,
	projectPieceStock,
	resolvePackLabel,
} from "../src/posapp/utils/pharmacyItem";

describe("pharmacy item projections", () => {
	it("removes legacy control characters and sentinel values", () => {
		expect(cleanPharmacyText(" Rack\u0000 A-12\n")).toBe("Rack A-12");
		expect(cleanPharmacyText("N/A")).toBe("");
	});

	it("uses the legacy pack label before units-per-pack fallback", () => {
		expect(
			resolvePackLabel({
				retailmind_old_pos_pack: "100'S",
				retailmind_units_per_pack: 20,
			}),
		).toBe("100'S");
		expect(
			resolvePackLabel({
				retailmind_units_per_pack: 20,
				stock_uom: "Nos",
			}),
		).toBe("20 Nos");
	});

	it("derives whole packs and loose Nos only from authoritative compatible stock", () => {
		expect(
			projectPackLooseStock({
				actual_qty: 121,
				stock_uom: "Nos",
				retailmind_units_per_pack: 20,
			}),
		).toEqual({
			canSplit: true,
			packQty: 6,
			looseQty: 1,
			availableQty: 121,
			uom: "Nos",
		});
		expect(
			projectPackLooseStock({
				actual_qty: -2,
				stock_uom: "Nos",
				retailmind_units_per_pack: 20,
			}),
		).toEqual({
			canSplit: false,
			packQty: null,
			looseQty: null,
			availableQty: -2,
			uom: "Nos",
		});
	});

	it.each([
		[48, "Unit/Tab", 25, 1, "Piece", 23],
		[50, "Unit/Tab", 25, 2, "Piece", 0],
		[23, "Unit/Tab", 25, 0, "Piece", 23],
		[0, "Unit/Tab", 25, 0, "Piece", 0],
		[3, "Unit/Tab", 1, 3, "Piece", 0],
		[-5, "Unit/Tab", 25, -5, "Unit/Tab", 0],
		[7, "Unit/Tab", null, 7, "Unit/Tab", 0],
	])("shows %s %s (pack %s) in pieces", (qty, uom, pack, whole, shown, loose) => {
		const item = {
			actual_qty: qty,
			stock_uom: uom,
			item_uoms: [
				{ uom, conversion_factor: 1 },
				...(pack ? [{ uom: "Piece", conversion_factor: pack }] : []),
			],
		};
		expect(projectPieceStock(item)).toMatchObject({
			qty: whole,
			uom: shown,
			looseQty: loose,
		});
	});

	it("handles piece-stocked items and cached conversions", () => {
		const uoms = [
			{ uom: "Piece", conversion_factor: 1 },
			{ uom: "Unit/Tab", conversion_factor: 0.333333333 },
		];
		const piece = { stock_uom: "Piece", item_uoms: uoms };
		expect(projectPieceStock({ ...piece, actual_qty: 4 })).toMatchObject({ qty: 4, uom: "Piece", looseQty: 0 });
		expect(projectPieceStock({ ...piece, actual_qty: 2.666666667 })).toMatchObject({ qty: 2, looseQty: 2 });
		expect(
			projectPieceStock({ available_qty: 33, stock_uom: "Unit/Tab", item_uoms: [{ uom: "Unit/Tab", conversion_factor: 1 }] }, [
				{ uom: "Piece", conversion_factor: 16 },
			]),
		).toMatchObject({ qty: 2, uom: "Piece", looseQty: 1 });
	});

	it.each([
		[80, "5 Pieces", "in"],
		[28, "1 Piece and 12 Units/Tabs", "in"],
		[17, "1 Piece and 1 Unit/Tab", "in"],
		[8, "8 Units/Tabs", "loose"],
		[1, "1 Unit/Tab", "loose"],
		[0, "0 Piece", "none"],
		[-5, "-5 Unit/Tab", "none"],
	])("labels %i tabs in packs of 16 as %s (%s)", (actual_qty, label, level) => {
		const stock = projectPieceStock({
			actual_qty,
			stock_uom: "Unit/Tab",
			item_uoms: [{ uom: "Piece", conversion_factor: 16 }],
		});
		expect(
			pieceStockParts(stock)
				.map((part) => `${part.qty} ${part.uom}`)
				.join(" and "),
		).toBe(label);
		expect(pieceStockLevel(stock)).toBe(level);
	});

	it("keeps items without a Unit/Tab setup in pieces", () => {
		const stock = projectPieceStock({ actual_qty: 9, stock_uom: "Piece" });
		expect(pieceStockParts(stock)).toEqual([{ qty: 9, uom: "Pieces" }]);
		expect(pieceStockLevel(stock)).toBe("in");
	});

	it("builds field-specific searchable pharmacy text", () => {
		const item = {
			item_code: "AI167",
			item_name: "PANADOL TAB 500MG",
			brand: "GSK",
			retailmind_old_pos_generic_name: "PARACETAMOL",
		};
		expect(pharmacySearchFieldValue(item, "generic")).toBe("paracetamol");
		expect(pharmacySearchFieldValue(item, "all")).toContain(
			"panadol tab 500mg",
		);
	});

	it("uses one visible result set for field and zero-stock filters", () => {
		const items = [
			{
				item_code: "IN-STOCK",
				brand: "GSK",
				is_stock_item: 1,
				actual_qty: 4,
			},
			{
				item_code: "ZERO-STOCK",
				brand: "GSK",
				is_stock_item: 1,
				actual_qty: 0,
			},
			{
				item_code: "SERVICE",
				brand: "OTHER",
				is_stock_item: 0,
				actual_qty: 0,
			},
		];

		expect(
			filterPharmacySearchItems(items, {
				searchTerm: "gsk",
				searchField: "company",
			}),
		).toEqual([items[0]]);
		expect(
			filterPharmacySearchItems(items, {
				searchTerm: "gsk",
				searchField: "company",
				includeZeroStock: true,
			}),
		).toEqual([items[0], items[1]]);
	});
});
