// Loads schema-draft.sql into embedded PostgreSQL (PGlite) and checks that the key invariants hold.
// Usage: node docs/database/check-schema.mjs <path to node_modules/@electric-sql/pglite/dist/index.js>
// Single connection: this does NOT prove behaviour under concurrency. That is a Phase 4 test on real PostgreSQL.
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const { PGlite } = await import(pathToFileURL(process.argv[2]).href)
const db = new PGlite()
await db.exec(readFileSync(new URL('./schema-draft.sql', import.meta.url), 'utf8'))
const q = async (s) => (await db.query(s)).rows
let bad = 0
const ok = (n, c) => { if (!c) bad++; console.log(c ? 'PASS' : 'FAIL', n) }
const rejects = async (n, sql, re) => { try { await db.query(sql); ok(n + ' (was accepted)', false) } catch (e) { ok(n, re.test(e.message)); if (!re.test(e.message)) console.log('   unexpected:', e.message) } }
const U = (n) => `'00000000-0000-0000-0000-${String(n).padStart(12, '0')}'`
await db.exec(`
 INSERT INTO customers(id,phone) VALUES (${U(1)},'+989123456789');
 INSERT INTO staff_users(id,email,full_name,password_hash) VALUES (${U(2)},'a@x.ir','A','h'),(${U(3)},'b@x.ir','B','h');
 INSERT INTO products(id,slug,name) VALUES (${U(4)},'p','P');
 INSERT INTO colors(id,code,name,hex) VALUES (${U(5)},'c','C','#ffffff');
 INSERT INTO sizes(id,code,label,sort_order) VALUES (${U(6)},'0-3','S',1);
 INSERT INTO product_variants(id,product_id,sku,color_id,size_id,price_irr) VALUES (${U(7)},${U(4)},'FES-P-C-03',${U(5)},${U(6)},3400000);
 INSERT INTO stock_levels(variant_id,on_hand) VALUES (${U(7)},2);`)
const order = (id, key, total) => `INSERT INTO orders(id,customer_id,idempotency_key,request_hash,items_gross_irr,shipping_irr,total_irr,ship_to,shipping_method_snapshot,terms_version,terms_accepted_at,reservation_expires_at) VALUES (${U(id)},${U(1)},${U(key)},'\\x00',3400000,420000,${total},'{}','{}','v1',now(),now()+interval '15 min')`
await db.exec(order(10, 90, 3820000))
const reserve = (n) => q(`UPDATE stock_levels SET reserved = reserved + ${n} WHERE variant_id=${U(7)} AND on_hand - reserved >= ${n} RETURNING reserved`)
ok('reserve 2 of 2 succeeds', (await reserve(2)).length === 1)
ok('reserving one more returns no row', (await reserve(1)).length === 0)
await rejects('unconditional oversell blocked', `UPDATE stock_levels SET reserved = 3 WHERE variant_id=${U(7)}`, /no_oversell/)
await rejects('totals must add up', order(11, 91, 1), /totals_add_up/)
await rejects('duplicate idempotency key', order(12, 90, 3820000), /idempotency_key/)
await rejects('order total is immutable', `UPDATE orders SET total_irr=1, items_gross_irr=1, shipping_irr=0 WHERE id=${U(10)}`, /immutable/)
await rejects('order cannot be PAID without paid_at', `UPDATE orders SET status='PAID' WHERE id=${U(10)}`, /check constraint/)
await db.exec(`INSERT INTO payment_attempts(id,order_id,provider,amount_irr,status,provider_token,provider_reference,verified_at) VALUES (${U(20)},${U(10)},'sandbox',3820000,'SUCCEEDED','t1','r1',now())`)
await rejects('second successful payment', `INSERT INTO payment_attempts(order_id,provider,amount_irr,status,provider_token,provider_reference,verified_at) VALUES (${U(10)},'sandbox',3820000,'SUCCEEDED','t2','r2',now())`, /one_success_per_order/)
await rejects('reused provider reference', `INSERT INTO payment_attempts(order_id,provider,amount_irr,provider_token,provider_reference) VALUES (${U(10)},'sandbox',1,'t3','r1')`, /provider_reference/)
await rejects('full card number refused', `INSERT INTO payment_attempts(order_id,provider,amount_irr,masked_pan) VALUES (${U(10)},'sandbox',1,'6219861234564915')`, /masked_pan/)
await rejects('refund approved by its requester', `INSERT INTO refunds(payment_attempt_id,amount_irr,method,reason,requested_by,approved_by,idempotency_key) VALUES (${U(20)},1,'MANUAL_TRANSFER','x',${U(2)},${U(2)},${U(80)})`, /four_eyes/)
await rejects('staff cannot be ACTIVE without MFA', `UPDATE staff_users SET status='ACTIVE' WHERE id=${U(2)}`, /check constraint/)
await rejects('duplicate colour/size variant', `INSERT INTO product_variants(product_id,sku,color_id,size_id,price_irr) VALUES (${U(4)},'FES-OTHER',${U(5)},${U(6)},10)`, /product_id_color_id_size_id/)
await rejects('non-whole-toman price', `UPDATE product_variants SET price_irr=3400005`, /price_irr/)
await rejects('negative cart quantity', `WITH c AS (INSERT INTO carts(customer_id) VALUES (${U(1)}) RETURNING id) INSERT INTO cart_items(cart_id,variant_id,qty) SELECT id,${U(7)},-5 FROM c`, /qty/)
await db.exec(`INSERT INTO audit_logs(action,entity_type,entity_id,request_id) VALUES ('x','y','z','r')`)
await rejects('audit log cannot be edited', `UPDATE audit_logs SET action='q'`, /append-only/)
await rejects('audit log cannot be deleted', `DELETE FROM audit_logs`, /append-only/)
const t = (await q(`SELECT count(*)::int n FROM information_schema.tables WHERE table_schema='public'`))[0].n
console.log(`${t} tables; ${(await q('select version()'))[0].version.slice(0, 16)}; ${bad} failed`)
process.exit(bad ? 1 : 0)
