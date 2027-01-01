const http=require('http'),fs=require('fs'),path=require('path')
const root=path.join(__dirname,'public')
const mime={'.js':'application/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg','.woff2':'font/woff2','.json':'application/json','.webp':'image/webp','.ico':'image/x-icon','.gif':'image/gif','.mp3':'audio/mpeg'}
const {DatabaseSync}=require('node:sqlite')
const {randomBytes,timingSafeEqual}=require('crypto')
// Bolt's native scrypt binding fails in WebContainers. Keep Node's default N/r/p
// and the original UTF-8 salt representation so existing password hashes work.
const {syncScrypt}=require('scrypt-js')
function passwordHash(password,salt) {
 return Buffer.from(syncScrypt(Buffer.from(password,'utf8'),Buffer.from(salt,'utf8'),16384,8,1,32))
}
// DATA_DIR points at a persistent disk on hosting platforms; without it the
// SQLite file sits next to the server as before.
const dbFile=process.env.DATA_DIR?path.join(process.env.DATA_DIR,'practice.sqlite'):__dirname+'/practice.sqlite'
const db=new DatabaseSync(dbFile)
db.exec('CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,username TEXT UNIQUE,salt TEXT,hash BLOB,coins INTEGER DEFAULT 1000, enabled INTEGER DEFAULT 1)')
const store=require('./store.cjs')
// Sessions live in SQLite so logins survive server restarts and hosting sleeps.
const SESSION_MS=30*86400000
db.exec('CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid INTEGER NOT NULL,created INTEGER NOT NULL)')
function remember(token,id){
 db.prepare('INSERT OR REPLACE INTO sessions(token,uid,created) VALUES(?,?,?)').run(token,id,Date.now())
 db.prepare('DELETE FROM sessions WHERE created<?').run(Date.now()-SESSION_MS)
}
function authorized(token){
 if(!token)return
 const row=db.prepare('SELECT s.uid AS uid,s.created AS created,u.enabled AS enabled,r.cut AS cut FROM sessions s JOIN users u ON u.id=s.uid LEFT JOIN revocations r ON r.uid=u.id WHERE s.token=?').get(token)
 if(!row)return
 if(!row.enabled||row.cut>=row.created||row.created<Date.now()-SESSION_MS){
 db.prepare('DELETE FROM sessions WHERE token=?').run(token)
 return
 }
 return row.uid
}
// ADMIN_KEY lets hosting deployments pin the key from the dashboard (the file
// is git-ignored, so a fresh deploy would otherwise generate a new one).
const adminKey=process.env.ADMIN_KEY?.trim()||(fs.existsSync(__dirname+'/admin-key.txt')?fs.readFileSync(__dirname+'/admin-key.txt','utf8').trim():randomBytes(32).toString('hex'))
if(!process.env.ADMIN_KEY)fs.writeFileSync(__dirname+'/admin-key.txt',adminKey)
const read=file=>fs.readFileSync(path.join(root,file),'utf8')
const icons=dir=>fs.readdirSync(path.join(root,'apiimages/BDGWin',dir)).filter(x=>x.startsWith(dir+'_')).map(x=>'/apiimages/BDGWin/'+dir+'/'+x)
const categories=require('./GetGameCategoryList.json')
categories.forEach((x,i)=>x.categoryImg=icons('gamecategory')[i])
const lottery=['Win Go','K3','5D','Trx Win Go'].map((categoryCode,i)=>({id:i+1,categoryCode,categoryName:categoryCode,state:1,sort:i,categoryImg:icons('lotterycategory')[i]}))
const settings={areaPhoneLenList:[{area:'+91',len:'10-10',phoneLen:10}],ossUrl:'',eventRegionConfigList:[],webIco:'/logo.png',headLogo:'/wlogo.png',projectLogo:'/logo.png',projectName:'jalwa',languages:'en|hd',defaultCurrentLanguage:'en',registerMobile:'1',dollarSign:'₹'}
const games=require('./GetAllGameList.json')
games.lottery.forEach((game,i)=>game.categoryImg=lottery[i]?.categoryImg)
for(const group of Object.values(games)){
 for(const game of group.platformList||[]){
 if(game.gameNameEn==='Aviator')game.imgUrl=game.imgUrl2='/jet/img/aviator.png'
 }
}

