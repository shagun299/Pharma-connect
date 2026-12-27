/**
 * Transparent supplier comparison helper.
 * It ranks quotations by total quoted cost, then delivery time.
 * It does not claim to predict or guarantee supplier performance.
 */
export function rankSupplierQuotes(quotes = []) {
  return [...quotes].map((quote) => {
    const itemTotal = (quote.items || []).reduce((sum, item) => {
      const requested = item.requestedQuantity == null ? Number(item.quantityAvailable || 0) : Number(item.requestedQuantity);
      return sum + Number(item.unitPrice || 0) * Math.min(Number(item.quantityAvailable || 0), requested);
    }, 0);
    const deliveryCharge = Number(quote.deliveryCharge || 0);
    return {
      ...quote,
      itemTotal,
      deliveryCharge,
      landedTotal: itemTotal + deliveryCharge,
      availableLines: (quote.items || []).filter((item) => Number(item.quantityAvailable) > 0).length
    };
  }).sort((a, b) => a.landedTotal - b.landedTotal ||
    Number(a.deliveryMinutes || 999999) - Number(b.deliveryMinutes || 999999));
}
