import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { ledger,check } from './ledger.mjs';
import { interpret,liveSession,synthesizeSpeech } from './providers.mjs';
import { seedShop } from './seed.mjs';
const directory=process.env.DATA_DIR||'data';
await mkdir(directory,{recursive:true});
const shop=ledger(path.join(directory,'shop.sqlite'));
if(shop.state().products.length===0){seedShop(shop);}
const root=path.resolve('dist');
const development = process.argv.includes('--dev');
let vite;
const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  const json=(value,status=200)=>{res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(value));};
  try {
    if(url.pathname.startsWith('/api/')){
      if(req.method==='GET' && url.pathname==='/api/shop')return json({...shop.state(),hasGeminiKey:Boolean(process.env.GEMINI_API_KEY)});
      if(req.method==='GET' && url.pathname==='/api/sales')return json(shop.history(Number(url.searchParams.get('page')||0)));
      if(req.method==='GET' && url.pathname==='/api/reports')return json(shop.reports());
      check((req.method==='POST'||req.method==='PUT') && req.headers['content-type']?.startsWith('application/json'),'Expected a JSON request.');
      if(req.headers.origin)check(new URL(req.headers.origin).host===req.headers.host,'Origin mismatch.');
      const chunks=[];let size=0;
      for await(const chunk of req){size+=chunk.length;check(size<=5e6,'Request too large.');chunks.push(chunk);}
      const body=JSON.parse(Buffer.concat(chunks).toString());
      const keys={
        geminiKey:String(req.headers['x-gemini-key']||'').trim(),
        sarvamKey:String(req.headers['x-sarvam-key']||'').trim(),
        groqKey:String(req.headers['x-groq-key']||'').trim(),
        groqModel:String(req.headers['x-groq-model']||'').trim(),
        colabUrl:String(req.headers['x-colab-url']||'').trim(),
        colabSttUrl:String(req.headers['x-colab-stt-url']||'').trim(),
        colabModel:String(req.headers['x-colab-model']||'').trim(),
      };
      if(url.pathname==='/api/live-session')return json(await liveSession(keys));
      if(url.pathname==='/api/tts')return json(await synthesizeSpeech(body.text,keys));
      if(url.pathname==='/api/products'){shop.product(body);return json(shop.state());}
      if(url.pathname==='/api/products/alias'){return json(shop.addAlias(body.id,body.alias));}
      if(url.pathname.startsWith('/api/products/')){const id=url.pathname.slice('/api/products/'.length);shop.updateProduct(id,body);return json(shop.state());}
      if(url.pathname==='/api/receipts')return json(shop.receive(body));
      if(url.pathname==='/api/sales')return json(shop.sale(body));
      if(url.pathname==='/api/command'){
        let {products,today}=shop.state();
        const reports=shop.reports();
        const recentSales=shop.history(0).sales.slice(0,5);
        return json(await interpret(body,products,today,{
          keys,
          reports,
          recentSales,
          onAddProduct:(p)=>{shop.product(p);return shop.state();},
          onReceiveStock:(r)=>shop.receive(r),
          onUpdateProduct:(u)=>{
            const existing=shop.state().products.find(p=>p.id===u.id);
            check(existing,'Product not found.');
            shop.updateProduct(u.id,{
              name:u.name??existing.name,
              brand:u.brand??existing.brand,
              unit:u.unit??existing.unit,
              price:u.price??(existing.price/100),
              stock:u.stock??(existing.stock/(existing.unit==='kg'?1000:1)),
            });
            return shop.state();
          },
          onSaveNickname:(id,alias)=>shop.addAlias(id,alias),
        }));
      }
      return json({error:'Unknown route'},404);
    }
    if (vite) return vite.middlewares(req, res);
    const file=path.resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
    check(file.startsWith(root+path.sep),'Invalid path.');
    const data=await readFile(file);
    res.writeHead(200,{'content-type':({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css'})[path.extname(file)]||'application/octet-stream'});res.end(data);
  } catch(e){json({error:e.code==='ENOENT'?'File unavailable. Run npm run build.':e.message},e.code==='ENOENT'?404:400);}
});
if (development) {
  const { createServer } = await import('vite');
  vite = await createServer({ server: { middlewareMode: true, hmr: { server } } });
}
const host = process.env.HOST || (process.env.PORT ? '0.0.0.0' : '127.0.0.1');
server.listen(Number(process.env.PORT || (development ? 5173 : 3000)), host, () => {
  console.log('Kirana Counter: http://' + host + ':' + server.address().port);
});
