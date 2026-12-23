import test from 'node:test';
import assert from 'node:assert/strict';
import { ledger } from '../ledger.mjs';
import { interpret } from '../providers.mjs';
import { seedShop } from '../seed.mjs';
import { preMatchProducts } from '../catalog.mjs';
import { ensureAuthDefaults, hashPin, signSession, verifyPin, verifySession } from '../auth.mjs';
import { restoreFromGitHub, uploadToGitHub } from '../githubBackup.mjs';
import { restoreFromCloud, uploadToCloud } from '../cloudBackup.mjs';
import { gzipSync } from 'node:zlib';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

test('sale, retry, atomic rollback and stock receipt',()=>{
 const shop=ledger(':memory:');
 shop.product({name:'Atta',stock:10,price:40,unit:'kg'});
 shop.product({name:'Milk',stock:12,price:30,unit:'packet'});
 const [atta,milk]=shop.state().products;
 const bill={id:'demo',lines:[{id:atta.id,quantity:1.5},{id:milk.id,quantity:1}]};
 shop.sale(bill);shop.sale(bill);
 assert.equal(shop.state().today,9000);
 assert.deepEqual(shop.history(0),{hasMore:false,sales:[{id:'demo',day:shop.history(0).sales[0].day,total:9000,lines:bill.lines}]});
 assert.deepEqual(shop.state().products.map(x=>x.stock),[8500,11]);
 shop.setProductAvailability(milk.id,false);
 assert.throws(()=>shop.sale({id:'other',lines:[bill.lines[0],{id:milk.id,quantity:40}]}));
 shop.setProductAvailability(milk.id,true);
 // Unlimited plates allowed when available
 shop.sale({id:'bulk-cafe',lines:[{id:milk.id,quantity:40}]});
 assert.equal(shop.state().products[1].stock,0);
 shop.receive({id:milk.id,quantity:2});
 assert.equal(shop.state().products[1].stock,2);
 shop.db.close();
});

test('brand variants share salt aliases and have distinct sellable IDs',()=>{
 const shop=ledger(':memory:');
 try {
   for(const brand of ['Tata','Catch'])shop.product({brand,name:'Salt 1 kg',stock:5,unit:'packet',price:28});
   const products=shop.state().products;
   assert.deepEqual(products.map(p=>p.name),['Catch Salt 1 kg','Tata Salt 1 kg']);
   assert.notEqual(products[0].id,products[1].id);
   assert.ok(products.every(p=>p.aliases.includes('नमक') && p.aliases.includes('namak')));
 } finally {shop.db.close()}
});

test('audio routing uses Gemini directly or Sarvam transcription followed by Gemini',async(t)=>{
 const before={...process.env};
 process.env.GEMINI_API_KEY='test';process.env.SARVAM_API_KEY='test';
 t.after(()=>{for(const k of ['GEMINI_API_KEY','SARVAM_API_KEY']){if(before[k])process.env[k]=before[k];else delete process.env[k]}});
 const calls=[];
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
   calls.push({url,body:opts.body});
   if(url.includes('sarvam'))return Response.json({transcript:'ek doodh'});
   return Response.json({candidates:[{content:{parts:[{functionCall:{name:'counter_action',args:{action:'answer',transcript:'hello',reply:'Which milk?'}}}]}}]});
 });
 const input={audio:'AAAA',lines:[]};
 await interpret({...input,provider:'gemini'},[],0);
 assert.equal(calls.length,1);
 assert.equal(JSON.parse(calls[0].body).contents[0].parts[0].inlineData.mimeType,'audio/wav');
 const output=await interpret({...input,provider:'sarvam'},[],0);
 assert.equal(output.transcript,'ek doodh');
 assert.equal(calls[1].body.get('model'),'saaras:v4');
 assert.match(calls[2].body,/ek doodh/);
});