const {randomInt}=require('crypto')
db.exec(`CREATE TABLE IF NOT EXISTS rounds(game TEXT, issue INTEGER, result INTEGER, PRIMARY KEY(game,issue));
CREATE TABLE IF NOT EXISTS next_rounds(game TEXT, issue INTEGER, result INTEGER, PRIMARY KEY(game,issue));
CREATE TABLE IF NOT EXISTS plays(id INTEGER PRIMARY KEY,uid INTEGER,game TEXT,issue INTEGER,choice TEXT,stake INTEGER,payout INTEGER,UNIQUE(uid,game,issue));`)
const periods=Object.assign(Object.create(null),{4:30,1:60,2:180,3:300})
const types=[4,1,2,3].map(typeID=>({typeID,typeName:'Win '+periods[typeID]+'s',intervalM:periods[typeID]/60,scope:'1|10|100|1000',betMultiple:'1|5|10|20|50|100',sort:typeID}))
function round(game,issue){
 const saved=db.prepare('SELECT result FROM rounds WHERE game=? AND issue=?').get(game,issue)
 if(saved)return saved.result
 const forced=db.prepare('SELECT result FROM next_rounds WHERE game=? AND issue=?').get(game,issue)
 const c=config()
 const value=forced?forced.result:game==='jet'?randomInt(Math.round(c.jetMin*100),Math.round(c.jetMax*100)+1):randomInt(10)
 db.prepare('INSERT INTO rounds VALUES(?,?,?)').run(game,issue,value)
 if(forced){
 db.prepare('DELETE FROM next_rounds WHERE game=? AND issue=?').run(game,issue)
 audit('Forced result used',game+' #'+issue)
 }
 return value
}
let cachedIssue=-1,options
function entryTime(issue){
 if(issue!==cachedIssue){cachedIssue=issue;options=config()}
 return options.countdown*1000
}
function flight(issue,now){
 const elapsed=now-issue*24000-entryTime(issue)
 const point=round('jet',issue)
 const value=Math.floor(100*Math.exp(elapsed/6000))
 return {issue,remainingMs:Math.max(0,-elapsed),phase:elapsed<0?'wait':value>=point?'crash':'fly',value:Math.max(100,Math.min(point,value))/100}
}
function atomic(fn){
 db.exec('BEGIN IMMEDIATE')
 try{
 const value=fn()
 db.exec('COMMIT')
 return value
 }catch(err){db.exec('ROLLBACK');throw err}
}
function credit(uid,id,payout){
 if(!Number.isSafeInteger(payout)||payout<0)throw Error('Invalid payout')
 if(db.prepare('UPDATE plays SET payout=? WHERE id=? AND payout IS NULL').run(payout,id).changes){
 const changed=db.prepare('UPDATE users SET coins=coins+? WHERE id=? AND coins IS NOT NULL').run(payout,uid)
 if(!changed.changes)throw Error('Missing wallet')
 }
}
function winAmount(n,choice,stake){
 const factors={green:n%2?n===5?1.5:2:0,red:n%2?0:n===0?1.5:2,violet:n%5===0?4.5:0,big:n>=5?2:0,small:n<5?2:0}
 const factor=String(n)===choice?9:factors[choice]??0
 return Math.floor(stake*factor)
}
db.exec('CREATE TABLE IF NOT EXISTS exits(play INTEGER PRIMARY KEY,multiplier INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS pool_log(game TEXT,issue INTEGER,total INTEGER,paid INTEGER,refunded INTEGER, PRIMARY KEY(game,issue))')
function allocate(poolEntries){
 const total=poolEntries.reduce((sum,p)=>sum+BigInt(p.stake),0n)
 const weights=poolEntries.map(p=>BigInt(p.stake)*BigInt(p.factor))
 const sum=weights.reduce((a,b)=>a+b,0n)
 if(!sum)return poolEntries.map(p=>p.stake)
 const shares=weights.map((weight,index)=>({
 index,coins:Number(total*weight/sum),remainder:total*weight%sum
 }))
 const extra=Number(total)-shares.reduce((s,p)=>s+p.coins,0)
 const ranked=[...shares].sort((a,b)=>a.remainder===b.remainder?a.index-b.index:a.remainder>b.remainder?-1:1)
 for(let i=0;i<extra;i++)ranked[i].coins++
 return shares.map(p=>p.coins)
}
// Legacy rounds keep the pool rule used when they were recorded.
db.exec("CREATE TABLE IF NOT EXISTS fixed_rounds(game TEXT, issue INTEGER, PRIMARY KEY(game,issue))")
function returnsFor(entries){
 return entries.map(p=>Number(BigInt(p.stake)*BigInt(p.factor)/100n))
}
function playerHistory(uid,game){
 const where=game?' AND p.game=?':''
 return db.prepare(`SELECT p.id,p.game,p.issue,p.choice,p.stake,p.payout,e.multiplier,
 CASE WHEN p.payout IS NOT NULL THEN r.result END AS result,
 CASE WHEN p.payout IS NULL THEN 'Pending' WHEN f.issue IS NOT NULL THEN 'Fixed'
 WHEN l.issue IS NULL THEN 'Cancelled' ELSE 'Legacy pool' END AS rule
 FROM plays p LEFT JOIN exits e ON e.play=p.id
 LEFT JOIN rounds r ON r.game=p.game AND r.issue=p.issue
 LEFT JOIN fixed_rounds f ON f.game=p.game AND f.issue=p.issue
 LEFT JOIN pool_log l ON l.game=p.game AND l.issue=p.issue
 WHERE p.uid=?${where} ORDER BY p.id DESC LIMIT 100`).all(...(game?[uid,game]:[uid]))
}
function settle(now){
 const pending=db.prepare('SELECT DISTINCT game,issue FROM plays WHERE payout IS NULL').all()
 for(const {game,issue} of pending){
 const jet=game==='jet'
 if(jet?flight(issue,now).phase!=='crash':now<(issue+1)*periods[game]*1000)continue
 atomic(()=>{
 const entries=db.prepare('SELECT p.*,c.multiplier FROM plays p LEFT JOIN exits c ON c.play=p.id WHERE p.game=? AND p.issue=? AND p.payout IS NULL ORDER BY p.id').all(game,issue)
 if(!entries.length)return
 const n=round(game,issue)
 for(const p of entries)p.factor=jet?p.multiplier||0:winAmount(n,p.choice,100)
 const awards=returnsFor(entries)
 const pool=entries.reduce((s,p)=>s+p.stake,0)
 const paid=awards.reduce((a,b)=>a+b,0)
 if(!Number.isSafeInteger(pool)||!Number.isSafeInteger(paid))throw Error('Invalid round total')
 db.prepare('INSERT INTO fixed_rounds VALUES(?,?)').run(game,issue)
 entries.forEach((p,i)=>credit(p.uid,p.id,awards[i]))
 db.prepare('INSERT INTO pool_log(game,issue,total,paid,refunded) VALUES(?,?,?,?,?)').run(game,issue,pool,paid,0)
 })
 }
}

function checkCompleted(game,issue){
 const duration=periods[game]*1000
 const current=Math.floor(Date.now()/duration)
 if(!duration||!Number.isSafeInteger(issue)||issue<0||issue>=current)return null
 const saved=db.prepare('SELECT result FROM rounds WHERE game=? AND issue=?').get(game,issue)
 if(!saved)return null
 const records=db.prepare('SELECT uid,stake,choice,payout FROM plays WHERE game=? AND issue=? ORDER BY id').all(game,issue)
 const log=db.prepare('SELECT * FROM pool_log WHERE game=? AND issue=?').get(game,issue)
 const rows=records.map(p=>({...p,factor:winAmount(saved.result,p.choice,100)}))
 const fixed=db.prepare('SELECT 1 FROM fixed_rounds WHERE game=? AND issue=?').get(game,issue)
 const awards=fixed?returnsFor(rows):allocate(rows)
 const pool=rows.reduce((s,p)=>s+p.stake,0)
 const ok=!!log&&pool===log.total&&awards.reduce((a,b)=>a+b,0)===log.paid&&rows.every((p,i)=>p.payout===awards[i])
 const history=current-issue<=10?historyItem(game,issue).number:null
 return {game,issue,saved:saved.result,history,pool,status:!rows.length?'No entries':!log?'No pool record':ok?'Matched':'Mismatch',rows:rows.map((p,i)=>({...p,expected:awards[i]}))}
}
function historyItem(game,issue){
 const n=round(game,issue)
 return {issueNumber:String(issue),number:String(n),colour:['red,violet','green','red','green','red','green,violet','red','green','red','green'][n],premium:String(10000+n)}
}

