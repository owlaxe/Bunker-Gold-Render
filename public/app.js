import {micCheck} from './check-mic.js'
import {conditions} from './conditions.js'
import icons from './icons.js'
import {voice} from './voice.js'
const $=s=>document.querySelector(s)
const offline=location.protocol==='file:'
const tracks=[]
const capability=offline?Promise.resolve(true):fetch('/features').then(async r=>{
 if(!r.ok)return false
 const {sounds=[]}=await r.json()
 sounds.forEach((file,i)=>{
  if(!file)return
  const clip=new Audio('/'+file)
  clip.volume=0.9
  tracks[i]=clip
 })
 padClock()
 return true
}).catch(()=>false)
const enhancements=()=>conditions(g,{btn,icon,esc,labels,name,popup,send})
const socket=io({transports:["websocket","polling"],tryAllTransports:true}), modal=$('#modal'), main=$('#main')
const labels=['Профессия','Биология','Здоровье','Характер','Хобби','Фобия','Багаж','Факт']
const pics=['briefcase-business','fingerprint','heart-pulse','brain','puzzle','ghost','backpack','file-text']
const plural=(n,one,few,many)=>n===1?one:n<5?few:many
const modeName=level=>level?'Угарный · Золотой фонд':'Серьёзный'
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const icon=(key,size=20)=>'<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[key]+'</svg>'
const btn=(a,t,i='',cls='',v='',extra='')=>`<button type="button" class="${cls}" data-a="${a}" data-v="${v}" ${extra}>${i?icon(i):''}${t}</button>`
const simple=(a,i,title)=>btn(a,'',i,'icon','',`title="${title}" aria-label="${title}"`)
const go=(a,t,i='arrow-right')=>btn(a,t,i,'primary wide')
const flag=t=>'<div class="flag"><i class="stripe"></i>'+t+'</div>'
let g,settings,invite,offset=0,sound=localStorage.sound!=='off',audio,tid,lastScreen,personal=false,hidden=false
let roomParam=new URLSearchParams(location.search).get('room')
const rtc=voice(socket,notice,updateMic)
const pads=['Обоюдно 🤙','Бобр курва!','Бен: Yes','Бен: No','Бен: Ho-ho-ho','Скибиди','Я тебя могну','Фа-ватафа','Окак','Возьми телефон']
let cooldown=0
function pad(){
 if(g.screen)return ''
 return '<details class="pad" data-person="pad"><summary>Мемный пульт <span id="padTime"></span></summary><div class="padkeys">'+pads.map((x,i)=>btn('meme',x,'','',i)).join('')+'</div><p class="note">🔊 Со звуком · Остальные только стикеры · Пауза 3 секунды</p></details>'
}
function padClock(){
 const t=$('#padTime')
 if(!t)return
 const left=Math.max(0,Math.ceil((cooldown-Date.now())/1000))
 t.textContent=left?left+' с':'10 реакций'
 for(const b of document.querySelectorAll('.padkeys button')){
  b.disabled=!!left
  const i=b.dataset.v
  const label=(tracks[i]?'🔊 ':'')+pads[i]
  if(b.textContent!==label)b.textContent=label
 }
}
setInterval(padClock,250)
function unlockAudio(){
 if(!sound)return
 try{
  audio??=new AudioContext()
  if(audio.state==='suspended')audio.resume().catch(()=>{})
 }catch{}
}
document.addEventListener('pointerdown',unlockAudio,{passive:true})
function playPad(v){
 if(!socket.connected||Date.now()<cooldown)return
 cooldown=Date.now()+3000;padClock()
 socket.timeout(4800).emit('meme',v,(err,res)=>{
  if(err||res?.error)return notice(res?.error||'Пульт потерял связь')
  if(res.retry<3000)cooldown=Date.now()+res.retry
 })
}
socket.on('meme',index=>{
 if(!g||!pads[index])return
 const sticker=document.createElement('div')
 sticker.className='burst';sticker.textContent=pads[index]
 sticker.style.setProperty('--ink',['#ff9855','#abf099','#ffe266','#ff91b6'][index%4])
 const parent=modal.open?modal:document.body
 parent.querySelector('.burst')?.remove()
 parent.append(sticker);setTimeout(()=>sticker.remove(),1700)
 const clip=tracks[index]
 if(!sound||!clip)return
 clip.currentTime=0
 clip.play().catch(err=>{
  if(err.name==='AbortError')return
  notice(err.name==='NotAllowedError'?'Коснитесь экрана, чтобы разрешить звук':'Не удалось воспроизвести запись')
 })
})
function cardEditor(){
 popup('Вкинуть свой прикол в колоду','<label>Категория<select id="customKind">'+[0,6,7,4,2].map(i=>'<option value="'+i+'">'+labels[i]+'</option>').join('')+'</select></label><label>Текст карты<textarea id="customText" maxlength="140" rows="3" placeholder="До 140 символов"></textarea></label><p class="note">Добавлено вами '+g.submitted+'/5. Карта участвует в случайной раздаче. Автор скрыт. Не указывайте личные данные.</p>'+btn('submitJoke','Добавить в колоду','','primary wide'),'custom')
}
function addJoke(button){
 const text=$('#customText').value.trim(),index=Number($('#customKind').value)
 if(text.length<2)return notice('Введите хотя бы два символа')
 button.disabled=true
 const room=g.code
 socket.timeout(7000).emit('customCard',{index,text},(err,res)=>{
  if(g?.code!==room||g.phase!=='lobby')return
  button.disabled=false
  if(err||res.error)return notice(res?.error||'Нет ответа от сервера')
  g.submitted=res.count
  if(button.isConnected)close()
  render();notice('Карта в колоде · '+res.count+'/5')
 })
}
const winners=()=>g.people.filter(p=>!p.out).map(p=>p.name).join(', ')
function chronicleView(){
 if(!g.chronicle)return ''
 return '<section class="panel stack diary">'+flag('Месяц спустя')+'<h2>Хроника выживания</h2>'+g.chronicle.map(x=>'<p>'+esc(x)+'</p>').join('')+btn('recap','Скопировать итоги для чата','copy','wide')+'</section>'
}
async function copyRecap(){
 const text=['☢ Бункер 2.0 · '+g.scene[0],'🏆 Выжили — '+winners(),'📓 Хроника выживания',...g.chronicle].join('\n\n')
 try{await navigator.clipboard.writeText(text);notice('Итоги скопированы')}
 catch{popup('Итоги для чата','<textarea rows="9" readonly>'+esc(text)+'</textarea>');modal.querySelector('textarea').select()}
}
let telegramReady=false
function telegram(){
 const tg=window.Telegram?.WebApp
 if(!tg||telegramReady||(!tg.initData&&(!tg.platform||tg.platform==='unknown')))return
 telegramReady=true
 const root=document.documentElement
 function fit(){
  root.classList.add('telegram')
  root.dataset.theme=tg.colorScheme
  for(const side of ['top','right','bottom','left']){
   const px=(tg.safeAreaInset?.[side]||0)+(tg.contentSafeAreaInset?.[side]||0)
   root.style.setProperty('--inset-'+side,px+'px')
  }
  if(tg.viewportStableHeight)root.style.setProperty('--app-height',tg.viewportStableHeight+'px')
  if(tg.isVersionAtLeast?.('6.9'))tg.setHeaderColor(tg.colorScheme==='light'?'#272f30':'#0c1010')
 }
 tg.ready();tg.expand()
 for(const e of ['themeChanged','viewportChanged','safeAreaChanged','contentSafeAreaChanged'])tg.onEvent?.(e,fit)
 fit()
}
telegram()
if(!telegramReady&&(/(?:^|[#?&])tgWebApp(?:Data|Version|Platform|ThemeParams)=/.test(location.hash+location.search)||sessionStorage.bunkerMini==='1')){
 sessionStorage.bunkerMini='1'
 const script=document.createElement('script')
 script.src=$('#telegram-sdk').content.querySelector('script').src
 script.addEventListener('load',telegram)
 document.head.append(script)
}
function notice(msg){
 const el=$('#toast')
 ;(modal.open?modal:document.body).append(el)
 el.textContent=msg;clearTimeout(tid);tid=setTimeout(()=>el.textContent='',6800)
}
function beep(up=false){
 if(!sound||!window.AudioContext)return
 try{
  audio??=new AudioContext()
  const t=audio.currentTime,osc=audio.createOscillator(),gain=audio.createGain()
  osc.frequency.value=up?660:330
  gain.gain.setValueAtTime(.035,t);gain.gain.exponentialRampToValueAtTime(.0001,t+.14)
  osc.connect(gain);gain.connect(audio.destination);osc.start();osc.stop(t+.15)
 }catch{}
}
let clearTest
function close(){waiting?.();clearTest?.();clearTest=null;document.body.append($('#toast'));modal.close();modal.innerHTML=''}
function popup(title,body,kind=''){
 close()
 modal.dataset.kind=kind
 modal.innerHTML=`<div class="stack"><div class="line"><h2>${title}</h2>${simple('close','x','Закрыть')}</div>${body}</div>`
 modal.showModal();modal.scrollTop=0
}
modal.addEventListener('cancel',e=>{e.preventDefault();close()})
modal.addEventListener('click',e=>{if(e.target===modal&&e.clientX!==0){let r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()}})
function updateMic(live=false){
 const el=$('#mic')
 if(el){
  el.innerHTML=icon(live?'mic':'mic-off')+'<span class="compact">'+(live?'Микрофон вкл.':'Микрофон выкл.')+'</span>'
  el.title=live?'Выключить микрофон':'Включить микрофон'
  el.setAttribute('aria-label',el.title);el.classList.toggle('live',live)
 }
}
function header(){
 document.body.classList.toggle('play',!!g)
 $('#head').innerHTML=`<div class="brand"><img src="/mark.svg" alt=""><span>СЕКТОР <b>07</b></span></div>
 <div class="tools">${g?.voice?'<button id="mic" data-a="mic"></button>':''}
 ${simple('sound',sound?'volume-2':'volume-x',sound?'Выключить звуки игры':'Включить звуки игры')}
 ${btn('rules','<span class="ruletext">Как играть</span>','book-open','','','aria-label="Как играть"')}
 ${g?simple('leave','door-open','Выйти из игры'):''}</div>`
 updateMic(rtc.live())
 footer()
}
function footer(){
 $('#foot').innerHTML=`<span class="status ${socket.connected?'':'off'}">${offline?'Без интернета':socket.connected?'Сервер в сети':'Переподключение…'}</span><span class="row">${g?(g.practice?'Тренировка':g.local?'Одно устройство':'Комната '+g.code):'Убежище № 07'} <i class="bar"></i></span>`
}
function home(){
 g=null;lastScreen='';personal=false;invite=null;rtc.reset();header()
 main.innerHTML=`<section class="home">${flag('Игра на выживание · 2.0')}<h1>БУНКЕР</h1>
 <p>Мест на всех не хватит. Убеди остальных,<br> что именно ты нужен в бункере.</p>
 <div class="meta"><span>${icon('users')}3–12 игроков</span><span>${icon('clock-3')}60 сек. на защиту</span></div>
 <div class="actions">${btn('setup','Создать игру','plus','primary')}${offline?btn('rules','Правила','book-open'):btn('join','Войти по коду','log-in')}</div>
 <div class="try-actions">${btn('practice','Сыграть с ботами','users','flat')}${btn('testMic','Проверить микрофон','mic','flat')}</div></section>`
}
function rules(){
 popup('Как играть',`<p>Цель — попасть в убежище и собрать команду, способную пережить катастрофу.</p>
 <ol><li>Создайте комнату или играйте за одним устройством. Передавайте его только после заставки с именем следующего игрока.</li>
 <li>Первый круг. Откройте профессию, затем любую одну из семи остальных карт. Обе карты видят все. Только теперь начинаются 60 секунд вашей защиты. Говорите о чём хотите. После минуты ход перейдёт дальше автоматически.</li>
 <li>Со второго круга открывайте по одной карте. Защита всегда длится 60 секунд, даже без таймера обсуждения. Первым выступает следующий по очереди из оставшихся. У кого всё открыто, тот участвует сразу в обсуждении.</li>
 <li>После последней защиты начинается обсуждение. Длительность выбирают в настройках. По истечении времени начнётся голосование. При выборе «Без таймера» его запускает ведущий.</li>
 <li>Во время обсуждения можно один раз за партию сыграть своё условие. Оно меняет карты или даёт сведения. Только закрытые карты, не больше одного чужого действия на игрока за круг. Последнюю можно лишь подсмотреть. Действия выполняются по порядку подтверждения.</li>
 <li>Голосование тайное, без лимита времени, до последнего голоса. Нельзя выбрать себя. Если остались только отключившиеся без голоса, ведущий может завершить подсчёт. Выбывает один игрок с наибольшим числом голосов.</li>
 <li>При ничьей — общее обсуждение по 15 секунд на каждого лидера и автоматическое переголосование только между ними. Повторную ничью решает жребий. Выбывшие наблюдают, ведущий сохраняет управление.</li>
 <li>Когда все места заняты, проверьте инструменты и связь. Ремонт техники и радиоспорт заменяют соответствующие предметы. Скрытый багаж тоже учитывается.</li></ol>
 ${offline?'':'<p class="note">Для общего экрана введите код комнаты и нажмите «Открыть общий экран». Микрофон включается отдельно. Значок динамика управляет звуками самой игры.</p>'}
 ${go('close','Понятно','check')}`,'rules')
}
function setup(){
 const s=settings
 const toggle=(a,v,t,i,on)=>btn(a,t,i,on?'selected':'',v,'aria-pressed="'+on+'"')
 const options=(min,max,n)=>Array.from({length:max-min+1},(_,k)=>'<option '+(min+k===n?'selected':'')+'>'+(min+k)+'</option>').join('')
 const names=Array.from({length:s.local?s.size:1},(_,i)=>`<input name="nick" aria-label="Игрок ${i+1}" maxlength="22" value="${esc(s.names[i])}" placeholder="${s.local?'Игрок '+(i+1):'Ваше имя'}" autocomplete="off" ${s.local?'':'required'}>`).join('')
 const scroll=modal.scrollTop
 popup('Новая игра',`<form id="setup">
 ${offline?'<p>Игра на одном устройстве</p>':'<div class="pair">'+toggle('local',0,'Онлайн','globe',!s.local)+toggle('local',1,'На одном экране','smartphone',s.local)+'</div>'}
 <div class="pair"><label>Игроков<select name="size">${options(3,12,s.size)}</select></label><label>Мест в бункере<select name="seats">${options(1,s.size-1,s.seats)}</select></label></div>
 <div class="pair">${toggle('mode',0,'Серьёзный','shield-alert',!s.level)}${toggle('mode',1,'Угарный','skull',!!s.level)}</div>
 <label>Обсуждение<select name="time">${[0,60,90,120,180].map((x,i)=>'<option value="'+x+'" '+(x===s.time?'selected':'')+'>'+['Без таймера обсуждения','1 минута','1 мин 30 сек','2 минуты','3 минуты'][i]+'</option>').join('')}</select></label>
 ${s.local?'<span class="note">Впишите имена или оставьте номера игроков. Телефон передавайте по кругу.</span><div class="pair">'+names+'</div>':'<label>Ваше имя'+names+'</label><label class="row"><input type="checkbox" name="voice" '+(s.voice?'checked':'')+'>Голосовой чат</label><p class="note">Микрофон при входе выключен.</p>'}
 <button class="primary">${icon('arrow-right')}${s.local?'Начать игру':'Создать комнату'}</button></form>`,'setup')
 modal.scrollTop=scroll
}
modal.oninput=e=>{
 if(modal.dataset.kind==='custom')return
 const el=e.target
 if(el.form?.id!=='setup')return
 if(el.name==='nick')settings.names[[...el.form.querySelectorAll('[name=nick]')].indexOf(el)]=el.value
 else if(el.name==='voice')settings.voice=el.checked
 else settings[el.name]=Number(el.value)
}
modal.onchange=e=>{
 if(e.target.name==='size'){settings.size=Number(e.target.value);settings.seats=Math.ceil(settings.size/2);setup()}
}
function join(code=''){
 popup('Войти в комнату',`<form id="join"><label>Код комнаты<input name="code" value="${esc(code)}" placeholder="6 цифр" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required></label>
 <label>Ваше имя<input name="nick" placeholder="Имя или ник" maxlength="22" value="${esc(localStorage.nick)}" required></label><button class="primary">${icon('log-in')}Войти</button>${btn('watch','Открыть общий экран','monitor-smartphone','wide')}</form>`,'join')
 modal.querySelector(code?'[name=nick]':'[name=code]').focus()
}
modal.onsubmit=e=>{
 e.preventDefault()
 const form=e.target
 if(form.id==='setup'){
  const names=[...form.querySelectorAll('[name=nick]')].map((el,i)=>el.value.trim()||'Игрок '+(i+1))
  if(!settings.local)localStorage.nick=names[0]
  send('create',null,{...settings,names})
 }else{
  const f=new FormData(form);localStorage.nick=f.get('nick').trim()
  send('join',null,{code:f.get('code'),name:localStorage.nick})
 }
}
let waiting=null
function send(type,value,more={}){
 if(!socket.connected){
  if(['join','create','watch'].includes(type)){
   notice('Подключаемся к серверу…')
   if(waiting)waiting()
   const dialog=modal.dataset.kind
   const retry=()=>{
    cancel()
    if(dialog===modal.dataset.kind&&(type==='create'&&more.practice||modal.open)){notice('');send(type,value,more)}
   }
   const cancel=()=>{clearTimeout(timer);socket.off('connect',retry);waiting=null}
   const timer=setTimeout(()=>{cancel();notice('Нет соединения. Проверьте сеть и повторите.')},18000)
   waiting=cancel;socket.once('connect',retry);return
  }
  return notice('Проверьте соединение с сервером')
 }
 socket.timeout(16000).emit('action',{type,value,rev:g?.rev,...more},(err,res)=>{
  if(err)return notice('Сервер не ответил. Обновите страницу.')
  if(res.error){
   if(type==='resume'||type==='watch'&&sessionStorage.bunker){sessionStorage.removeItem('bunker');close();home()}
   return notice(res.error)
  }
  if(res.token||res.screen){
   sessionStorage.bunker=JSON.stringify(res)
   roomParam=null;if(!offline)history.replaceState(null,'','/')
  }
  if(!['rules','leave'].includes(modal.dataset.kind)||res.token)close()
 })
}
socket.on('connect',()=>{
 footer()
 const prev=JSON.parse(sessionStorage.bunker||'null')
 if(prev&&(!roomParam||roomParam===prev.code||g))send(prev.screen?'watch':'resume',null,prev)
})
socket.on('disconnect',()=>{rtc.reset();footer();if(g){close();main.innerHTML='<div class="game stack center"><h2>Восстанавливаем связь…</h2><p>Досье скрыто. Подождите подключения к серверу.</p></div>'}})
socket.on('state',state=>{
 const changed=lastScreen!==state.code+'-'+state.rev
 if(state.phase!=='lobby'&&modal.dataset.kind==='custom')close()
 g=state;offset=Date.now()-g.serverTime
 if(changed){
  if(lastScreen)beep(true)
  lastScreen=g.code+'-'+g.rev;personal=false;hidden=false
  if(modal.dataset.kind==='confirm'||g.phase==='defense'&&modal.open)close()
  window.scrollTo(0,0)
 }
 render();rtc.sync(g)
})
function clock(){
 const el=$('#timer')
 if(!el||!g.deadline)return
 const sec=Math.max(0,Math.ceil((g.deadline+offset-Date.now())/1000))
 const bar=$('#remaining');if(bar)bar.value=sec
 el.textContent=sec?String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0'):'Время вышло'
}
setInterval(clock,100)
function chips(list){return '<div class="row wrap">'+list.map(x=>'<span class="chip">'+esc(x)+'</span>').join('')+'</div>'}
function fieldGrid(p,interactive=false){
 return '<div class="grid">'+p.fields.map((f,i)=>{
  if(!f)return ''
  const shown=p.open.includes(i)||g.phase==='end'
  const allowed=interactive&&!shown&&(p.open.length>0||i===0)
  const tag=allowed?'button':'div'
  return `<${tag} class="field ${interactive&&!shown&&!allowed?'locked':''} ${shown?'shown':''}" ${tag==='button'?'data-a="pick" data-v="'+i+'"':''}><span>${icon(pics[i],16)}${labels[i]}${icon(shown?'lock-open':'lock',15)}</span>${esc(f)}</${tag}>`
 }).join('')+'</div>'
}
function brief(){
 const [title,desc,days,food,items,pic]=g.scene
 return `<div class="art"><div class="illustration pic-${pic}" role="img" aria-label="${title}"></div><div class="stack story"><div class="flag">${icon(pic,25)}Катастрофа</div><h2>${title}</h2><p>${desc}</p></div></div>
 <div class="metrics">${[[g.seats+' из '+g.size,'мест в бункере'],[g.seats*22+18+' м²','площадь'],[days+' сут.','срок изоляции'],[food+' сут.','хватит еды']].map(([n,t])=>'<div class="metric"><strong>'+n+'</strong>'+t+'</div>').join('')}</div>
 ${g.level?chips([items.split(' · ')[0]])+'<div class="alert"><b>Две проблемы внутри</b><br>'+items.split(' · ').slice(1).map(esc).join('<br>')+'</div>':chips(items.split(' · '))}<div class="alert">Задачи убежища — ${g.tasks.join(' и ').toLowerCase()}. Ищите инструменты и средства связи. Хобби «Ремонт техники» или «Радиоспорт» заменяет соответствующий предмет.</div>`
}
function person(id){return g.people.find(p=>p.id===id)}
function name(id){return esc(person(id)?.name)}
function publicList(){
 return `<section class="panel"><div class="line"><h3>Открытые факты</h3><span class="note">${g.seats} ${plural(g.seats,'место','места','мест')}</span></div><br>`+g.people.map(p=>`<details data-person="${p.id}"><summary>${esc(p.name)} · ${esc(p.hero)} <span class="note">— ${p.out?'за дверью':g.phase==='end'?'в бункере':p.open.length+' / 8'}</span></summary>${g.phase==='end'?fieldGrid(p):fieldGrid({...p,fields:p.fields.map((x,i)=>p.open.includes(i)?x:null)})}${!p.open.length&&g.phase!=='end'?'<p>Пока всё скрыто.</p>':''}</details>`).join('')+'</section>'
}
function lobby(){
 if(invite?.code!==g.code){
  const code=g.code
  invite={code}
  fetch('/invite?code='+code+'&secure='+(location.protocol==='https:'?1:0)).then(r=>r.json()).then(data=>{if(g?.code===code&&g.phase==='lobby'){invite={code,...data};render()}}).catch(()=>{invite={code,failed:true};if(g?.code===code)render()})
 }
 return `<div class="line"><h2>Комната</h2><span class="chip">${modeName(g.level)}</span></div>
 <section class="panel stack">
 <div class="line"><div><p>Код комнаты</p><div class="code">${g.code}</div></div>${invite.qr?'<img class="qr" src="'+invite.qr+'" alt="QR-код приглашения">':''}</div>
 ${invite.url&&invite.scope!=='device'?'<div class="note">'+esc(invite.url)+'</div>'+btn('copy',invite.scope==='lan'?'Ссылка для одной сети Wi-Fi':'Скопировать приглашение','copy','wide'):''}
 ${invite.url!==location.origin+'/?room='+g.code?btn('copyHere','Ссылка для этого адреса','copy','wide')+'<p class="note">'+esc(location.origin)+'/?room='+g.code+'</p>':''}
 <p class="note">${invite.failed?'Адрес сети не найден. Передайте код игрокам, открывшим сайт.':invite.scope==='device'?'Только этот компьютер. Для телефонов откройте сайт через IP домашней сети.':invite.scope==='lan'?'QR-код работает в одной сети Wi-Fi. Для микрофона на компьютере используйте localhost.':'Перешлите приглашение друзьям.'}</p>
 </section><div class="line"><h3>Игроки · ${g.people.length}/${g.size}</h3><span class="note">${g.seats} ${plural(g.seats,'место','места','мест')}</span></div>
 ${g.people.map(p=>`<div class="line"><b>${esc(p.name)} ${p.id===g.me?'(вы)':''}</b><span class="${p.online?'green':'gray'}">${!p.online?'Нет связи':p.id===g.host?'Ведущий':'В сети'}</span></div>`).join('')}
 ${g.voice?(window.isSecureContext?'<p class="note">Голосовой чат включён. Микрофон управляется кнопкой сверху.</p>':'<p class="note">Браузер заблокировал микрофон на HTTP. Для голосового чата нужна ссылка HTTPS.</p>'):''}
 ${g.screen?'':btn('custom','Вкинуть свой прикол в колоду · '+g.submitted+'/5','','wide','',g.submitted>=5?'disabled':'')}
 ${g.voice?btn('testMic','Проверить микрофон','mic','wide'):''}
 ${g.host===g.me&&g.people.length<g.size?btn('fillConfirm','Заполнить места ботами','users','wide'):''}
 ${g.host===g.me?btn('start','Начать игру','arrow-right','primary wide','',g.people.length===g.size&&g.people.every(p=>p.online)?'':'disabled'):'<p>Ведущий начнёт игру, когда все соберутся.</p>'}`
}
function defense(){
 const p=person(g.turn)
 const cards=g.played.map(i=>'<div class="exhibit"><span>'+icon(pics[i])+' '+labels[i]+'</span><b>'+esc(p.fields[i])+'</b></div>').join('')
 return '<div class="defense stack"><div class="line">'+flag('Раунд '+g.round+' · Защита')+'<span id="timer" role="timer"></span></div><progress id="remaining" value="60" max="60" aria-label="Осталось секунд"></progress><h2>'+name(g.turn)+' · '+esc(p.hero)+'</h2><div class="grid evidence">'+cards+'</div><p>Свободная защита. Через минуту игра продолжится автоматически.</p></div>'
}
function briefDetails(){return '<details data-person="brief"><summary>Убежище и задачи</summary><div class="stack"><br>'+brief()+'</div></details>'}
function round(){
 const me=person(g.viewer),host=g.me===g.host, turn=person(g.turn)
 const control=(a,t)=>host?go(a,t):'<p>Продолжит ведущий — '+name(g.host)+'</p>'
 const timer=g.deadline?'<span id="timer"></span>':''
 if(g.phase==='defense')return defense()+publicList()+briefDetails()
 const pass=g.local&&g.turn&&!g.viewer&&['reveal','vote'].includes(g.phase)
 const top='<div class="line">'+flag('Раунд '+g.round+' · '+modeName(g.level))+timer+'</div>'
 const first=g.phase==='reveal'&&turn.open.length===0
 const prompt=first?'1 из 2 · Откройте профессию':g.round===1?'2 из 2 · Выберите ещё одну карту':'Откройте одну карту'
 const privateCard=me?`<div class="stack panel"><div class="line"><h3>${esc(me.hero)}</h3><span class="note">Личное досье</span></div>${fieldGrid(me)}${enhancements().card(false)}</div>`:''
 const mine=!g.local&&!g.screen&&g.phase!=='end'?`<div class="stack">${btn('personal',personal?'Скрыть досье':'Моё досье',personal?'eye-off':'eye')}${personal?privateCard:''}</div>`:''
 const totals=g.tally?chips(g.people.filter(p=>g.tally[p.id]).map(p=>p.name+' · '+g.tally[p.id])):''
 const bottom=briefDetails()
 const waiting=g.people.filter(x=>!x.online&&!x.out)
 const offline=waiting.length?'<p class="note">Нет связи — '+waiting.map(p=>esc(p.name)).join(', ')+'</p>':''
 if(g.phase==='brief')return (g.practice?'<div class="alert">Тренировка · Вы и три бота. Боты сами раскрывают карты и голосуют. Вы управляете раундами до финала.</div>':'')+brief()+mine+control('begin','Начать первый раунд')
 if(pass)return top+'<div class="panel stack center">'+icon('smartphone',40)+'<p>Передайте устройство игроку</p><h2>'+name(g.turn)+'</h2><p>'+(g.phase==='vote'?'Тайное голосование':'Раскрытие карт')+'</p>'+go('open','Я — '+name(g.turn),'lock-open')+'</div>'
 if(g.phase==='reveal'){
  if(g.viewer===g.turn)return top+'<div class="line"><h2>'+name(g.turn)+' · '+esc(turn.hero)+'</h2>'+(g.local?simple('hide','eye-off','Скрыть досье'):simple('hideOnline',hidden?'eye':'eye-off','Показать или скрыть досье'))+'</div>'+
  (hidden?go('hideOnline','Показать досье','eye'):'<div class="alert"><b>'+prompt+'</b><br>'+(first?'Затем выберите ещё одну карту.':'После открытия начнутся 60 секунд защиты.')+'</div>'+fieldGrid(turn,true)+enhancements().card(false))+publicList()+bottom
  return top+'<h2>Ход игрока '+name(g.turn)+'</h2><p>'+(first?'Ждём профессию.':g.round===1?'Профессия открыта. Ждём вторую карту.':'Ждём карту.')+'</p>'+(g.round===1&&!first?'<div class="alert">'+esc(turn.fields[0])+'</div>':'')+offline+(host&&!turn.online?go('skip','Открыть карту за игрока'):'')+mine+publicList()+bottom
 }
 if(g.phase==='talk'){
  if(g.local&&me)return top+'<h2>'+name(g.viewer)+'</h2>'+go('hide','Скрыть и вернуться','eye-off')+enhancements().card(true)+fieldGrid(me)
  const personalPower=g.local?'<details data-person="powers"><summary>Особые условия · передайте устройство</summary><div class="grid">'+g.people.filter(p=>!p.out).map(p=>btn('inspect','Я — '+esc(p.name),'lock-open','',p.id)).join('')+'</div></details>':enhancements().card(true)
  return top+'<h2>Обсуждение</h2><p>Все защитились. Решите, кого оставить за дверью. '+(g.deadline?'Голосование начнётся автоматически.':'Время не ограничено.')+'</p>'+(g.deadline?'':control('voteStart','Начать голосование'))+enhancements().log()+personalPower+mine+publicList()+bottom
 }
 if(g.phase==='tie')return top+'<h2>Ничья</h2>'+totals+'<p>Обсудите кандидатов — '+g.tie.map(name).join(', ')+'. После таймера голосуем только между ними. Повторную ничью решит жребий.</p>'+publicList()
 if(g.phase==='vote'){
  const ready=g.screen||g.voted||me.out
  const list=g.people.filter(p=>!p.out&&p.id!==me?.id&&(!g.tie||g.tie.includes(p.id)))
  return top+`<h2>${ready?'Ждём остальные голоса':'Кого оставить за дверью?'}</h2><p>${g.local?'Голосует '+name(g.turn)+' · ':''}Принято голосов — ${g.total} из ${g.people.filter(p=>!p.out).length}</p>`+
   (ready?'':`<div class="grid">${list.map(p=>btn('selectVote',esc(p.name)+'<span class="note">'+esc(p.hero)+'</span>','','vote',p.id)).join('')}</div>`)+
   (host&&g.canSkip?go('skip','Завершить без отключившихся'):'')+offline+publicList()+bottom
 }
 const lost=`<div class="alert">${g.draw?'По жребию за дверью':'За дверью'} — <b>${name(g.eliminated)}</b></div>`
 if(g.phase==='result')return top+'<h2>Итоги голосования</h2>'+lost+totals+control('next','Следующий раунд')+publicList()
 if(g.phase==='end')return flag('Финал · '+g.round+' '+plural(g.round,'раунд','раунда','раундов'))+'<h2>Дверь закрыта</h2>'+lost+totals+'<h3>В убежище</h3>'+chips(g.people.filter(p=>!p.out).map(p=>p.name+' · '+p.hero))+
 g.result.map((r,i)=>`<div class="panel stack"><h3 class="${r.ok?'green':'hot'}">${icon(r.ok?'check':'triangle-alert')} ${g.tasks[i]}</h3><b>${r.text}</b><p>${r.ok?'В команде':'За дверью'} — ${esc(r.who)} · ${esc(r.item)}</p></div>`).join('')+
 chronicleView()+finalStories()+control('start','Сыграть ещё раз')+btn('leave','Главное меню','door-open')+publicList().replace('Открытые факты','Все досье')
}
function finalStories(){
 const ids=g.pairs||[]
 if(!ids.length)return ''
 let html='<h3>Так вот что произошло</h3>'
 for(let i=0;i<ids.length;i+=2){
  html+='<section class="panel stack">'+ids.slice(i,i+2).map((id,j)=>{
   const p=g.people.find(person=>person.id===id)
   return '<div>'+flag(j?'А теперь вторая версия':'Дело № '+(1+i/2))+'<h3>'+esc(p.name)+'</h3><span class="gray">'+esc(p.fields[0].split('. ')[0])+'</span><p>'+esc(p.fields[7])+'</p></div>'
  }).join('<hr>')+'</section>'
 }
 return html
}
function shared(){
 if(g.phase==='lobby')return lobby()
 if(g.phase==='brief')return brief()+'<p>Ведущий — '+name(g.host)+'</p>'
 if(g.phase==='end')return round()
 if(g.phase==='defense')return defense()+publicList()
 const title={talk:'Обсуждение',reveal:'Ход игрока '+name(g.turn),vote:'Тайное голосование',tie:'Ничья',result:'За дверью — '+name(g.eliminated)}[g.phase]
 return '<div class="line">'+flag('Общий экран · Раунд '+g.round)+'<span id="timer"></span></div><h2>'+title+'</h2>'+enhancements().log()+
 (g.phase==='vote'?'<p>Получено голосов — '+g.total+' из '+g.people.filter(p=>!p.out).length+'</p>':'')+
 (g.tally?chips(g.people.filter(p=>g.tally[p.id]).map(p=>p.name+' · '+g.tally[p.id])):'')+
 '<section class="grid">'+g.people.map(p=>'<div class="panel stack"><h3>'+esc(p.name)+' · '+esc(p.hero)+'</h3>'+(p.out?'<p>За дверью</p>':p.open.length?p.open.map(i=>'<div><span class="gray">'+labels[i]+' · </span>'+esc(p.fields[i])+'</div>').join(''):'<p>Фактов пока нет</p>')+'</div>').join('')+'</section><details data-person="brief"><summary>Убежище и задачи</summary><div class="stack">'+brief()+'</div></details>'
}
function render(){
 const opened=[...main.querySelectorAll('details[open]')].map(e=>e.dataset.person)
 header()
 main.innerHTML='<section class="game stack '+(g.phase==='lobby'||g.local&&g.turn&&!g.viewer?'narrow':'')+'">'+
 (g.voice?'<div id="speakers" class="row wrap" hidden></div>':'')+pad()+(g.screen?shared():g.phase==='lobby'?lobby():round())+'</section>'
 for(const el of main.querySelectorAll('details'))el.open=opened.includes(el.dataset.person)
 padClock();clock()
}
document.addEventListener('click',async e=>{
 const el=e.target.closest('button')
 if(!el)return
 const a=el.dataset.a,v=Number(el.dataset.v)
 if(!['sound','testMic','record','meme'].includes(a))beep()
 if(!a)return
 switch(a){
  case 'meme':return playPad(v)
  case 'custom':return cardEditor()
  case 'submitJoke':return addJoke(el)
  case 'recap':return copyRecap()
  case 'record':return
  case 'testMic':if(rtc.live())await rtc.toggle();clearTest=micCheck(modal,popup,btn);return
  case 'practice':return send('create',null,{practice:true,local:false,level:1,size:4,seats:2,time:90,voice:false,names:['Вы']})
  case 'fillConfirm':return popup('Добавить ботов?', '<p>Свободные места займут боты. Они сами откроют карты и проголосуют. После старта подключить новых игроков нельзя.</p>'+go('fill','Заполнить и начать','users'),'confirm')
  case 'rules':return rules()
  case 'close':return close()
  case 'sound':sound=!sound;if(!sound)tracks.forEach(clip=>clip.pause());localStorage.sound=sound?'on':'off';header();beep();return
  case 'powerMenu':return enhancements().menu()
  case 'powerSelect':return enhancements().confirm(v)
  case 'powerApply':return enhancements().apply(v)
  case 'setup':
   if(!await capability&&location.port==='3077')return popup('Открыта предыдущая версия','<p>Для новой партии запустите «Запустить Бункер.cmd» на компьютере и откройте порт 3078. В текущую комнату можно войти по коду.</p>')
   settings={local:offline,level:0,seats:2,size:4,time:90,voice:true,names:[localStorage.nick||'']};return setup()
  case 'join':return join()
  case 'watch':{
   const input=modal.querySelector('[name=code]')
   if(input.reportValidity())send('watch',null,{code:input.value})
   return
  }
  case 'mode':settings.level=v;return setup()
  case 'local':settings.local=!!v;return setup()
  case 'personal':personal=!personal;return render()
  case 'hideOnline':hidden=!hidden;return render()
  case 'pick':return popup('Открыть факт?',`<p>${labels[v]}</p><b>${esc(person(g.viewer).fields[v])}</b><p>Этот факт увидят все участники.</p>${btn('reveal','Открыть всем','lock-open','primary',v)}`,'confirm')
  case 'selectVote':return popup('Подтвердить голос?',`<p>Оставить за дверью игрока <b>${name(v)}</b>? Изменить голос будет нельзя.</p>${btn('vote','Подтвердить','check','primary',v)}`,'confirm')
  case 'copyHere':
  case 'copy':{
   const url=a==='copyHere'?location.origin+'/?room='+g.code:invite.url
   try{await navigator.clipboard.writeText(url);notice('Ссылка скопирована')}
   catch{popup('Ссылка на комнату','<input readonly value="'+esc(url)+'">');modal.querySelector('input').select()}
  }
   return
  case 'mic':return rtc.toggle()
  case 'leave':return popup('Выйти из игры?',`<p>${g.screen?'Участники продолжат игру.':g.local?'Партия на этом устройстве завершится.':'Чтобы продолжить позже, просто обновите страницу вместо выхода.'}</p>${go('exit','Выйти','door-open')}`,'leave')
  case 'exit':socket.emit('leave');sessionStorage.removeItem('bunker');close();home();return
  default:send(a,v)
 }
})
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&g?.local&&g.viewer){close();main.innerHTML='';send('hide')}
})
home()
if(roomParam&&JSON.parse(sessionStorage.bunker||'null')?.code!==roomParam)join(roomParam)