test('command requests only matching catalog records and preserves tool context',async t=>{
 const before=process.env.GEMINI_API_KEY;
 process.env.GEMINI_API_KEY='test';
 t.after(()=>{if(before)process.env.GEMINI_API_KEY=before;else delete process.env.GEMINI_API_KEY});
 const calls=[];
 const rows=[{id:'salt',name:'Tata Salt 1 kg',aliases:['namak']},{id:'other',name:'Unrelated tea'}];
 t.mock.method(globalThis,'fetch',async(url,options)=>{
   calls.push(JSON.parse(options.body));
   const fn=calls.length===1?{name:'find_products',args:{query:'namak'}}:
     {name:'counter_action',args:{action:'bill',lines:[{id:'salt',quantity:1}],reply:'Added'}};
   return Response.json({candidates:[{content:{role:'model',parts:[{functionCall:fn,thoughtSignature:'context'}]}}]});
 });
 const action=await interpret({provider:'gemini',text:'ek namak',lines:[]},rows,0);
 assert.equal(action.lines[0].id,'salt');
 assert.doesNotMatch(JSON.stringify(calls),/Unrelated tea/);
 assert.equal(calls[1].contents[1].parts[0].thoughtSignature,'context');
 assert.equal(calls[1].contents[2].parts[0].functionResponse.response.matches[0].id,'salt');
});

test('product update and sales reports summarize daily, weekly, monthly and top products',()=>{
 const shop=ledger(':memory:');
 try {
   shop.product({brand:'Tata',name:'Salt 1 kg',stock:10,unit:'packet',price:28});
   const [salt]=shop.state().products;
   shop.updateProduct(salt.id,{brand:'Tata',name:'Salt 1 kg',stock:15,unit:'packet',price:30});
   const [updated]=shop.state().products;
   assert.equal(updated.price,3000);
   assert.equal(updated.stock,15);
   shop.sale({id:'bill-1',lines:[{id:updated.id,quantity:2}]});
   const r=shop.reports();
   assert.equal(r.today.total,6000);
   assert.equal(r.today.count,1);
   assert.equal(r.week.total,6000);
   assert.equal(r.month.total,6000);
   assert.equal(r.topProducts[0].id,updated.id);
   assert.equal(r.topProducts[0].quantity,2);
   assert.equal(r.topProducts[0].revenue,6000);
 } finally {shop.db.close()}
});

test('command handles get_sales_summary tool round trip',async t=>{
 const before=process.env.GEMINI_API_KEY;
 process.env.GEMINI_API_KEY='test';
 t.after(()=>{if(before)process.env.GEMINI_API_KEY=before;else delete process.env.GEMINI_API_KEY});
 const calls=[];
 t.mock.method(globalThis,'fetch',async(url,options)=>{
   calls.push(JSON.parse(options.body));
   const fn=calls.length===1?{name:'get_sales_summary',args:{}}:
     {name:'counter_action',args:{action:'answer',transcript:'aaj ki sale?',reply:'Aaj ₹60 ki sale hui.'}};
   return Response.json({candidates:[{content:{role:'model',parts:[{functionCall:fn}]}}]});
 });
 const action=await interpret({provider:'gemini',text:'aaj ki sale?',lines:[]},[],6000,{reports:{today:{total:6000,count:1}}});
 assert.equal(action.action,'answer');
 assert.equal(calls[1].contents[2].parts[0].functionResponse.response.today.rupees,60);
 assert.equal(action.uiCard.type,'sales_summary');
});

test('seedShop populates historical sales and reports out of the box',()=>{
 const shop=ledger(':memory:');
 try {
   const res=seedShop(shop);
   assert.ok(res.addedProducts>20);
   assert.ok(res.addedSales>=15);
   const r=shop.reports();
   assert.equal(r.daily.length,14);
   assert.ok(r.month.total>0);
   assert.ok(r.brandBreakdown.length>0);
   assert.ok(shop.history(0).sales.length>=15);
 } finally {shop.db.close()}
});

