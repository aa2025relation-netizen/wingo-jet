this.connected=true
this.promopt='JET'
this.socket={emit(){},disconnect(){clearInterval(this.fetch);clearInterval(clockTimer);audioContext?.close();notice.remove()}};
this.username='Player';
const rupees=value=>'₹'+Number(value).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})
const request=async(route,params={})=>{
 const response=await fetch('/deepanshu/api/webapi/'+route,{method:'POST',body:JSON.stringify(params)})
 const result=await response.json()
 if(result.code)throw Error(result.msg)
 return result.data
};
let current, busy=false
const entryButtons=[...document.querySelectorAll('#main_bet_now, #main_bet_nowA, #bet_button button, #bet_buttonA button')]
const clockLabel=document.createElement('span')
clockLabel.style.cssText='position:absolute;top:16%;left:50%;transform:translateX(-50%);color:white;background:#17171dd9;padding:5px 12px;border-radius:16px;font:bold 14px system-ui;white-space:nowrap;z-index:5;pointer-events:none'
const stage=document.querySelector('.stage-board')||document.getElementById('myCanvas').parentElement
if(getComputedStyle(stage).position==='static')stage.style.position='relative'
stage.append(clockLabel)
const rules=document.createElement('div')
rules.textContent='Demo ₹ · Stake × cash-out multiplier · Credited after crash'
rules.style.cssText='position:absolute;bottom:3px;left:0;width:100%;font:11px/1.2 system-ui;text-align:center;background:#12121cc9;color:white;pointer-events:none;z-index:6'
stage.append(rules)
const notice=document.createElement('div')
notice.setAttribute('role','status')
notice.style.cssText='position:fixed;bottom:20%;left:50%;transform:translateX(-50%);background:#192b20;color:white;border:1px solid #73cc82;padding:10px 16px;border-radius:12px;pointer-events:none;z-index:99999'
notice.hidden=true
document.body.append(notice)
let hideNotice
function notify(text){
 notice.textContent=text
 notice.hidden=false
 clearTimeout(hideNotice)
 hideNotice=setTimeout(()=>notice.hidden=true,2200)
}
for(const button of document.querySelectorAll('button.minus,button.plus')){
 const plus=button.classList.contains('plus')
 button.setAttribute('aria-label',plus?'Increase amount':'Decrease amount')
 button.style.fontFamily='Arial'
 button.style.fontSize='20px'
 button.textContent=plus?'+':'−'
}
const sound=document.createElement('button')
sound.style.cssText='position:absolute;right:8px;top:8px;z-index:10;background:#222;color:white;border:1px solid #555;border-radius:15px;padding:5px 10px;font:12px Arial'
sound.textContent='Sound off'
stage.append(sound)
let audioContext,volume,engine
let lastCue=''
function playCue(phase,seconds){
 const now=audioContext.currentTime
 const exit=phase==='crash'
 const tick=phase==='wait'
 const length=tick?0.085:exit?0.85:0.48
 const source=audioContext.createOscillator()
 const gain=audioContext.createGain()
 source.type=tick?'sine':'triangle'
 source.frequency.setValueAtTime(tick?(seconds<=3?880:550):exit?720:120,now)
 if(!tick)source.frequency.exponentialRampToValueAtTime(exit?72:480,now+length)
 gain.gain.setValueAtTime(0,now)
 const level=current.options[tick?"countdownVolume":exit?"exitVolume":"takeoffVolume"]
 if(!level)return
 gain.gain.linearRampToValueAtTime((tick?0.075:0.12)*level/(tick?65:exit?75:70),now+0.012)
 gain.gain.exponentialRampToValueAtTime(0.0001,now+length)
 source.connect(gain).connect(audioContext.destination)
 source.start(now)
 source.stop(now+length)
}
function syncSound(seconds){
 if(!volume)return
 const enabled=sound.getAttribute('aria-pressed')==='true'
 const phase=current?.phase
 const live=phase==='fly'&&enabled
 const now=audioContext.currentTime
 volume.gain.setTargetAtTime(live?0.24*current.options.engineVolume/65:0,now,0.06)
 engine.frequency.setTargetAtTime(260+Number(current?.value||1)*140,now,0.1)
 if(!current||!enabled||document.hidden)return
 const key=current.issue+':'+phase+(phase==='wait'?':'+seconds:'')
 if(key===lastCue)return
 lastCue=key
 if(phase==='wait'&&seconds<=0)return
 playCue(phase,seconds)
}

