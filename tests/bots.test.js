import {test} from 'node:test'
import assert from 'node:assert/strict'
import {create,add,act,botMove,view,expire} from '../game.js'
test('Боты заполняют только свободные места, ведущий остаётся человеком',()=>{
 for(let n=3;n<=12;n++){
  const g=create({size:n,seats:2,level:n%2,names:['Алёна'],time:0,voice:true})
  const friend=add(g,'Ян')
  assert.throws(()=>act(g,friend.id,{type:'fill',rev:g.rev}))
  const play=(type,value,id=1)=>act(g,id,{type,value,rev:g.rev})
  play('fill')
  assert.equal(g.phase,'brief')
  assert.equal(g.people.filter(p=>p.bot).length,n-2)
  assert.equal(view(g,1).people.at(-1).fields.filter(Boolean).length,0)
  play('begin')
  let count=0
  while(g.phase!=='end'){
   assert(++count<600)
   if(botMove(g))continue
   if(g.phase==='reveal'){
    const p=g.people.find(p=>p.id===g.turn)
    assert(!p.bot)
    play('reveal',p.open.length,p.id)
   }else if(g.phase==='talk')play('voteStart')
   else if(g.phase==='defense'||g.phase==='tie'){
    if(g.phase==='defense'&&g.round===1)assert.equal(g.played[0],0)
    expire(g,g.deadline)
   }
   else if(g.phase==='result')play('next')
   else if(g.phase==='vote'){
    const eligible=g.people.filter(x=>!x.out)
    const p=eligible.find(x=>!g.votes[x.id]&&!x.bot)
    play('vote',eligible.find(x=>x!==p&&(!g.tie||g.tie.includes(x.id))).id,p.id)
   }else assert.fail(g.phase)
  }
  assert.equal(g.people.filter(x=>!x.out).length,2)
  assert.equal(g.host,1)
 }
})
