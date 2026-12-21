import { describe, expect, it } from "vitest";

import { renderApplicationNavigation } from "./view.js";

describe("Application Navigation Renderer", () => {
  it("renders every section as a list of fragment links", () => {
    const html = renderApplicationNavigation({
      links: [
        { label: "Orders", href: "#orders", current: false },
        { label: "Recipes", href: "#recipes", current: true },
        { label: "Free <Tastings>", href: '#free-"tastings', current: false },
      ],
    });

    expect(html).toContain("<ul>");
    expect(html.match(/<li>/g)).toHaveLength(3);
    expect(html).toContain('<a href="#orders">Orders</a>');
    expect(html).toContain('<a href="#recipes" aria-current="page">Recipes</a>');
    expect(html).toContain('<a href="#free-&quot;tastings">Free &lt;Tastings&gt;</a>');
  });
});
