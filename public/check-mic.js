export function micCheck(modal,popup,btn){
 popup('Проверка микрофона',`<p>Запишите 4 секунды речи и прослушайте себя. Звук остаётся в этой вкладке. При закрытии окна запись исчезнет.</p>
 <meter min="0" max="1" value="0" aria-label="Громкость микрофона"></meter>
 <div role="status" id="micStatus">Разрешите доступ, когда браузер попросит.</div>
 <audio controls hidden id="preview"></audio>
 ${btn('record','Начать запись','mic','primary')}`,'tester')
 const start=modal.querySelector('[data-a=record]'),status=modal.querySelector('#micStatus')
 const player=modal.querySelector('audio'),meter=modal.querySelector('meter')
 let stopped=false,stream,context,record,timer,frame,url
 function stop(){
  clearInterval(timer);cancelAnimationFrame(frame)
  if(record?.state==='recording')record.stop()
  stream?.getTracks().forEach(t=>t.stop())
  if(context&&context.state!=='closed')context.close().catch(()=>{})
  context=null;meter.value=0
 }
 function clear(){
  player.pause();player.removeAttribute('src');player.hidden=true
  if(url)URL.revokeObjectURL(url)
  url=null
 }
 if(!isSecureContext||!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){
  status.textContent=!isSecureContext?'Для проверки откройте ссылку HTTPS или localhost на компьютере с игрой.':'В этом браузере нет записи звука. Попробуйте открыть ссылку в актуальном Chrome, Edge или Safari.'
  start.disabled=true
 }
 start.onclick=async()=>{
  if(stopped||start.disabled)return
  clear();start.disabled=true;status.textContent='Ждём разрешение на микрофон…'
  try{
   context=new AudioContext()
   await context.resume()
   if(stopped)return
   stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false})
   if(stopped){stop();return}
   const analyser=context.createAnalyser()
   context.createMediaStreamSource(stream).connect(analyser)
   const buf=new Float32Array(analyser.fftSize)
   let peak=0
   function measure(){
    analyser.getFloatTimeDomainData(buf)
    let sum=0;for(const x of buf)sum+=x*x
    meter.value=Math.min(1,Math.sqrt(sum/buf.length)*6)
    peak=Math.max(peak,meter.value)
    frame=requestAnimationFrame(measure)
   }
   measure()
   record=new MediaRecorder(stream)
   const chunks=[]
   record.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
   record.onstop=()=>{
    if(stopped)return
    stop()
    if(chunks.length){
     url=URL.createObjectURL(new Blob(chunks,{type:record.mimeType}))
     player.src=url;player.hidden=false
     status.textContent=peak>.012?'Сигнал есть. Нажмите ▶ и послушайте запись.':'Почти тишина. Проверьте кнопку отключения и выбранный микрофон.'
    }else status.textContent='Запись пустая. Проверьте устройство ввода.'
    start.disabled=false;start.textContent='Записать ещё раз'
   }
   record.start()
   let seconds=4
   status.textContent='Говорите · 4 сек.'
   timer=setInterval(()=>{if(--seconds<=0)stop();else status.textContent='Говорите · '+seconds+' сек.'},1000)
  }catch(e){
   stop();start.disabled=false
   status.textContent=({NotAllowedError:'Доступ запрещён. Разрешите микрофон в настройках сайта и устройства.',NotFoundError:'Микрофон не найден. Проверьте подключение.',NotReadableError:'Микрофон занят. Закройте другие программы записи.'})[e.name]||'Запись недоступна. Проверьте микрофон и повторите.'
  }
 }
 return ()=>{stopped=true;stop();clear()}
}
