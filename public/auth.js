function credentials(){
 const fields=[...document.querySelectorAll('#app input')].filter(x=>x.getBoundingClientRect().width&&['tel','number','text','password'].includes(x.type))
 return fields.map(x=>x.value)
}
let submitting=false
async function submitLocal(){
 if(submitting)return
 const signup=location.hash.startsWith('#/register')
 const [rawPhone,pwd,confirmPassword]=credentials()
 const phone=(rawPhone||'').replace(/[\s()-]/g,'').replace(/^\+?91(?=\d{10}$)/,'')
 let status=document.querySelector('#formMessage')
 if(!status){
 status=document.createElement('p')
 status.id='formMessage'
 status.setAttribute('role','alert')
 status.style.cssText='font:14px system-ui;text-align:center;color:#ce3542;padding:8px'
 document.querySelector('#app button')?.before(status)
 }
 const fail=msg=>{status.textContent=msg;status.scrollIntoView({block:'nearest'})}
 if(!/^\d{10}$/.test(phone))return fail('Enter 10 digits. The +91 prefix is already selected.')
 if(!/^[6-9]/.test(phone))return fail('Mobile number must start with 6, 7, 8 or 9.')
 if(!pwd?.trim())return fail('Enter your password.')
 if(signup){
 if(pwd.length<8||!/[a-z]/i.test(pwd)||!/[0-9]/.test(pwd))return fail('Use at least 8 characters with letters and numbers.')
 if(pwd!==confirmPassword)return fail('Passwords do not match.')
 const agreement=document.querySelector('.register__container-remember [role=checkbox]')
 if(agreement&&agreement.getAttribute('aria-checked')!=='true')return fail('Read and accept the agreement to register.')
 }
 submitting=true
 try{
 if(signup){
 const registration=await localCall('Register',{username:phone,pwd,confirmPassword})
 if(registration.code)return fail(registration.msg)
 }
 const result=await localCall('Login',{username:phone,pwd})
 if(result.code)return fail(result.msg)
 const profile=await localCall('LocalProfile')
 if(!profile.data)return fail('Session unavailable. Allow cookies and log in again.')
 localStorage.setItem('token',result.data.token)
 localStorage.setItem('tokenHeader','Bearer ')
 localStorage.setItem('number',phone)
 location.replace('/?home=1#/')
 }catch(error){fail(error.message.startsWith('HTTP ')?'Request failed ('+error.message+'). Reload the preview.':'Unable to reach the server. Check the preview and retry.')}
 finally{submitting=false}
}
function handleAuth(event){
 if(!/^#\/(login|register)(\?|$)/.test(location.hash))return
 if(event.type==='keydown'&&event.key!=='Enter')return
 if(event.type==='click'){
 const button=event.target.closest('button')
 if(!button||button.innerText.trim().toLowerCase()!==(location.hash.startsWith('#/register')?'register':'log in'))return
 }
 event.preventDefault()
 event.stopImmediatePropagation()
 submitLocal()
}
window.addEventListener('click',handleAuth,true)
window.addEventListener('keydown',handleAuth,true)
function authPage(){
 if(!/^#\/(login|register)/.test(location.hash))return
 for(const input of document.querySelectorAll('#app input[type=password]'))input.autocomplete='off'
 if(sessionStorage.newAccount&&location.hash==='#/login'&&document.querySelector('#app input')){
 const note=document.createElement('p')
 note.textContent='Account created. Log in with your phone number and password.'
 note.style.cssText='color:#168153;padding:12px;font:14px system-ui'
 document.querySelector('#app input').parentElement.before(note)
 sessionStorage.removeItem('newAccount')
 }
}
new MutationObserver(authPage).observe(document.querySelector('#app'),{childList:true,subtree:true})
authPage()
