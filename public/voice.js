export function voice(socket,notice,update){
 const peers=new Map()
 let track,room,ctx,epoch=0,requesting=false,blocked=false
 const live=()=>track?.readyState==='live'&&track.enabled
 const signal=(to,data)=>socket.emit('signal',{to,data})
 function closePeer(id){
  const peer=peers.get(id)
  if(peer){peer.pc.close();peer.el.remove();peer.source?.disconnect();peers.delete(id)}
 }
 function mute(){
  if(track){track.enabled=false;track.stop();track=null}
  for(const p of peers.values())p.sender?.replaceTrack(null).catch(()=>{})
  update(false)
 }
 function reset(){
  epoch++;mute()
  for(const id of peers.keys())closePeer(id)
  room=null
 }
 async function toggle(){
  if(live())return mute()
  if(requesting)return
  if(!window.isSecureContext)return notice('Микрофон недоступен по HTTP в домашней сети. На компьютере с сервером откройте localhost, на телефоне нужен HTTPS.')
  if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection)return notice('Этот браузер не поддерживает голосовой чат. Откройте игру в Edge или Chrome.')
  requesting=true
  const serial=epoch
  try{
   const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:false})
   const next=stream.getAudioTracks()[0]
   if(serial!==epoch||!room?.voice){next.stop();return}
   track=next
   track.onended=mute
   await Promise.all([...peers.values()].map(peer=>peer.sender?.replaceTrack(track)))
   update(live())
   }catch(e){
   mute()
   const errors={
    NotAllowedError:'Нет разрешения на микрофон. Разрешите его в настройках сайта и системы, затем повторите.',
    NotFoundError:'Браузер не видит микрофон. Подключите устройство и повторите.',
    NotReadableError:'Микрофон занят или недоступен. Проверьте устройство ввода и другие приложения.',
    AbortError:'Браузер прервал включение микрофона. Попробуйте ещё раз.'
   }
   notice(errors[e.name]||'Не удалось передать звук. Обновите страницу для повторного подключения.')
  }
  finally{requesting=false}
 }
 function make(id){
  const pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]})
  const el=document.createElement('audio')
  el.autoplay=true;document.querySelector('#audio').append(el)
  const peer={pc,el,queue:[],chain:Promise.resolve()}
  peers.set(id,peer)
  pc.onicecandidate=e=>{if(e.candidate)signal(id,{ice:e.candidate})}
  pc.ontrack=({track:remote})=>{
   const stream=new MediaStream([remote]);el.srcObject=stream
   el.play().catch(()=>{if(!blocked){blocked=true;notice('Нажмите на экран, чтобы слышать голосовой чат')}})
   if(window.AudioContext){
    ctx??=new AudioContext()
    peer.source=ctx.createMediaStreamSource(stream)
    peer.analyser=ctx.createAnalyser();peer.analyser.fftSize=512
    peer.source.connect(peer.analyser)
   }
  }
  pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed')notice('Нет голосовой связи с одним из игроков. Игра продолжится.')}
  return peer
 }
 document.addEventListener('click',()=>{
  if(ctx?.state==='suspended')ctx.resume()
  for(const {el} of peers.values())if(el.paused&&el.srcObject)el.play().catch(()=>{})
 })
 setInterval(()=>{
  const box=document.querySelector('#speakers')
  if(!box||!room)return
  let names=[]
  for(const [id,p] of peers){
   if(!p.analyser)continue
   const bytes=new Uint8Array(256)
   p.analyser.getByteFrequencyData(bytes)
   if(bytes.some(v=>v>90))p.until=Date.now()+450
   if(p.until>Date.now())names.push(room.people.find(x=>x.sid===id)?.name)
  }
  box.hidden=!names.length
  box.textContent=names.length?'В эфире · '+names.join(', '):''
  box.className='speaking'
 },180)
 function sync(g){
  if(!g.voice||!window.RTCPeerConnection){reset();return}
  room=g
  const ids=g.people.map(p=>p.sid).filter(x=>x&&x!==socket.id)
  for(const id of peers.keys())if(!ids.includes(id))closePeer(id)
  for(const id of ids)if(!peers.has(id)&&socket.id<id){
   const peer=make(id),pc=peer.pc
   peer.sender=pc.addTransceiver('audio',{direction:'sendrecv'}).sender
   peer.chain=(async()=>{
    if(live())await peer.sender.replaceTrack(track)
    await pc.setLocalDescription(await pc.createOffer())
    signal(id,{desc:pc.localDescription})
   })().catch(()=>notice('Не удалось подключить голосовой чат'))
  }
 }
 socket.on('signal',({from,data})=>{
  if(!room?.people.some(p=>p.sid===from)||!data)return
  const peer=peers.get(from)||make(from),pc=peer.pc
  peer.chain=peer.chain.then(async()=>{
   if(data.desc){
    await pc.setRemoteDescription(data.desc)
    if(data.desc.type==='offer'){
     const tr=pc.getTransceivers()[0]
     tr.direction='sendrecv';peer.sender=tr.sender
     if(live())await tr.sender.replaceTrack(track)
     await pc.setLocalDescription(await pc.createAnswer())
     signal(from,{desc:pc.localDescription})
    }
    for(const c of peer.queue)await pc.addIceCandidate(c)
    peer.queue=[]
   }else if(data.ice){
    if(pc.remoteDescription)await pc.addIceCandidate(data.ice)
    else peer.queue.push(data.ice)
   }
  }).catch(()=>{if(peers.has(from))notice('Голосовая связь прервалась. Обновите страницу для повтора.')})
 })
 return {live,toggle,sync,reset}
}