function practice(route,input,id,send){
 const now=Date.now()
 settle(now)
 const user=db.prepare('SELECT coins FROM users WHERE id=? AND enabled=1').get(id||0)
 if(!user)return send(null,401,'Local login required')
 const game=String(input.typeId||input.gameType||4)
 if(!periods[game]&&!['Flight','Board','CashOut','Cancel'].includes(route))return send(null,1,'Unknown interval')
 const duration=periods[game]*1000
 const issue=Math.floor(now/duration)
 const date=t=>new Date(t-new Date(t).getTimezoneOffset()*60000).toISOString().slice(0,19).replace('T',' ')
 const plane=flight(Math.floor(now/24000),now)
 function place(key,num,choice,stake){
 if(!Number.isSafeInteger(stake)||stake<=0||stake>user.coins)return send(null,1,'Check practice balance')
 const accepted=atomic(()=>{
 const insert=db.prepare('INSERT OR IGNORE INTO plays(uid,game,issue,choice,stake) VALUES(?,?,?,?,?)').run(id,key,num,choice,stake)
 if(!insert.changes)return false
 if(!db.prepare('UPDATE users SET coins=coins-? WHERE id=? AND coins>=?').run(stake,id,stake).changes)throw Error('Insufficient coins')
 return true
 })
 if(!accepted)return send(null,1,'One entry per round')
 return send({amount:user.coins-stake})
 }
 switch(route){
 case 'GetTypeList':return send(types)
 case 'GetGameIssue':return send({issueNumber:String(issue),startTime:date(issue*duration),endTime:date((issue+1)*duration),serviceTime:date(now),intervalM:duration/60000})
 case 'GetNoaverageEmerdList':case 'GetEmerdList':{
 const list=Array.from({length:10},(_,i)=>{
 return historyItem(game,issue-i-1)
 })
 return send({list,totalPage:1,totalCount:10,number:list.map(x=>x.number).join(',')})
 }
 case 'GameBetting':{
 console.log('selection',input.selectType,input.gameType,input.issuenumber)
 if(!duration||String(input.issuenumber)!==String(issue)||now%duration>=duration-5000)return send(null,1,'Round closed')
 const choice=({10:'red',11:'green',12:'violet',13:'big',14:'small'})[input.selectType]||String(input.selectType).toLowerCase()
 if(!/^(green|red|violet|big|small|[0-9])$/.test(choice))return send(null,1,'Invalid selection')
 return place(game,issue,choice,input.amount*input.betCount)
 }
 case 'GetMyEmerdList':{
 const list=db.prepare('SELECT * FROM plays WHERE uid=? AND game=? ORDER BY id DESC LIMIT 10').all(id,game).map(p=>({issueNumber:String(p.issue),selectType:p.choice,amount:p.stake,betCount:1,realAmount:p.stake,profitAmount:p.payout||0,state:p.payout===null?2:p.payout?1:0,addTime:date(p.issue*duration),orderNumber:String(p.id)}))
 return send({list,totalPage:1,totalCount:list.length})
 }
 case 'GetWinTheLotteryResult':return send([])
 case 'Flight':{
 const locked=db.prepare("SELECT p.issue,p.stake,e.multiplier FROM plays p JOIN exits e ON e.play=p.id WHERE p.game='jet' AND p.uid=? AND p.payout IS NULL").get(id)
 const pool=db.prepare("SELECT COALESCE(SUM(stake),0) AS total FROM plays WHERE game='jet' AND issue=? AND payout IS NULL").get(plane.issue).total
 const last=db.prepare("SELECT p.id,p.payout,l.refunded FROM plays p JOIN pool_log l ON l.game=p.game AND l.issue=p.issue WHERE p.uid=? AND p.game='jet' ORDER BY p.id DESC LIMIT 1").get(id)
 return send({...plane,locked,pool,last,options,coins:user.coins,active:!!db.prepare("SELECT id FROM plays WHERE uid=? AND game='jet' AND payout IS NULL AND id NOT IN (SELECT play FROM exits)").get(id)})
 }
 case 'Board':
 if(plane.phase!=='wait'||plane.issue!==input.issue)return send(null,1,'Wait for next flight')
 return place('jet',plane.issue,'flight',input.stake)
 case 'CashOut':case 'Cancel':{
 const p=db.prepare("SELECT * FROM plays WHERE uid=? AND game='jet' AND issue=? AND payout IS NULL").get(id,plane.issue)
 if(!p||input.issue!==plane.issue||plane.phase!==(route==='Cancel'?'wait':'fly'))return send(null,1,'Too late')
 if(route==='CashOut'){
 const multiplier=Math.round(plane.value*100)
 if(!db.prepare('INSERT OR IGNORE INTO exits(play,multiplier) VALUES(?,?)').run(p.id,multiplier).changes)return send(null,1,'Already locked')
 return send({amount:user.coins,multiplier:plane.value,expected:returnsFor([{stake:p.stake,factor:multiplier}])[0],pending:true})
 }
 const payout=p.stake
 atomic(()=>credit(id,p.id,payout))
 return send({payout,amount:user.coins+payout})
 }
 }
}
db.exec(`CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, at TEXT DEFAULT CURRENT_TIMESTAMP, action TEXT, detail TEXT);
CREATE TABLE IF NOT EXISTS config(id INTEGER PRIMARY KEY, settings TEXT)`)
const defaults={countdown:8,countdownVolume:65,takeoffVolume:70,engineVolume:65,exitVolume:75,jetMin:1.2,jetMax:6,registerBonus:1000,spinMin:1,spinMax:8}
const config=()=>({...defaults,...JSON.parse(db.prepare('SELECT settings FROM config WHERE id=1').get()?.settings||'null')||{}})
const audit=(action,detail)=>db.prepare('INSERT INTO audit(action,detail) VALUES(?,?)').run(action,detail)
db.exec('PRAGMA busy_timeout=4000; CREATE TABLE IF NOT EXISTS spins(id INTEGER PRIMARY KEY,uid INTEGER,day TEXT,prize INTEGER,created TEXT DEFAULT CURRENT_TIMESTAMP, UNIQUE(uid,day))')
store.prepareStore(db)
db.exec("CREATE TABLE IF NOT EXISTS deposit_image(id INTEGER PRIMARY KEY CHECK(id=1), image TEXT NOT NULL)")
db.exec(`CREATE TABLE IF NOT EXISTS wallet_proofs(
 id INTEGER PRIMARY KEY, uid INTEGER NOT NULL REFERENCES users(id),
 amount INTEGER NOT NULL CHECK(amount>0), image TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending','Reviewed','Resubmit')),
 created INTEGER NOT NULL, reviewed INTEGER, UNIQUE(uid,image)
);
CREATE INDEX IF NOT EXISTS proofs_by_player ON wallet_proofs(uid,id);`)

