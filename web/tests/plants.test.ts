import assert from "node:assert/strict";
import test from "node:test";
import { byCrop, byMonth, check, fromCsv, newestFirst, notYetSaved, parseAcres, parseDate, toCsv, totalAcres, yearsIn } from "../src/plants.ts";
import type { NewPlanting } from "../src/plants.ts";

const list: NewPlanting[] = [
  { plantType: "Corn", date: "2026-03-05", acres: 0.1 },
  { plantType: "corn", date: "2025-03-09", acres: 0.2 },
  { plantType: 'Beans, "bush"', date: "2026-05-01", acres: 12.5 },
];

test("dates must exist", () => {
  assert.equal(parseDate("2026-5-3"), "2026-05-03");
  assert.equal(parseDate("5/3/2026"), "2026-05-03");
  assert.equal(parseDate("2024-02-29"), "2024-02-29");
  for (const bad of ["2026-02-29", "2026-13-01", "26-01-01", "soon", ""]) assert.equal(parseDate(bad), null, bad);
});

test("acres must be a number above zero", () => {
  assert.equal(parseAcres("12.5"), 12.5);
  assert.equal(parseAcres(" 1,200 "), 1200);
  assert.equal(parseAcres(".5"), 0.5);
  for (const bad of ["0", "-3", "1e5", "12 acres", "1,2", ".", "", "Infinity"]) assert.equal(parseAcres(bad), null, bad);
});

test("every bad field gets its own message", () => {
  const result = check({ plantType: "  ", date: "2026-02-30", acres: "lots" });
  assert.ok(!result.ok);
  assert.deepEqual(Object.keys(result.errors), ["plantType", "date", "acres"]);
  assert.deepEqual(check({ plantType: " Sweet   corn ", date: "2026-03-05", acres: "4" }),
    { ok: true, value: { plantType: "Sweet corn", date: "2026-03-05", acres: 4 } });
});

test("totals", () => {
  assert.equal(totalAcres(list), 12.8);
  assert.deepEqual(byCrop(list), [{ label: 'Beans, "bush"', acres: 12.5 }, { label: "Corn", acres: 0.3 }]);
  assert.equal(byMonth(list)[2]?.acres, 0.3);
  assert.deepEqual(yearsIn(list), ["2026", "2025"]);
  assert.equal(newestFirst(list)[0]?.date, "2026-05-01");
});

test("CSV survives a round trip", () => {
  assert.deepEqual(fromCsv(toCsv(list)), { plantings: list, badRows: [] });
});

test("reads files from main.py and reports bad rows", () => {
  const file = "\uFEFFplant_type,planting_date,amount_planted\r\nCorn,2026-03-05,10.0\r\n\r\nWheat,someday,4\r\n";
  assert.deepEqual(fromCsv(file), { plantings: [{ plantType: "Corn", date: "2026-03-05", acres: 10 }], badRows: [4] });
  assert.throws(() => fromCsv("name,when\nCorn,2026-03-05"), /plant_type/);
  assert.throws(() => fromCsv(""));
});

test("importing the same file twice adds nothing", () => {
  assert.deepEqual(notYetSaved(list, list), []);
  assert.equal(notYetSaved([...list, list[0]!], list).length, 1);
});
