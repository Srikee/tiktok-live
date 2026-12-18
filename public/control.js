const $=id=>document.getElementById(id);
const url=location.origin+'/overlay.html';$('url').value=url;
const socket=io();let initialized=false;
async function post(path,data={}){const r=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const result=await r.json();if(!r.ok)throw Error(result.error||'ไม่สามารถทำรายการได้');return result;}
function bind(id,fn){$(id).onclick=async()=>{try{$(id).disabled=true;await fn();}catch(e){$('message').textContent=e.message;}finally{$(id).disabled=false;}}}
bind('connect',()=>post('connect',{username:$('username').value}));bind('disconnect',()=>post('disconnect'));
bind('save',()=>post('settings',{filter:$('filter').value,duration:$('duration').value}));bind('clear',()=>post('clear'));
bind('clearRecent',()=>post('clear-recent'));
socket.on('recent',items=>{ $('clearRecent').hidden = items.length === 0; });
socket.on('completed',item=>{ $('clearRecent').hidden = !item; });
bind('copy',async()=>{await navigator.clipboard.writeText(url);$('copy').textContent='คัดลอกแล้ว';setTimeout(()=>$('copy').textContent='คัดลอก URL',1400);});
socket.on('disconnect',()=>{$('status').textContent='หน้าเว็บหลุดการเชื่อมต่อ';});
socket.on('state',s=>{const labels={connected:'เชื่อมต่อแล้ว',connecting:'กำลังเชื่อมต่อ',error:'เชื่อมต่อไม่สำเร็จ',disconnected:'ยังไม่เชื่อมต่อ'};$('status').textContent=labels[s.status]||s.status;$('status').className='status '+s.status;$('message').textContent=s.message;$('total').textContent=s.total;$('pending').textContent=s.pending;if(!initialized){$('username').value=s.username;$('filter').value=s.filter;$('duration').value=s.duration;initialized=true;}
  renderHistory(s.history);
});

function historyEntry(item) {
  const row = document.createElement('div');
  row.className = 'entry';
  row.dataset.id = item.id;
  const photo = document.createElement('img');
  photo.alt = '';
  photo.width = photo.height = 40;
  photo.loading = 'lazy';
  photo.decoding = 'async';
  photo.referrerPolicy = 'no-referrer';
  const fallback = '/demo-avatar.svg';
  const isSample = item.source === 'test' && item.avatar === fallback;
  const sources = [isSample ? '/color-sample.svg' : item.avatar, ...(item.avatarAlternates || [])].filter(Boolean);
  photo.onerror = () => {
    if (!sources.length) photo.onerror = null;
    photo.src = sources.shift() || fallback;
  };
  photo.src = sources.shift() || fallback;

  const name = document.createElement('span');
  name.textContent = item.name;
  const gift = document.createElement('small');
  gift.textContent = item.gift + ' × ' + item.count + (item.source === 'test' ? ' · ทดสอบ' : '');
  row.append(photo,name,gift);
  return row;
}

