# User workflows

## Operator (floor)

1. **Today**: pick tasks waiting, open orders, receipts, counts and replenishments in the selected warehouse.
2. **Receive**: open the expected delivery and scan each label. A GS1 label fills in count, lot and expiry; a plain
   unit barcode asks for them. Tick "damaged" to receive into quarantine. After each receipt the screen suggests a bin;
   scan the bin you put it in, or leave it in the dock.
3. **Pick**: tasks are listed in pick-path order. Scan the bin, then the product (with its lot label), and confirm. If
   the bin has fewer than asked, enter what you found: the shortfall becomes a count of that bin.
4. **Move**: scan the bin to take from, choose or scan the product, scan the destination, confirm the quantity.
5. **Counts**: start a planned count (the bin is frozen), scan everything in the bin and submit. You never see the
   system's number. If a recount is needed, someone else does it.
6. **Replenishment**: top up pick faces from the suggested storage bins and mark the task done.
7. Pack and ship an order once everything is picked.

## Supervisor

Everything an operator does, plus:
- **Receive**: create expected deliveries; close a receipt (differences stay on it).
- **Orders**: create, release, allocate (with the reason any stock was skipped), cancel before picking, and pack and
  ship an order short.
- **Stock**: adjust a balance with a reason code; **Holds**: hold a lot everywhere or a whole bin (open picks on it
  are cancelled), and release it.
- **Counts**: plan a count of any bin; review differences and approve or reject counts you did not count.
- **Products** and **Replenishment** rules.

## Owner

Everything a supervisor does in every warehouse, plus warehouses, zones and bins; tolerances (over-receipt, count
recount threshold); members, roles and assigned warehouses; and the audit log.

## Viewer

Reads stock (by product, bin and lot, as of a date), documents and the ledger of their warehouses. No controls.
