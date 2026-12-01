import assert from "node:assert/strict";
import { test } from "node:test";
import { csvCell, makeCsv, exportColumns } from "./staff-csv.ts";

test("neutralizes spreadsheet formulas, including whitespace and control prefixes", () => {
  for (const prefix of ["=", "+", "-", "@", " = ", "\t=", "\r+", "\n@", "\u0000=", "\uFEFF="]) {
    assert.ok(csvCell(prefix + "SUM(A1)").startsWith("\"'"), prefix);
  }
  assert.equal(csvCell("\tplain"), "\"'\tplain\"");
  assert.equal(csvCell("a=b"), '"a=b"');
});

test("escapes CSV delimiters and preserves multiline and Unicode text", () => {
  assert.equal(csvCell('Dubai, "LLC"\r\nمرحبا'), '"Dubai, ""LLC""\r\nمرحبا"');
  assert.equal(csvCell(null), '""');
  assert.equal(csvCell(undefined), '""');
  assert.equal(csvCell(250000), '"250000"');
  assert.equal(makeCsv(["Company", "Email"], [["أعمال", "a@example.test"]]),
    '\uFEFF"Company","Email"\r\n"أعمال","a@example.test"\r\n');
});

test("export column lists do not expose notes or private technical fields", () => {
  for (const columns of Object.values(exportColumns)) {
    assert.doesNotMatch(columns.join(" "), /notes|owner.hash|screening|password|consent/i);
  }
});
