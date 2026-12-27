import {test} from 'node:test'
import assert from 'node:assert/strict'
import {create,add,act,view,expire} from '../game.js'
function move(g,type,value,id=1){act(g,id,{type,value,rev:g.rev})}
function fixture(n,local,level,pack){
 const g=create({local,size:n,seats:2,time:90,fast:true,names:local?Array.from({length:n},(_,i)=>'Тест '+i):['Один'],level,pack})
 if(!local){
  for(let i=1;i<n;i++)add(g,'Тест '+i)
  move(g,'start')
 }
 move(g,'begin')
 for(const player of g.people){
  if(local)move(g,'open')
  for(const i of [0,1])move(g,'reveal',i,local?1:player.id)
  expire(g,g.deadline)
 }
 if(local)move(g,'inspect',1)
 return g
}
test('Пять условий × два режима × два способа игры × 3–12 игроков',()=>{
 for(let n=3;n<=12;n++)for(const local of [false,true])for(const level of [0,3])for(const kind of ['swap','audit','peek','pitch','double']){
  const g=fixture(n,local,level,1)
  assert(g.people.every(p=>p.power&&!p.spent))
  assert(g.people.some(p=>p.power==='swap'))
  assert.equal(g.rule,undefined)
  assert.equal(g.level,Number(level>0))
  const [a,b]=g.people
  a.power=kind
  const p=view(g,1).power
  assert(p.choices.length)
  const option=p.choices.at(0)
  const index=option.index
  const old=a.card.fields[index],hidden=b.card.fields[index],role=b.card.role
  assert.throws(()=>move(g,'power',{id:99,index}))
  if(!local){
   assert.throws(()=>move(g,'power',option,n+1))
   assert.equal(view(g,0).power,null)
  }
  assert.equal(a.spent,false)
  move(g,'power',option)
  assert.equal(g.turn,local?1:null)
  assert(a.spent)
  assert.throws(()=>move(g,'power',option))
  assert.equal(g.effects.length,1)
  if(kind==='swap'){
   assert.equal(a.card.fields[index],hidden)
   assert.equal(b.card.fields[index],old)
   assert(a.open.includes(index)&&b.open.includes(index))
   if(index===6)assert.equal(a.card.role,role)
  }
  if(kind==='peek'){
   assert.equal(view(g,1).power.intel.text,hidden)
   assert.equal(b.open.length,2)
   if(!local){
    assert.equal(view(g,0).people[1].fields[index],null)
    assert.equal(view(g,3).power.intel,null)
   }
  }
  if(kind==='pitch')assert(b.open.includes(index)&&!g.effects[0].instruction)
  if(kind==='double')assert(a.open.includes(index)&&b.open.length===2)
  if(kind==='audit')assert(b.open.includes(index)&&a.open.includes(index))
  if(local)move(g,'hide')
  if(local)assert.equal(view(g,1).power,null)
 }
})
test('Условия не расходуются при пустом выборе, защищают последнюю карту и переносят роль хобби',()=>{
 const g=fixture(4,false,2,2)
 const [p,q,r,s]=g.people
 p.power='swap';p.variant='Обоюдно 🤙';q.open=[0,1,2,3,4,5,7];r.hit=true;s.out=true
 assert.deepEqual(view(g,1).power.choices,[])
 assert.throws(()=>move(g,'power',{id:q.id,index:6}))
 assert(!p.spent)
 q.open=[];q.card.extra=0;p.card.extra=null
 move(g,'power',{id:q.id,index:4})
 assert.equal(p.card.extra,0)
 assert.equal(q.card.extra,null)
 assert(q.hit)

 r.power='peek'
 assert(!view(g,3).power.choices.some(c=>c.id===q.id))
})
test('Старые варианты объединены в один угарный режим с общим таймером',()=>{
 for(const pack of [1,2,3])for(const level of [1,2,3]){
  const g=fixture(3,false,level,pack)
  assert.equal(g.level,1)
  assert(g.deadline-Date.now()>25000)

  assert(g.deadline-Date.now()>85000)
  assert.equal(g.phase,'talk')
 }
})

test('30 условий имеют разные сочетания действий и категорий',()=>{
 const found=new Map()
 for(let n=0;n<150;n++){
  const g=fixture(12,false,1)
  for(const p of g.people)p.open=[0]
  for(const p of g.people){
   const a=view(g,p.id).power
   const signature=a.type+':'+[...new Set(a.choices.map(c=>c.index))].join()
   assert(a.choices.length)
   found.set(a.title,signature)
  }
  if(found.size===30)break
 }
 assert.equal(found.size,30)
 assert.equal(new Set(found.values()).size,30)
})
