import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../public/control.js', import.meta.url), 'utf8');
const key = 'liveGiftPrinter.demoAvatar';
const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const url = html.match(/<input[^>]*id="avatar"[^>]*value="([^"]+)"/)[1].replaceAll('&amp;', '&');
const jpeg = 'data:image/jpeg;base64,/9j/AAAA/9k=';

function loadPage(storage, blocked = false) {
  const elements = {};
  const events = {};
  const requests = [];
  const getElementById = id => elements[id] ??= {
    value:'', hidden:false, disabled:false, validity:{valid:true}, addEventListener() {},
    children:[],replaceChildren(...rows){this.children=rows;}
  };
  Object.assign(getElementById('avatar'), {value:url, defaultValue:url});
  vm.runInNewContext(source, {
    location:{origin:'http://localhost:3000'},
    io:()=>({on(key,fn) {events[key]=fn;}}),
    localStorage:{
      getItem:k => storage.get(k) ?? null,
      setItem(k,v) {
        if (blocked) throw Error('Storage full');
        storage.set(k,v);
      },
      removeItem:k => storage.delete(k)
    },
    document:{
      getElementById,
      createElement:()=>({
        dataset:{},append(...nodes){this.children=nodes;},
        getContext:()=>({fillRect() {}, drawImage() {}}),
        toDataURL:()=>jpeg
      })
    },
    createImageBitmap:async()=>({width:500,height:400,close() {}}),
    fetch:async(path,options)=>{
      requests.push({path,body:JSON.parse(options.body)});
      return {ok:true,json:async()=>({ok:true})};
    }
  });
  return {
    elements, requests, events,
    async upload() {
      elements.avatarFile.files = [{type:'image/png'}];
      await elements.avatarFile.onchange();
    }
  };
}

test('history keeps sender portraits, tries alternate URLs and supports local uploads',()=>{
  const {elements,events}=loadPage(new Map());
  const live={id:'one',name:'Mali',source:'live',avatar:url,avatarAlternates:['https://example.org/alt.jpg'],gift:'Rose',count:2};
  events.state({history:[live]});
  const row=elements.history.children[0];
  const [photo,name,gift]=row.children;
  assert.equal(photo.src,url);
  assert.equal(name.textContent,'Mali');
  assert.equal(gift.textContent,'Rose × 2');
  photo.onerror();
  assert.equal(photo.src,live.avatarAlternates[0]);
  photo.onerror();
  assert.equal(photo.src,'/demo-avatar.svg');
  assert.equal(photo.onerror,null);
  const uploaded={...live,id:'two',source:'test',avatar:'/api/history/two/avatar'};
  events.state({history:[uploaded,live]});
  assert.equal(elements.history.children[1],row);
  assert.equal(elements.history.children[0].children[0].src,uploaded.avatar);
  events.state({history:[{...uploaded,id:'three',avatar:'/demo-avatar.svg'}]});
  assert.equal(elements.history.children[0].children[0].src,'/color-sample.svg');
});

test('display reset is available with one held sheet even when the tray is empty',async()=>{
  const {events,elements,requests}=loadPage(new Map());
  events.recent([]);
  assert.equal(elements.clearRecent.hidden,true);
  events.completed({id:'last'});
  assert.equal(elements.clearRecent.hidden,false);
  await elements.clearRecent.onclick();
  assert.equal(requests[0].path,'/api/clear-recent');
  events.recent([]);
  events.completed(null);
  assert.equal(elements.clearRecent.hidden,true);
});

test('the default demo previews and submits the same full URL', async()=>{
  const {elements,requests} = loadPage(new Map());
  assert.equal(url,'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRyc7xGPdsTSiVbYwhqumKD3m3LKvCsCEp-uu1-imSsJOQzTiyHCynE1TnF&s=10');
  assert.equal(elements.avatarPreview.src,url);
  assert.equal(elements.avatarNote.textContent,'');
  await elements.test.onclick();
  assert.equal(requests[0].body.avatar,url);
});

test('demo upload persists only on save, survives reload and resets back to URL', async()=>{
  const storage = new Map();
  const page = loadPage(storage);
  await page.upload();
  assert.equal(storage.size,0);
  assert.equal(page.elements.avatarPreview.src,jpeg);
  assert.equal(page.elements.saveAvatar.hidden,false);
  await page.elements.saveAvatar.onclick();
  assert.equal(storage.get(key),jpeg);

  const {elements,requests} = loadPage(storage);
  assert.equal(elements.avatarPreview.src,jpeg);
  assert.equal(elements.saveAvatar.hidden,true);
  assert.equal(elements.resetAvatar.hidden,false);
  await elements.test.onclick();
  assert.equal(requests[0].path,'/api/test');
  assert.equal(requests[0].body.avatar,jpeg);
  await elements.resetAvatar.onclick();
  assert.equal(elements.avatarPreview.src,url);
  assert.equal(elements.avatar.disabled,false);
  await elements.test.onclick();
  assert.equal(requests[1].body.avatar,url);
  assert.equal(storage.size,0);
  assert.equal(loadPage(storage).elements.avatarPreview.src,url);
});

test('failed save keeps the current upload available for a demo', async()=>{
  const storage = new Map();
  const {elements,requests,upload} = loadPage(storage,true);
  await upload();
  await elements.saveAvatar.onclick();
  assert.equal(storage.size,0);
  assert.equal(elements.saveAvatar.hidden,false);
  await elements.test.onclick();
  assert.equal(requests[0].body.avatar,jpeg);
});
