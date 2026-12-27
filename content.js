import {readFileSync} from 'node:fs'
const base=readFileSync(new URL('cards.txt',import.meta.url),'utf8').trim().split(/\r?\n/)
const more=[
'Надя|Реставратор, 9 лет. Работает с хрупкими деталями|Женщина, 32|Близорукость|Спокойная|Скалолазание|Боится пожара|Походная горелка|Знает, как открыть дверь запасного фонда без ключа.',
'Глеб|Проводник, 15 лет. Запоминает маршруты|Мужчина, 40|Плохое обоняние|Неуступчивый|Сплавы на байдарках|Боится лифтов|Карта тоннелей|Знает заброшенную ветку метро под убежищем.',
'Даша|Переводчица, 4 года. Знает язык жестов|Женщина, 26|Сильные руки|Прямолинейная|Гончарное дело|Боится грозы|Спутниковый телефон|Получила сообщение о переносе точки эвакуации.',
'Лев|Смотритель маяка, 31 год. Чинит световые сигналы|Мужчина, 57|Бессонница|Молчаливый|Астрономия|Боится собак|Сигнальный фонарь|Видел вспышки второго маяка после отключения сети.',
'Юля|Картограф, 7 лет. Строит точные планы|Женщина, 30|Непереносимость лактозы|Методичная|Бег|Боится замкнутых помещений|Лазерная рулетка|Обнаружила пустоту за восточной стеной.',
'Макс|Сварщик, 6 лет. Герметизирует швы|Мужчина, 28|Старый перелом ноги|Ироничный|Играет на гитаре|Боится глубины|Защитная маска|Работал на стройке этого убежища.',
]
const pick=a=>a[Math.floor(Math.random()*a.length)]
export function mix(a){
 const b=[...a]
 for(let i=b.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[b[i],b[j]]=[b[j],b[i]]}
 return b
}
const scenes=[
  [
    "Под водой",
    "Плотина рухнула. От города остались только крыши. На девятый день над районом пройдут спасательные катера.",
    9,
    7,
    "Архив планов · Насос · Радиорубка",
    "waves"
  ],
  [
    "Белая ночь",
    "Пепел закрыл солнце. За дверью −42 °C. По прогнозу мороз продержится до весны.",
    120,
    96,
    "Теплица · Котельная · Антенна",
    "snowflake"
  ],
  [
    "Мёртвый эфир",
    "Магнитная буря погасила города. Убежище перешло на резерв. Через месяц начнётся эвакуация.",
    30,
    22,
    "Аккумуляторы · Оптический кабель · Кухня",
    "radio-tower"
  ]
]

import {disasters,issues,stories} from './humor.js'
const supplies=['Мультитул','Рация','Набор ключей','Сигнальная лампа','Ремкомплект','Заряженный телефон','Кусачки','Радиоприёмник','Ящик инструментов','Переговорная трубка','Набор отвёрток','Семафорные флажки']
const tasks=[
 ['Сохранить запасы','Связаться со спасателями','Запасы перенесли в сухой отсек.','Еду пришлось делить на половинные порции.','Спасатели получили координаты.','За вами вернулись только во вторую смену.'],
 ['Починить генератор Педро','Дозвониться до Бена','Колесо Педро снова крутится. В спальне включился свет. Двое требуют вернуть темноту.','Педро ушёл на чил. За электричество придётся крутить колесо по очереди.','Бен ответил «Yes». Спасатели уже в пути. По ошибке вы ещё и согласились на видеозвонок.','Бен не взял трубку. Спасатели нашли вас по крикам «Возьми телефон!» на третий день.']
]
export function deal(n,level){
 const funny=level>0
 const scene=funny?[...pick(disasters)]:pick(scenes)
 if(funny)scene[4]+=' · '+mix(issues).slice(0,2).join(' · ')
 const pool=(funny?base.slice(10):base.slice(0,10).concat(more)).map(s=>s.split('|'))
 const ids=mix(pool.map((_,i)=>i)).slice(0,n)
 const roles=mix(Array.from({length:n},(_,i)=>i%2))
 const items=[0,1].map(role=>mix(supplies.filter((_,k)=>k%2===role)))
 const expert=Math.floor(Math.random()*n)
 if(!funny)for(const id of [9,12]){
  const pos=ids.indexOf(id)
  if(pos>=0&&roles[pos]===0){
   const other=roles.findIndex((r,k)=>r===1&&![9,12].includes(ids[k]))
   if(other>=0){roles[pos]=1;roles[other]=0}
  }
 }
 const columns=Array.from({length:9},(_,i)=>mix(pool.map(row=>row[i])))
 const linked=funny?mix(stories).slice(0,Math.max(1,Math.floor(n/4))).flat():[]
 const order=mix(ids)
 const cards=ids.map((id,i)=>{
  const c=pool[id].slice(),role=roles[i],extra=i===expert?1-role:null
  if(funny){
   for(const k of [1,3,4,5,6,7,8])c[k]=columns[k][i]
  }else{
   const years=Number(c[1].match(/, (\d+)/)?.[1]||0)
   const [sex,age]=c[2].split(', ')
   c[2]=sex+', '+Math.max(18,18+years,+age+Math.floor(Math.random()*9)-4)
   c[5]=columns[5][i]==='Радиоспорт'?'Походы':columns[5][i]
  }
  const part=order.indexOf(id)
  if(linked[part])c[8]=linked[part].fact
  c[7]+=' · '+items[role].pop()
  if(extra!==null)c[5]=(extra?'Радиоспорт':'Ремонт техники')+(funny?' · '+c[5]:'')
  return {name:c[0],fields:c.slice(1),role,extra,...(linked[part]?{part}:{})}
 })
 return {scene,cards,tasks:tasks[+funny]}
}
