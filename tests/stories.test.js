import {test} from 'node:test'
import assert from 'node:assert/strict'
import {stories} from '../humor.js'
import {create,view} from '../game.js'
test('Парные истории целиком, в нужном порядке, только в угарном финале',()=>{
 for(let size=3;size<=12;size++)for(let level of [0,1])for(let t=0;t<20;t++){
  const g=create({size,local:true,level,time:90,seats:2,names:Array.from({length:size},(_,i)=>'Игрок '+i)})
  assert.equal(view(g,1).pairs,undefined)
  g.phase='end'
  const {pairs,people}=view(g,1)
  assert.equal(pairs.length,level?2*Math.max(1,Math.floor(size/4)):0)
  assert.equal(new Set(pairs).size,pairs.length)
  for(let i=0;i<pairs.length;i+=2){
   const facts=pairs.slice(i,i+2).map(id=>people.find(p=>p.id===id).fields[7])
   assert.ok(stories.some(pair=>pair.every((card,j)=>card.fact===facts[j])))
  }
 }
})
