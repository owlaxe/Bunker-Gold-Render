import {test} from 'node:test'
import assert from 'node:assert/strict'
import {create,add,act,view,submitCard,expire} from '../game.js'
import {fork} from 'node:child_process'
import {once} from 'node:events'
import {io} from 'socket.io-client'
const cfg={size:3,names:['А'],seats:2,time:0,level:1}
test('Свой багаж не раскрывается в лобби и сохраняет инструмент',()=>{
 let dealt=0
 for(let j=0;j<40;j++){
  const g=create(cfg);add(g,'Б');add(g,'В')
  const p=g.people[0]
  assert.throws(()=>submitCard(g,p,{index:1,text:'Запрет'}))
  assert.throws(()=>submitCard(g,p,{index:0,text:' '.repeat(20)}))
  for(let i=0;i<5;i++)submitCard(g,p,{index:6,text:'Личный секрет '+i})
  assert.throws(()=>submitCard(g,p,{index:6,text:'Ещё одна'}))
  assert(!JSON.stringify(view(g,2)).includes('Личный секрет'))
  const send=(id,type,value)=>act(g,id,{type,value,rev:g.rev})
  send(1,'start')
  assert.throws(()=>submitCard(g,p,{index:0,text:'Запрет'}))
  for(const q of g.people)if(q.card.fields[6].includes('Личный секрет')){
   dealt++;assert(q.card.fields[6].includes(' · '))
  }
  send(1,'begin')
  for(let id=1;id<=3;id++){send(id,'reveal',0);send(id,'reveal',6);expire(g,g.deadline)}
  assert(!view(g,1).chronicle)
  send(1,'voteStart');send(1,'vote',3);send(2,'vote',3);send(3,'vote',2)
  const story=view(g,1).chronicle
  assert.equal(story.length,3);assert.deepEqual(story,view(g,0).chronicle)
  assert(story.join('').includes(g.scene[0]))
  for(const q of g.people.slice(0,2))for(const value of [q.name,q.variant,...[0,2,6].map(i=>q.card.fields[i])])assert(story.join('').includes(value))
 }
 assert(dealt>0)
})
test('Саундпад ограничен игроком и комнатой. Сервер отвечает на /health',async t=>{
 const server=fork(new URL('../server.js',import.meta.url),[],{silent:true,env:{...process.env,PORT:'3127',HOST:'127.0.0.1'}})
 t.after(()=>server.kill())
 await once(server.stdout,'data')
 const url='http://127.0.0.1:3127'
 const r=await fetch(url+'/health');assert.equal(r.status,200);assert.equal(await r.text(),'OK')
 const clients=[]
 for(let i=0;i<3;i++){
  const c=io(url,{transports:['websocket']});clients.push(c);t.after(()=>c.disconnect());await once(c,'connect')
 }
 const [a,b,c]=clients
 const emit=(s,e,x)=>s.timeout(3000).emitWithAck(e,x)
 const {code}=await emit(a,'action',{type:'create',...cfg})
 await emit(b,'action',{type:'join',name:'Б',code})
 await emit(c,'action',{type:'create',...cfg})
 assert.equal((await emit(b,'customCard',{index:7,text:'Контроль'})).count,1)
 let leaks=0;c.on('meme',()=>leaks++)
 const seen=once(b,'meme')
 assert((await emit(a,'meme',20)).error)
 assert.equal((await emit(a,'meme',0)).retry,3000)
 assert.deepEqual(await seen,[0])
 const pause=await emit(a,'meme',1);assert(pause.retry>0&&pause.retry<=3000)
 assert.equal((await emit(b,'meme',2)).retry,3000)
 await new Promise(resolve=>setTimeout(resolve,3050))
 assert.equal((await emit(a,'meme',3)).retry,3000)
 assert.equal(leaks,0)
})