function renderHistory(items) {
  const list = $('history');
  if (!items.length) {
    list.textContent = 'ยังไม่มีรายการ';
    return;
  }
  // Reuse immutable gift rows so queue updates don't reload earlier photos.
  const rows = Array.from(list.children);
  if (rows.length === items.length && rows.every((row,i)=>row.dataset.id === items[i].id)) return;
  const previous = new Map(rows.map(row=>[row.dataset.id,row]));
  list.replaceChildren(...items.map(item=>previous.get(item.id) || historyEntry(item)));
}
const avatar = $('avatar'), preview = $('avatarPreview'), note = $('avatarNote');
function previewAvatar() {
  const value = avatar.value.trim();
  const valid = !value || (/^https:\/\//i.test(value) && avatar.validity.valid);
  note.textContent = valid ? '' : 'กรุณาใส่ลิงก์รูปภาพ HTTPS';
  preview.onerror = () => {
    preview.onerror = null;
    preview.src = '/demo-avatar.svg';
    note.textContent = 'โหลดรูปไม่ได้ ระบบจะใช้รูปสำรอง';
  };
  preview.src = valid && value ? value : '/demo-avatar.svg';
  return valid;
}
const fileInput = $('avatarFile'), resetAvatar = $('resetAvatar'), saveAvatar = $('saveAvatar');
const avatarKey = 'liveGiftPrinter.demoAvatar';
let upload = '';
let savedAvatar = '';
function useUpload(data) {
  upload = data;
  avatar.disabled = true;
  preview.onerror = null;
  preview.src = data;
  saveAvatar.hidden = data === savedAvatar;
  resetAvatar.hidden = false;
  resetAvatar.textContent = savedAvatar ? 'ลบรูปเริ่มต้นและใช้ URL' : 'กลับไปใช้ URL';
  note.textContent = data === savedAvatar
    ? 'ใช้รูปเริ่มต้นที่บันทึกไว้ในเบราว์เซอร์นี้สำหรับของขวัญจำลอง'
    : 'พร้อมพิมพ์ทีละแถว กด “ตั้งเป็นรูปเริ่มต้น” เพื่อจำรูปนี้ในเบราว์เซอร์';
}
function useUrl() {
  upload = '';
  fileInput.value = '';
  avatar.disabled = false;
  resetAvatar.hidden = true;
  saveAvatar.hidden = true;
  previewAvatar();
}
saveAvatar.onclick = () => {
  if (!upload) return;
  try {
    localStorage.setItem(avatarKey,upload);
    savedAvatar = upload;
    useUpload(upload);
  } catch {
    note.textContent = 'เบราว์เซอร์บันทึกรูปไม่ได้ ยังพิมพ์รูปนี้ได้จนกว่าจะปิดหน้านี้';
  }
};
resetAvatar.onclick = () => {
  if (savedAvatar) {
    try {
      localStorage.removeItem(avatarKey);
      savedAvatar = '';
    } catch {
      note.textContent = 'ลบรูปเริ่มต้นไม่ได้ โปรดตรวจการตั้งค่าพื้นที่จัดเก็บของเบราว์เซอร์';
      return;
    }
  }
  useUrl();
};
fileInput.onchange = async () => {
  const file = fileInput.files[0];
  if (!file) return;
  avatar.disabled = fileInput.disabled = $('test').disabled = true;
  resetAvatar.hidden = saveAvatar.hidden = true;
  note.textContent = 'กำลังเตรียมรูป…';
  try {
    if (!['image/jpeg','image/png','image/webp'].includes(file.type)) throw Error();
    const image = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 320;
    const ctx = canvas.getContext('2d');
    const side = Math.min(image.width,image.height);
    ctx.fillStyle = 'white';
    ctx.fillRect(0,0,320,320);
    ctx.drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,320,320);
    image.close();
    useUpload(canvas.toDataURL('image/jpeg',.85));
  } catch {
    fileInput.value = '';
    if (upload) useUpload(upload);
    else useUrl();
    note.textContent = 'อ่านไฟล์ไม่ได้ กรุณาเลือกไฟล์ JPG, PNG หรือ WebP ใหม่';
  } finally {
    fileInput.disabled = $('test').disabled = false;
  }
};
avatar.addEventListener('change',previewAvatar);
try {
  const stored = localStorage.getItem(avatarKey);
  if (stored?.startsWith('data:image/jpeg;base64,') && stored.length < 192 * 1024) {
    savedAvatar = stored;
  }
} catch {
  // Browsers with storage disabled can still use a session-only upload.
}
if (savedAvatar) useUpload(savedAvatar);
else previewAvatar();
bind('test',()=>{
  if (!upload && !previewAvatar()) return avatar.focus();
  return post('test',{name:$('name').value,count:$('count').value,avatar:upload || avatar.value.trim()});
});
bind('sample',()=>post('test',{name:$('name').value,count:$('count').value,avatar:''}));
