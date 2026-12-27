# 0011: Product images: made anew, stored behind an interface
Proposed, 2026-12-27. Waiting for the owner (D-33). The place on drive D is approved (D-30).

**Context.** An upload is the first file that enters this system. Photos stay on drive D for now and may move to an object store later (D-19).
**Decision.**
1. JPEG, PNG and WebP up to 10 MB and 40 megapixels. The type is read from the content, not the name. The worker decodes the file and writes new WebP files with `sharp`, 320, 640, 1080 and 1600 pixels wide, plus one master of at most 2400. The uploaded file is then deleted. Nothing of it reaches a customer: no hidden script, no location of the camera.
2. The database keeps only a **key**, such as `products/<random id>/640.webp`: no drive, folder or address.
3. All file access goes through one small interface: `put`, `get`, `delete`, `exists`. One implementation now: a folder outside the repository, `D:\fesgheli-dev\media`, set by `MEDIA_ROOT`. The public address is made from `MEDIA_BASE_URL` and the key.
4. Moving to an object store means one new implementation, copying the files under the same keys, and changing two settings. No product, table or page changes.
5. A file is never overwritten: a new picture has a new key, so browsers may keep it for a year.
6. The nightly backup includes the media folder, encrypted, from the package that builds this.

**Limit.** Production refuses the local folder until D-19 is decided.
**Other ways.** Pictures in PostgreSQL: one backup, but large dumps and slow delivery. An outside image service: against the rule that nothing leaves without permission. AVIF: smaller, but much slower to make.
**Cost.** `sharp` (Apache-2.0) brings a native library, libvips (LGPL, linked dynamically). Tested early on Windows and in Docker.
