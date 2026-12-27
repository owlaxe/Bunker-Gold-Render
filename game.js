import {assignPowers,usePower,privatePower} from './powers.js'
import {deal,mix} from './content.js'
export function check(ok,msg='Действие уже недоступно'){if(!ok)throw Error(msg)}
export function nameOf(x){
 check(typeof x==='string'&&x.trim().length>0&&x.trim().length<=22,'Введите имя до 22 символов')
 return x.trim()
}
export function add(g,name){
 name=nameOf(name)
 check(g.phase==='lobby'&&g.people.length<g.size,'Нет свободных мест или партия уже началась')
 check(!g.people.some(p=>p.name.toLowerCase()===name.toLowerCase()),'Это имя уже занято')
 const p={id:g.serial++,name,online:true}
 g.people.push(p)
 return p
}
export function create({local,size,seats,level,names,voice,time,practice=false}){
 check([size,seats,level].every(Number.isInteger)&&size>=3&&size<=12&&seats>0&&seats<size&&level>=0&&level<=3&&[0,60,90,120,180].includes(time),'Проверьте параметры партии')
 check(Array.isArray(names)&&names.length===(local?size:1))
 level=Number(level>0)
 const g={local:!!local,size,seats,level,time,voice:!local&&!!voice,phase:'lobby',serial:1,host:1,people:[],rev:0}
 names.forEach(name=>add(g,name))
 if(practice&&!local){g.practice=true;fill(g)}else if(local)start(g)
 return g
}
function fill(g){
 check(!g.local&&g.phase==='lobby'&&g.people.length<g.size&&g.people.every(p=>p.online),'Дождитесь переподключения игроков')
 const names=['Искра','Туман','Рысь','Филин','Вега','Полюс','Кедр','Шмель','Стрела','Блик','Сова','Норд']
 for(const name of names){
  if(g.people.length===g.size)break
  const label=name+' · бот'
  if(!g.people.some(p=>p.name.toLowerCase()===label.toLowerCase()))add(g,label).bot=true
 }
 start(g)
}
export function botMove(g){
 if(g.local)return false
 if(g.phase==='reveal'&&current(g)?.bot){
  const p=current(g)
  const available=[0,6,4,7,5,3,2,1].filter(i=>!p.open.includes(i))
  act(g,p.id,{type:'reveal',value:p.open.length?mix(available.slice(0,3))[0]:0,rev:g.rev})
  return true
 }
 if(g.phase==='vote'){
  const p=alive(g).find(q=>q.bot&&!g.votes[q.id])
  if(!p)return false
  const list=alive(g).filter(q=>q!==p&&(!g.tie||g.tie.includes(q.id)))
  act(g,p.id,{type:'vote',value:mix(list)[0].id,rev:g.rev})
  return true
 }
 return false
}
function start(g){
 check(g.people.length===g.size&&g.people.every(p=>p.online),'Дождитесь всех игроков')
 const d=deal(g.size,g.level)
 Object.assign(g,{version:3,turn:null,private:false,scene:d.scene,tasks:d.tasks,phase:'brief',round:1,tally:null,eliminated:null,tie:null,deadline:null,history:[],lastFact:null,played:[],draw:false})
 g.people.forEach((p,i)=>Object.assign(p,{card:d.cards[i],open:[],out:false}))
 assignPowers(g,mix)
}
const alive=g=>g.people.filter(p=>!p.out)
const current=g=>g.people.find(p=>p.id===g.turn)
function turn(g,phase){
 g.phase=phase
 g.turn=g.order.shift()
 g.private=false
 g.deadline=null
 g.played=[]
}
function discuss(g,now){
 g.phase='talk';g.turn=null;g.private=false
 g.deadline=g.time?now+g.time*1000:null
}
function nextRound(g){
 const group=alive(g).filter(p=>p.open.length<8)
 const first=(g.round-1)%(group.length||1)
 g.order=[...group.slice(first),...group.slice(0,first)].map(p=>p.id)
 g.tie=null;g.lastFact=null;g.effects=[];g.played=[]
 for(const p of g.people)p.hit=false
 if(g.order.length)turn(g,'reveal')
 else discuss(g,Date.now())
}
function reveal(g,index){
 const p=current(g)
 check(Number.isInteger(index)&&index>=0&&index<8&&!p.open.includes(index),'Выберите закрытую карту')
 check(p.open.length||index===0,'Первой откройте профессию')
 p.open.push(index);g.played.push(index);g.lastFact={id:p.id,index}
 if(g.round===1&&g.played.length===1)return
 g.phase='defense';g.private=false;g.deadline=Date.now()+60000
}
// Only the host process (or the offline engine) advances timed phases.
export function expire(g,now=Date.now()){
 if(!g.deadline||now<g.deadline)return false
 if(g.phase==='defense'){
  if(g.order.length)turn(g,'reveal')
  else discuss(g,g.deadline)
 }else if(g.phase==='talk'||g.phase==='tie')voting(g)
 else return false
 g.rev++
 return true
}
function voting(g){
 g.votes={}
 g.order=alive(g).map(p=>p.id)
 turn(g,'vote')
}
function tally(g){
 const counts={}
 for(const id of Object.values(g.votes))counts[id]=(counts[id]||0)+1
 const top=Math.max(...Object.values(counts))
 const tied=alive(g).filter(p=>counts[p.id]===top)
 g.tally=counts
 g.turn=null;g.private=false;g.deadline=null
 if(tied.length>1&&!g.tie){
  g.tie=tied.map(p=>p.id);g.phase='tie';g.deadline=Date.now()+15000*tied.length
  return
 }
 const lost=mix(tied)[0]
 lost.out=true
 g.eliminated=lost.id
 g.draw=tied.length>1
 g.history.push({name:lost.name,top,draw:g.draw})
 g.phase=alive(g).length===g.seats?'end':'result'
}
export function act(g,actor,{type,value,rev}){
 const host=g.host===actor
 const person=g.people.find(p=>p.id===actor)
 check(person)
 check(!g.deadline||Date.now()<g.deadline,'Время вышло')
 check(rev===g.rev,'Экран обновился. Попробуйте ещё раз')
 const mine=g.local?host:g.turn===actor
 switch(type){
  case 'fill':check(host);fill(g);break
  case 'start':check(host&&['lobby','end'].includes(g.phase));start(g);break
  case 'begin':check(host&&g.phase==='brief');nextRound(g);break
  case 'inspect':
   check(g.local&&host&&g.phase==='talk'&&!g.private&&alive(g).some(p=>p.id===value))
   g.turn=value;g.private=true;break
  case 'power':
   check(g.phase==='talk'&&(!g.local||host&&g.private))
   usePower(g,g.local?current(g):person,value,check)
   break
  case 'open':
   check(g.local&&mine&&!g.private&&['vote','reveal'].includes(g.phase))
   g.private=true;break
  case 'hide':
   check(g.local&&mine&&g.private)
   g.private=false;if(g.phase==='talk')g.turn=null;break
  case 'reveal':
   check(g.phase==='reveal'&&mine&&(!g.local||g.private))
   reveal(g,value);break
  case 'voteStart':
   check(host&&!g.private&&g.phase==='talk'&&!g.time)
   voting(g);break
  case 'vote':{
   check(g.phase==='vote'&&(!g.local||g.private))
   const id=g.local?g.turn:actor
   check(!g.votes[id]&&alive(g).some(p=>p.id===id)&&value!==id&&alive(g).some(p=>p.id===value)&&(!g.tie||g.tie.includes(value)))
   g.votes[id]=value
   if(Object.keys(g.votes).length===alive(g).length)tally(g)
   else if(g.local)turn(g,'vote')
   else return
   break
  }
  case 'next':check(host&&g.phase==='result');g.round++;nextRound(g);break
  case 'skip':{
   check(host&&!g.local&&['reveal','vote'].includes(g.phase))
   if(g.phase==='reveal'){
    const p=current(g)
    check(!p.online)
    reveal(g,p.card.fields.findIndex((_,i)=>!p.open.includes(i)))
   }else{
    check(alive(g).every(p=>!p.online||g.votes[p.id])&&Object.keys(g.votes).length>0)
    tally(g)
   }
   break
  }
  default:check(false)
 }
 g.rev++
}
export function view(g,id){
 const {code,local,host,phase,level,size,seats,voice,time,round,turn,rev,scene,deadline,eliminated,tie,draw,history}=g
 const me=g.people.find(p=>p.id===id)
 check(me||id===0&&!g.local)
 const viewer=local?(g.private?turn:null):id
 const people=g.people.map(p=>{
  const {name,id,online,open,out,sid}=p
  const fields=p.card?.fields.map((v,i)=>open.includes(i)||viewer===id||phase==='end'?v:null)
  return {name,id,online,open,out,bot:!!p.bot,sid:voice&&me?sid:undefined,fields,hero:p.card?.name}
 })
 const result=phase==='end'?[0,1].map(i=>{
  const p=alive(g).find(p=>p.card.role===i)??alive(g).find(p=>p.card.extra===i)
  const helper=p??g.people.find(p=>p.card.role===i)
  return {ok:!!p,text:g.tasks[2+2*i+Number(!p)],who:helper.name,item:helper.card.extra===i?helper.card.fields[4]:helper.card.fields[6].split(' · ').at(-1)}
 }):null
 return {code,local,host,phase,level,size,seats,voice:voice&&!!me,time,round,turn,rev,scene:scene?.slice(0,6),deadline,eliminated,tie,history,draw,people,result,
  pairs:phase==='end'?g.people.filter(p=>Number.isInteger(p.card.part)).sort((a,b)=>a.card.part-b.card.part).map(p=>p.id):undefined,
  practice:!!g.practice,screen:id===0,me:id,viewer,played:g.played||[],effects:g.effects||[],power:privatePower(g,g.people.find(p=>p.id===viewer)),lastFact:g.lastFact,serverTime:Date.now(),tasks:g.tasks?.slice(0,2),
  tally:['result','tie','end'].includes(phase)?g.tally:null,
  voted:phase==='vote'&&!local?!!g.votes[id]:false,
  total:phase==='vote'?Object.keys(g.votes).length:0,
  canSkip:phase==='vote'&&Object.keys(g.votes).length>0&&alive(g).every(p=>!p.online||g.votes[p.id])}
}
