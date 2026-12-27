// Индексы совпадают с порядком полей в досье. Варианты вычисляются на сервере.
const abilities=[
 ['swap','Обмен','Поменяйтесь закрытыми картами багажа, хобби или фобии. Обе карты откроются.'],
 ['audit','Проверка','Откройте у соперника багаж или факт. Взамен раскройте ту же категорию у себя.'],
 ['peek','Разведка','Посмотрите одну закрытую карту другого игрока. Остальные узнают только категорию.'],
 ['pitch','Рассекречивание','Откройте хобби или фобию соперника.'],
 ['double','Двойной аргумент','Раскройте свой характер, факт или здоровье дополнительно к обычному ходу.']
]
const titles={
  "swap": [
    "Обоюдно 🤙",
    "Чужие трусы из пакета скуфа",
    "Персик по обмену",
    "Подмена в кадре Камерамена",
    "Муся, это не моё",
    "Мьюинг за двоих"
  ],
  "audit": [
    "Пацаны просят пруфы",
    "У Бена на громкой связи",
    "Чё за бизнес в чемодане?",
    "Двойная жизнь баклажана",
    "Кто такой, откуда?",
    "Пон, пон. А теперь чек"
  ],
  "peek": [
    "Хух? Увеличь кадр",
    "Камерамен под кроватью",
    "Окак. Папка «Танки»",
    "Третий звонок бывшей",
    "Момент до удаления",
    "Бобр в замочной скважине"
  ],
  "pitch": [
    "Слив от Скибиди",
    "Сплетни с Госуслуг",
    "Сахур настучал",
    "Крокодило слил переписку",
    "Ганвест проговорился",
    "Тралалело нашёл третий тапок"
  ],
  "double": [
    "Сигма снял маску",
    "Больше не на чиле",
    "Поп-ит лопнул",
    "Скуф вышел из шкафа",
    "Клубника без дублёра",
    "Миллион за признание"
  ]
}
const fields=['профессия','биология','здоровье','характер','хобби','фобия','багаж','факт']
const masks={
 swap:[[4,5,6],[6],[4,6],[5,6],[4,5],[4]],
 audit:[[2,7],[3,7],[6,7],[4,7],[1,7],[5,6]],
 peek:[[2,3],[4,5],[6,7],[1,7],[3,4,7],[2,5,6]],
 pitch:[[5,6],[1,3],[3,7],[4,6],[4,5],[2,5]],
 double:[[2,3],[4,5],[2,5],[3,6],[4,7],[6,7]]
}
function categories(p){
 const i=titles[p.power].indexOf(p.variant)
 if(i>=0)return masks[p.power][i]
 return {swap:[4,5,6],audit:[6,7],peek:[0,1,2,3,4,5,6,7],pitch:[4,5],double:[2,3,7]}[p.power]
}
const mechanics={
 swap:'Обменяйтесь с соперником. Обе карты откроются, их польза перейдёт новым владельцам.',
 audit:'Вскройте одну и ту же категорию у себя и соперника. Обе карты увидят все.',
 peek:'Посмотрите одну чужую карту. Остальные узнают только категорию.',
 pitch:'Предайте огласке одну чужую карту. Свою можно оставить при себе.',
 double:'Откройте ещё одну свою карту. Хорошая версия событий иногда требует свидетелей.'
}
export function assignPowers(g,mix){
 const deck=[...mix(abilities.slice(1)),abilities[0]]
 const first=mix([abilities[0],...deck.slice(0,Math.min(4,g.size-1))])
 const all=[...first,...mix(abilities),...mix(abilities)]
 const available=Object.fromEntries(Object.entries(titles).map(([type,list])=>[type,mix(list)]))
 g.people.forEach((p,i)=>{
  p.power=all[i][0];p.variant=g.level?available[p.power].pop():null;p.spent=false;p.intel=null;p.hit=false
 })
 g.effects=[]
}
function choices(g,p){
 if(!p||p.spent||p.out||g.phase!=='talk'||g.local&&(!g.private||g.turn!==p.id))return []
 const result=[]
 for(const other of g.people){
  const self=p===other
  if(other.out||self!==(p.power==='double')||!self&&other.hit)continue
  for(const index of categories(p)){
   if(other.open.includes(index))continue
   if(p.power!=='peek'&&other.open.length>=7)continue
   if(['audit','swap'].includes(p.power)&&(p.open.includes(index)||p.open.length>=7))continue
   result.push({id:other.id,index})
  }
 }
 return result
}
export function privatePower(g,p){
 if(!p?.power||p.out||g.phase==='end')return null
 const [type,title,text]=abilities.find(x=>x[0]===p.power)
 const info=p.variant?mechanics[type]+' На выбор — '+categories(p).map(k=>fields[k]).join(', ')+'.':text
 return {type,title:p.variant||title,text:info,spent:p.spent,intel:p.intel,choices:choices(g,p)}
}
export function usePower(g,p,value,check){
 const option=choices(g,p).find(c=>c.id===value?.id&&c.index===value?.index)
 check(option,'Цель или карта недоступна. Способность сохранена.')
 const {id,index}=option,q=g.people.find(x=>x.id===id)
 const [type,title]=abilities.find(x=>x[0]===p.power)
 if(type==='peek')p.intel={id,index,text:q.card.fields[index],round:g.round}
 else{
  if(type==='swap'){
   const a=p.card,b=q.card
   ;[a.fields[index],b.fields[index]]=[b.fields[index],a.fields[index]]
   const key=index===6?'role':index===4?'extra':null
   if(key)[a[key],b[key]]=[b[key],a[key]]
  }
  if(type==='swap'||type==='audit')p.open.push(index)
  q.open.push(index)
 }
 if(p!==q)q.hit=true
 p.spent=true
 g.effects.push({type,title:p.variant||title,actor:p.id,target:id,index})
}
