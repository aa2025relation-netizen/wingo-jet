const http=require('http')
const rows=[] // {tbl,rid,data}
const server=http.createServer((req,res)=>{
 let body=''
 req.on('data',c=>body+=c)
 req.on('end',()=>{
  if(req.url.startsWith('/rest/v1/mirror_rows')){
   if(req.method==='POST'){
    for(const r of JSON.parse(body)){
     const i=rows.findIndex(x=>x.tbl===r.tbl&&x.rid===r.rid)
     if(i>=0)rows[i]=r; else rows.push(r)
    }
    res.writeHead(200).end('[]')
   }else if(req.method==='DELETE'){
    const m=req.url.match(/tbl=eq\.(.*?)&rid=eq\.(.*)$/)
    if(m){const i=rows.findIndex(x=>x.tbl===m[1]&&x.rid===Number(m[2]));if(i>=0)rows.splice(i,1)}
    res.writeHead(204).end()
   }else{
    res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(rows))
   }
   console.log('FAKE',req.method,req.url.slice(0,60),'rows=',rows.length)
  }else{res.writeHead(404).end()}
 })
})
server.listen(8801,'127.0.0.1',()=>console.log('fake supabase on 8801'))
