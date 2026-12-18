import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('./dist/',import.meta.url));
const port=Number(process.env.PORT)||4174;
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.txt':'text/plain; charset=utf-8','.wasm':'application/wasm'};
try{await stat(path.join(root,'index.html'));}catch{console.error('Chưa có bản build. Chạy npm run build trước.');process.exit(1);}
const server=http.createServer(async(req,res)=>{
  if(!['GET','HEAD'].includes(req.method??'')){res.writeHead(405,{'Allow':'GET, HEAD'});res.end();return;}
  try{
    const url=new URL(req.url,'http://127.0.0.1');
    const name=decodeURIComponent(url.pathname)==='/'?'index.html':decodeURIComponent(url.pathname).slice(1);
    const file=path.resolve(root,name),relative=path.relative(root,file);
    if(relative.startsWith('..')||path.isAbsolute(relative)||name.includes('\\')||!types[path.extname(file)]||!['index.html','icon.svg','THIRD-PARTY-NOTICES.txt'].includes(name)&&!name.startsWith('assets/')){res.writeHead(404);res.end('Not found');return;}
    const data=await readFile(file);
    res.writeHead(200,{'Content-Type':types[path.extname(file)],'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"});
    res.end(req.method==='HEAD'?undefined:data);
  }catch(error){res.writeHead(error instanceof URIError?400:404);res.end('Not found');}
});
server.on('error',error=>{console.error(error.code==='EADDRINUSE'?`Cổng ${port} đang được sử dụng. Đóng app cũ hoặc đặt PORT khác.`:error.message);process.exitCode=1;});
server.listen(port,'127.0.0.1',()=>console.log(`Nhớ Từ: http://127.0.0.1:${port}\nGiữ cửa sổ này khi học; Ctrl+C để dừng.`));
