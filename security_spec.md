# Security Specification & Payload-First TDD (`security_spec.md`)

## 1. Data Invariants
1. **Role Integrity**: Only an authenticated, verified Admin (`isAdmin()`) may assign or modify user roles (`admin`, `staff`, `viewer`) or disable accounts. Self-registration forces `role: 'viewer'` and `disabled: false`.
2. **PII Isolation**: Sensitive records (`people` NID/mobile/address, `students` guardianMobile/address, `vehicles` notes/owner/driver links) are NEVER readable by unauthenticated users. Public QR verification reads ONLY `publicVehicleCards/{vehicleId}` via single-document `get` (no `list`), containing zero PII.
3. **Referential & Capacity Integrity**: Every `vehicle` references valid `ownerId` and `driverId` in `people`. Every `student` belongs to at most one `vehicleId` at a time.
4. **Action-Based Updates & Terminal Locking**: Staff may create and edit vehicles, people, students, feedback, and incidents, but ONLY Admins may approve/reject/suspend vehicles, permanently delete records, or modify `settings` and `users`. Once a vehicle is `rejected`, only an Admin can reopen it.
5. **Immutable Audit Trail**: `auditLog` entries are append-only (`create` allowed for active staff/admin with `actorUid == request.auth.uid`, `update`/`delete` forbidden for everyone).
6. **Input & Payload Bounds**: Every string field enforces strict `.size()` bounds; Bangladeshi mobile matches `^01\d{9}$`; NID matches `^(\d{10}|\d{13}|\d{17})$`; document IDs match `^[a-zA-Z0-9_\-]+$`.

## 2. "Dirty Dozen" Adversarial Payloads
1. **Self-Privilege Escalation**: Unprivileged user creates `/users/{uid}` with `role: "admin"` -> **PERMISSION_DENIED**.
2. **Role Tampering**: `staff` updates `/users/{staffUid}` changing `role` to `"admin"` -> **PERMISSION_DENIED**.
3. **Unauthenticated PII Read**: Anonymous user reads `/people/{id}` or `/students/{id}` -> **PERMISSION_DENIED**.
4. **Public Card Scraping**: Anonymous user runs `list` query on `/publicVehicleCards` -> **PERMISSION_DENIED** (only single `get` by ID allowed).
5. **Ghost Field Injection**: Staff creates `/vehicles/{id}` with extra shadow field `isSuperApproved: true` -> **PERMISSION_DENIED** (`hasOnly` rejects).
6. **Email Spoofing**: Unverified email user tries to claim bootstrapped admin access -> **PERMISSION_DENIED** (`email_verified == true` enforced).
7. **ID Poisoning**: Creating `/vehicles/../../etc/passwd` or 500-char ID -> **PERMISSION_DENIED** (`isValidId` rejects).
8. **Invalid NID/Mobile**: Creating `/people/{id}` with `nid: "12345"` or `mobile: "99999"` -> **PERMISSION_DENIED**.
9. **Staff Approving Vehicle**: `staff` updates `/vehicles/{id}` setting `status: "active"` from `"pending"` -> **PERMISSION_DENIED** (only `admin` can approve/suspend/reject).
10. **Audit Log Tampering**: Staff or Admin attempts `update` or `delete` on `/auditLog/{id}` -> **PERMISSION_DENIED**.
11. **Viewer Mutation**: `viewer` (Gate Guard) attempts `create` or `update` on `/students/{id}` -> **PERMISSION_DENIED**.
12. **Public Feedback Without Valid Verification Hash**: Unauthenticated user submits `/publicFeedbackSubmissions/{id}` pointing to a non-existent `verificationHash` -> **PERMISSION_DENIED** (`exists` check on `guardianVerifications`).
