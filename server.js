import {createServer} from 'node:http'
import {randomUUID,randomInt} from 'node:crypto'
import {existsSync} from 'node:fs'
import {readFile} from 'node:fs/promises'
import {networkInterfaces} from 'node:os'
import {Server} from 'socket.io'
import QRCode from 'qrcode'
import {create,add,act,view,check,botMove,expire,submitCard} from './game.js'

const padNames=['oboyudno','bobr','ben_yes','ben_no','ben_hoho','skibidi','mognu','fawatafa','okak','telefon']
const sounds=padNames.map(name=>'sounds/'+name+'.mp3').map(path=>
 existsSync(new URL('public/'+path,import.meta.url))?path:null)
const types={mp3:'audio/mpeg',html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',png:'image/png',woff2:'font/woff2',svg:'image/svg+xml'}
const port=Number(process.env.PORT||3078)
const localIPs=Object.values(networkInterfaces()).flat().filter(i=>i.family==='IPv4'&&/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address)).map(i=>i.address)
const lan=process.env.LAN_IP||localIPs.find(ip=>ip.startsWith('192.168.'))||(localIPs.length===1?localIPs[0]:null)
const rooms=new Map()
const http=createServer(async(req,res)=>{
 try{
  res.setHeader('Cache-Control','no-store')
  const path=req.url.split('?')[0]
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' https://telegram.org/js/telegram-web-app.js; connect-src 'self' ws: wss:; img-src 'self' data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'")
  if(path==='/health'){res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'});return res.end('OK')}
  if(path==='/features'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({powers:true,bots:true,sounds,version:'2.0'}))}
  if(path==='/invite'){
   const code=new URL(req.url,'http://localhost').searchParams.get('code')
   check(/^\d{6}$/.test(code))
   const host=req.headers.host
   const local=/^(localhost|127\.0\.0\.1|\[::1\])(:|$)/i.test(host)
   const source=new URL(req.url,'http://localhost')
   const https=source.searchParams.get('secure')==='1'||req.headers['x-forwarded-proto']==='https'
   const origin=process.env.PUBLIC_ORIGIN||((https?'https':'http')+'://'+(local&&lan&&!https?lan+':'+port:host))
   const link=new URL('/?room='+code,origin)
   const url=link.href
   const scope=/^(localhost|127\.0\.0\.1|\[::1\])$/.test(link.hostname)?'device':localIPs.includes(link.hostname)||link.hostname===lan?'lan':'site'
   res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({url,scope,qr:await QRCode.toDataURL(url,{margin:2,width:220})}))
  }
  const file=path==='/'?'index.html':path.slice(1)
  check(sounds.includes(file)||/^(assets\/)?[a-zA-Z0-9_-]+\.(js|css|html|woff2|svg|png)$/.test(file))
  const data=await readFile(new URL('public/'+file,import.meta.url))
  res.setHeader('Content-Type',types[file.split('.').at(-1)])
  if(sounds.includes(file)){
   res.setHeader('Cache-Control','public, max-age=3600')
   res.setHeader('Accept-Ranges','bytes')
   const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'')
   if(range){
    const start=Number(range[1]),end=Math.min(Number(range[2]||data.length-1),data.length-1)
    if(start>end){res.writeHead(416,{'Content-Range':'bytes */'+data.length});return res.end()}
    res.writeHead(206,{'Content-Range':'bytes '+start+'-'+end+'/'+data.length,'Content-Length':end-start+1})
    return res.end(data.subarray(start,end+1))
   }
   res.setHeader('Content-Length',data.length)
  }
  res.end(data)
 }catch{res.writeHead(404);res.end()}
})
const io=new Server(http,{maxHttpBufferSize:24000,allowRequest:(req,done)=>{
 try{done(null,!req.headers.origin||new URL(req.headers.origin).host===req.headers.host)}catch{done(null,false)}
}})
const alarms=new WeakMap()
function broadcast(g){
 while(expire(g)){}
 clearTimeout(alarms.get(g))
 if(g.deadline){
  const alarm=setTimeout(()=>{if(rooms.get(g.code)===g)broadcast(g)},Math.max(1,g.deadline-Date.now()))
  alarms.set(g,alarm)
 }
 g.last=Date.now()
 for(const p of g.people)if(p.sid)io.to(p.sid).emit('state',view(g,p.id))
 if(!g.local)io.to('screen-'+g.code).emit('state',view(g,0))
 if(!g.pending&&g.people.some(p=>p.bot)&&['vote','reveal'].includes(g.phase)){
  g.pending=true
  setTimeout(()=>{
   g.pending=false
   if(rooms.get(g.code)===g&&g.people.some(p=>p.sid)&&botMove(g))broadcast(g)
  },g.phase==='vote'?380:950).unref()
 }
}
function newCode(){let c;do{c=String(randomInt(100000,1000000))}while(rooms.has(c));return c}
function transfer(g){
 if(g.people.some(p=>p.id===g.host&&p.online))return
 const next=g.people.find(p=>p.online&&!p.bot)
 if(next)g.host=next.id
}
io.on('connection',s=>{
 let g,p,screen,attempts=0
 const reset=setInterval(()=>{attempts=0},30000);reset.unref()
 const leave=(permanent=false)=>{
  if(!p||p.sid!==s.id)return
  const room=g,player=p
  player.online=false;player.sid=null
  if(g.local&&permanent)rooms.delete(g.code)
  if(g.local&&g.private){g.private=false;g.rev++}
  if(permanent){
   if(g.phase==='lobby')g.people=g.people.filter(x=>x!==p)
   transfer(g)
  }else setTimeout(()=>{
   if(player.online||!rooms.has(room.code))return
   if(room.phase==='lobby')room.people=room.people.filter(x=>x!==player)
   transfer(room);broadcast(room)
  },30000).unref()
  broadcast(room);g=p=null
 }
 s.on('disconnect',()=>{clearInterval(reset);leave()})
 s.on('leave',()=>{if(screen){s.leave('screen-'+screen);screen=null}leave(true)})
 s.on('customCard',(data,ack)=>{
  if(typeof ack!=='function')return
  try{
   check(g&&p?.sid===s.id,'Войдите в лобби')
   ack({count:submitCard(g,p,data)})
  }catch(e){ack({error:e.message})}
 })
 s.on('meme',(index,ack)=>{
  if(typeof ack!=='function')return
  if(!g||p?.sid!==s.id||!Number.isInteger(index)||index<0||index>=10)return ack({error:'Недоступно'})
  const now=Date.now()
  if(p.nextMeme>now)return ack({retry:p.nextMeme-now})
  p.nextMeme=now+3000
  for(const q of g.people)if(q.sid)io.to(q.sid).emit('meme',index,...(q.sid===s.id?['self']:[]))
  if(!g.local)io.to('screen-'+g.code).emit('meme',index)
  ack({retry:3000})
 })
 s.on('signal',message=>{
  const {to,data}=message||{}
  if(g?.voice&&p.sid===s.id&&g.people.some(x=>x.sid&&x.sid===to))io.to(to).emit('signal',{from:s.id,data})
 })
 s.on('action',(a,ack)=>{
  if(typeof ack!=='function')return
  try{
   if(['create','resume','join','watch'].includes(a.type)){
    check(!screen&&++attempts<=24,'Слишком много попыток. Подождите 30 секунд.')
    if(a.type==='watch'){
     const target=rooms.get(a.code)
     check(!p&&target&&!target.local,'Комната не найдена. Проверьте код.')
     screen=target.code;s.join('screen-'+screen);ack({screen:true,code:screen});s.emit('state',view(target,0));return
    }
    check(!p,'Вы уже в комнате')
    let room,player
    if(a.type==='create'){
     check(rooms.size<500,'Сервер заполнен. Повторите позже.');room=create(a);room.code=newCode();rooms.set(room.code,room);player=room.people[0]
    }else{
     room=rooms.get(a.code)
     check(room,'Комната не найдена. Проверьте код.')
     if(a.type==='join'){
      check(!room.local,'Эта партия проходит на одном устройстве')
      player=add(room,a.name)
     }else{
      player=room.people.find(x=>a.token&&x.token===a.token)
      check(player,'Место больше не доступно. Войдите заново.')
      check(!player.sid,'Партия уже открыта в другой вкладке')
     }
    }
    g=room;p=player;p.sid=s.id;p.online=true;p.token??=randomUUID()
    transfer(g)
    ack({token:p.token,code:g.code})
   }else{
    check(g&&p&&p.sid===s.id)
    if(expire(g))broadcast(g)
    act(g,p.id,a);ack({})
   }
   broadcast(g)
  }catch(e){ack({error:e.message})}
 })
})
setInterval(()=>{for(const [code,g] of rooms)if(Date.now()-g.last>3600000&&!g.people.some(p=>p.sid))rooms.delete(code)},600000).unref()
http.listen(port,process.env.HOST||'0.0.0.0',()=>console.log('Бункер • http://localhost:'+port,lan?'http://'+lan+':'+port:''))
