const apiPath='/deepanshu/api/webapi/'
async function localCall(route,input={}){
 const response=await fetch(apiPath+route,{method:'POST',body:JSON.stringify(input)})
 if(!response.ok)throw Error('HTTP '+response.status)
 return response.json()
}
const style=document.createElement('style')
style.textContent=`

#profileLocal button{font:inherit;background:#fff;color:#232438;border:0;border-radius:8px;padding:7px 11px;cursor:pointer}
#profileLocal{width:min(94%,440px);border:none;border-radius:16px;background:#f6f6fa;color:#242535;font:15px system-ui;padding:22px}
#profileLocal::backdrop{background:#1118}
#profileLocal p{padding:10px;background:white;border-radius:8px}
#profileLocal button{background:#303750;color:white;margin:4px}
`
document.head.append(style)


const profile=document.createElement('dialog')
profile.id='profileLocal'
document.body.append(profile)
function control(parent,label,handler){
 const button=document.createElement('button')
 button.textContent=label
 button.onclick=handler
 parent.append(button)
}
async function account(){
 const {data,offline}=await localCall('LocalProfile').catch(()=>({offline:true}))
 if(offline)return alert('Connection interrupted. Please retry Account.')
 if(!data){location.replace('/#/login');return}
 profile.replaceChildren()
 control(profile,'Close',()=>profile.close())
 const head=document.createElement('h2')
 head.textContent=data.displayName+' · UID '+data.id+' · '+'Demo ₹'+data.coins.toLocaleString('en-IN')
 profile.append(head)
 const line=text=>{
 const el=document.createElement('p')
 el.textContent=text
 profile.append(el)
 }
 line('+91 ••••••'+data.username.slice(-4))
 const name=document.createElement('input')
 name.value=data.displayName
 name.maxLength=24
 name.setAttribute('aria-label','Display name')
 name.style.cssText='font:15px system-ui;padding:10px;width:55%;border:1px solid #ddd;border-radius:8px'
 profile.append(name)
 control(profile,'Save name',async()=>{
 const result=await localCall('SaveName',{name:name.value})
 if(result.code)return alert(result.msg)
 await account()
 refreshIdentity()
 fillAccountHeader(true)
 })
 control(profile,'Change password',()=>{
 const form=document.createElement('form')
 for(const placeholder of ['Current password','New password']){
 const field=document.createElement('input')
 field.type='password'
 field.placeholder=placeholder
 field.required=true
 field.minLength=8
 field.maxLength=30
 form.append(field)
 }
 const submit=document.createElement('button')
 submit.textContent='Save'
 form.append(submit)
 form.onsubmit=async e=>{
 e.preventDefault()
 const result=await localCall('LocalPassword',{old:form.elements[0].value,next:form.elements[1].value})
 form.remove()
 line(result.msg)
 }
 profile.prepend(form)
 })
 control(profile,'Log out',logout)
 line('Recent activity')
 if(!data.plays.length)line('No practice rounds yet')
 for(const p of data.plays)line(playReceipt(p))
 if(!profile.open)profile.showModal()
}
async function logout(){
 await localCall('Logout')
 for(const key of ['token','tokenHeader','refreshToken','userInfo','number'])localStorage.removeItem(key)
 sessionStorage.clear()
 location.replace('/#/login')
 location.reload()
}
style.textContent+=`
.localGames{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:10px 0}
.localGames a{display:flex;align-items:center;gap:8px;background:linear-gradient(125deg,#ff795a,#ed424e);border-radius:12px;padding:10px;color:white;text-decoration:none;font:bold 16px system-ui}
.localGames a:last-child{background:linear-gradient(125deg,#36374b,#191c28)}
.localGames img{width:48px;height:48px;object-fit:contain;border-radius:10px}
.localGames small{display:block;font:12px system-ui;margin-top:4px}
.localHistory{margin:12px auto 95px;width:92%;padding:15px;background:white;color:#343447;border-radius:12px;font:14px system-ui}
.localHistory p{padding:12px 0;border-bottom:1px solid #eee}
.localBack{position:fixed;left:max(5px,calc(50% - 240px));top:5px;z-index:1000;border:none;border-radius:20px;padding:7px 12px;color:white;background:#2c2d3a;font:14px system-ui}
`
const isHome=()=>['','#/','#'].includes(location.hash)
const go=path=>{location.hash=path}
async function openGame(jet){
 const {data}=await localCall('LocalProfile')
 if(!data){go('/login');return}
 if(jet)location.href='/jet/'
 else go('/home/AllLotteryGames/WinGo?typeId=4')
}
async function refreshIdentity(){
 const banner=document.querySelector('#playerIdentity')
 if(!banner)return
 try{
 const {data}=await localCall('LocalProfile')
 if(data)banner.textContent=data.displayName+'   ·   UID '+data.id+'   ·   '+'Demo ₹'+data.coins.toLocaleString('en-IN')+'   ›'
 else banner.remove()
 }catch{banner.textContent='Retry profile'}
}
setInterval(()=>{if(!document.hidden&&document.querySelector('#playerIdentity'))refreshIdentity()},10000)
function homeCards(){
 const block=document.querySelector('.lottery')
 if(!block||block.querySelector('.localGames'))return
 const group=document.createElement('div')
 group.className='localGames'
 group.title='Demo ₹ · Return = stake × winning multiplier'
 for(const [name,img,subtitle] of [['Win Go','/assets/png/WinGo-35d04760.png','30s · 1m · 3m · 5m'],['Jet','/jet/img/aviator.png','Flight']]){
 const card=document.createElement('a')
 card.href=name==='Jet'?'/jet/':'/practice'
 card.innerHTML='<img alt="" src="'+img+'"><span>'+name+'<small>'+subtitle+'</small></span>'
 card.onclick=e=>{e.preventDefault();openGame(name==='Jet')}
 group.append(card)
 }
 block.querySelector('.container')?.replaceWith(group)
 if(!group.isConnected)block.append(group)
 const banner=document.createElement('button')
 banner.id='playerIdentity'
 banner.type='button'
 banner.style.cssText='width:100%;padding:12px 8px;border:0;background:white;border-radius:12px;color:#343444;font:600 14px system-ui;cursor:pointer'
 banner.textContent='My profile ›'
 banner.onclick=()=>go('/main')
 group.before(banner)
 refreshIdentity()
}
function playReceipt(p){
 const game=p.game==='jet'?'Jet':'Win Go'
 const choice=p.multiplier?(p.multiplier/100).toFixed(2)+'×':p.choice
 const result=p.result==null?'':' · Result '+(p.game==='jet'?(p.result/100).toFixed(2)+'×':p.result)
 const net=p.payout===null?'Pending':'Return ₹'+p.payout+' · Net '+(p.payout>p.stake?'+':'')+(p.payout-p.stake)
 return game+' #'+p.issue+' · '+choice+result+' · Stake ₹'+p.stake+' · '+net+' · '+p.rule
}
async function historyPanel(host){
 const box=document.createElement('section')
 box.className='localHistory'
 host.after(box)
 const {data}=await localCall('LocalProfile')
 if(!data){box.remove();return}
 const title=document.createElement('strong')
 title.textContent='Recent activity · Demo ₹'
 box.append(title)
 const sums=data.totals
 if(sums){
 const report=document.createElement('p')
 report.textContent='Staked ₹'+sums.stake+' · Returned ₹'+sums.paid+' · Pending ₹'+sums.pending+' · Settled net ₹'+(sums.paid-sums.stake+sums.pending)
 box.append(report)
 }
 if(!data.plays.length)box.append(' · No rounds yet')
 for(const play of data.plays){
 const line=document.createElement('p')
 line.textContent=playReceipt(play)
 box.append(line)
 }
}
async function fillAccountHeader(force=false){
 const header=document.querySelector('.userInfo__container-content__name')
 if(!header||(!force&&header.dataset.bound))return
 header.dataset.bound='loading'
 try{
 const {data,code}=await localCall('LocalProfile')
 if(!header.isConnected)return
 if(!data){
 delete header.dataset.bound
 if(code===401||code===0)go('/login')
 return
 }
 const name=header.querySelector('h3')
 const uid=header.querySelector('.userInfo__container-content-uid span:nth-child(3)')
 if(name)name.textContent=data.displayName
 if(uid)uid.textContent=String(data.id)
 header.dataset.bound='ready'
 }catch{delete header.dataset.bound}
}
function mount(){
 if(location.hash.startsWith('#/main'))fillAccountHeader()
 const host=document.querySelector('#app')
 if(!host)return
 const back=document.querySelector('.localBack')
 if(!isHome()&&!document.querySelector('.navbar__content-left')&&!back){
 const backBtn=document.createElement('button')
 backBtn.className='localBack'
 backBtn.textContent='‹ Home'
 backBtn.onclick=()=>go('/')
 document.body.append(backBtn)
 }else if(isHome()||document.querySelector('.navbar__content-left'))back?.remove()
 if(location.hash==='#/main'&&!document.querySelector('.manageLocal')){
 const exit=[...document.querySelectorAll('#app button')].find(x=>x.innerText.trim()==='Log out')
 if(exit){
 const settings=document.createElement('button')
 settings.className='manageLocal'
 settings.textContent='Profile & password'
 settings.style.cssText='display:block;background:white;border:0;padding:14px;width:92%;margin:10px auto;border-radius:9px;color:#333;font:15px system-ui'
 settings.onclick=account
 exit.before(settings)
 }
 }
 const wallet=document.querySelector('.recycleBtn')
 if(!location.hash.startsWith('#/wallet'))document.querySelector('.localHistory')?.remove()
 if(wallet&&location.hash.startsWith('#/wallet'))walletActions(wallet)
 if(wallet&&location.hash==='#/wallet'&&!document.querySelector('.localHistory'))historyPanel(wallet.parentElement)
 if(isHome()){
 homeCards()
 const ranking=document.querySelector('.lottery')?.parentElement
 if(ranking)for(const section of ranking.children){
 if(section.innerText?.includes('No ***ata')&&!section.contains(document.querySelector('.lottery')))section.hidden=true
 }
 }
}
const walletStyle=document.createElement('style')
walletStyle.textContent=`
#profileLocal{box-sizing:border-box!important;inset:0!important;margin:auto!important;position:fixed!important;width:min(426px,calc(100vw - 24px))!important;max-width:calc(100vw - 24px)!important;max-height:88dvh;overflow:auto;transform:none!important;overscroll-behavior:contain}
#profileLocal.payment{background:#0c162e;color:#f5f7ff;border:1px solid #263956;padding:0;box-shadow:0 18px 72px #0007;text-align:left;font:14px/1.45 system-ui}
#profileLocal.payment::backdrop{background:#030816ba;backdrop-filter:blur(3px)}
#profileLocal.payment *,.walletSteps *{box-sizing:border-box;font-family:system-ui}
#profileLocal.payment header{position:sticky;top:0;background:#0c162e;display:flex;align-items:center;justify-content:space-between;padding:14px 18px;border-bottom:1px solid #24334f;z-index:1}
#profileLocal.payment h2{font:700 19px system-ui;color:white;margin:0}
#profileLocal.payment header button{border-radius:50%;background:#22304a;width:32px;height:32px;color:white;padding:0;font:22px system-ui;margin:0}
#profileLocal.payment section{padding:16px 18px 20px}
#profileLocal.payment p{color:#bbc9e2;background:transparent;padding:0;margin:6px 0 14px;line-height:1.45}
#profileLocal.payment img{display:block;width:100%;max-height:34dvh;object-fit:contain;background:#fff;border-radius:12px;margin:0 auto 12px}
#profileLocal.payment input{display:block;box-sizing:border-box;background:#101e39;color:white;width:100%;border:1px solid #374963;font:16px system-ui;padding:12px;margin:6px 0 16px;border-radius:10px}
#profileLocal.payment label{font:600 14px system-ui;color:#e7eefb;display:block}
#profileLocal.payment .pick{cursor:pointer;background:#142c3f;border:1px dashed #42c9bc;color:#79eee0;border-radius:12px;display:block;padding:15px;text-align:center;margin:8px 0 12px;overflow-wrap:anywhere}
#profileLocal.payment .pay,.walletSteps .pay{margin:0;background:#33ddbf;color:#05272c;font:bold 15px system-ui;min-height:44px;border-radius:12px;border:0;width:100%;cursor:pointer}
#profileLocal.payment button:disabled{opacity:.48}
#profileLocal.payment .proofRow{padding:13px 0;border-bottom:1px solid #293855;display:flex;justify-content:space-between;align-items:center;gap:8px}
#profileLocal.payment small{color:#acbdd8;display:block;font:12px system-ui;margin-top:5px}
#profileLocal.payment .proofRow b{color:#56e1c6;font:600 13px system-ui}
.walletSteps{display:grid;grid-template-columns:1.4fr 1fr;gap:10px;margin:13px 0 3px;width:100%;font:14px system-ui}
.walletSteps button{padding:10px 6px;font:600 14px system-ui;background:#1d3050;color:#e3edff;border-radius:12px;border:0;cursor:pointer}
#profileLocal.payment .feedback{color:#ffd091;font-size:14px}
`
document.head.append(walletStyle)
profile.addEventListener('close',()=>profile.classList.remove('payment'))
function paymentNode(parent,tag,text='',cls=''){
 const node=document.createElement(tag)
 node.className=cls
 node.textContent=text
 parent.append(node)
 return node
}
function paymentDialog(title){
 profile.replaceChildren()
 profile.classList.add('payment')
 const header=paymentNode(profile,'header')
 paymentNode(header,'h2',title)
 const close=paymentNode(header,'button','×')
 close.setAttribute('aria-label','Close')
 close.onclick=()=>profile.close()
 const body=paymentNode(profile,'section')
 if(!profile.open)profile.showModal()
 profile.scrollTop=0
 return body
}
function walletActions(wallet){
 if(!wallet||wallet.parentElement.querySelector('.walletSteps'))return
 const actions=document.createElement('div')
 actions.className='walletSteps'
 wallet.hidden=true
 wallet.style.setProperty('display','none','important')
 wallet.after(actions)
 paymentNode(actions,'button','Deposit','pay').onclick=showDeposit
 paymentNode(actions,'button','My requests').onclick=proofHistory
}
async function proofHistory(){
 const body=paymentDialog('My deposit requests')
 const info=paymentNode(body,'p','Loading…')
 try{
 const {data,msg}=await localCall('ProofList')
 if(!data)throw Error(msg||'Please sign in again.')
 info.textContent=data.length?'Latest requests · Review does not change your balance.':'No screenshots submitted yet.'
 for(const row of data){
 const entry=paymentNode(body,'div','','proofRow')
 const amount=paymentNode(entry,'div','₹'+row.amount.toLocaleString('en-IN')+' · #'+row.id)
 paymentNode(amount,'small',new Date(row.created).toLocaleString('en-IN'))
 paymentNode(entry,'b',row.status)
 }
 }catch(e){info.textContent=e.message}
 paymentNode(body,'button','New deposit','pay').onclick=showDeposit
}
async function showDeposit(){
 const body=paymentDialog('Deposit')
 const status=paymentNode(body,'p','Loading QR…')
 try{
 const {data,code}=await localCall('GetDepositImage')
 if(!body.isConnected)return
 if(code||!data){status.textContent='Please sign in again.';return}
 if(!data.image){status.textContent='Deposit QR is unavailable.';return}
 status.textContent='Demo wallet · Screenshots go to the admin for review. No automatic credit.'
 const qr=paymentNode(body,'img')
 qr.alt='Deposit QR'
 qr.onerror=()=>status.textContent='QR unavailable. Close and retry.'
 qr.src=data.image
 const label=paymentNode(body,'label','Amount (₹)')
 const amount=paymentNode(label,'input')
 amount.type='number'
 amount.min='1'
 amount.max='1000000'
 amount.inputMode='numeric'
 amount.placeholder='Enter amount'
 const picker=paymentNode(body,'input')
 picker.type='file'
 picker.accept='image/png,image/jpeg,image/webp'
 picker.hidden=true
 picker.style.display='none'
 picker.id='proofFile'
 const choose=paymentNode(body,'label','＋ Upload screenshot','pick')
 choose.htmlFor=picker.id
 choose.tabIndex=0
 choose.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();picker.click()}}
 const preview=paymentNode(body,'img')
 preview.alt='Screenshot preview'
 preview.style.display='none'
 const message=paymentNode(body,'p','Crop out private details. Only the site admin can review this screenshot.','feedback')
 message.setAttribute('role','status')
 const submit=paymentNode(body,'button','Submit for review','pay')
 submit.disabled=true
 let image='',version=0
 picker.onchange=async()=>{
 const file=picker.files[0]
 if(!file)return
 const index=++version
 image=''
 submit.disabled=true
 preview.style.display='none'
 message.textContent='Preparing screenshot…'
 const url=URL.createObjectURL(file)
 try{
 if(file.size>16*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Choose a PNG, JPG or WebP below 16 MB.')
 const img=new Image()
 img.src=url
 await img.decode()
 if(index!==version)return
 const canvas=document.createElement('canvas')
 const ctx=canvas.getContext('2d')
 for(const limit of [1500,1200,960,768,640,512,400]){
 const scale=Math.min(1,limit/Math.max(img.naturalWidth,img.naturalHeight))
 canvas.width=Math.max(1,Math.round(img.naturalWidth*scale))
 canvas.height=Math.max(1,Math.round(img.naturalHeight*scale))
 ctx.fillStyle='white'
 ctx.fillRect(0,0,canvas.width,canvas.height)
 ctx.drawImage(img,0,0,canvas.width,canvas.height)
 const encoded=canvas.toDataURL('image/png')
 if(encoded.length<=710000){image=encoded;break}
 }
 if(!image)throw Error('Crop the screenshot and retry.')
 preview.src=image
 preview.style.display='block'
 choose.textContent='Replace screenshot'
 message.textContent='Check that the amount and reference are readable.'
 submit.disabled=false
 }catch(e){message.textContent=e.message;picker.value=''}
 finally{URL.revokeObjectURL(url)}
 }
 submit.onclick=async()=>{
 if(!image||submit.disabled)return
 const value=amount.valueAsNumber
 if(!Number.isSafeInteger(value)||value<1||value>1000000){message.textContent='Enter a whole amount from ₹1 to ₹10,00,000.';amount.focus();return}
 submit.disabled=picker.disabled=amount.disabled=true
 message.textContent='Uploading…'
 try{
 const response=await fetch(apiPath+'SubmitProof',{method:'POST',headers:{'Content-Type':'application/json','X-Wallet-Upload':'1'},body:JSON.stringify({amount:value,image}),signal:AbortSignal.timeout(30000)})
 if(!response.ok)throw Error('Upload failed. Check My requests before retrying.')
 const result=await response.json()
 if(result.code)throw Error(result.msg)
 if(!body.isConnected)return
 body.replaceChildren()
 paymentNode(body,'h2','Screenshot received')
 paymentNode(body,'p','Request #'+result.data.id+' · ₹'+value.toLocaleString('en-IN')+' · Pending review')
 paymentNode(body,'button','View my requests','pay').onclick=proofHistory
 }catch(e){message.textContent=e.message;submit.disabled=picker.disabled=amount.disabled=false}
 }
 }catch{status.textContent='Could not load deposit details. Close and retry.'}
}

