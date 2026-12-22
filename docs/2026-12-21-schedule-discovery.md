# Schedule discovery and dated demand

Weekly schedule searches by order number, line ID, SKU, product, linked customer or name on the order.
Exact order numbers and line IDs sort first. Return 25 lines per page with a total count.
The Needs review filter keeps unverified purchases and entries above a verified limit discoverable.
Keep a selected line and its draft until the operator selects another line, cancels or saves.

Core reads dated candidates independently of the search page. The grid includes every saved
entry in the selected range and marks overlaps even if a contributing order is outside the search.
Plan consumes eligible deliveries from today onward. It must never plan just the displayed search results.

Verify bounded lookup and page-independent demand with the 5,302-line browser fixture, including
the last unknown SKU, an exact late line ID and an overlap.
