// These are selected facts from the original fields. No mapper or business decisions run here.
const day = "Delivery Day Next Week";
const name = "姓名 Name";
const phone = "电话 Phone";
const address = "地址 Address";
const email = "电子邮件 Email";
const note = "其他备注 Additional Notes";
const date = "送餐日期 Meal Delivery Date";
const bowl = {
  productId: "p-physical",
  variantId: "v-physical",
  sku: "PHYSICAL-1",
  lineItemType: "PHYSICAL_PRODUCT",
};
const daily = {
  productId: "p-daily",
  variantId: "v-daily",
  sku: "PLAN-DAILY",
  lineItemType: "PHYSICAL_PRODUCT",
};
const free = {
  productId: "p-free",
  variantId: "v-free",
  sku: "TASTE-FREE",
  lineItemType: "SERVICE",
};
const namesake = { firstName: "Ari", lastName: "Brook" };
const weekdays = "weekdays.json";
const packages = "packages.json";
const people = "people.json";
const history = "history.json";

export const historicalLines = {
  discontinued: {
    orderId: "order-502",
    line: {
      id: "line-502-a",
      lineItemType: "PHYSICAL_PRODUCT",
      productId: "p-retired",
      variantId: "v-retired",
      sku: "PAST-BOWL",
    },
  },
  reusedSku: {
    orderId: "order-503",
    line: {
      id: "line-503-a",
      lineItemType: "PHYSICAL_PRODUCT",
      productId: "p-former",
      variantId: "v-former",
      sku: bowl.sku,
    },
  },
};