window.addEventListener('click',event=>{
 if(profile.contains(event.target)||event.target.closest(".walletSteps"))return
 const el=event.target
 const text=el.innerText?.trim()||el.getAttribute('aria-label')?.trim()
 const tab=el.closest('.tabbar__container-item')
 const stop=()=>{event.preventDefault();event.stopImmediatePropagation()}
 if(el.closest('.navbar__content-left')&&!isHome()){stop();go('/');return}
 if(tab){
 stop()
 if(tab.classList.contains('home')||tab.innerText.trim()==='Home')go('/')
 else if(tab.classList.contains('wallet'))go('/wallet')
 else if(tab.classList.contains('main')||/^Account$/i.test(tab.innerText.trim()))go('/main')
 else if(tab.classList.contains('activity'))go('/activity')
 else go('/promotion')
 return
 }
 if(['Game History','Transaction','My game history','My transaction history'].includes(text)){
 stop();go('/wallet');return
 }
 for(let node=el,depth=0;node&&depth<4;node=node.parentElement,depth++){if(/^(Deposit|Recharge|Add money)$/i.test(node.innerText?.trim())){stop();showDeposit();return}}
 if(/^(My )?(deposit|recharge) history$/i.test(text)){stop();proofHistory();return}
 if(text==='Main wallet transfer'){stop();showDeposit();return}
 if(['Withdraw','Deposit history','Withdrawal history','Main wallet transfer','My deposit history','My withdrawal history'].includes(text)){
 stop()
 const history=/history/i.test(text)
 profile.replaceChildren(history?'No payment records yet.':/withdraw/i.test(text)?'Withdrawals are unavailable.':'Wallet transfers are unavailable.')
 control(profile,'Close',()=>profile.close())
 if(!profile.open)profile.showModal()
 return
 }
 if(isHome()){
 if(el.closest('.gameTypeItem')){
 stop()
 const name=el.closest('.gameTypeItem').innerText.trim()
 if(name==='Lottery')document.querySelector('.localGames')?.scrollIntoView({block:'center'})
 else if(name==='Mini games')openGame(true)
 else{profile.replaceChildren(name+' · Provider offline. ');control(profile,'Close',()=>profile.close());profile.showModal()}
 return
 }
 if(text==='Register'||text==='Log in'){stop();go(text==='Register'?'/register':'/login')}
 if(el.closest('.swiper-slide')){stop();openGame(true)}
 }
 if(['Log out','Logout','Log Out'].includes(text)){stop();logout()}
},true)
new MutationObserver(mount).observe(document.querySelector('#app'),{childList:true,subtree:true})
window.addEventListener('hashchange',mount)
mount()

