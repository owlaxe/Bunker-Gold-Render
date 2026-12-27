export function conditions(g,{btn,icon,esc,labels,name,popup,send}){
 const p=g.power
 function card(active){
  if(!p)return ''
  const intel=p.intel?'<div class="intel">Только вам · '+name(p.intel.id)+' · '+labels[p.intel.index]+' · раунд '+p.intel.round+'<br>'+esc(p.intel.text)+'</div>':''
  const verb={swap:'Обмен',audit:'Взаимная проверка',peek:'Тайный просмотр',pitch:'Раскрытие',double:'Своя карта'}[p.type]
  const controls=p.spent?'<span class="green">Использовано</span>':active?
   (p.choices.length?btn('powerMenu','Сыграть','','wide play-power'):'<p>Нет подходящих карт. Условие сохранено.</p>'):'<p>Можно применить во время общего обсуждения.</p>'
  return '<aside class="condition"><div class="sigil">'+icon('settings-2',22)+'</div><div><span class="note">Особое условие · только вам</span><h3>'+esc(p.title)+'</h3>'+(p.title===verb?'':'<b>'+verb+'</b>')+'<p>'+esc(p.text)+'</p></div><div class="full">'+controls+intel+'</div></aside>'
 }
 function menu(){
  const groups=g.people.map(person=>{
   const options=p.choices.map((c,i)=>c.id===person.id?btn('powerSelect',labels[c.index],'','',i):'').join('')
   return options?'<section class="stack"><b>'+name(person.id)+'</b><div class="row wrap">'+options+'</div></section>':''
  }).join('')
  popup(p.title,'<p>'+esc(p.text)+'</p>'+groups+'<p class="note">Один раз за партию, во время обсуждения. Только закрытые карты. Последнюю можно лишь подсмотреть. На одного соперника можно повлиять один раз за раунд. Отмена ничего не тратит.</p>'+btn('close','Отложить','','wide'),'confirm')
 }
 function confirm(i){
  const c=p.choices[i]
  if(!c)return
  const mine=g.people.find(x=>x.id===g.viewer)
  const own=['swap','audit','double'].includes(p.type)?'<p>Ваша карта · '+esc(mine.fields[c.index])+'</p>':''
  popup(p.title,'<h3>'+name(c.id)+' · '+labels[c.index]+'</h3>'+own+'<p>'+esc(p.text)+'</p><p class="note">Повторно применить условие в этой партии нельзя.</p>'+btn('powerApply','Применить','check','primary',i)+btn('powerMenu','Назад','arrow-left'),'confirm')
 }
 function log(){
  if(!g.effects?.length)return ''
  return '<details class="effects" open><summary>Особые действия · '+g.effects.length+'</summary>'+g.effects.slice().reverse().map(e=>{
   const ids=['swap','audit'].includes(e.type)?[e.actor,e.target]:[e.target]
   const results=e.type==='peek'?'Содержимое осталось между разведчиком и его совестью.':ids.map(id=>name(id)+' — '+esc(g.people.find(x=>x.id===id).fields[e.index])).join('<br>')
   return '<div class="entry"><b>'+name(e.actor)+' · '+e.title+(e.actor===e.target?'':' → '+name(e.target))+'</b><div class="note">'+labels[e.index]+'</div>'+results+'</div>'
  }).join('')+'</details>'
 }
 return {card,menu,confirm,log,apply:i=>send('power',p.choices[i])}
}