sound.onclick=()=>{
 if(!audioContext){
 audioContext=new AudioContext()
 const buffer=audioContext.createBuffer(1,audioContext.sampleRate*2,audioContext.sampleRate)
 const samples=buffer.getChannelData(0)
 for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
 const noise=audioContext.createBufferSource()
 noise.buffer=buffer
 noise.loop=true
 engine=audioContext.createBiquadFilter()
 engine.type='lowpass'
 volume=audioContext.createGain()
 volume.gain.value=0
 noise.connect(engine).connect(volume).connect(audioContext.destination)
 noise.start()
 }
 audioContext.resume()
 const enabled=sound.getAttribute('aria-pressed')!=='true'
 sound.setAttribute('aria-pressed',String(enabled))
 sound.textContent=enabled?'Sound on':'Sound off'
 displayPhase()
}

let pending=false,deadline=0
function displayPhase(){
 const seconds=Math.ceil((deadline-performance.now())/1000)
 syncSound(seconds)
 const open=current?.phase==='wait'&&seconds>0
 clockLabel.textContent=open?'Next round in '+seconds+'s':current?.phase==='fly'?'Flying · Entry closed':'Entry closed'
 if(current)clockLabel.textContent+=' · Entries '+current.pool+(current.locked?' · Locked '+(current.locked.multiplier/100).toFixed(2)+'×':'')
 for(const button of entryButtons){
 button.disabled=!open||pending||current?.active
 button.style.opacity=button.disabled?'0.45':'1'
 button.style.cursor=button.disabled?'not-allowed':'pointer'
 }
}
displayPhase()