test('command handles update_product inventory mutation and returns uiCard',async t=>{
 const before=process.env.GEMINI_API_KEY;
 process.env.GEMINI_API_KEY='test';
 t.after(()=>{if(before)process.env.GEMINI_API_KEY=before;else delete process.env.GEMINI_API_KEY});
 const shop=ledger(':memory:');
 try {
   shop.product({brand:'Tata',name:'Salt 1 kg',stock:10,unit:'packet',price:28});
   const [salt]=shop.state().products;
   let step=0;
   t.mock.method(globalThis,'fetch',async()=>{
     step++;
     const fn=step===1
       ?{name:'update_product',args:{id:salt.id,price:32}}
       :{name:'counter_action',args:{action:'answer',transcript:'Tata salt rate 32 kar do',reply:'Updated Tata Salt price to ₹32.'}};
     return Response.json({candidates:[{content:{role:'model',parts:[{functionCall:fn}]}}]});
   });
   const action=await interpret({provider:'gemini',text:'Tata salt rate 32 kar do',lines:[]},shop.state().products,0,{
     onUpdateProduct:(u)=>{
       const existing=shop.state().products.find(p=>p.id===u.id);
       shop.updateProduct(u.id,{name:existing.name,brand:existing.brand,unit:existing.unit,price:u.price,stock:existing.stock});
       return shop.state();
     }
   });
   assert.equal(action.uiCard.type,'inventory_updated');
   assert.equal(shop.state().products[0].price,3200);
 } finally {shop.db.close()}
});

test('custom spoken nicknames persist and preMatchProducts finds them for 1-hop commands',()=>{
 const shop=ledger(':memory:');
 try {
   shop.product({brand:'Red Label',name:'Tea 500 g',stock:10,unit:'packet',price:220});
   const [tea]=shop.state().products;
   const updated=shop.addAlias(tea.id,'lal wala');
   assert.ok(updated.products[0].aliases.includes('lal wala'));
   const candidates=preMatchProducts(updated.products,'do lal wala dena');
   assert.equal(candidates[0].id,tea.id);
 } finally {shop.db.close()}
});

test('BYOK geminiKey works even when server GEMINI_API_KEY is unset',async t=>{
 const before=process.env.GEMINI_API_KEY;
 delete process.env.GEMINI_API_KEY;
 t.after(()=>{if(before)process.env.GEMINI_API_KEY=before});
 let sentKey='';
 t.mock.method(globalThis,'fetch',async(url,options)=>{
   sentKey=options.headers['x-goog-api-key'];
   return Response.json({candidates:[{content:{parts:[{functionCall:{name:'counter_action',args:{action:'answer',transcript:'hi',reply:'Namaste!'}}}]}}]});
 });
 const res=await interpret({provider:'gemini',text:'hi',lines:[]},[],0,{keys:{geminiKey:'byok-key-123'}});
 assert.equal(sentKey,'byok-key-123');
 assert.equal(res.reply,'Namaste!');
});

test('colab OpenAI-compatible provider runs tools and returns counter_action',async t=>{
 let callCount=0;
 t.mock.method(globalThis,'fetch',async(url)=>{
   callCount++;
   assert.equal(url,'https://demo.trycloudflare.com/v1/chat/completions');
   if(callCount===1){
     return Response.json({choices:[{message:{role:'assistant',tool_calls:[{id:'tc1',type:'function',function:{name:'get_sales_summary',arguments:'{}'}}]}}]});
   }
   return Response.json({choices:[{message:{role:'assistant',tool_calls:[{id:'tc2',type:'function',function:{name:'counter_action',arguments:JSON.stringify({action:'answer',transcript:'aaj ki sale?',reply:'Aaj ₹60 ki sale hui.'})}}]}}]});
 });
 const res=await interpret({provider:'colab',text:'aaj ki sale?',lines:[]},[],6000,{
   keys:{colabUrl:'https://demo.trycloudflare.com/v1',colabModel:'qwen2.5:7b'},
   reports:{today:{total:6000,count:1}}
 });
 assert.equal(res.uiCard.type,'sales_summary');
 assert.equal(res.reply,'Aaj ₹60 ki sale hui.');
});

test('colab audio routes through /audio/transcriptions then /chat/completions',async t=>{
 const urls=[];
 t.mock.method(globalThis,'fetch',async(url)=>{
   urls.push(url);
   if(url.endsWith('/audio/transcriptions'))return Response.json({text:'ek namak'});
   return Response.json({choices:[{message:{role:'assistant',tool_calls:[{id:'tc1',type:'function',function:{name:'counter_action',arguments:JSON.stringify({action:'answer',transcript:'ek namak',reply:'Added salt.'})}}]}}]});
 });
 const res=await interpret({provider:'colab',audio:'AAAA',lines:[]},[],0,{keys:{colabUrl:'https://demo.trycloudflare.com/v1'}});
 assert.deepEqual(urls,['https://demo.trycloudflare.com/v1/audio/transcriptions','https://demo.trycloudflare.com/v1/chat/completions']);
 assert.equal(res.transcript,'ek namak');
});

