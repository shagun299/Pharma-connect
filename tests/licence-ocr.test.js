import test from "node:test";
import assert from "node:assert/strict";
import { parseLicenceFields } from "../client/src/licence-parser.js";

test("extracts licence identity fields from a sample OCR text block", () => {
  const text = [
    "DRUG LICENCE NUMBER: UP/ME/2026/001",
    "FORM 20B",
    "FIRM NAME: Sunrise Medical Traders",
    "LICENCE HOLDER: Shagun Demo",
    "LICENSED PREMISES: Shop 4, Test Market, Meerut, Uttar Pradesh"
  ].join("\n");
  assert.deepEqual(parseLicenceFields(text), {
    licenceNumber: "UP/ME/2026/001",
    licenceForm: "20B",
    licenceHolderName: "Sunrise Medical Traders",
    premisesAddress: "Shop 4, Test Market, Meerut, Uttar Pradesh"
  });
});

test("recognizes retail Forms 20 and 21 without confusing unrelated years", () => {
  assert.equal(parseLicenceFields("LICENCE NUMBER: UP/ME/001\nFORM 20").licenceForm, "20");
  assert.equal(parseLicenceFields("LICENCE NUMBER: UP/ME/001\nFORM 21").licenceForm, "21");
  assert.equal(parseLicenceFields("Issue year: 2026\nLICENCE NUMBER: UP/ME/001").licenceForm, "");
});

test("leaves missing fields blank rather than inventing values", () => {
  assert.deepEqual(parseLicenceFields("This is a blurry licence scan"), {
    licenceNumber: "",
    licenceForm: "",
    licenceHolderName: "",
    premisesAddress: ""
  });
});
