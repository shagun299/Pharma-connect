import test from "node:test";
import assert from "node:assert/strict";
import { rankSupplierQuotes } from "../server/recommendations.js";

test("ranks suppliers by landed cost including delivery charge", () => {
  const ranked = rankSupplierQuotes([
    {id:"A",deliveryCharge:80,deliveryMinutes:120,items:[{unitPrice:10,quantityAvailable:5,requestedQuantity:5}]},
    {id:"B",deliveryCharge:0,deliveryMinutes:90,items:[{unitPrice:11,quantityAvailable:5,requestedQuantity:5}]}
  ]);
  assert.equal(ranked[0].id,"B");
  assert.equal(ranked[0].landedTotal,55);
});

test("does not mutate the original quotation list", () => {
  const quotes = [{id:"A",deliveryCharge:0,items:[]}];
  const original = [...quotes];
  rankSupplierQuotes(quotes);
  assert.deepEqual(quotes,original);
});

test("returns an empty list for no quotations", () => {
  assert.deepEqual(rankSupplierQuotes([]),[]);
});

test("uses requested quantity rather than excess supplier stock", () => {
  const ranked = rankSupplierQuotes([
    {id:"A",deliveryCharge:0,deliveryMinutes:30,items:[{unitPrice:10,quantityAvailable:40,requestedQuantity:5}]},
    {id:"B",deliveryCharge:0,deliveryMinutes:30,items:[{unitPrice:11,quantityAvailable:5,requestedQuantity:5}]}
  ]);
  assert.equal(ranked[0].id,"A");
  assert.equal(ranked[0].landedTotal,50);
});
