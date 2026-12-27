# 0013: Persian search with PostgreSQL, without pg_trgm
Proposed, 2026-12-27. Waiting for the owner (D-33). Replaces the `pg_trgm` note of the first schema draft.

**Context.** The shop has 35 products and may have a few thousand. The planned `pg_trgm` index does not work here: in a database with our locale (`C.UTF-8`) it made no trigrams from Persian words. The migration role may not install extensions either.
**Decision.**
1. Each product has a `search_text`: name, subtitle, brand, categories, colours, attributes, SKUs, and "other words" that staff may add, such as a common misspelling.
2. The text and the question pass **the same function**: Arabic ي ى ك to Persian ی ک, آ أ إ to ا, ة ۀ to ه, ؤ to و, digits to Latin, vowel signs and tatweel removed, lower case. The half-space is stored both ways, as a space and joined, so «نیم‌تنه», «نیم تنه» and «نیمتنه» find the same goods.
3. Every word of the question must be found (`LIKE`, with `%` and `_` escaped). At most 6 words and 80 characters. Matches in the name come first, then the newest.
4. The text is renewed in the same transaction when the product, its brand, category, colour or attribute changes.

**Limit.** No correction of typing errors and no synonyms by itself; "other words" covers the important ones.
**Measured first.** Package 1 measures 5,000 invented products. Goal: 95 % of answers under 200 ms. If it fails, work on the search stops and the owner gets a new proposal.
**Other ways.** PostgreSQL full text: has no Persian dictionary. Elasticsearch, Meilisearch, Typesense: one more server to run and back up, without a present need.
