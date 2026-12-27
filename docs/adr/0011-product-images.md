# 0011: Product images: made anew, stored behind an interface
Approved by the owner on 2026-12-27 on condition of an independent review. Reviewed the same day on PostgreSQL 18.7 with up to 40 connections; the findings are worked in. The place on drive D is approved (D-30).

**Context.** An upload is the first file that enters this system. Photos stay on drive D for now and may move to an object store later (D-19).
**Decision.**
1. JPEG, PNG and WebP up to 10 MB and 40 megapixels. The type is read from the content, not the name; signature and header size are checked in the API already. The decoder gets a limit of 40 million pixels and a time limit, and turns the picture as the camera noted before that note is removed. The worker decodes the file and writes new WebP files with `sharp`, 320, 640, 1080 and 1600 pixels wide, plus one master of at most 2400. The uploaded file is then deleted. Nothing of it reaches a customer: no hidden script, no location of the camera.
2. The database keeps only a **key**, such as `products/<id of the picture>/640.webp`: no drive, folder or address. The id is random and stays the same when the work is repeated, so a retry leaves no files behind. Uploads wait in a private folder `incoming/` that has no public address.
3. All file access goes through one small interface: `put`, `get`, `delete`, `exists`. One implementation now: a folder outside the repository, `D:\fesgheli-dev\media`, set by `MEDIA_ROOT`. The public address is made from `MEDIA_BASE_URL` and the key.
4. Moving to an object store means one new implementation, copying the files under the same keys, and changing two settings. No product, table or page changes.
5. A ready file is never changed: a new picture has a new key, so browsers may keep it for a year. Only `READY` pictures can be published.
6. The nightly backup includes the media folder, encrypted, from the package that builds this: the database first, the folder second.
7. Cleaning up, once a day, in this order: files older than 24 hours without a row are deleted, then rows that nothing uses. The files of a deleted row go a day later, so every row in a backup still has its files. The foreign key refuses to delete a picture in use. From Phase 4 pictures named in orders count as used.

**Limit.** Production refuses the local folder until D-19 is decided.
**Other ways.** Pictures in PostgreSQL: one backup, but large dumps and slow delivery. An outside image service: against the rule that nothing leaves without permission. AVIF: smaller, but much slower to make.
**Cost.** `sharp` (Apache-2.0) brings a native library, libvips (LGPL, linked dynamically). Tested early on Windows and in Docker.