db.exec('CREATE TABLE IF NOT EXISTS player_names(uid INTEGER PRIMARY KEY, name TEXT NOT NULL)')
// --- Cloud mirror: every data change is copied to Supabase so nothing is lost
// on hosts without a persistent disk. When the local file starts empty (fresh
// deploy), it is rebuilt from the cloud copy before the server accepts traffic.
const sbUrl=(process.env.SUPABASE_URL||'').replace(/\/$/,'')
const sbKey=process.env.SUPABASE_SERVICE_ROLE_KEY||''
const sbReady=!!(sbUrl&&sbKey)
const sbHeaders=()=>({apikey:sbKey,Authorization:'Bearer '+sbKey,'Content-Type':'application/json'})
const mirrorTables=['users','sessions','deposit_image','wallet_proofs','config','player_names','plays','adjustments','spins','audit','revocations','exits','rounds','next_rounds','fixed_rounds','pool_log']
db.exec("CREATE TABLE IF NOT EXISTS mirror_queue(seq INTEGER PRIMARY KEY AUTOINCREMENT,tbl TEXT NOT NULL,rid INTEGER NOT NULL,op TEXT NOT NULL DEFAULT 'put')")
for(const t of mirrorTables){
 // Rebuilt on every boot: older copies shipped triggers whose unqualified rowid
 // resolved against the queue table, silently failing every write. NEW./OLD.
 // prefixes are the only spellings that work inside these trigger bodies.
 db.exec(`DROP TRIGGER IF EXISTS mirror_${t}_i; DROP TRIGGER IF EXISTS mirror_${t}_u; DROP TRIGGER IF EXISTS mirror_${t}_d;
 CREATE TRIGGER mirror_${t}_i AFTER INSERT ON "${t}" BEGIN INSERT INTO mirror_queue(tbl,rid) VALUES('${t}',NEW.rowid); END;
 CREATE TRIGGER mirror_${t}_u AFTER UPDATE ON "${t}" BEGIN INSERT INTO mirror_queue(tbl,rid) VALUES('${t}',NEW.rowid); END;
 CREATE TRIGGER mirror_${t}_d AFTER DELETE ON "${t}" BEGIN INSERT INTO mirror_queue(tbl,rid,op) VALUES('${t}',OLD.rowid,'del'); END`)
}
const blobOut=value=>value instanceof Uint8Array?{__blob:Buffer.from(value).toString('hex')}:value
const blobIn=value=>value&&typeof value==='object'&&value.__blob?Buffer.from(value.__blob,'hex'):value
const serialize=row=>{const out={};for(const [k,v] of Object.entries(row))out[k]=blobOut(v);return out}
async function mirrorPut(rows){
 const res=await fetch(sbUrl+'/rest/v1/mirror_rows?on_conflict=tbl,rid',{method:'POST',headers:{...sbHeaders(),Prefer:'resolution=merge-deduplicate'},body:JSON.stringify(rows.map(r=>({tbl:r.tbl,rid:r.rid,data:r.data})))})
 if(!res.ok)throw Error('mirror push HTTP '+res.status+' '+(await res.text()))
}
async function mirrorDel(items){
 for(const q of items){
 const res=await fetch(sbUrl+`/rest/v1/mirror_rows?tbl=eq.${q.tbl}&rid=eq.${q.rid}`,{method:'DELETE',headers:sbHeaders()})
 if(!res.ok)throw Error('mirror delete HTTP '+res.status)
 }
}
async function mirrorSync(){
 if(!sbReady)return
 try{
 const batch=db.prepare('SELECT seq,tbl,rid,op FROM mirror_queue ORDER BY seq LIMIT 400').all()
 if(!batch.length)return
 const lastSeq=batch[batch.length-1].seq
 const puts=[],dels=[],seen=new Set()
 for(const q of batch){
 if(q.op==='del'){dels.push(q);continue}
 const key=q.tbl+':'+q.rid
 if(seen.has(key))continue
 seen.add(key)
 const row=db.prepare(`SELECT * FROM "${q.tbl}" WHERE rowid=?`).get(q.rid)
 if(row)puts.push({tbl:q.tbl,rid:q.rid,data:serialize(row)})
 else dels.push({...q,op:'del'})
 }
 if(puts.length)await mirrorPut(puts)
 if(dels.length)await mirrorDel(dels)
 db.prepare('DELETE FROM mirror_queue WHERE seq<=?').run(lastSeq)
 }catch(err){console.log('Cloud mirror push failed:',err.message)}
}
async function mirrorRestore(){
 if(!sbReady)return
 try{
 const all=[]
 let offset=0,page
 do{
 const res=await fetch(sbUrl+`/rest/v1/mirror_rows?select=tbl,rid,data&order=tbl.asc,rid.asc&limit=1000&offset=${offset}`,{headers:sbHeaders()})
 if(!res.ok)throw Error('HTTP '+res.status)
 page=await res.json()
 all.push(...page)
 offset+=1000
 }while(page.length===1000)
 if(db.prepare('SELECT COUNT(*) n FROM users').get().n){console.log('Cloud mirror: local data intact, cloud copy has '+all.length+' rows');return}
 if(!all.length)return
 // Tables whose single INTEGER primary key aliases the rowid (users, spins,
 // …) reject a separate rowid column, so insert through the key instead.
 const pkOf=t=>db.prepare("SELECT name FROM pragma_table_info(?) WHERE pk=1 AND type='INTEGER'").get(t)?.name
 db.exec('BEGIN IMMEDIATE')
 try{
 for(const r of all){
 const data=Object.fromEntries(Object.entries(r.data).map(([k,v])=>[k,blobIn(v)]))
 const cols=Object.keys(data)
 const pk=pkOf(r.tbl)
 const aliased=pk&&data[pk]!==undefined&&Number(data[pk])===r.rid
 const names=aliased?cols.map(c=>'"'+c+'"'):['rowid',...cols.map(c=>'"'+c+'"')]
 const values=aliased?cols.map(c=>data[c]):[r.rid,...cols.map(c=>data[c])]
 db.prepare(`INSERT OR REPLACE INTO "${r.tbl}"(${names.join(',')}) VALUES(${names.map(()=>'?').join(',')})`).run(...values)
 }
 db.exec('COMMIT')
 db.exec('DELETE FROM mirror_queue')
 console.log('Cloud mirror: restored '+all.length+' rows from the cloud copy')
 }catch(err){db.exec('ROLLBACK');throw err}
 }catch(err){console.log('Cloud mirror restore failed:',err.message)}
}
setInterval(mirrorSync,5000)
atomic(()=>{
 for(const u of db.prepare('SELECT id FROM users WHERE coins IS NULL').all()){
 const adjustment=db.prepare("SELECT detail FROM audit WHERE action='Practice coins' AND detail LIKE ?").all('#'+u.id+' · %').reduce((sum,row)=>sum+Number(row.detail.split(' · ')[1]),0)
 const net=db.prepare('SELECT COALESCE(SUM(COALESCE(payout,0)-stake),0) AS total FROM plays WHERE uid=?').get(u.id).total
 const balance=1000+net+adjustment
 if(!Number.isSafeInteger(balance)||balance<0)throw Error('Wallet needs manual reconciliation')
 db.prepare('UPDATE users SET coins=? WHERE id=?').run(balance,u.id)
 audit('Wallet recovery','Player #'+u.id+' · '+balance+' before pending payouts')
 }
})
settle(Date.now())
setInterval(()=>settle(Date.now()),1000)


