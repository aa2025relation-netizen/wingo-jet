const apiPath='/deepanshu/api/webapi/'
async function localCall(route,input={}){
 const response=await fetch(apiPath+route,{method:'POST',body:JSON.stringify(input)})
 return response.json()
}
const style=document.createElement('style')
style.textContent=`
#practiceNav{display:flex;gap:7px;align-items:center;justify-content:center;flex-wrap:wrap;background:#222534;color:white;padding:7px;font:13px system-ui}
#practiceNav button,#profileLocal button{font:inherit;background:#fff;color:#232438;border:0;border-radius:8px;padding:7px 11px;cursor:pointer}
#profileLocal{width:min(94%,440px);border:none;border-radius:16px;background:#f6f6fa;color:#242535;font:15px system-ui;padding:22px}
#profileLocal::backdrop{background:#1118}
#profileLocal p{padding:10px;background:white;border-radius:8px}
#profileLocal button{background:#303750;color:white;margin:4px}
`
document.head.append(style)
const bar=document.createElement('div')
bar.id='practiceNav'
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
 const {data}=await localCall('LocalProfile')
 if(!data){location.hash='/login';return}
 profile.replaceChildren()
 control(profile,'Close',()=>profile.close())
 const head=document.createElement('h2')
 head.textContent='Player #'+data.id+' · '+data.coins+' practice coins'
 profile.append(head)
 const line=text=>{
 const el=document.createElement('p')
 el.textContent=text
 profile.append(el)
 }
 line('+91 ••••••'+data.username.slice(-4))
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
 for(const p of data.plays)line((p.game==='jet'?'Jet':'Win Go')+' · #'+p.issue+' · '+p.choice+' · '+p.stake+' coins · '+(p.payout===null?'Pending':'Returned '+p.payout))
 profile.showModal()
}
async function logout(){
 await localCall('Logout')
 for(const key of ['token','tokenHeader','refreshToken','userInfo','number'])localStorage.removeItem(key)
 sessionStorage.clear()
 location.replace('/#/login')
 location.reload()
}
async function refreshLocal(){
 const {data}=await localCall('LocalProfile')
 bar.replaceChildren('Local practice ')
 if(data){
 control(bar,'Win Go',()=>location.hash='/home/AllLotteryGames/WinGo?typeId=4')
 control(bar,'Jet',()=>location.href='/jet/')
 control(bar,data.coins+' coins',account)
 control(bar,'Log out',logout)
 }else{
 control(bar,'Log in',()=>location.hash='/login')
 control(bar,'Register',()=>location.hash='/register')
 }
}
function mount(){
 if(!['','#/','#'].includes(location.hash)){bar.remove();return}
 const host=document.getElementById('app')
 if(host&&!bar.isConnected){host.before(bar);refreshLocal()}
}
window.addEventListener('hashchange',mount)
window.addEventListener('pageshow',mount)
document.addEventListener('click',event=>{
 const text=event.target.innerText?.trim()
 if(bar.contains(event.target)||profile.contains(event.target))return
 if(['#/','','#'].includes(location.hash)&&['Register','Log in','Wallet','Account','Promotion','Activity','Mini games','Lottery'].includes(text)){
 event.stopImmediatePropagation()
 if(text==='Register')location.hash='/register'
 else if(text==='Log in')location.hash='/login'
 else if(['Wallet','Account'].includes(text))account()
 else if(text==='Lottery')location.href='/practice'
 else if(text==='Mini games')location.href='/jet/'
 else{profile.replaceChildren('Local practice · No active offers. ');control(profile,'Close',()=>profile.close());profile.showModal()}
 }
},true)
mount()
