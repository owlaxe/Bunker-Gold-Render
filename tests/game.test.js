import {test} from 'node:test'
import assert from 'node:assert/strict'
import {create,add,act,view,expire} from '../game.js'
import {deal} from '../content.js'
const names=Array.from({length:12},(_,i)=>'Игрок '+(i+1))
function setup(n=3,local=false,seats=2,level=0){
 const g=create({size:n,names:names.slice(0,local?n:1),level,local,time:90,seats,voice:true})
 if(!local){
  for(const name of names.slice(1,n))add(g,name)
  command(g,'start')
 }
 return g
}
function command(g,type,value,actor=1){act(g,actor,{type,value,rev:g.rev})}
test('Досье, профессии, снаряжение и две задачи',()=>{
 for(let level=0;level<4;level++)for(let n=3;n<=12;n++)for(let t=0;t<20;t++){
  const d=deal(n,level)
  assert.equal(new Set(d.cards.map(c=>c.name)).size,n)
  assert.equal(new Set(d.cards.map(c=>c.role)).size,2)
  assert.equal(d.cards.filter(c=>c.extra!=null).length,1)
  for(const c of d.cards){
   assert.equal(c.fields.length,8)
   assert(c.fields.every(f=>f&&!f.includes('undefined')))
   const tool=c.fields[6].split(' · ').at(-1)
   assert.equal(+/Рация|лампа|телефон|Радиоприёмник|трубка|флажки/.test(tool),c.role)
  }
 }
})
test('Скрытые досье и защита хода',()=>{
 const g=setup()
 assert.equal(view(g,1).people[1].fields.filter(Boolean).length,0)
 assert.equal(view(g,1).people[0].fields.filter(Boolean).length,8)
 assert.throws(()=>command(g,'begin',null,2))
 command(g,'begin')
 assert.throws(()=>command(g,'reveal',1,2))
 assert.throws(()=>command(g,'reveal',9))
 command(g,'reveal',0)
 assert.equal(view(g,2).people[0].fields.filter(Boolean).length,1)
 assert.throws(()=>command(g,'voteStart'))
})
test('Голосование не раскрывает выбор, повторная ничья решается жребием',()=>{
 const g=setup()
 command(g,'begin')
 for(const p of g.people){command(g,'reveal',0,p.id);command(g,'reveal',3,p.id);expire(g,g.deadline)}
 for(let j=0;j<2;j++){
  expire(g,g.deadline)
  assert.throws(()=>command(g,'vote',1))
  command(g,'vote',2)
  assert.throws(()=>command(g,'vote',3))
  assert.equal(view(g,2).votes,undefined)
  assert.equal(view(g,2).tally,null)
  command(g,'vote',3,2);command(g,'vote',1,3)
  assert.equal(g.phase,j?'end':'tie')
 }
 assert(g.draw)
 assert.equal(g.people.filter(p=>p.out).length,1)
})
test('Партии от 3 до 12 человек, от одного места до всех минус один',()=>{
 for(const local of [false,true])for(let n=3;n<=12;n++)for(let seats=1;seats<n;seats++){
  const g=setup(n,local,seats,n%4)
  command(g,'begin')
  let limit=0
  while(g.phase!=='end'){
   assert(++limit<500)
   const {phase,turn}=g
   const player=g.people.find(p=>p.id===turn)
   if(phase==='reveal'||phase==='vote'){
    if(local&&!g.private){
     assert.equal(view(g,1).viewer,null)
     command(g,'open')
     assert.equal(view(g,1).viewer,turn)
    }
    if(phase==='reveal')command(g,'reveal',player.open.length,local?1:turn)
    else {
     const alive=g.people.filter(x=>!x.out)
     const voter=local?turn:alive.find(x=>!g.votes[x.id]).id
     const target=alive.find(x=>x.id!==voter).id
     command(g,'vote',target,local?1:voter)
    }
   }else if(phase==='defense'){
    assert.equal(g.played.length,g.round===1?2:1)
    if(g.round===1)assert.equal(g.played[0],0)
    assert.equal(expire(g,g.deadline-1),false)
    assert.equal(expire(g,g.deadline),true)
   }else if(phase==='talk'||phase==='tie')expire(g,g.deadline)
   else if(phase==='result')command(g,'next')
   else assert.fail(phase)
  }
  assert.equal(g.people.filter(p=>!p.out).length,seats)
  assert.equal(view(g,1).result.length,2)
  command(g,'start')
  assert.equal(g.phase,'brief')
  assert(g.people.every(p=>!p.open.length&&!p.out))
 }
})
test('Отключение в процессе игры',()=>{
 const g=setup()
 command(g,'begin')
 command(g,'reveal',0);command(g,'reveal',7);expire(g,g.deadline)
 g.people[1].online=false
 command(g,'skip');assert.equal(g.turn,2);command(g,'skip')
 assert.equal(g.phase,'defense');expire(g,g.deadline)
 command(g,'reveal',0,3);command(g,'reveal',7,3);expire(g,g.deadline)
 expire(g,g.deadline)
 command(g,'vote',2)
 assert.throws(()=>command(g,'skip'))
 command(g,'vote',2,3)
 command(g,'skip')
 assert.equal(g.phase,'end')
})

test('Профессия, любая из семи карт, запрет досрочного хода и таймер без настройки обсуждения',()=>{
 for(let i=1;i<=7;i++){
  const g=setup()
  g.time=0;command(g,'begin')
  assert.throws(()=>command(g,'reveal',i))
  assert.throws(()=>command(g,'power',{id:2,index:6}))
  const rev=g.rev
  command(g,'reveal',0)
  assert.equal(g.turn,1);assert.equal(g.deadline,null)
  assert.throws(()=>act(g,1,{rev,type:'reveal',value:i}))
  assert.throws(()=>command(g,'reveal',0))
  assert.throws(()=>command(g,'reveal',i,2))
  const t=Date.now()
  command(g,'reveal',i)
  assert.deepEqual(g.played,[0,i])
  assert(g.deadline>=t+60000&&g.deadline<=Date.now()+60000)
  for(const a of ['voteStart','choose','event','bonus','next','reveal','power','skip'])assert.throws(()=>command(g,a))
  expire(g,g.deadline);assert.equal(g.turn,2)
 }
})
