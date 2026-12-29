# 0013: Persian search with PostgreSQL, without pg_trgm
Approved by the owner on 2026-12-27 on condition of an independent review. Reviewed the same day on PostgreSQL 18.7 with up to 40 connections; the findings are worked in. Replaces the `pg_trgm` note of the first schema draft.

**Context.** The shop has 35 products and may have a few thousand. The planned `pg_trgm` index does not work here: in a database with our locale (`C.UTF-8`) it made no trigrams from Persian words. The migration role may not install extensions either.
**Decision.**
1. Each product has a `search_text`: name, subtitle, brand, categories, colours, attributes, SKUs, barcodes, and "other words" that staff may add, such as a common misspelling.
2. The text and the question pass **the same function**: Arabic ي ى ئ ك to Persian ی ک, آ أ إ to ا, ة ۀ to ه, ؤ to و, digits to Latin, vowel signs and tatweel removed, lower case. The half-space becomes a space, and the text is stored a second time without any spaces, so «نیم‌تنه», «نیم تنه» and «نیمتنه» find the same goods.
3. Every word of the question must be found (`LIKE`, with `%` and `_` escaped). At most 6 words and 80 characters. Matches in the name come first, then the newest.
4. The text is renewed in the same transaction when the product, its brand, category, colour or attribute changes. Saving a product first locks the rows it takes names from (`FOR SHARE`), then the product; otherwise a rename at the same moment is lost. A rename does not raise the version of the products.

5. Added after the review on 2026-12-28: a customer finds a SKU or barcode only as a whole and only for goods for sale, staff by any part; names of hidden categories are not searched. Codes are therefore looked up in the variants and no longer stand in the text. `baby-gap`, «Baby Gap» and `babygap` are the same.

**Limit.** No correction of typing errors and no synonyms by itself; "other words" covers the important ones.
**Measured** by the reviewer in the database, 5,000 products, 25,050 variants, 8 clients, 95 % of answers: search 9 ms, filter 11 ms, both 13 ms, all counts of the filters 101 ms. The goal, 200 ms through the API, is tested with the real code (A-07).
**Other ways.** PostgreSQL full text: has no Persian dictionary. Elasticsearch, Meilisearch, Typesense: one more server to run and back up, without a present need.