test('groq provider routes audio through Groq Whisper and tool calls through Groq chat',async t=>{
 const calls=[];
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
   calls.push({url,auth:opts.headers.authorization});
   if(url.endsWith('/audio/transcriptions'))return Response.json({text:'aaj ki sale?'});
   return Response.json({choices:[{message:{role:'assistant',tool_calls:[{id:'tc1',type:'function',function:{name:'counter_action',arguments:JSON.stringify({action:'answer',transcript:'aaj ki sale?',reply:'Aaj ₹60 ki sale hui.'})}}]}}]});
 });
 const res=await interpret({provider:'groq',audio:'AAAA',lines:[]},[],6000,{keys:{groqKey:'gsk-test-123',groqModel:'qwen/qwen3-32b'}});
 assert.equal(calls[0].url,'https://api.groq.com/openai/v1/audio/transcriptions');
 assert.equal(calls[0].auth,'Bearer gsk-test-123');
 assert.equal(calls[1].url,'https://api.groq.com/openai/v1/chat/completions');
 assert.equal(res.reply,'Aaj ₹60 ki sale hui.');
});

test('gemini auto-falls back to next high-quota model on HTTP 429',async t=>{
 const before=process.env.GEMINI_API_KEY;
 process.env.GEMINI_API_KEY='test';
 t.after(()=>{if(before)process.env.GEMINI_API_KEY=before;else delete process.env.GEMINI_API_KEY});
 const urls=[];
 t.mock.method(globalThis,'fetch',async(url)=>{
   urls.push(url);
   if(urls.length===1)return new Response('rate limited',{status:429});
   return Response.json({candidates:[{content:{parts:[{functionCall:{name:'counter_action',args:{action:'answer',transcript:'hi',reply:'Namaste!'}}}]}}]});
 });
 const res=await interpret({provider:'gemini',geminiModel:'gemini-3.8-flash',text:'hi',lines:[]},[],0);
 assert.match(urls[0],/gemini-3\.8-flash/);
 assert.match(urls[1],/gemini-3\.5-flash-lite/);
 assert.equal(res.reply,'Namaste!');
});

test('apply_discount tool calculates per-item and bill discounts and ledger persists them',async t=>{
 const before=process.env.GEMINI_API_KEY;
 process.env.GEMINI_API_KEY='test';
 t.after(()=>{if(before)process.env.GEMINI_API_KEY=before;else delete process.env.GEMINI_API_KEY});
 const shop=ledger(':memory:');
 try {
   shop.product({name:'Loose Sugar',stock:20,unit:'kg',price:45});
   const [sugar]=shop.state().products;
   let step=0;
   t.mock.method(globalThis,'fetch',async()=>{
     step++;
     const fn=step===1
       ?{name:'apply_discount',args:{target:'item',productId:sugar.id,discountType:'custom_rate',value:40}}
       :{name:'counter_action',args:{action:'answer',transcript:'cheeni 40 laga do',reply:'Cheeni ₹40/kg kar di.'}};
     return Response.json({candidates:[{content:{role:'model',parts:[{functionCall:fn}]}}]});
   });
   const res=await interpret({provider:'gemini',text:'cheeni 40 laga do',lines:[{id:sugar.id,quantity:2}]},shop.state().products,0);
   assert.equal(res.billUpdated.lines[0].unitPrice,4000);
   shop.sale({id:'disc-bill',lines:res.billUpdated.lines,discount:500});
   assert.equal(shop.state().today,7500);
 } finally {shop.db.close()}
});

