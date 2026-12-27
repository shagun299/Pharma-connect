import test from "node:test";
import assert from "node:assert/strict";
import {buildReorderCart,buildSupplierAllocations,getInventoryFlags,getRemainingRequestedQuantity} from "../client/src/workspace.js";

const today=new Date("2026-12-27T12:00:00.000Z");

test("flags low, expired, and soon-to-expire inventory",()=>{
  const lowAndSoon=getInventoryFlags({available_qty:2,expiry_date:"2027-02-01"},today);
  assert.equal(lowAndSoon.lowStock,true);
  assert.equal(lowAndSoon.expiring,true);
  assert.equal(lowAndSoon.status,"expiring");
  assert.equal(getInventoryFlags({available_qty:20,expiry_date:"2026-12-01"},today).status,"expired");
  assert.equal(getInventoryFlags({available_qty:20,expiry_date:"2027-02-01"},today).status,"expiring");
  assert.equal(getInventoryFlags({available_qty:20},today).status,"healthy");
});

test("calculates remaining requested quantity across suppliers",()=>{
  const requests=[{request_item_id:"line-1",quantity:10}],quotes=[{id:"a"},{id:"b"}];
  const plan={a:{"line-1":4},b:{"line-1":2}};
  assert.equal(getRemainingRequestedQuantity(requests,quotes,plan,"line-1"),4);
  assert.equal(getRemainingRequestedQuantity(requests,quotes,plan,"line-1","b"),6);
});

test("builds only non-zero supplier allocations",()=>{
  const quotes=[{id:"a",items:[{requestItemId:"x"},{requestItemId:"y"}]},{id:"b",items:[{requestItemId:"x"}]}];
  assert.deepEqual(buildSupplierAllocations(quotes,{a:{x:3,y:0},b:{x:2}}),[
    {quotationId:"a",items:[{requestItemId:"x",quantity:3}]},
    {quotationId:"b",items:[{requestItemId:"x",quantity:2}]}
  ]);
});

test("repeats orders and combines batch lines for the same medicine",()=>{
  const cart=buildReorderCart({items:[
    {medicineId:"m1",productName:"Paracetamol",strength:"500 mg",packSize:"10 tablets",quantity:2},
    {medicineId:"m1",productName:"Paracetamol",strength:"500 mg",packSize:"10 tablets",quantity:3},
    {medicineId:null,quantity:8}
  ]});
  assert.equal(cart.length,1); assert.equal(cart[0].quantity,5); assert.equal(cart[0].id,"m1");
});

test("builds a standards-friendly CSV with line breaks and escaped quotes",async()=>{
  const {buildInventoryCsv}=await import("../client/src/workspace.js");
  const csv=buildInventoryCsv([
    {product_name:'Tablet "A"',brand_name:"Brand",available_qty:8,unit_price:"12.50"},
    {product_name:"Capsule B",available_qty:4,unit_price:"8.00"}
  ]);
  assert.ok(csv.includes('"Medicine","Brand"'));
  assert.ok(csv.includes('"Tablet ""A"""'));
  assert.equal(csv.split("\\r\\n").length,3);
});
