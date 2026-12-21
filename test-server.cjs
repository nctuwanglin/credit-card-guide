const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const file=process.env.DASHBOARD_FILE||path.join(__dirname,fs.existsSync(path.join(__dirname,'2026信用卡回饋指南.html'))?'2026信用卡回饋指南.html':'index.html');
// 只開放 App Shell 需要的靜態檔；其餘一律 404（UI 測試據此確認沒有遺漏的資源）
const STATIC={
  '/favicon.ico':'image/x-icon',
  '/manifest.webmanifest':'application/manifest+json',
  '/sw.js':'text/javascript; charset=utf-8',
  '/icon.svg':'image/svg+xml',
  '/icon-192.png':'image/png',
  '/icon-512.png':'image/png'
};
http.createServer((req,res)=>{
  const url=req.url.split('?')[0].replace(/^\/credit-card-guide\//,'/');
  if(STATIC[url]){res.writeHead(200,{'Content-Type':STATIC[url],'Cache-Control':'no-cache'});res.end(fs.readFileSync(path.join(__dirname,url.slice(1))));return;}
  if(url!=='/'&&url!=='/index.html'){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'});res.end(fs.readFileSync(file));
}).listen(8941,'127.0.0.1');