const adminSessions=new Map()
const ticket=randomBytes(24).toString('hex')
let unused=true
// Bolt assigns a different HTTPS hostname to each WebContainer preview.
// ALLOWED_HOSTS lists the public domain(s) of a deployed copy, comma-separated.
const localHosts=new Set(['localhost:8784','[::1]:8784','127.0.0.1:8784'])
const localHost=host=>/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)
const normalizeHost=value=>value.trim().toLowerCase().replace(/^https?:\/\//,'').replace(/\/$/,'')
const extraHosts=new Set((process.env.ALLOWED_HOSTS||'').split(',').map(normalizeHost).filter(Boolean))
if(process.env.RENDER_EXTERNAL_HOSTNAME)extraHosts.add(normalizeHost(process.env.RENDER_EXTERNAL_HOSTNAME))
function previewHost(host){
 return /^[a-z0-9-]+--8784--[a-z0-9-]+\.local-credentialless\.webcontainer-api\.io$/.test(host)
}
function acceptedHost(req){
 const host=(req.headers.host||'').toLowerCase()
 return localHosts.has(host)||localHost(host)||previewHost(host)||extraHosts.has(host)
}
function sameSite(req){
 const origin=req.headers.origin
 if(!origin)return true
 if(origin==='http://'+req.headers.host&&localHosts.has(req.headers.host))return true
 if(!origin.startsWith('https://'))return false
 const host=origin.slice(8).toLowerCase()
 return host===(req.headers.host||'').toLowerCase()||previewHost(host)&&localHosts.has(req.headers.host)
}
function admin(req,res,input,send){
 const key=(req.headers.authorization||'').replace(/^Bearer /,'')
 if(!sameSite(req))return res.writeHead(403).end()
 if(key===adminKey&&req.headers['x-exchange']==='1'){
 const session=randomBytes(32).toString('hex')
 adminSessions.set(session,Date.now()+3600000)
 return send({session})
 }
 if(unused&&key===ticket){
 unused=false
 const session=randomBytes(32).toString('hex')
 adminSessions.set(session,Date.now()+3600000)
 return send({session})
 }
 if(!key||key!==adminKey && !(adminSessions.get(key)>Date.now()))return res.writeHead(403).end()
 const source=req.headers['x-player-site']||'pc'
 let selected
 try{ selected=store.playerStore(db,source) }catch(err){return send(null,1,err.message)}
 return respondAdmin(selected,source,req,res,input,(data,code,msg)=>send(code===0&&data?{...data,source}:data,code,msg))
}
function demoUntil(){
 const file=path.resolve(__dirname,'../../work/phone/kunal/end.txt')
 return fs.existsSync(file)?fs.readFileSync(file,'utf8').trim():null
}
function respondAdmin(db,source,req,res,input,send){
 const audit=(action,detail)=>db.prepare('INSERT INTO audit(action,detail) VALUES(?,?)').run(action,detail)
 if(input.action==='depositImage'&&req.method==='POST'){
 const image=input.image
 if(typeof image!=='string'||image.length>715000||image&&!/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+=\x3d?$/.test(image)&&!/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+$/.test(image))return send(null,1,'Invalid PNG image')
 db.exec('BEGIN IMMEDIATE')
 try{
 db.prepare('INSERT OR REPLACE INTO deposit_image(id,image) VALUES(1,?)').run(image)
 audit('Deposit image',image?'Updated':'Removed')
 db.exec('COMMIT')
 }catch(err){db.exec('ROLLBACK');return send(null,1,'Image save failed')}
 return send({saved:true})
 }

 if(input.action==='proofs'){
 const rows=db.prepare(`SELECT p.id,p.uid,p.amount,p.created,p.status,p.reviewed,
 COALESCE(n.name,'Player '||p.uid) AS name FROM wallet_proofs p
 LEFT JOIN player_names n ON n.uid=p.uid ORDER BY p.id DESC LIMIT 200`).all()
 return send({rows})
 }
 if(input.action==='proofImage'||input.action==='reviewProof'){
 if(!Number.isSafeInteger(input.id))return send(null,1,'Invalid receipt')
 const record=db.prepare('SELECT * FROM wallet_proofs WHERE id=?').get(input.id)
 if(!record)return send(null,1,'Receipt unavailable')
 if(input.action==='proofImage')return send(record)
 if(!['Reviewed','Resubmit'].includes(input.status))return send(null,1,'Invalid status')
 db.exec('BEGIN IMMEDIATE')
 try{
 const changed=db.prepare("UPDATE wallet_proofs SET status=?,reviewed=? WHERE id=? AND status='Pending'").run(input.status,Date.now(),input.id)
 if(!changed.changes)throw Error('Already reviewed')
 audit('Receipt '+input.status,'#'+record.id+' · UID '+record.uid+' · ₹'+record.amount)
 db.exec('COMMIT')
 return send({saved:true})
 }catch(error){db.exec('ROLLBACK');return send(null,1,error.message)}
 }
 if(input.action==='readDeposit')return send({image:db.prepare('SELECT image FROM deposit_image WHERE id=1').get()?.image||''})

 if(input.action==='nextRounds'&&req.method==='POST'){
 db.exec('BEGIN IMMEDIATE')
 try{
 const target=String(input.game)
 if(target!=='jet'&&!periods[target])throw Error('Unknown game')
 const current=Math.floor(Date.now()/((periods[target]||24)*1000))
 if(!Number.isSafeInteger(input.issue)||input.issue<current+(target==='jet'?1:0))throw Error(target==='jet'?'Pick a later flight':'Round already drawing or finished')
 let result=input.result
 if(target==='jet'){
 if(!Number.isFinite(result)||result<1.01||result>100)throw Error('Crash multiplier must be 1.01–100')
 result=Math.round(result*100)
 }else{
 if(!Number.isSafeInteger(result)||result<0||result>9)throw Error('Win Go result must be 0–9')
 }
 db.prepare('INSERT OR REPLACE INTO next_rounds(game,issue,result) VALUES(?,?,?)').run(target,input.issue,result)
 audit('Next round set',target+' #'+input.issue+' → '+(target==='jet'?(result/100)+'×':result))
 db.exec('COMMIT')
 }catch(error){db.exec('ROLLBACK');return send(null,1,error.message)}
 return send({saved:true})
 }
 if(input.action==='dropNext'&&req.method==='POST'){
 if(typeof input.game!=='string'||!Number.isSafeInteger(input.issue))return send(null,1,'Invalid round')
 db.prepare('DELETE FROM next_rounds WHERE game=? AND issue=?').run(input.game,input.issue)
 audit('Next round removed',input.game+' #'+input.issue)
 return send({saved:true})
 }


 const config=()=>({...defaults,...JSON.parse(db.prepare('SELECT settings FROM config WHERE id=1').get()?.settings||'null')||{}})
 function checkCompleted(game,issue){
 const duration=periods[game]*1000
 const current=Math.floor(Date.now()/duration)
 if(!duration||!Number.isSafeInteger(issue)||issue<0||issue>=current)return null
 const saved=db.prepare('SELECT result FROM rounds WHERE game=? AND issue=?').get(game,issue)
 if(!saved)return null
 const records=db.prepare('SELECT uid,stake,choice,payout FROM plays WHERE game=? AND issue=? ORDER BY id').all(game,issue)
 const log=db.prepare('SELECT * FROM pool_log WHERE game=? AND issue=?').get(game,issue)
 const rows=records.map(p=>({...p,factor:winAmount(saved.result,p.choice,100)}))
 const fixed=db.prepare('SELECT 1 FROM fixed_rounds WHERE game=? AND issue=?').get(game,issue)
 const awards=fixed?returnsFor(rows):allocate(rows)
 const pool=rows.reduce((s,p)=>s+p.stake,0)
 const ok=!!log&&pool===log.total&&awards.reduce((a,b)=>a+b,0)===log.paid&&rows.every((p,i)=>p.payout===awards[i])
 const history=current-issue<=10?String(saved.result):null
 return {game,issue,saved:saved.result,history,pool,status:!rows.length?'No entries':!log?'No pool record':ok?'Matched':'Mismatch',rows:rows.map((p,i)=>({...p,expected:awards[i]}))}
}

 if(req.method==='POST'){
 if(input.action==='logout'){adminSessions.delete(key);return send({})}
 db.exec('BEGIN IMMEDIATE')
 try{
 if(input.action==='settings'){
 const next={}
 for(const field of ['countdown','countdownVolume','takeoffVolume','engineVolume','exitVolume']){
 const n=input[field]
 if(!Number.isInteger(n)||n<0||n>(field==='countdown'?8:100)||field==='countdown'&&n<3)throw Error('Invalid setting')
 next[field]=n
 }
 if(!Number.isSafeInteger(input.registerBonus)||input.registerBonus<0||input.registerBonus>1000000)throw Error('Welcome bonus must be 0–10,00,000')
 next.registerBonus=input.registerBonus
 if(!Number.isSafeInteger(input.spinMin)||!Number.isSafeInteger(input.spinMax)||input.spinMin<1||input.spinMin>input.spinMax||input.spinMax>10000)throw Error('Daily bonus range must be 1–10,000 with low ≤ high')
 next.spinMin=input.spinMin
 next.spinMax=input.spinMax
 const lo=input.jetMin,hi=input.jetMax
 if(!Number.isFinite(lo)||!Number.isFinite(hi)||lo<1.01||hi>100||lo>hi)throw Error('Crash range must be 1.01–100 with low ≤ high')
 next.jetMin=Math.round(lo*100)/100
 next.jetMax=Math.round(hi*100)/100
 db.prepare('INSERT OR REPLACE INTO config VALUES(1,?)').run(JSON.stringify(next))
 audit('Jet settings',JSON.stringify(next))
 }else{
 if(!Number.isSafeInteger(input.id))throw Error('Invalid account')
 const player=db.prepare('SELECT * FROM users WHERE id=?').get(input.id)
 if(!player)throw Error('Unknown player')
 if(input.previous!==undefined&&input.previous!==player.coins)throw Error('Balance changed. Refresh and retry.')
 if(typeof input.enabled==='boolean'){
 db.prepare('UPDATE users SET enabled=? WHERE id=?').run(+input.enabled,input.id)
 db.prepare('INSERT OR REPLACE INTO revocations VALUES(?,?)').run(input.id,Date.now())
 audit(input.enabled?'Enabled':'Disabled','Player #'+input.id)
 }else if(input.action==='coins'&&Number.isSafeInteger(input.delta)&&Math.abs(input.delta)<=10000&&input.delta&&player.coins+input.delta>=0&&input.reason?.trim()){
 db.prepare('UPDATE users SET coins=coins+? WHERE id=?').run(input.delta,input.id)
 db.prepare('INSERT INTO adjustments(uid,delta,balance,reason) VALUES(?,?,?,?)').run(input.id,input.delta,player.coins+input.delta,input.reason.trim().slice(0,100))
 audit('Practice coins','#'+input.id+' · '+input.delta+' · '+input.reason.slice(0,100))
 }else throw Error('Check balance and adjustment')
 }
 db.exec('COMMIT')
 }catch(error){db.exec('ROLLBACK');return send(null,1,error.message)}
 }
 const now=Date.now()
 const live=Object.entries(periods).map(([game,seconds])=>{
 const issue=Math.floor(now/(seconds*1000))
 const entries=db.prepare('SELECT uid,choice,stake FROM plays WHERE game=? AND issue=? ORDER BY id DESC').all(game,issue)
 return {game,seconds,issue,remaining:seconds-Math.floor(now/1000)%seconds,entries}
 })
 const users=db.prepare('SELECT id,username,coins,enabled,(SELECT name FROM player_names WHERE uid=users.id) AS displayName FROM users ORDER BY id DESC').all()
 for(const u of users){
 const guest=/^(guest|demo)/.test(u.username)
 u.username=guest?'Guest '+u.id:'••••••'+u.username.slice(-4)
 u.displayName ||= guest?'Guest '+u.id:'Player '+u.id
 u.history=db.prepare('SELECT delta,balance,created,reason FROM adjustments WHERE uid=? ORDER BY id DESC LIMIT 10').all(u.id)
 u.guest=guest
 }
 const plays=db.prepare('SELECT p.*,r.result,e.multiplier,EXISTS(SELECT 1 FROM fixed_rounds f WHERE f.game=p.game AND f.issue=p.issue) AS fixed FROM plays p LEFT JOIN exits e ON e.play=p.id JOIN users u ON u.id=p.uid LEFT JOIN rounds r ON p.game=r.game AND p.issue=r.issue ORDER BY p.id DESC LIMIT 200').all()
 const byId=new Map(users.map(u=>[u.id,u.username]))
 for(const p of plays)p.username=byId.get(p.uid)
 for(const p of plays)if(p.payout===null||p.game==='jet'&&p.issue>=Math.floor(Date.now()/24000))p.result=null
 const rounds=db.prepare("SELECT * FROM rounds WHERE issue < CASE WHEN game='jet' THEN ? ELSE ? END ORDER BY rowid DESC LIMIT 100").all(Math.floor(Date.now()/24000),Math.floor(Date.now()/30000)).filter(r=>r.issue<Math.floor(Date.now()/((periods[r.game]||24)*1000)))
 const pools=db.prepare('SELECT l.*,f.issue IS NOT NULL AS fixed FROM pool_log l LEFT JOIN fixed_rounds f ON f.issue=l.issue AND f.game=l.game ORDER BY l.rowid DESC LIMIT 100').all()
 const checks=rounds.filter(r=>periods[r.game]).map(r=>({...checkCompleted(r.game,r.issue),seconds:periods[r.game]}))
 return send({source,summary:store.summarize(db,now),demoEnd:source==='phone'?demoUntil():null,checks,pools,live,users,plays,rounds,pending:db.prepare('SELECT * FROM next_rounds ORDER BY game,issue').all(),audit:db.prepare('SELECT * FROM audit ORDER BY id DESC LIMIT 100').all(),settings:config(),active:source==="pc"?db.prepare('SELECT COUNT(*) n FROM sessions WHERE created>?').get(now-86400000).n:null})
}

function sessionCookie(req){
 return req.headers.cookie?.match(/(?:^|; *)practice=([a-f0-9]{64})(?:;|$)/)?.[1]
}
async function api(req,res,route){
 if(!sameSite(req))return res.writeHead(403,{'Content-Type':'application/json'}).end(JSON.stringify({code:403,msg:'Open this site in its own preview.'}))
 const send=(data,code=0,msg='Succeed')=>{
 res.setHeader('Content-Type','application/json')
 res.end(JSON.stringify({data,code,msg,msgCode:code,serviceNowTime:new Date().toISOString()}))
 }
 let body=''
 for await(const part of req){
 body+=part
 if(body.length>(route==='admin'||route==='SubmitProof'?750000:16384))return res.writeHead(413).end()
 }
 const input=JSON.parse(body||'{}')
 console.log(route)
 if(route==='Logout'){
 for(const token of [sessionCookie(req),(req.headers.authorization||'').replace(/^Bearer /,'')])if(token)db.prepare('DELETE FROM sessions WHERE token=?').run(token)
 res.setHeader('Set-Cookie','practice=; Max-Age=0; Path=/'+(previewHost(req.headers.host)||req.headers.origin?.startsWith('https://')?'; Secure; SameSite=None; Partitioned':''))
 return send({})
 }
 if(route==='GetRegisterState'||route==='RegisterState'||route==='GetLoginSetting')return send({isInvitecode:'0',isSms:'0',registerMobile:'1',registerMobileState:'1',registerState:'1',registerEmailState:'0',isOpenRegisterSMS:'0',isOpenRegisterEmail:'0',hasRegisterCaptcha:'0'})
 if(route==='GetIp')return send({ip:'::1'})

 if(route==='admin')return admin(req,res,input,send)

 if(['Login','Register'].includes(route)){
 if(req.method!=='POST'||typeof input.username!=='string'||typeof input.pwd!=='string')return send(null,1,'Enter phone number and password')
 const username=input.username.trim().replace(/^\+?91(?=\d{10}$)/,'')
 const password=input.pwd
 if(!/^[6-9]\d{9}$/.test(username)||password.trim().length<6||password.length>128||/^(undefined|null|password)$/i.test(password))return send(null,1,'Check phone number and password')
 let row=db.prepare('SELECT * FROM users WHERE username=?').get(username)
 if(route==='Register'){
 if(row)return send(null,1,'Already registered. Please log in.')
 if(password!==input.confirmPassword||!/[a-z]/i.test(password)||!/[0-9]/.test(password)||password.length<8)return send(null,1,'Use 8+ characters, letters and numbers, and confirm the password')
 const salt=randomBytes(16).toString('hex')
 const bonus=Math.max(0,Math.round(Number(config().registerBonus)||0))
 db.prepare('INSERT INTO users(username,salt,hash,coins) VALUES(?,?,?,?)').run(username,salt,passwordHash(password,salt),bonus)
 return send({registered:true},0,'Registered. Please log in.')
 }
 if(!row?.enabled||!timingSafeEqual(row.hash,passwordHash(password,row.salt)))return send(null,1,'Incorrect phone number or password')
 const token=randomBytes(32).toString('hex')
 const oldToken=sessionCookie(req)
 if(oldToken)db.prepare('DELETE FROM sessions WHERE token=?').run(oldToken)
 remember(token,row.id)
 const preview=previewHost(req.headers.host)||req.headers.origin?.startsWith('https://')
 const attributes=preview?'; Secure; SameSite=None; Partitioned':'; SameSite=Strict'
 res.setHeader('Set-Cookie','practice='+token+'; HttpOnly; Max-Age=2592000; Path=/'+attributes)
 return send({token,tokenHeader:'Bearer ',refreshToken:token,expiresIn:2592000,userId:row.id})
 }
 const id=authorized(sessionCookie(req))
 const user=db.prepare('SELECT id,username,coins FROM users WHERE id=? AND enabled=1').get(id||0)
 if(route.startsWith('GetTurnTable')||route==='TurnTableDraw'){
 if(!user)return send(null,401,'Please log in')
 const day=new Date().toISOString().slice(0,10)
 const rewards=['1','2','3','4','5','6','7','8'].map(rewardSetting=>({rewardType:1,rewardSetting,prizePicturesUrl:''}))
 const remaining=()=>db.prepare('SELECT id FROM spins WHERE uid=? AND day=?').get(id,day)?0:1
 if(route==='GetTurnTableInfo')return send({rewardList:rewards,taskList:[],vipRating:'0,1,2,3,4,5,6,7,8,9,10',bindingType:1,memberGroup:'-1,0,1'})
 if(route==='GetTurnTableUserRotateNum')return send({sumRotateNum:1,surplusRotateNum:remaining()})
 if(route==='TurnTableDraw'){
 const c=config()
 const prize=randomInt(c.spinMin,c.spinMax+1)
 const done=atomic(()=>{
 if(!db.prepare('INSERT OR IGNORE INTO spins(uid,day,prize) VALUES(?,?,?)').run(id,day,prize).changes)return false
 db.prepare('UPDATE users SET coins=coins+? WHERE id=?').run(prize,id)
 audit('Wheel','#'+id+' · +'+prize)
 return true
 })
 return done?send({rewardType:1,rewardSetting:String(prize),sumRotateNum:1,surplusRotateNum:0,bindingType:1}):send(null,1,'Daily spin used')
 }
 const list=db.prepare('SELECT created AS addTime,1 AS rewardType,prize AS rewardAmount FROM spins WHERE uid=? ORDER BY id DESC LIMIT 30').all(id)
 return send({list,totalPage:1,totalCount:list.length})
 }
 if(route==='PlayerDesk'){
 if(!user)return send(null,401,'Sign in to open your wallet')
 const profile=store.ledger(db,id)
 const day=new Date().toISOString().slice(0,10)
 return send({id,coins:user.coins,guest:user.username.startsWith('guest')||user.username.startsWith('demo'),masked:user.username.slice(-4),dailyAvailable:!profile.rewards.some(r=>r.day===day),...profile})
 }
 if(route==='SaveName'){
 if(!user||req.method!=='POST')return send(null,401,'Login required')
 const name=typeof input.name==='string'?input.name.trim():''
 if(!/^[\p{L}\p{M}\p{N} _.-]{2,24}$/u.test(name)||/\d{8}/.test(name))return send(null,1,'Use 2–24 characters without a phone number.')
 db.prepare('INSERT OR REPLACE INTO player_names(uid,name) VALUES(?,?)').run(id,name)
 return send({name})
 }
 if(user)user.displayName=db.prepare('SELECT name FROM player_names WHERE uid=?').get(id)?.name||'Player '+id
 
 if(route==='ProofList'||route==='SubmitProof'){
 if(!user)return send(null,401,'Please sign in again.')
 if(route==='ProofList')return send(db.prepare('SELECT id,amount,status,created FROM wallet_proofs WHERE uid=? ORDER BY id DESC LIMIT 30').all(id))
 if(req.method!=='POST'||req.headers['x-wallet-upload']!=='1')return send(null,1,'Reload the wallet to upload.')
 const {amount,image}=input
 if(!Number.isSafeInteger(amount)||amount<1||amount>1000000)return send(null,1,'Enter a whole amount from 1 to 10,00,000.')
 if(typeof image!=='string'||image.length>710000||!/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/.test(image))return send(null,1,'Choose a valid screenshot.')
 const raw=Buffer.from(image.slice(22),'base64')
 if(raw.length<60||raw.toString('ascii',12,16)!=='IHDR'||raw.toString('ascii',raw.length-8,raw.length-4)!=='IEND'||raw.readUInt32BE(16)>1600||raw.readUInt32BE(20)>1600)return send(null,1,'Invalid screenshot.')
 if(!db.prepare('SELECT 1 FROM deposit_image WHERE id=1 AND length(image)>0').get())return send(null,1,'Deposit QR unavailable.')
 const existing=db.prepare('SELECT id,status FROM wallet_proofs WHERE uid=? AND image=?').get(id,image)
 if(existing)return send(null,1,'Already submitted · #'+existing.id+' · '+existing.status)
 const now=Date.now()
 if(db.prepare('SELECT COUNT(*) n FROM wallet_proofs WHERE uid=? AND created>?').get(id,now-86400000).n>=10)return send(null,1,'Daily upload limit reached.')
 const saved=db.prepare('INSERT INTO wallet_proofs(uid,amount,image,created) VALUES(?,?,?,?)').run(id,amount,image,now)
 return send({id:saved.lastInsertRowid,status:'Pending'})
 }
 if(route==='GetDepositImage'){
 if(!user)return send(null,401,'Please sign in')
 return send({image:db.prepare('SELECT image FROM deposit_image WHERE id=1').get()?.image||''})
 }
 if(route==='LocalProfile'){
 if(!user)return send(null)
 settle(Date.now())
 const coins=db.prepare('SELECT coins FROM users WHERE id=?').get(id).coins
 const totals=db.prepare('SELECT COALESCE(SUM(stake),0) stake,COALESCE(SUM(payout),0) paid,COALESCE(SUM(CASE WHEN payout IS NULL THEN stake ELSE 0 END),0) pending FROM plays WHERE uid=?').get(id)
 const crashes=input.game==='jet'?db.prepare("SELECT issue,result FROM rounds WHERE game='jet' AND issue<? ORDER BY issue DESC LIMIT 20").all(Math.floor(Date.now()/24000)):[]
 return send({...user,coins,totals,crashes,plays:playerHistory(id,input.game==='jet'?'jet':null)})
 }
 if(route==='LocalPassword'){
 if(!user||typeof input.old!=='string'||typeof input.next!=='string'||input.next.length<8||input.next.length>30)return send(null,1,'Check password length')
 const row=db.prepare('SELECT * FROM users WHERE id=?').get(id)
 if(!timingSafeEqual(row.hash,passwordHash(input.old,row.salt)))return send(null,1,'Incorrect password')
 const salt=randomBytes(16).toString('hex')
 db.prepare('UPDATE users SET salt=?,hash=? WHERE id=?').run(salt,passwordHash(input.next,salt),id)
 db.prepare('DELETE FROM sessions WHERE uid=? AND token<>?').run(id,sessionCookie(req)||'')
 return send({},0,'Password updated')
 }

 if(['GetTypeList','GetGameIssue','GetNoaverageEmerdList','GetEmerdList','GameBetting','GetMyEmerdList','GetWinTheLotteryResult','Flight','Board','Cancel','CashOut'].includes(route))return practice(route,input,id,send)
 switch(route){
 case 'GetSiteMessageList':return send({list:[],totalPage:0})
 case 'GetAllwallets':return user?send({amount:user.coins,totalRecharge:0,totalWithdraw:0,thidGameBalanceList:[{vendorCode:'Lottery',balance:user.coins}]}):send(null,401,'Login required')
 case 'GetAllGameList':return send(games)
 case 'GetHomeSettings':case 'GetLoadedSetting':return send(settings)
 case 'GetGameCategoryList':return send(categories)
 case 'GetLotteryCategoryList':return send(lottery)
 case 'GetBannerList':return send(['aviator','daily','Invite'].map(x=>({url:'',bannerUrl:'/apiimages/BDGWin/banner/Banner_20240514165423'+x+'.jpg'})))
 case 'GetUserInfo':return user?send({userId:id,userName:'91'+user.username,mobile:'91'+user.username,nickName:user.displayName,amount:user.coins,avatar:1,vipLevel:0,groupDataShowAuth:[],integral:0,inviteCode:'LOCAL'+id}):send(null,401,'Login required')
 case 'GetBalanceByARGame':case 'GetBalance':case 'GetUserAmount':return user?send({amount:user.coins,balance:user.coins}):send(null,401,'Login required')
 default:console.log(route);return /^Get/.test(route)?send([]):send(null,1,'Unavailable locally')
 }
}

const readAdapter=()=>fs.readFileSync(__dirname+'/jet-local.js','utf8')
const server=http.createServer((req,res)=>{
 if(!acceptedHost(req))return res.writeHead(403).end()
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 const url=new URL(req.url,'http://localhost')
 res.setHeader('Content-Security-Policy',"default-src 'self' data: blob: 'unsafe-inline' 'unsafe-eval'; connect-src 'self'")
 if(url.pathname==='/lobby'||url.pathname==='/fast')url.pathname='/'

 if(url.pathname==='/practice'){if(!authorized(sessionCookie(req)))return res.writeHead(302,{Location:'/#/login'}).end();return res.writeHead(302,{Location:'/#/home/AllLotteryGames/WinGo?typeId=4'}).end()
}
 if(url.pathname==='/jet/'){if(!authorized(sessionCookie(req)))return res.writeHead(302,{Location:'/#/login'}).end();res.setHeader('Content-Type','text/html');return res.end(read('jet/index.html').replace('</body>','<script src="/return.js"></script></body>'))}
 if(url.pathname==='/jet/js/about.8bf1a550_10.js'){
 res.setHeader('Content-Type','application/javascript')
 const source=read(url.pathname.slice(1))
 const start=source.indexOf('this.fetchhistory(),',source.indexOf('betwaiting: !1'))
 const end=source.indexOf('cu()(document).on',start)
 return res.end((source.slice(0,start)+readAdapter()+source.slice(end)).replaceAll("https://jalwagame7.xyz/jet/","/jet/"))
 }
 if(url.pathname.startsWith('/deepanshu/api/webapi/')){
 return api(req,res,url.pathname.split('/').pop().replace(/\.php$/,'')).catch(()=>res.writeHead(400).end())
 }
 if(url.pathname==='/data.json'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({v:'5.7.4',fr:30,ip:0,op:30,w:64,h:64,assets:[],layers:[]}))}
 if(url.pathname==='/admin'||url.pathname==='/admin/'){res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('Content-Type','text/html')
 return res.end(fs.readFileSync(__dirname+'/console.html'))
 }
 if(url.pathname==='/'||url.pathname==='/index.html'){
 const session=sessionCookie(req)
 const uid=authorized(session)
 const valid=uid&&db.prepare('SELECT id FROM users WHERE id=? AND enabled=1').get(uid)
 const init=valid?`localStorage.setItem('token','${session}');localStorage.setItem('tokenHeader','Bearer ')`:"for(const k of ['token','refreshToken','tokenHeader','userInfo','password','pwd'])localStorage.removeItem(k)"
res.setHeader('Content-Security-Policy',"default-src 'self' data: blob: 'unsafe-inline' 'unsafe-eval'; connect-src 'self'")
 res.setHeader('Content-Type','text/html')
 return res.end(read('index.html').replace('<head>','<head><script>'+init+'</script>').replace('</body>','<script src="/navigation.js"></script><script src="/auth.js"></script></body>').replace('https://jalwagame7.xyz/deepanshu','/deepanshu').replace(/<script[^>]*src=['"]https:[^>]*><\/script>/g,''))
 }
 const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname))
 const type=mime[path.extname(file)]
 res.setHeader('Content-Security-Policy',"default-src 'self' data: blob: 'unsafe-inline' 'unsafe-eval'; connect-src 'self'; frame-src 'self'")
 if(!type||!file.startsWith(root+path.sep)||!fs.existsSync(file)){
 console.log(url.pathname)
 res.writeHead(404).end()
 return
 }
 res.setHeader('Content-Type',type)
 fs.createReadStream(file).on('error',()=>res.end()).pipe(res)
})
const port=Number(process.env.PORT)||8784
;(async()=>{
 if(sbReady){console.log('Cloud mirror on: data is copied to Supabase and restored after restarts.')
 await mirrorRestore()}
 server.listen(port,()=>{
 const base=(process.env.PUBLIC_URL||process.env.RENDER_EXTERNAL_URL||'http://localhost:'+port).replace(/\/$/,'')
 console.log('Ready on port '+port+'. Admin: /admin · Private sign-in key: admin-key.txt in the project root.')
 fs.writeFileSync(__dirname+'/open.txt',base+'/admin#'+ticket)
 })
})()