const poolNotice=document.createElement('div')
poolNotice.style.cssText='position:fixed;bottom:0;left:50%;transform:translateX(-50%);width:min(100%,480px);background:#212436;color:white;font:12px/1.4 system-ui;text-align:center;padding:7px;pointer-events:none;z-index:100'
poolNotice.textContent='Demo ₹ · Big/Small 2× · Number 9× · Red 0 / Green 5 pay 1.5× · Violet 4.5×'
function showPoolRules(){
 if(location.hash.includes('/WinGo'))document.body.append(poolNotice)
 else poolNotice.remove()
}
window.addEventListener('hashchange',showPoolRules)
showPoolRules()
/* Recovery for slow or failed mobile bundle loads. The normal app stays mounted. */
;(()=>{
 if(!location.hostname.endsWith('.trycloudflare.com')&&!location.hostname.endsWith('.loca.lt'))return
 const app=document.querySelector('#app')
 const overlay=document.createElement('aside')
 overlay.style.cssText='position:fixed;inset:0;display:grid;place-items:center;z-index:2147483647;background:#f5f6fb;color:#202538;font:16px/1.45 system-ui;padding:20px;overflow:auto'
 const card=document.createElement('div')
 card.style.cssText='width:min(100%,380px);box-sizing:border-box;background:white;border-radius:18px;padding:22px;box-shadow:0 6px 24px #1b264411'
 overlay.append(card)
 function element(parent,tag,label){
 const el=document.createElement(tag)
 el.textContent=label
 parent.append(el)
 return el
 }
 function button(text,click){
 const b=element(card,'button',text)
 b.type='button'
 b.style.cssText='color:white;background:#db3c49;padding:12px;margin:6px 0;width:100%;border:0;border-radius:10px;font:600 15px system-ui;cursor:pointer'
 b.onclick=click
 return b
 }
 async function fallback(){
 if(overlay.isConnected)return
 document.body.append(overlay)
 card.replaceChildren()
 element(card,'h2','Connection check')
 const msg=element(card,'p','Checking the local demo server…')
 button('Reload site',()=>location.reload())
 try{
 const response=await fetch('/deepanshu/api/webapi/LocalProfile',{method:'POST',body:'{}',signal:AbortSignal.timeout(7500)})
 if(!response.ok){msg.textContent='Please reopen the full invite link in Chrome or Safari.';return}
 const {data}=await response.json()
 msg.textContent='The server is responding. The page is taking longer than expected.'
 const goTo=path=>{location.hash=path;location.reload()}
 if(data){
 button('Win Go',()=>goTo('/home/AllLotteryGames/WinGo?typeId=4'))
 button('Jet',()=>location.assign('/jet/'))
 button('Wallet',()=>goTo('/wallet'))
 }else{
 button('Log in',()=>goTo('/login'))
 button('Register',()=>goTo('/register'))
 }
 button('Show original page',()=>overlay.remove())
 }catch{msg.textContent='Connection interrupted. Check your internet and reopen the full invite.'}
 }
 function visible(){
 const content=app?.innerText?.trim()||''
 return content.length>18&&app.getBoundingClientRect().height>10
 }
 function check(){
 if(visible()){overlay.remove();return}
 fallback()
 }
 setTimeout(check,10000)
 window.addEventListener('hashchange',()=>setTimeout(check,6500))
 window.addEventListener('unhandledrejection',()=>setTimeout(check,900))
})()