const reset=this.cancelbet.bind(this)
let lastReceipt
const update=async()=>{
 if(busy)return
 busy=true
 try{
 const sent=performance.now()
 const next=await request('Flight')
 if(current?.issue!==next.issue||!deadline)deadline=sent+next.remainingMs
 if(next.phase!=="wait")deadline=0
 this.balance=rupees(next.coins)
 if(next.last&&lastReceipt!==undefined&&lastReceipt!==next.last.id)notify((next.last.refunded?'Refund: ':'Returned: ')+rupees(next.last.payout))
 const newReceipt=lastReceipt!==(next.last?.id??0)
 lastReceipt=next.last?.id??0
 if(current&&(current.issue!==next.issue||current.active!==next.active||current.locked?.multiplier!==next.locked?.multiplier||newReceipt))refreshMyBets()
 const changed=current?.phase!==next.phase||current.issue!==next.issue
 current=next
 this.multiple=next.value.toFixed(2);this.promopt=next.phase==="wait"?"NEXT ROUND":next.phase==="fly"?"FLYING":"FLEW AWAY"
 if(changed){
 if(next.phase==='wait'){
 this.removecrash()
 this.prepareplane()
 reset()
 }else if(next.phase==='fly'){
 this.prepareplane()
 document.getElementById('bottomplane').style.display='none'
 this.fly()
 if(next.active)this.cashstart()
 }else{
 this.flyaway()
 this.crash_plane(this.multiple)
 reset()
 }
 }
 }catch(error){deadline=0}finally{displayPhase();busy=false}
};
const act=async(route,stake)=>{
 if(pending||!current)return
 try{
 if(route==="Board"&&(current.phase!=="wait"||performance.now()>=deadline))return
 pending=true
 displayPhase()
 const result=await request(route,{issue:current.issue,stake:Number(stake)})
 refreshMyBets()
 this.balance=rupees(result.amount)
 if(route==='Board'){
 this.betamount=Number(stake)
 this.waiting()
 this.betwaiting=true
 }else{
 reset()
 if(route==='CashOut')notify(result.multiplier+'× · Return '+rupees(result.expected)+' after crash')
 }
 }catch(error){notify(error.message)}finally{pending=false;displayPhase()}
};
this.keepbet=()=>act('Board',this.prebet)
this.keepbetA=()=>act('Board',this.prebetA)
this.makecashout=this.makecashoutA=()=>act('CashOut')
this.cancelbetA=this.cancelbet=()=>current?.active&&current.phase==='wait'?act('Cancel'):reset()
const historyButton=document.createElement('button')
historyButton.textContent='My history'
historyButton.style.cssText='position:fixed;right:12px;top:48px;z-index:101;background:#272731;color:white;border:1px solid #666;border-radius:15px;padding:6px 12px;font:600 13px system-ui'
const historyBox=document.createElement('dialog')
historyBox.style.cssText='background:#17171d;color:white;width:min(94%,440px);max-height:78vh;overflow:auto;border:1px solid #444;border-radius:14px;padding:16px;font:14px system-ui'
document.body.append(historyButton,historyBox)
async function showFlightHistory(){
 const close=document.createElement('button')
 close.textContent='Close'
 close.onclick=()=>historyBox.close()
 close.style.cssText='float:right;color:white;background:#444;padding:6px 12px;border-radius:8px'
 historyBox.replaceChildren(close)
 const row=text=>{
 const item=document.createElement('p')
 item.style.cssText='margin:8px 0;padding:10px 0;border-bottom:1px solid #ffffff26;color:white;line-height:1.6'
 item.textContent=text
 historyBox.append(item)
 }
 row('Jet · My history')
 if(!historyBox.open)historyBox.showModal()
 try{
 const profile=await request('LocalProfile',{game:'jet'})
 if(!profile)return row('Please sign in again.')
 row('Demo balance · '+rupees(profile.coins))
 if(profile.crashes?.length)row('Recent crashes · '+profile.crashes.map(r=>(r.result/100).toFixed(2)+'×').join('  ·  '))
 const done=profile.plays.filter(p=>p.payout!==null)
 const staked=done.reduce((n,p)=>n+p.stake,0)
 const returned=done.reduce((n,p)=>n+p.payout,0)
 row('Latest '+done.length+' completed entries · Staked '+rupees(staked)+' · Returned '+rupees(returned)+' · Net '+rupees(returned-staked))
 if(!profile.plays.length)row('No Jet entries yet.')
 for(const p of profile.plays){
 const net=p.payout===null?null:p.payout-p.stake
 const exit=p.multiplier?'Cash out '+(p.multiplier/100).toFixed(2)+'×':p.rule==='Cancelled'?'Cancelled':'No cash out'
 const crash=p.result==null?'':' · Crash '+(p.result/100).toFixed(2)+'×'
 row('#'+p.issue+' · '+exit+crash+' · Stake '+rupees(p.stake)+' · '+(net===null?'Pending':'Return '+rupees(p.payout)+' · Net '+(net>0?'+':'')+rupees(net))+' · '+p.rule)
 }
 }catch{row('Unable to load. Close and retry.')}
}
historyButton.onclick=showFlightHistory
// Feed the existing My Bets component. Its legacy calculator cannot reconstruct refunds.
const nativeTime=this.gettime
const nativeCash=this.getcash
this.gettime=value=>typeof value==='string'&&value.startsWith('round:')?value.slice(6):nativeTime.call(this,value)
this.getcash=(amount,mult,status)=>typeof status==='string'&&status.startsWith('paid:')?Number(status.slice(5)):nativeCash.call(this,amount,mult,status)
let serial=0
async function refreshMine(){
 const version=++serial
 try{
 const data=await request('LocalProfile',{game:'jet'})
 if(version!==serial||!data)return
 this.betrec=data.plays.map(p=>({
 id:p.id,
 time:'round:'+new Date(p.issue*24000).toLocaleString('en-GB',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',second:'2-digit'}),
 amount:rupees(p.stake),
 winpoint:p.multiplier?(p.multiplier/100).toFixed(2):p.rule==='Cancelled'?'Void':p.payout===null?'Live':'—',
 status:'paid:'+(p.payout??0)
 }))
 const list=document.getElementById('my_bet_list')
 if(list)list.dataset.note=data.plays.length?'':'No Jet entries yet'
 }catch{
 const list=document.getElementById('my_bet_list')
 if(list)list.dataset.note='Tap My Bets to retry'
 }
}
const refreshMyBets=refreshMine.bind(this)
const originalMine=this.mybets
this.mybets=()=>{originalMine.call(this);refreshMyBets()}
this.fetchhistory=refreshMyBets
const receiptStyle=document.createElement('style')
receiptStyle.textContent='#my_bet_list{overflow-y:auto!important;max-height:60vh}#my_bet_list::before{content:attr(data-note);display:block;color:#b8b8c2;text-align:center;font:13px system-ui}#my_bet_list .list-items{min-height:48px;font-size:12px}#my_bet_list .column-1{white-space:normal;line-height:1.25}#my_bet_list .column-4{color:#82df87}'
document.head.append(receiptStyle)
refreshMyBets()
this.fetchbalance=this.fetchbets=()=>{}
const clockTimer=setInterval(displayPhase,50)
this.fetch=setInterval(update,200)
update()







