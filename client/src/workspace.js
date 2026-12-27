export function getInventoryFlags(item, now = new Date()) {
  const quantity = Number(item?.available_qty || 0);
  const expiryText = item?.expiry_date ? String(item.expiry_date).slice(0, 10) : "";
  let daysToExpiry = null;
  if (expiryText) {
    const expiry = new Date(expiryText + "T00:00:00.000Z");
    const today = new Date(now.toISOString().slice(0, 10) + "T00:00:00.000Z");
    if (!Number.isNaN(expiry.getTime())) daysToExpiry = Math.floor((expiry.getTime() - today.getTime()) / 86400000);
  }
  const expired = daysToExpiry !== null && daysToExpiry < 0;
  const expiring = daysToExpiry !== null && daysToExpiry >= 0 && daysToExpiry <= 90;
  const lowStock = quantity <= 5;
  return {lowStock, expired, expiring, daysToExpiry, status:expired?"expired":expiring?"expiring":lowStock?"low_stock":"healthy"};
}

export function getRemainingRequestedQuantity(requestItems, quotations, plan, requestItemId, exceptQuoteId = null) {
  const requestItem = requestItems.find((item) => item.request_item_id === requestItemId);
  if (!requestItem) return 0;
  const selected = quotations.reduce((total, quote) => quote.id === exceptQuoteId ? total : total + Math.max(0, Number(plan?.[quote.id]?.[requestItemId] || 0)), 0);
  return Math.max(0, Number(requestItem.quantity || 0) - selected);
}

export function buildSupplierAllocations(quotations, plan) {
  return quotations.map((quote) => ({
    quotationId:quote.id,
    items:(quote.items || []).map((item) => ({
      requestItemId:item.requestItemId,
      quantity:Math.max(0, Math.floor(Number(plan?.[quote.id]?.[item.requestItemId] || 0)))
    })).filter((item) => item.quantity > 0)
  })).filter((allocation) => allocation.items.length > 0);
}

export function buildReorderCart(order) {
  const merged = new Map();
  for (const item of order?.items || []) {
    const id = item.medicineId;
    const quantity = Number(item.quantity);
    if (!id || !Number.isInteger(quantity) || quantity < 1) continue;
    const existing = merged.get(id);
    if (existing) { existing.quantity += quantity; continue; }
    merged.set(id, {
      id,
      product_name:item.productName || item.product_name || "Medicine",
      brand_name:item.brandName || item.brand_name || "",
      salt:item.salt || "",
      strength:item.strength || "",
      dosage_form:item.dosageForm || item.dosage_form || "",
      pack_size:item.packSize || item.pack_size || "",
      quantity
    });
  }
  return [...merged.values()];
}

export function buildInventoryCsv(inventory = []) {
  const columns=["Medicine","Brand","Strength","Pack size","Batch number","Available quantity","Minimum order quantity","Unit price INR","Expiry date"];
  const rows=inventory.map((item)=>[
    item.product_name,item.brand_name,item.strength,item.pack_size,item.batch_number,
    item.available_qty,item.min_order_qty,item.unit_price,item.expiry_date
  ]);
  const quote=(value)=>'"'+String(value??"").replaceAll('"','""')+'"';
  return [columns,...rows].map((row)=>row.map(quote).join(",")).join("\r\n");
}
