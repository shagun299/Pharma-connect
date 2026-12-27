/**
 * Transparent supplier comparison helper.
 * It ranks quotations by total quoted cost, then delivery time.
 * It does not claim to predict or guarantee supplier performance.
 */
export function rankSupplierQuotes(quotes = []) {
  return [...quotes].map((quote) => {
    const itemTotal = (quote.items || []).reduce((sum, item) => {
      return sum + Number(item.unitPrice || 0) * Number(item.quantityAvailable || 0);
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
