import {test} from 'node:test'
import assert from 'node:assert/strict'
import {io} from 'socket.io-client'
import {once} from 'node:events'
import {fork} from 'node:child_process'
test('12 участников, общий экран, роли ведущего, повторный вход и приватность голосов',{timeout:45000},async t=>{
 const server=fork(new URL('./fast-server.js',import.meta.url),[],{silent:true,windowsHide:true,env:{...process.env,TEST_PORT:'3097'}})
 t.after(()=>server.kill())
 await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Не удалось запустить тестовый сервер')})])
 const url='http://127.0.0.1:3097'
 const clients=[]
 t.after(()=>clients.forEach(c=>c.disconnect()))
 async function connect(){
  const c=io(url,{forceNew:true,reconnection:false})
  clients.push(c)
  c.on('state',s=>c.game=s)
  await once(c,'connect')
  return c
 }
 const send=(c,type,params={})=>c.timeout(2500).emitWithAck('action',{type,rev:c.game?.rev,...params})
 const ok=async(c,type,params={})=>{
  const result=await send(c,type,params)
  assert(!result.error,result.error)
  return result
 }
 async function wait(fn){
  for(let i=0;i<200;i++){
   if(fn())return
   await new Promise(resolve=>setTimeout(resolve,10))
  }
  assert.fail('Состояние не обновилось')
 }
 const a=await connect()
 const {code}=await ok(a,'create',{local:false,size:12,names:['Создатель'],seats:6,time:0,voice:false,level:2})
 const watch=await connect()
 await ok(watch,'watch',{code})
 assert((await send(watch,'start')).error)
 const ps=[a],tokens=[]
 for(let i=1;i<12;i++){
  const p=await connect()
  ps.push(p)
  tokens[i]=await ok(p,'join',{code,name:'Имя '+i})
 }
 await wait(()=>a.game?.people.length===12)
 assert((await send(ps[1],'start')).error)
 await ok(a,'start')
 await wait(()=>ps.every(p=>p.game.phase==='brief')&&watch.game.phase==='brief')
 for(const p of ps){
  assert.equal(p.game.people.flatMap(x=>x.fields).filter(Boolean).length,8)
  assert(!JSON.stringify(p.game).includes('token'))
 }
 assert.equal(watch.game.people.flatMap(x=>x.fields).filter(Boolean).length,0)
 ps[4].disconnect()
 await wait(()=>!a.game.people[4].online)
 ps[4]=await connect()
 await ok(ps[4],'resume',tokens[4])
 await ok(a,'begin')
 for(const [i,p] of ps.entries()){
  await wait(()=>p.game?.turn===i+1)
  await ok(p,'reveal',{value:0})
  await wait(()=>p.game.played.length===1)
  await ok(p,'reveal',{value:1+i%7})
  await wait(()=>watch.game.phase==='defense')
 }
 await wait(()=>watch.game.phase==='talk')
 assert(watch.game.people.every(p=>p.open.length===2))
 await ok(a,'voteStart')
 await wait(()=>ps.every(p=>p.game.phase==='vote'))
 await Promise.all(ps.slice(1).map(p=>ok(p,'vote',{value:1})))
 await wait(()=>watch.game.total===11)
 assert(!watch.game.votes&&!watch.game.tally)
 await ok(a,'vote',{value:2})
 await wait(()=>watch.game.phase==='result')
 assert.equal(watch.game.eliminated,1)
 await ok(a,'next')
 await wait(()=>a.game.phase==='reveal')
 assert.equal(a.game.options,undefined)
 a.emit('leave')
 await wait(()=>watch.game.host===2)
})

