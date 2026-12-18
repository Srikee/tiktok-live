const $=id=>document.getElementById(id);
const url=location.origin+'/overlay.html';$('url').value=url;
const socket=io();let initialized=false;
async function post(path,data={}){const r=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const result=await r.json();if(!r.ok)throw Error(result.error||'ไม่สามารถทำรายการได้');return result;}
function bind(id,fn){$(id).onclick=async()=>{try{$(id).disabled=true;await fn();}catch(e){$('message').textContent=e.message;}finally{$(id).disabled=false;}}}
bind('connect',()=>post('connect',{username:$('username').value}));bind('disconnect',()=>post('disconnect'));
bind('save',()=>post('settings',{filter:$('filter').value,duration:$('duration').value}));bind('test',()=>post('test',{name:$('name').value,count:$('count').value,avatar:$('avatar').value}));bind('clear',()=>post('clear'));
bind('copy',async()=>{await navigator.clipboard.writeText(url);$('copy').textContent='คัดลอกแล้ว';setTimeout(()=>$('copy').textContent='คัดลอก URL',1400);});
socket.on('disconnect',()=>{$('status').textContent='หน้าเว็บหลุดการเชื่อมต่อ';});
socket.on('state',s=>{const labels={connected:'เชื่อมต่อแล้ว',connecting:'กำลังเชื่อมต่อ',error:'เชื่อมต่อไม่สำเร็จ',disconnected:'ยังไม่เชื่อมต่อ'};$('status').textContent=labels[s.status]||s.status;$('status').className='status '+s.status;$('message').textContent=s.message;$('total').textContent=s.total;$('pending').textContent=s.pending;if(!initialized){$('username').value=s.username;$('filter').value=s.filter;$('duration').value=s.duration;initialized=true;}
const rows=s.history.map(item=>{const div=document.createElement('div');div.className='entry';const name=document.createElement('span');name.textContent=item.name;const gift=document.createElement('small');gift.textContent=item.gift+' × '+item.count+(item.source==='test'?' · ทดสอบ':'');div.append(name,gift);return div;});$('history').replaceChildren(...rows);if(!rows.length)$('history').textContent='ยังไม่มีรายการ';});
