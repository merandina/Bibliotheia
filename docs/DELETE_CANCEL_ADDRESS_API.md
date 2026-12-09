# Delete, cancellation, and checkout-address behaviour

## Admin delete endpoints

- `DELETE /api/admin/products/{id}`: permanently deletes an unreferenced product. If
  order items or inventory movements refer to it, it is archived by setting
  `is_active = 0` and keeping its history.
- `DELETE /api/admin/categories/{id}`: deletes a category only when no product refers
  to it.
- `DELETE /api/admin/users/{id}`: deletes only accounts with no order, product, review,
  royalty, or audit references. It prevents deleting the current admin and the last admin.
- `DELETE /api/admin/reviews/{id}`: existing review moderation deletion.

Orders and print jobs are retained for audit purposes; they are cancelled or status-updated,
not physically deleted.

## Customer cancellation

- `PUT /api/orders/{id}/cancel`: available only to authenticated READER and AUTHOR
  accounts, and only for their own order. The existing `dbo.sp_CancelOrder` rejects
  cancellation after any item has shipped/delivered and restores eligible stock/royalties.

## Checkout shipping address

- `POST /api/orders` requires `shippingAddress` for all orders, including e-book-only
  orders. The value is saved in `Orders.shipping_address`; maximum length is 500 chars.
- Apply `database/07_checkout_address_required.sql` after existing migration 06.

## Admin role restrictions

Admin accounts cannot use customer cart/order endpoints. The UI hides cart and purchase
controls and does not show an Admin "My orders" option.