export const scenarios = [
  {
    name: "independent weekdays",
    file: weekdays,
    orders: [
      {
        id: "order-201",
        formSubmission: null,
        lineItems: [
          { id: "line-201-a", ...bowl, customizations: { [day]: "Monday" } },
          { id: "line-201-b", ...bowl, customizations: { [day]: "Thursday" } },
        ],
      },
    ],
  },
  {
    name: "standard Healthy Meal",
    file: weekdays,
    orders: [
      {
        id: "order-203",
        shippingAddress: { address1: "2 Sample Lane" },
        formSubmission: { [day]: "Monday" },
        lineItems: [{ id: "line-203-a", ...bowl, customizations: null }],
      },
    ],
  },
  {
    name: "conflicting weekday",
    file: weekdays,
    orders: [
      {
        id: "order-202",
        formSubmission: { [day]: "Monday" },
        lineItems: [
          { id: "line-202-a", ...bowl, customizations: { [day]: "Thursday" } },
          { id: "line-202-b", ...bowl, customizations: null },
        ],
      },
    ],
  },
  {
    name: "namesakes",
    file: weekdays,
    orders: [
      { id: "order-201", customerId: "buyer-2", billingAddress: namesake },
      { id: "order-202", customerId: "buyer-3", billingAddress: namesake },
      { id: "order-203", customerId: "buyer-2", billingAddress: namesake },
    ],
  },
  {
    name: "import control",
    file: weekdays,
    orders: [
      { id: "order-203", testmode: false, providerExtension: { source: "sample-store" } },
      { id: "order-204", testmode: true, lineItems: [{ id: "line-204-a", ...bowl }] },
    ],
  },
  {
    name: "gift delivery",
    file: packages,
    orders: [
      {
        id: "order-403",
        customerEmail: "buyer5@example.test",
        billingAddress: { firstName: "Indigo", lastName: "Moss" },
        shippingAddress: { firstName: "Glen", lastName: "Bay", address1: "9 Example Court" },
        lineItems: [
          {
            id: "line-403-a",
            customizations: {
              [name]: "Nova Fern",
              [address]: "11 Example Court",
              [email]: "nova@example.test",
            },
          },
        ],
      },
    ],
  },
  {
    name: "multiple recipients",
    file: packages,
    orders: [
      {
        id: "order-403",
        formSubmission: { Note: "Call before delivery" },
        lineItems: [
          {
            id: "line-403-a",
            customizations: {
              [name]: "Nova Fern",
              [address]: "11 Example Court",
              [phone]: undefined,
              [note]: "Ring bell",
            },
          },
          {
            id: "line-403-b",
            customizations: {
              [name]: "Vale Birch",
              [address]: "12 Example Court",
              [phone]: "+1 212 555 0112",
              [note]: "Leave at desk",
            },
          },
        ],
      },
    ],
  },
  {
    name: "service and gift card",
    file: people,
    orders: [
      {
        id: "order-302",
        shippingAddress: null,
        lineItems: [
          {
            id: "line-302-a",
            lineItemType: "SERVICE",
            customizations: { [address]: "10 Example Court" },
          },
        ],
      },
      {
        id: "order-303",
        shippingAddress: null,
        lineItems: [
          {
            id: "line-303-a",
            lineItemType: "GIFT_CARD",
            productId: "p-gift_card",
            variantId: "v-gift_card",
            sku: "GIFT_CARD-1",
            customizations: null,
          },
        ],
      },
    ],
  },
  {
    name: "mixed purchase",
    file: people,
    orders: [
      {
        id: "order-301",
        lineItems: [
          { id: "line-301-a", ...bowl, customizations: { [day]: "Monday" } },
          {
            id: "line-301-b",
            ...free,
            customizations: { [name]: "Rae Field", [date]: "Saturday February 21, 2026" },
          },
        ],
      },
    ],
  },
  {
    name: "subscription",
    file: packages,
    orders: [
      {
        id: "order-401",
        customerId: "buyer-6",
        createdOn: "2026-03-01T14:00:00.000Z",
        lineItems: [
          {
            id: "line-401-a",
            lineItemType: "SERVICE",
            productId: "p-reserve",
            variantId: "v-reserve",
            sku: "PLAN-RESERVE",
            quantity: 1,
            rule: { kind: "fixed", days: 30 },
          },
        ],
      },
      {
        id: "order-402",
        customerId: "buyer-6",
        createdOn: "2026-03-29T14:00:00.000Z",
        lineItems: [
          {
            id: "line-402-a",
            lineItemType: "PHYSICAL_PRODUCT",
            productId: "p-balance",
            variantId: "v-balance",
            sku: "PLAN-BALANCE",
            quantity: 1,
            rule: { kind: "payment" },
          },
        ],
      },
    ],
  },
  {
    name: "day pricing",
    file: packages,
    orders: [
      {
        id: "order-403",
        lineItems: [
          { id: "line-403-a", ...daily, quantity: 7, rule: { kind: "quantity", min: 3, max: 10 } },
          {
            id: "line-403-b",
            lineItemType: "PHYSICAL_PRODUCT",
            productId: "p-review",
            variantId: "v-review",
            sku: "PLAN-REVIEW",
            quantity: 7,
            rule: { kind: "review", min: 3, max: 10 },
          },
        ],
      },
      { id: "order-404", lineItems: [{ id: "line-404-a", ...daily, quantity: 11 }] },
    ],
  },
  {
    name: "tasting dates",
    file: people,
    orders: [
      {
        id: "order-301",
        lineItems: [
          { id: "line-301-b", ...free, customizations: { [date]: "Saturday February 21, 2026" } },
        ],
      },
      {
        id: "order-302",
        lineItems: [
          {
            id: "line-302-a",
            lineItemType: "SERVICE",
            productId: "p-day",
            variantId: "v-day",
            sku: "TASTE-DAY",
            customizations: { "送餐时期 Meal Delivery Date": "Saturday February 28, 2026" },
          },
        ],
      },
    ],
  },
  {
    name: "historical tasting date",
    file: history,
    orders: [
      {
        id: "order-501",
        createdOn: "2024-11-04T14:00:00.000Z",
        lineItems: [
          { id: "line-501-a", ...free, customizations: { [date]: "Saturday November 9, 20204" } },
        ],
      },
    ],
  },
  {
    name: "older forms",
    file: people,
    orders: [
      {
        id: "order-301",
        lineItems: [
          {
            id: "line-301-b",
            customizations: {
              "电子邮箱 Email": "rae@example.test",
              "预产期 Due Date": "04/20/2026",
            },
          },
        ],
      },
      {
        id: "order-302",
        lineItems: [{ id: "line-302-a", customizations: { "饮食禁忌 Food Allergies": "None" } }],
      },
    ],
  },
  {
    name: "other choices",
    file: packages,
    orders: [
      {
        id: "order-403",
        formSubmission: { [day]: "N/A - This is a Postpartum Meal order" },
        lineItems: [
          {
            id: "line-403-b",
            customizations: {
              [email]: "vale@example.test",
              "饮食禁忌 Food Allergies ": "None",
              "饮食偏好 Food Preference ": "No restrictions",
            },
          },
        ],
      },
    ],
  },
  {
    name: "purchase history",
    file: history,
    orders: [
      {
        id: historicalLines.discontinued.orderId,
        paymentState: "REFUNDED",
        fulfillmentStatus: "FULFILLED",
        formSubmission: { [day]: "Monday 1/13" },
        lineItems: [historicalLines.discontinued.line],
      },
      {
        id: historicalLines.reusedSku.orderId,
        paymentState: "REFUNDED",
        fulfillmentStatus: "CANCELED",
        lineItems: [historicalLines.reusedSku.line],
      },
    ],
  },
];
