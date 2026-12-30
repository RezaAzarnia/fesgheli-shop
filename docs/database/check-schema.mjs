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
 INSERT INTO roles(id,code,name) VALUES (${U(9)},'owner','O');
 INSERT INTO staff_users(id,email,full_name,password_hash,role_id) VALUES (${U(2)},'a@x.ir','A','h',${U(9)}),(${U(3)},'b@x.ir','B','h',${U(9)});
 INSERT INTO products(id,slug,name) VALUES (${U(4)},'p','P');
 INSERT INTO colors(id,code,name,hex,family) VALUES (${U(5)},'c','C','#ffffff','x');
 INSERT INTO size_systems(id,name,kind) VALUES (${U(50)},'Age','AGE'),(${U(51)},'Height','HEIGHT');
 INSERT INTO sizes(id,system_id,code,label,sort_order,min_age_months,max_age_months) VALUES (${U(6)},${U(50)},'0003','S',1,0,3),(${U(52)},${U(51)},'62','62',1,2,4);
 UPDATE products SET size_system_id=${U(50)};
 INSERT INTO product_variants(id,product_id,sku,color_id,size_id,size_system_id,price_irr) VALUES (${U(7)},${U(4)},'FES-1-C-0003',${U(5)},${U(6)},${U(50)},3400000);
 INSERT INTO inventory_movements(variant_id,delta,reason,operation_id) VALUES (${U(7)},2,'INITIAL',${U(60)});`)
const stock = async () => (await q(`SELECT on_hand FROM stock_levels WHERE variant_id=${U(7)}`))[0].on_hand
ok('the ledger makes the stock', (await stock()) === 2 && (await q('SELECT balance_after b FROM inventory_movements'))[0].b === 2)
await rejects('the same operation twice', `INSERT INTO inventory_movements(variant_id,delta,reason,operation_id) VALUES (${U(7)},2,'INITIAL',${U(60)})`, /once_per_operation/)
ok('and the refused one changed nothing', (await stock()) === 2)
await rejects('the same operation, sent as "skip duplicates"', `INSERT INTO inventory_movements(variant_id,delta,reason,operation_id) VALUES (${U(7)},2,'INITIAL',${U(60)}) ON CONFLICT DO NOTHING`, /once_per_operation/)
ok('changed nothing either', (await stock()) === 2)
await rejects('the ledger cannot be emptied', 'TRUNCATE inventory_movements', /append-only/)
await rejects('stock below zero', `INSERT INTO inventory_movements(variant_id,delta,reason,operation_id,note,staff_id) VALUES (${U(7)},-3,'DAMAGE',${U(61)},'x',${U(2)})`, /on_hand|no_oversell/)
await rejects('a correction without a reason in words', `INSERT INTO inventory_movements(variant_id,delta,reason,operation_id,staff_id) VALUES (${U(7)},1,'ADJUSTMENT',${U(62)},${U(2)})`, /check constraint/)
await rejects('the ledger cannot be edited', `UPDATE inventory_movements SET delta=5`, /append-only/)
await rejects('a size of another system', `INSERT INTO product_variants(product_id,sku,color_id,size_id,size_system_id,price_irr) VALUES (${U(4)},'FES-X1',${U(5)},${U(52)},${U(50)},10)`, /size_of_the_system/)
await rejects('a system that is not the one of the product', `INSERT INTO product_variants(product_id,sku,color_id,size_id,size_system_id,price_irr) VALUES (${U(4)},'FES-X2',${U(5)},${U(52)},${U(51)},10)`, /system_of_the_product/)
await rejects('changing the system of a product with variants', `UPDATE products SET size_system_id=${U(51)}`, /system_of_the_product/)
await db.exec(`INSERT INTO colors(id,code,name,hex,family) VALUES (${U(53)},'d','D','#000000','x')`)
await rejects('a code used twice', `INSERT INTO product_variants(product_id,sku,color_id,size_id,size_system_id,price_irr) VALUES (${U(4)},'FES-1-C-0003',${U(53)},${U(6)},${U(50)},10)`, /sku/)
await db.exec(`BEGIN; SELECT set_config('fesgheli.staff_id',${U(2)},true), set_config('fesgheli.reason','BULK',true); UPDATE product_variants SET price_irr=3500000; COMMIT; UPDATE product_variants SET price_irr=3400000; UPDATE product_variants SET is_active=true`)
const hist = await q('SELECT price_irr::int p, reason, changed_by FROM price_history ORDER BY id')
ok('every price is remembered, with the person', hist.length === 3 && hist[1].p === 3500000 && hist[1].reason === 'BULK' && hist[1].changed_by !== null)
await rejects('the price history cannot be edited', `DELETE FROM price_history`, /append-only/)
await db.exec(`INSERT INTO stocktakes(id,title,created_by) VALUES (${U(70)},'t',${U(2)})`)
await rejects('two open stocktakes', `INSERT INTO stocktakes(title,created_by) VALUES ('t2',${U(2)})`, /one_open_stocktake/)
await db.exec(`INSERT INTO stocktake_lines(stocktake_id,variant_id,on_hand_then) VALUES (${U(70)},${U(7)},2)`)
ok('the stock at the moment of the download can be kept', true)
await db.exec(`DELETE FROM stocktake_lines`)
await rejects('a count without its person', `INSERT INTO stocktake_lines(stocktake_id,variant_id,counted,on_hand_then) VALUES (${U(70)},${U(7)},1,2)`, /check constraint/)
await db.exec(`INSERT INTO collections(slug,name,is_automatic,gender,min_age_months,max_age_months) VALUES ('g','G',true,'GIRLS',0,12)`)
await rejects('rules on a collection chosen by hand', `INSERT INTO collections(slug,name,gender) VALUES ('h','H','GIRLS')`, /rules_only_if_automatic/)
await rejects('a picture that is ready without its size', `INSERT INTO media_assets(storage_key,mime,bytes,sha256,status) VALUES ('k','image/webp',1,'\\x00','READY')`, /check constraint/)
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
await rejects('a second factor needs its secret', `UPDATE staff_users SET mfa_enrolled_at=now() WHERE id=${U(2)}`, /check constraint/)
await rejects('duplicate colour/size variant', `INSERT INTO product_variants(product_id,sku,color_id,size_id,size_system_id,price_irr) VALUES (${U(4)},'FES-OTHER',${U(5)},${U(6)},${U(50)},10)`, /product_id_color_id_size_id/)
await rejects('non-whole-toman price', `UPDATE product_variants SET price_irr=3400005`, /price_irr/)
await rejects('negative cart quantity', `WITH c AS (INSERT INTO carts(customer_id) VALUES (${U(1)}) RETURNING id) INSERT INTO cart_items(cart_id,variant_id,qty) SELECT id,${U(7)},-5 FROM c`, /qty/)
await db.exec(`INSERT INTO audit_logs(action,entity_type,entity_id,request_id) VALUES ('x','y','z','r')`)
await rejects('audit log cannot be edited', `UPDATE audit_logs SET action='q'`, /append-only/)
await rejects('audit log cannot be deleted', `DELETE FROM audit_logs`, /append-only/)
await rejects('online order without customer', `INSERT INTO orders(idempotency_key,request_hash,items_gross_irr,shipping_irr,total_irr,reservation_expires_at) VALUES (${U(95)},'\\x00',10,0,10,now())`, /online_needs_customer/)
await rejects('in-store sale without a staff member', `INSERT INTO orders(channel,status,paid_at,idempotency_key,request_hash,items_gross_irr,shipping_irr,total_irr) VALUES ('IN_STORE','DELIVERED',now(),${U(96)},'\\x00',10,0,10)`, /staff_channel_needs_staff/)
await db.exec(`INSERT INTO orders(id,channel,staff_id,status,paid_at,idempotency_key,request_hash,items_gross_irr,shipping_irr,total_irr) VALUES (${U(30)},'IN_STORE',${U(2)},'DELIVERED',now(),${U(97)},'\\x00',100,0,100)`)
await db.exec(`INSERT INTO payment_attempts(order_id,method,recorded_by,provider,amount_irr,status,verified_at) VALUES (${U(30)},'CASH',${U(2)},'till',40,'SUCCEEDED',now()),(${U(30)},'CARD_TERMINAL',${U(2)},'till',60,'SUCCEEDED',now())`)
ok('in-store sale split between cash and card', true)
await rejects('same in-store sale submitted twice', `INSERT INTO orders(channel,staff_id,status,paid_at,idempotency_key,request_hash,items_gross_irr,shipping_irr,total_irr) VALUES ('IN_STORE',${U(2)},'DELIVERED',now(),${U(97)},'\\x00',100,0,100)`, /idempotency_key/)
await rejects('staff cannot record an online payment', `INSERT INTO payment_attempts(order_id,method,recorded_by,provider,amount_irr) VALUES (${U(10)},'ONLINE',${U(2)},'sandbox',10)`, /online_never_by_staff/)
await rejects('redirect to another site', `INSERT INTO url_redirects(from_path,to_path) VALUES ('/a','//evil.test')`, /to_path/)
await db.exec(`INSERT INTO suppliers(id,name) VALUES (${U(40)},'S'); INSERT INTO purchases(id,supplier_id,purchased_on,created_by) VALUES (${U(41)},${U(40)},now(),${U(2)})`)
await rejects('receiving more than ordered', `INSERT INTO purchase_items(purchase_id,variant_id,qty_ordered,qty_received,unit_cost_irr) VALUES (${U(41)},${U(7)},5,6,10)`, /not_over_received/)
await rejects('purchase receipt without a cost', `INSERT INTO inventory_movements(variant_id,delta,reason,operation_id,purchase_id) VALUES (${U(7)},5,'RECEIPT',${U(63)},${U(41)})`, /receipt_has_cost/)
await rejects('negative expense', `INSERT INTO expenses(category,amount_irr,spent_on,description,created_by) VALUES ('RENT',-1,now(),'x',${U(2)})`, /amount_irr/)
const count = async () => (await q(`SELECT count(*)::int n FROM information_schema.tables WHERE table_schema='public'`))[0].n
const first = await count()
await db.exec(readFileSync(new URL('./schema-future.sql', import.meta.url), 'utf8'))
ok('later-release schema loads over existing data', true)
const noPk = await q(`SELECT relname FROM pg_class c WHERE relkind='r' AND relnamespace='public'::regnamespace AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid=c.oid AND contype='p')`)
ok(`every table has a primary key ${noPk.map((r) => r.relname)}`, noPk.length === 0)
// A foreign key without an index makes deletes and joins scan the whole table.
const noIdx = await q(`SELECT c.conrelid::regclass::text t, a.attname col FROM pg_constraint c JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=c.conkey[1] WHERE c.contype='f' AND NOT EXISTS (SELECT 1 FROM pg_index i WHERE i.indrelid=c.conrelid AND i.indkey[0]=c.conkey[1]) ORDER BY 1,2`)
if (process.argv[3] === '--audit') {
  console.log('FK without index:', noIdx.map((r) => `${r.t}.${r.col}`).join(' '))
  for (const col of ['created_at', 'updated_at']) console.log(`without ${col}:`, (await q(`SELECT relname FROM pg_class c WHERE relkind='r' AND relnamespace='public'::regnamespace AND NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid=c.oid AND attname='${col}') ORDER BY 1`)).map((r) => r.relname).join(' '))
}
console.log(`first release ${first} tables, later releases +${(await count()) - first}`)
const t = (await q(`SELECT count(*)::int n FROM information_schema.tables WHERE table_schema='public'`))[0].n
console.log(`${t} tables; ${(await q('select version()'))[0].version.slice(0, 16)}; ${bad} failed`)
process.exit(bad ? 1 : 0)
