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
// Private lobby submissions never enter the room view.
export function submitCard(g,p,data){
 check(g.phase==='lobby'&&!p.bot&&g.people.includes(p),'Приём карт закрыт')
 check([0,2,4,6,7].includes(data?.index)&&typeof data.text==='string','Проверьте категорию и текст')
 const text=data.text.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim()
 check(text.length>=2&&text.length<=140,'Нужно от 2 до 140 символов')
 const cards=p.submissions??=[]
 check(cards.length<5,'До пяти карт от игрока')
 check(!g.people.some(q=>q.submissions?.some(c=>c.text.toLowerCase()===text.toLowerCase())),'Такая карта уже есть')
 cards.push({index:data.index,text})
 return cards.length
}
function blend(g,cards){
 const pool=g.people.flatMap(p=>p.submissions||[])
 for(const index of [0,2,4,6,7]){
  const custom=mix(pool.filter(c=>c.index===index))
  if(!custom.length)continue
  // Each submitted card and each base card gets one ticket per category.
  const available=cards.filter(c=>index!==7||c.part===undefined)
  const tickets=mix([...available.map(()=>null),...custom]).slice(0,available.length)
  const targets=mix(available)
  tickets.forEach((card,i)=>{
   if(!card)return
   const c=targets[i]
   const tool=index===6?' · '+c.fields[6].split(' · ').at(-1):''
   const skill=index===4&&c.extra!=null?(c.extra?'Радиоспорт':'Ремонт техники')+' · ':''
   c.fields[index]=skill+card.text+tool
  })
 }
}
function chronicle(g){
 const team=alive(g)
 const fixed=team.some(p=>p.card.role===0||p.card.extra===0)
 const radio=team.some(p=>p.card.role===1||p.card.extra===1)
 const records=team.map((p,i)=>{
  const [job,,health,,,,bag]=p.card.fields
  const ability=p.variant||({swap:'Обмен',audit:'Проверка',peek:'Разведка',pitch:'Рассекречивание',double:'Двойной аргумент'})[p.power]
  const intro=['Первую смену берёт','За порядок отвечает','Ночной пост принимает','На подмену выходит'][i%4]
  const secret=p.spent?'в ход пошло':'на чёрный день осталось'
  const detail='«'+ability+'»'
  if(i%3===1)return 'Затем '+p.name+' («'+job+'») приносит «'+bag+'». После записи «'+health+'» дежурные просят второе мнение. В ответ получают справку, что '+secret+' '+detail+'.'
  if(i%3===2)return 'К утру '+p.name+' берёт на себя ремонт. В графе «квалификация» стоит «'+job+'», в графе «запчасти» — «'+bag+'». Пометка «'+health+'» объясняет, почему '+secret+' '+detail+'.'
  return intro+' '+p.name+' («'+job+'»). Из сумки появляется «'+bag+'». В медкарте — «'+health+'», так что вместо плана Б '+secret+' '+detail+'.'
 })
 const twist=['На двадцать девятый день Педро остановился. Все впервые услышали, что скрипел вовсе не генератор.','Бен случайно включил громкую связь. Снаружи спросили, кто там так тяжело дышит. Виновным назначили насос.','Камерамен наконец выключил запись. Первые три минуты выложили как инструкцию по выживанию. Остальные 29 дней и 23 часа выкупили супруги участников.'][Number(g.code||0)%3]
 const where='Месяц спустя после катастрофы «'+g.scene[0]+'» '+(g.level?twist:'восстановили журнал смен. '+team.length+' из '+g.size+' участников прошли через шлюз.')
 const end=g.level?(fixed?'Педро снова крутит генератор. С появлением света выяснилось, что на верхней койке всю неделю ночевал не тот человек.':'Генератор так и не завёлся. В темноте все договорились считать произошедшее на верхней койке ошибкой навигации.')+' '+(radio?'Бен принял сигнал бедствия. На вопрос, осталась ли запись, он впервые уверенно ответил «Yes».':'До Бена не дозвонились. Зато в журнале дежурств появилась графа «Кто такой, откуда?».'):(fixed?'Ремонтная смена сохранила запасы.':'Из-за потери запасов пришлось сократить порции.')+' '+(radio?'Координаты подтвердили спасатели.':'Группа продолжает ждать связи.')
 return [where,records.join(' '),end]
}
function start(g){
 check(g.people.length===g.size&&g.people.every(p=>p.online),'Дождитесь всех игроков')
 const d=deal(g.size,g.level)
 blend(g,d.cards);g.chronicle=null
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
 if(g.phase==='end')g.chronicle=chronicle(g)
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
 return {chronicle:g.chronicle,submitted:phase==='lobby'?(me?.submissions?.length||0):undefined,code,local,host,phase,level,size,seats,voice:voice&&!!me,time,round,turn,rev,scene:scene?.slice(0,6),deadline,eliminated,tie,history,draw,people,result,
  pairs:phase==='end'?g.people.filter(p=>Number.isInteger(p.card.part)).sort((a,b)=>a.card.part-b.card.part).map(p=>p.id):undefined,
  practice:!!g.practice,screen:id===0,me:id,viewer,played:g.played||[],effects:g.effects||[],power:privatePower(g,g.people.find(p=>p.id===viewer)),lastFact:g.lastFact,serverTime:Date.now(),tasks:g.tasks?.slice(0,2),
  tally:['result','tie','end'].includes(phase)?g.tally:null,
  voted:phase==='vote'&&!local?!!g.votes[id]:false,
  total:phase==='vote'?Object.keys(g.votes).length:0,
  canSkip:phase==='vote'&&Object.keys(g.votes).length>0&&alive(g).every(p=>!p.online||g.votes[p.id])}
}
