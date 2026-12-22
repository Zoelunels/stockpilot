# Limitations

- **Keyboard-wedge scanners only.** No camera scanning and no offline mode: every scan needs the API.
- **One warehouse at a time** in the UI; there are no cross-warehouse reports or transfers.
- **Only a desktop layout (1440 × 900) is tested end to end.** The layout is responsive, but tablet and handheld use was not tested and was not designed for gloved hands.
- **No notifications or live updates.** Pages refresh after your own actions, not when someone else changes stock.
- **English only**, dates as "15 Mar 2027", quantities with thousands separators.
- The session token is in `sessionStorage`, so any script on this origin could read it (mitigated by the CSP).
- Everything the API does not do, the app does not do either: no costing, purchasing, returns, serials, transfers
  between warehouses or carrier labels.
- **Not deployed**, not load-tested, and not reviewed by a third party.
