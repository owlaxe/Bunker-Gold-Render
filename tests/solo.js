import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const b=await chromium.launch({channel:'msedge',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'],headless:true})
const url=process.env.URL||'http://127.0.0.1:3096/'
try{
 const p=await b.newPage({permissions:['microphone'],viewport:{width:390,height:844}})
 p.setDefaultTimeout(20000)
 const errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
 p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,200))})
 const click=a=>p.locator('[data-a='+a+']:visible').first().click()
 await p.goto(url,{waitUntil:'domcontentloaded',timeout:45000})
 await p.waitForSelector('h1')
 console.log('Home',p.url(),await p.evaluate(()=>isSecureContext))
 await p.waitForTimeout(700)
 await p.screenshot({path:'tests/practice-home.jpg',fullPage:true})
 await click('testMic');await click('record')
 await p.waitForSelector('#preview:not([hidden])')
 console.log(await p.locator('#micStatus').innerText())
 await p.locator('#preview').evaluate(a=>a.play())
 await p.waitForFunction(()=>document.querySelector('#preview').currentTime>.25)
 await click('close')
 await click('practice');await click('begin')
 for(let i=0;i<42;i++){
  const target=p.locator(['pick','voteStart','selectVote','next','start'].map(k=>'[data-a='+k+']:visible').join(',')).first()
  await target.waitFor()
  const key=await target.getAttribute('data-a')
  console.log(key)
  if(key==='start')break
  const old=await p.locator('[data-a='+key+']:visible').first().elementHandle()
  await click(key)
  if(key==='pick')await click('reveal')
  if(key==='selectVote')await click('vote')
  await old.waitForElementState('hidden')
 }
 await p.getByText('Дверь закрыта').waitFor()
 await p.getByText('Так вот что произошло').waitFor()
 assert.equal(await p.getByText('А теперь вторая версия').count(),1)
 console.log('Solo completed')
 assert.deepEqual(errors,[])
}finally{await b.close()}
