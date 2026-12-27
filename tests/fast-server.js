// Isolated loopback test server. Advance only the game's scheduled deadlines.
import {setTimeout as schedule} from 'node:timers'
let offset=0
const now=Date.now
Date.now=()=>now()+offset
global.setTimeout=(fn,ms,...rest)=>{
 if(ms>=10000&&new Error().stack.includes('at broadcast (')){
  const end=Date.now()+ms
  return schedule(()=>{offset+=Math.max(0,end-Date.now());fn(...rest)},950)
 }
 return schedule(fn,ms,...rest)
}
process.env.PORT=process.env.TEST_PORT||'3096'
process.env.HOST='127.0.0.1'
await import('../server.js')