test('auth PIN hashing and signed session tokens work reliably',()=>{
 const shop=ledger(':memory:');
 try {
   const cfg=ensureAuthDefaults(shop);
   assert.ok(verifyPin('1234',cfg.shop_pin_hash));
   assert.equal(verifyPin('9999',cfg.shop_pin_hash),false);
   const customHash=hashPin('4567');
   assert.ok(verifyPin('4567',customHash));
   const token=signSession({role:'owner',shopId:'momora',exp:Date.now()+60000},cfg.session_secret);
   const verified=verifySession(token,cfg.session_secret);
   assert.equal(verified.shopId,'momora');
   assert.equal(verifySession(token+'x',cfg.session_secret),null);
 } finally {shop.db.close()}
});

test('running orders assign memorable tokens, settle into sales, and support optional customers and offers',()=>{
 const shop=ledger(':memory:');
 try {
   seedShop(shop);
   const state=shop.state();
   assert.equal(state.shop.name,'Momora');
   assert.ok(state.offers.length>=4);
   assert.ok(state.orders.length>=4);

   const cust=shop.saveCustomer({name:'Aman'});
   assert.equal(cust.name,'Aman');
   assert.equal(cust.points,0);

   const momo=state.products.find(p=>p.name.includes('Veg Momos (Half)'));
   const orders=shop.createOrder({label:'Table 9',lines:[{id:momo.id,quantity:2}],customer_id:cust.id});
   const created=orders.find(o=>o.label==='Table 9');
   assert.ok(created.token_no>=5);

   const settled=shop.settleOrder(created.id,'upi');
   assert.equal(settled.orders.some(o=>o.id===created.id),false);
   assert.ok(settled.today>=momo.price*2);
 } finally {shop.db.close()}
});

test('Order Book AI tools add items, mark single item served without dropping price, and settle',async t=>{
 const before=process.env.GEMINI_API_KEY;
 process.env.GEMINI_API_KEY='test';
 t.after(()=>{if(before)process.env.GEMINI_API_KEY=before;else delete process.env.GEMINI_API_KEY});
 const shop=ledger(':memory:');
 try {
   seedShop(shop);
   const momo=shop.state().products.find(p=>p.name.includes('Veg Momos (Half)'));
   const fries=shop.state().products.find(p=>p.name.includes('Classic Fries'));
   const order=shop.listOrders()[0];
   shop.updateOrder(order.id,{lines:[{id:momo.id,quantity:1}]});

   let step=0;
   t.mock.method(globalThis,'fetch',async()=>{
     step++;
     if(step===1)return Response.json({candidates:[{content:{role:'model',parts:[{functionCall:{name:'add_to_order',args:{token_no:order.token_no,lines:[{id:fries.id,quantity:1}]}}}]}}]});
     if(step===2)return Response.json({candidates:[{content:{role:'model',parts:[{functionCall:{name:'mark_order_item_served',args:{token_no:order.token_no,product_id:momo.id,served:true}}}]}}]});
     return Response.json({candidates:[{content:{role:'model',parts:[{functionCall:{name:'counter_action',args:{action:'answer',view:'Orders',transcript:'momos serve ho gaya',reply:'Marked momos served.'}}}]}}]});
   });

   const res=await interpret({provider:'gemini',text:'add fries and mark momos served',lines:[]},shop.state().products,0,{
     orders:shop.listOrders(),
     offers:shop.listOffers(),
     onUpdateOrder:(id,patch)=>{shop.updateOrder(id,patch);return shop.state();}
   });
   assert.equal(res.view,'Orders');
   const updated=shop.listOrders().find(o=>o.id===order.id);
   assert.equal(updated.lines.length,2);
   assert.equal(updated.lines[0].served,true);
   assert.equal(updated.lines[1].id,fries.id);
   const settled=shop.settleOrder(updated.id,'cash');
   assert.equal(settled.today>=momo.price+fries.price,true);
 } finally {shop.db.close()}
});

