// Use only fixed scenario names, known field names and positions in the source page.
export function failure(scenario, pointer, code = "SCENARIO_MISMATCH") {
  return { scenario, code, pointer };
}

export function checkCollection(pages, scenario = "order collection") {
  const ids = new Set();
  const numbers = new Set();
  const variants = new Map();
  for (const { result } of pages) {
    for (const [index, order] of result.entries()) {
      const path = `/result/${index}`;
      if (ids.has(order.id)) return failure(scenario, `${path}/id`, "DUPLICATE_ID");
      if (numbers.has(order.orderNumber))
        return failure(scenario, `${path}/orderNumber`, "DUPLICATE_ID");
      ids.add(order.id);
      numbers.add(order.orderNumber);
      const lines = new Set();
      for (const [i, line] of order.lineItems.entries()) {
        const at = `${path}/lineItems/${i}`;
        if (lines.has(line.id)) return failure(scenario, `${at}/id`, "DUPLICATE_ID");
        lines.add(line.id);
        const prior = variants.get(line.variantId);
        if (prior) {
          for (const key of ["productId", "sku"]) {
            if (prior[key] !== line[key])
              return failure(scenario, `${at}/${key}`, "REFERENCE_MISMATCH");
          }
        }
        variants.set(line.variantId, line);
      }
    }
  }
  return null;
}

export function checkCurrentLine(line, current, mismatch) {
  if (!current) return mismatch("variantId", "UNKNOWN_REFERENCE");
  const { product, variant } = current;
  if (line.productId !== product.id) return mismatch("productId");
  if (line.sku !== variant.sku) return mismatch("sku");
  const type = product.type === "PHYSICAL" ? "PHYSICAL_PRODUCT" : product.type;
  if (line.lineItemType !== type) return mismatch("lineItemType");
  return null;
}
