import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const b=await chromium.launch({channel:'msedge',headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']})
const errors=[]
const url=process.env.URL||'http://127.0.0.1:3096/'
async function tab(width,suffix=''){
 const p=await b.newPage({viewport:{width,height:844},permissions:['microphone']})
 p.setDefaultTimeout(process.env.URL?25000:5000)
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 p.on('console',m=>{if(m.type()==='error')console.log(m.text())})
 await p.goto(url+suffix,{timeout:60000,waitUntil:"domcontentloaded"})
 await p.waitForSelector('h1')
 return p
}
const action=(p,a)=>p.locator('[data-a="'+a+'"]').first().click()
const shot=async(p,x)=>{
 await p.waitForTimeout(200)
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Overflow '+x)
 await p.screenshot({path:'tests/'+x+'.jpg',quality:87,fullPage:true})
}
const submit=p=>p.locator('form button.primary').click()
const pick=async(p,i)=>{await p.locator('[data-a=pick]').nth(i).click();await action(p,'reveal')}
const vote=async(p,i=0)=>{await p.locator('[data-a=selectVote]').nth(i).click();await action(p,'vote')}
try{
 const p=await tab(375)
 await action(p,'setup');await p.locator('[data-a=local]').last().click();await p.locator('[data-a=mode]').last().click()
 await p.selectOption('[name=size]','3')
 await p.selectOption('[name=time]','0');await shot(p,'setup')
 await submit(p)
 await p.waitForSelector('[data-a=begin]')
 await shot(p,'brief')
 await action(p,'begin')
 for(let i=0;i<3;i++){
  await action(p,'open')
  if(!i){await shot(p,'card');await action(p,'hide');await action(p,'open')}
  await p.waitForSelector('[data-a=pick]');assert.equal(await p.locator('[data-a=pick]').count(),1)
  await pick(p,0)
  await p.waitForSelector('[data-a=pick][data-v="7"]')
  assert.equal(await p.locator('[data-a=pick]').count(),7)
  await pick(p,i)
  await p.waitForSelector('.defense')
  assert.equal(await p.locator('.exhibit').count(),2)
  if(!i)await shot(p,'defense')
 }
 await action(p,'voteStart')
 for(let i=0;i<3;i++){await action(p,'open');await vote(p)}
 await p.waitForSelector('[data-a=start]')
 await shot(p,'final')
 await action(p,'start');await action(p,'begin')
 await action(p,'leave');await action(p,'exit')
 console.log('local complete')
 const a=await tab(1280)
 await action(a,'setup');await a.selectOption('[name=size]','3')
 await a.selectOption('[name=time]','0');await a.fill('[name=nick]','Алиса');await submit(a)
 const code=await a.locator('.code').innerText()
 const screen=await tab(1280,'?room='+code)
 await action(screen,'watch')
 await screen.waitForSelector('.code')
 const c=await tab(390,'?room='+code)
 await c.fill('[name=nick]','Борис');await submit(c)
 await p.reload();await action(p,'join')
 await p.fill('[name=code]',code);await p.fill('[name=nick]','Вера');await submit(p)
 await a.waitForSelector('[data-a=start]:enabled')
 await shot(a,'lobby')
 await action(a,'mic')
 await a.waitForSelector('#mic.live')
 await c.waitForSelector('#speakers:not([hidden])',{timeout:10000})
 console.log('WebRTC received fake audio')
 await action(a,'mic');await a.waitForSelector('#mic:not(.live)')
 await action(a,'start');await action(a,'begin')
 for(const player of [a,c,p]){
  await pick(player,0)
  await player.waitForSelector('[data-a=pick][data-v="6"]')
  if(player===a){await player.reload();await player.waitForSelector('[data-a=pick][data-v="6"]')}
  await pick(player,5)
  await screen.waitForSelector('.defense')
  assert.equal(await screen.locator('.exhibit').count(),2)
 }
 await screen.getByText('Обсуждение',{exact:true}).waitFor();await shot(screen,'shared')
 assert.equal(await screen.locator('[data-a=personal]').count(),0)
 await c.reload();await c.getByText('Обсуждение',{exact:true}).waitFor()
 await shot(c,'talk')
 await action(a,'voteStart')
 await Promise.all([vote(a),vote(c,1),vote(p)])
 await a.getByText('Ничья',{exact:true}).waitFor()
 await Promise.all([vote(a),vote(c),vote(p)])
 await p.getByText('Дверь закрыта').waitFor()
 await shot(a,'finalOnline');await screen.getByText('Дверь закрыта').waitFor()
 console.log('online complete',errors)
 assert.equal(errors.length,0)
}finally{await b.close()}