test('bulk Order Book tools mark all orders ready and all items served in one call',async t=>{
 const before=process.env.GEMINI_API_KEY;
 process.env.GEMINI_API_KEY='test';
 t.after(()=>{if(before)process.env.GEMINI_API_KEY=before;else delete process.env.GEMINI_API_KEY});
 const shop=ledger(':memory:');
 try {
   seedShop(shop);
   const firstOrder=shop.listOrders()[0];
   let step=0;
   t.mock.method(globalThis,'fetch',async()=>{
     step++;
     if(step===1)return Response.json({candidates:[{content:{role:'model',parts:[{functionCall:{name:'mark_order_item_served',args:{token_no:firstOrder.token_no,all:true}}}]}}]});
     if(step===2)return Response.json({candidates:[{content:{role:'model',parts:[{functionCall:{name:'mark_order_ready',args:{all:true}}}]}}]});
     return Response.json({candidates:[{content:{role:'model',parts:[{functionCall:{name:'counter_action',args:{action:'answer',view:'Orders',transcript:'sab done karo',reply:'All orders ready.'}}}]}}]});
   });
   await interpret({provider:'gemini',text:'sab done karo',lines:[]},shop.state().products,0,{
     orders:shop.listOrders(),
     offers:shop.listOffers(),
     onUpdateOrder:(id,patch)=>{shop.updateOrder(id,patch);return shop.state();}
   });
   const ordersAfter=shop.listOrders();
   assert.ok(ordersAfter.every(o=>o.status==='ready'));
   assert.ok(ordersAfter.find(o=>o.id===firstOrder.id).lines.every(l=>l.served===true));
 } finally {shop.db.close()}
});

test('customer management assigns tag_id, matches last-4 digits, and attaches to order via AI tools',async t=>{
 const before=process.env.GEMINI_API_KEY;
 process.env.GEMINI_API_KEY='test';
 t.after(()=>{if(before)process.env.GEMINI_API_KEY=before;else delete process.env.GEMINI_API_KEY});
 const shop=ledger(':memory:');
 try {
   seedShop(shop);
   const saved=shop.saveCustomer({name:'Priya',phone:'9876543210'});
   assert.equal(saved.tag_id,'C-001');
   assert.equal(shop.listCustomers('3210')[0].id,saved.id);
   assert.equal(shop.listCustomers('C-001')[0].id,saved.id);

   const order=shop.listOrders()[0];
   let step=0;
   t.mock.method(globalThis,'fetch',async()=>{
     step++;
     if(step===1)return Response.json({candidates:[{content:{role:'model',parts:[{functionCall:{name:'attach_customer_to_order',args:{token_no:order.token_no,query:'3210'}}}]}}]});
     return Response.json({candidates:[{content:{role:'model',parts:[{functionCall:{name:'counter_action',args:{action:'answer',view:'Orders',transcript:'attach 3210',reply:'Attached.'}}}]}}]});
   });
   await interpret({provider:'gemini',text:'attach 3210 to order 1',lines:[]},shop.state().products,0,{
     orders:shop.listOrders(),
     onFindCustomers:(q)=>shop.listCustomers(q),
     onUpdateOrder:(id,patch)=>{shop.updateOrder(id,patch);return shop.state();}
   });
   const updated=shop.listOrders().find(o=>o.id===order.id);
   assert.equal(updated.customer_id,saved.id);

   // Edit & delete customer via AI tools
   let custStep=0;
   t.mock.method(globalThis,'fetch',async()=>{
     custStep++;
     if(custStep===1)return Response.json({candidates:[{content:{role:'model',parts:[{functionCall:{name:'save_customer',args:{query:'3210',name:'Priya Sharma'}}}]}}]});
     if(custStep===2)return Response.json({candidates:[{content:{role:'model',parts:[{functionCall:{name:'delete_customer',args:{query:'C-001'}}}]}}]});
     return Response.json({candidates:[{content:{role:'model',parts:[{functionCall:{name:'counter_action',args:{action:'answer',transcript:'delete C-001',reply:'Deleted.'}}}]}}]});
   });
   await interpret({provider:'gemini',text:'rename Priya and delete C-001',lines:[]},shop.state().products,0,{
     onFindCustomers:(q)=>shop.listCustomers(q),
     onSaveCustomer:(c)=>shop.saveCustomer(c),
     onDeleteCustomer:(id)=>shop.deleteCustomer(id),
   });
   assert.equal(shop.listCustomers().length,0);
 } finally {shop.db.close()}
});

