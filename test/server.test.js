import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
test('HTTP and Socket.IO simulation, queue and clear',async()=>{
 const port=39427, base='http://127.0.0.1:'+port;
 const child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','pipe']});
 let ws;
 try {
 await Promise.race([once(child.stdout,'data'),new Promise((_,reject)=>setTimeout(()=>reject(Error('Startup timeout')),3000).unref())]);
 const get=async()=>await(await fetch(base+'/api/state')).json();
 const post=async(path,body={})=>{const r=await fetch(base+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});assert.equal(r.status,200);return r.json();};
 assert.equal((await fetch(base+'/')).status,200);
 assert.equal((await fetch(base+'/overlay.html')).status,200);
 const events=[];
 ws=new WebSocket('ws://127.0.0.1:'+port+'/socket.io/?EIO=4&transport=websocket');
 ws.addEventListener('message',({data})=>{if(data.startsWith('0'))ws.send('40');else if(data==='2')ws.send('3');else if(data.startsWith('42'))events.push(JSON.parse(data.slice(2)));});
 const wait=async(predicate)=>{for(let i=0;i<100;i++){if(predicate())return;await new Promise(r=>setTimeout(r,30));}throw Error('Event timeout');};
 await wait(()=>events.some(e=>e[0]==='state'));
 await post('settings',{duration:4000,filter:'Rose'});
 await post('test',{name:'First',count:2});await wait(()=>events.some(e=>e[0]==='print'&&e[1].name==='First'));
 await post('test',{name:'Second'});let s=await get();assert.equal(s.current.name,'First');assert.equal(s.pending,1);assert.equal(s.total,2);
 await new Promise(r=>setTimeout(r,4100));s=await get();assert.equal(s.current.name,'Second');assert.equal(s.pending,0);
 await post('clear');await wait(()=>events.some(e=>e[0]==='clear'));s=await get();assert.equal(s.current,null);assert.equal(s.pending,0);
 }finally{ws?.close();child.kill();await once(child,'exit');}
});
