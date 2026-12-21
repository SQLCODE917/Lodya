// biome-ignore-all lint/suspicious/noThenProperty: JSON Schema conditionals use the then keyword.
// These refinements apply to the private in-memory copy of the pinned schema only.
function complete(schema) {
  schema.required = Object.keys(schema.properties);
}

function nullable(schema, ...keys) {
  for (const key of keys) {
    const original = schema.properties[key];
    if (!original) throw new Error("Unknown nullable field");
    schema.properties[key] = { if: { type: "null" }, else: original };
  }
}

function pageRules(page) {
  complete(page);
  const pagination = page.properties.pagination;
  complete(pagination);
  const { nextPageCursor, nextPageUrl } = pagination.properties;
  // Select the shape before validation so an error always names the actual field.
  const terminalNulls = {
    properties: {
      hasNextPage: { const: false },
      nextPageCursor: { const: null },
      nextPageUrl: { const: null },
    },
  };
  const strings = {
    properties: { nextPageCursor, nextPageUrl },
    if: { properties: { hasNextPage: { const: true } } },
    then: { properties: { nextPageCursor: { minLength: 1 }, nextPageUrl: { minLength: 1 } } },
  };
  page.properties.pagination = {
    allOf: [
      { ...pagination, properties: { hasNextPage: pagination.properties.hasNextPage } },
      { if: terminalNulls, else: strings },
    ],
  };
}

function orderRules(schemas) {
  const { Order, LineItem, Address, FormItem } = schemas;
  for (const schema of [Order, LineItem, Address, FormItem]) complete(schema);
  const billing = structuredClone(Address);
  nullable(billing, "address1", "address2", "city", "postalCode", "state");
  Order.properties.billingAddress = billing;
  nullable(Address, "address2");
  nullable(
    Order,
    "externalOrderReference",
    "formSubmission",
    "fulfilledOn",
    "shippingAddress",
    "shippingOptionName",
    "shippingOptionServiceType",
  );
  nullable(LineItem, "customizations", "imageUrl");
  Order.properties.lineItems.minItems = 1;
  LineItem.properties.quantity.minimum = 1;
}

function moneyRules(amount) {
  const published = amount.properties;
  delete amount.properties;
  amount.allOf = [
    { required: Object.keys(published) },
    {
      if: { properties: { currency: { type: "string" } } },
      then: {
        properties: {
          currency: { type: "string", pattern: "^[A-Z]{3}$" },
          value: { type: "string", pattern: "^-?[0-9]+([.][0-9]+)?$" },
        },
      },
      else: { properties: published },
    },
  ];
}

function productRules(schemas) {
  const products = schemas.PaginatedProductListResponseV2.properties.products;
  const image = structuredClone(schemas.ProductImage);
  nullable(image, "altText");
  const kinds = {
    PHYSICAL: "PhysicalProduct",
    SERVICE: "ServiceProduct",
    GIFT_CARD: "GiftCardProduct",
  };
  // Published oneOf branches overlap. Choose exactly one using the product type.
  products.items = {
    type: "object",
    required: ["type"],
    properties: { type: { type: "string", enum: Object.keys(kinds) } },
    allOf: Object.entries(kinds).map(([type, name]) => {
      const product = schemas[name];
      const variant = schemas[`${name}Variant`];
      complete(product);
      product.properties.images.items = image;
      complete(variant);
      nullable(product, "seoOptions");
      nullable(variant, "image");
      return {
        if: { properties: { type: { const: type } } },
        then: { $ref: `#/components/schemas/${name}` },
      };
    }),
  };
  nullable(schemas.PhysicalProductVariant, "gtin", "mpn");
}

export function applyFixtureRules(schemas) {
  for (const page of [
    schemas.OrderListResponse,
    schemas.PaginatedStorePagesResponse,
    schemas.PaginatedProductListResponseV2,
    schemas.PaginatedInventoryItemListResponse,
  ])
    pageRules(page);
  complete(schemas.StorePage);
  complete(schemas.InventoryItem);
  orderRules(schemas);
  moneyRules(schemas.MonetaryAmount);
  productRules(schemas);
}