test('GitHub private repo backup uploads and restores gzipped SQLite cleanly',async t=>{
 const prevToken=process.env.GITHUB_BACKUP_TOKEN;
 const prevRepo=process.env.GITHUB_BACKUP_REPO;
 process.env.GITHUB_BACKUP_TOKEN='ghp_test';
 process.env.GITHUB_BACKUP_REPO='owner/momora-backups';
 t.after(()=>{
   if(prevToken)process.env.GITHUB_BACKUP_TOKEN=prevToken;else delete process.env.GITHUB_BACKUP_TOKEN;
   if(prevRepo)process.env.GITHUB_BACKUP_REPO=prevRepo;else delete process.env.GITHUB_BACKUP_REPO;
 });

 const sampleGz=gzipSync(Buffer.from('SQLite format 3\0test'));
 let uploadedBase64='';
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
   if(opts?.method==='PUT'){
     uploadedBase64=JSON.parse(opts.body).content;
     return Response.json({content:{sha:'newsha'}});
   }
   return Response.json({sha:'oldsha',content:sampleGz.toString('base64')});
 });

 const ok=await uploadToGitHub(sampleGz,'test backup');
 assert.equal(ok.synced,true);
 assert.equal(uploadedBase64,sampleGz.toString('base64'));

 const tmpDir=await mkdtemp(path.join(os.tmpdir(),'momora-gh-'));
 try {
   const target=path.join(tmpDir,'shop.sqlite');
   const restored=await restoreFromGitHub(target);
   assert.equal(restored,true);
   const contents=await readFile(target,'utf8');
   assert.equal(contents,'SQLite format 3\0test');
 } finally {
   await rm(tmpDir,{recursive:true,force:true});
 }
});

test('resetData clears demo sales/orders/customers and clean reseed loads menu with zero fake sales',()=>{
 const shop=ledger(':memory:');
 try {
   seedShop(shop);
   assert.ok(shop.listOrders().length>0);
   assert.ok(shop.history(0).sales.length>0);
   shop.saveCustomer({name:'Test User'});

   const afterClear=shop.resetData('clear_activity');
   assert.equal(afterClear.orders.length,0);
   assert.equal(afterClear.today,0);
   assert.equal(shop.listCustomers().length,0);
   assert.ok(afterClear.products.length>=60);

   shop.resetData('clear_all');
   seedShop(shop,{includeDemoHistory:false});
   const clean=shop.state();
   assert.ok(clean.products.length>=60);
   assert.ok(clean.offers.length>=4);
   assert.equal(clean.orders.length,0);
   assert.equal(shop.history(0).sales.length,0);
 } finally {shop.db.close()}
});

test('Supabase Storage backup uploads and restores gzipped SQLite cleanly',async t=>{
 const prevUrl=process.env.SUPABASE_URL;
 const prevKey=process.env.SUPABASE_SERVICE_KEY;
 process.env.SUPABASE_URL='https://demo.supabase.co';
 process.env.SUPABASE_SERVICE_KEY='sb-service-key';
 t.after(()=>{
   if(prevUrl)process.env.SUPABASE_URL=prevUrl;else delete process.env.SUPABASE_URL;
   if(prevKey)process.env.SUPABASE_SERVICE_KEY=prevKey;else delete process.env.SUPABASE_SERVICE_KEY;
 });

 const sampleGz=gzipSync(Buffer.from('SQLite format 3\0sb'));
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
   assert.match(url,/https:\/\/demo\.supabase\.co\/storage\/v1\/object\/momora-backups\/momora-latest\.sqlite\.gz/);
   if(opts?.method==='POST'){
     return Response.json({Key:'momora-backups/momora-latest.sqlite.gz'});
   }
   return new Response(sampleGz,{status:200});
 });

 const up=await uploadToCloud(sampleGz);
 assert.equal(up.provider,'supabase');
 assert.equal(up.synced,true);

 const tmpDir=await mkdtemp(path.join(os.tmpdir(),'momora-sb-'));
 try {
   const target=path.join(tmpDir,'shop.sqlite');
   const restored=await restoreFromCloud(target);
   assert.equal(restored,true);
   const contents=await readFile(target,'utf8');
   assert.equal(contents,'SQLite format 3\0sb');
 } finally {
   await rm(tmpDir,{recursive:true,force:true});
 }
});
