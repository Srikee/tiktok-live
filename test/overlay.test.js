import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {normalizeGift} from '../gifts.js';

const source = readFileSync(new URL('../public/overlay.js', import.meta.url),'utf8');
const gift = {id:'a',name:'มะลิ',username:'mali',gift:'Rose',count:5,
  duration:4000,startedAt:0,source:'test',avatar:'/demo-avatar.svg',staticPortrait:false};

function simulate(reduce=false) {
  let time = 0, frame;
  const events = {}, elements = {}, images = [];
  class Photo {
    naturalWidth = 640;
    naturalHeight = 480;
    complete = true; // A completed transfer does not imply a decoded image.
    decode() {
      images.push(this);
      return new Promise((resolve,reject)=>{ this.ready=resolve; this.fail=reject; });
    }
    removeAttribute(name) { delete this[name]; }
  }
  class Element {
    style = {};
    dataset = {};
    children = [];
    get lastElementChild(){ return this.children.at(-1); }
    append(...nodes){ this.children.push(...nodes); }
    prepend(node){ this.children.unshift(node); node.parent=this; }
    replaceChildren(...nodes){ this.children=[]; for(const node of nodes.reverse()) this.prepend(node); }
    remove(){ this.parent.children=this.parent.children.filter(node=>node!==this); }
    getBoundingClientRect(){
      return this===elements['.landing'] ? {width:70,height:96,left:25,top:532}
        : {width:227.5,height:322.14,left:66.25,top:75.83};
    }
    classList = {toggle() {}};
    width = 624;
    height = 624;
    draws = [];
    getContext() {
      return {
        clearRect:()=>{this.draws.length=0;},
        fillRect:()=>{},
        drawImage:(...args)=>{this.draws.push(args);}
      };
    }
  }
  vm.runInNewContext(source,{
    Date:{now:()=>time},Image:Photo,setTimeout,clearTimeout,
    document:{querySelector:key=>elements[key] ??= new Element(),createElement:()=>new Element()},
    matchMedia:()=>({matches:reduce}),
    io:()=>({on:(key,fn)=>events[key]=fn}),
    requestAnimationFrame:fn=>{frame=fn;return 1;},
    cancelAnimationFrame:()=>{frame=null;}
  });
  function advance(t){time=t;frame?.();}
  async function resolve(photo=images.at(-1)) {
    photo.ready();
    await new Promise(setImmediate);
    advance(time);
  }
  return {events,e:elements,images,advance,resolve};
}

test('decode and center crop precede the first ink, then photo, text and a held sheet',async()=>{
  const {events,e,advance,images,resolve} = simulate();
  events.print(gift);
  assert.equal(images[0].src,'/color-sample.svg');
  assert.equal(images[0].referrerPolicy,'no-referrer');
  assert.equal(e['.gantry'].style.transform,'translateY(354rem)');
  assert.equal(e['#portrait'].draws.length,0);
  await resolve();
  advance(1480);
  assert.equal(e.output.textContent,'50%');
  assert.equal(e['#status'].textContent,'พิมพ์รูปสี');
  const [buffer,...region] = e['#portrait'].draws.at(-1);
  assert.deepEqual(buffer.draws,[[images[0],80,0,480,480,0,0,624,624]]);
  assert.ok(region[3]>0 && region[3]<624);
  advance(2000);
  assert.equal(e['#status'].textContent,'พิมพ์ข้อความ');
  assert.deepEqual(e['#portrait'].draws.at(-1),[buffer,0,0]);
  advance(3000);
  assert.equal(e['.sheet'].style.clipPath,'none');
  assert.equal(e['#name'].textContent,'มะลิ');
  assert.equal(e['#gift'].textContent,'Rose × 5');
  assert.equal(e.output.textContent,'100%');
  advance(4000);
  events.state({current:null});
  advance(60000);
  assert.equal(e.output.textContent,'100%');
  assert.equal(e['#portrait'].draws.at(-1)[0],buffer);
  assert.equal(e['.idle'].style.display,'none');
  assert.equal(e['#recent'].children.length,0);
});

test('mid-print reconnect, duplicate events, preloaded upload and clear',async()=>{
  const {events,e,advance,images,resolve}=simulate();
  advance(1480);
  events.state({current:gift});
  await resolve();
  assert.equal(e.output.textContent,'50%');
  events.print(gift);
  const next = {...gift,id:'new',startedAt:4000,avatar:'data:image/jpeg;base64,/9j/AAAA'};
  events.preload(next);
  events.preload(next);
  assert.equal(images.length,2);
  assert.equal(images[1].src,next.avatar);
  await resolve();
  assert.equal(e['#portrait'].draws.at(-1)[0].draws[0][0],images[0]);
  advance(4000);
  events.print(next);
  assert.equal(images.length,2);
  assert.equal(e['#status'].textContent,'จัดเก็บใบพิมพ์');
  events.state({current:next});
  advance(4700);
  assert.equal(e['#status'].textContent,'เตรียมพิมพ์');
  advance(5150);
  assert.equal(e['#portrait'].draws.at(-1)[0].draws[0][0],images[1]);
  events.clear();
  advance(5200);
  assert.equal(e['.sheet'].style.opacity,'0');
  assert.equal(e['#portrait'].draws.length,0);
});

test('static demo photo is drawn once while the head prints text below',async()=>{
  const {events,e,advance,resolve}=simulate();
  events.print({...gift,staticPortrait:true,avatar:'https://example.org/demo.jpg'});
  await resolve();
  assert.deepEqual(e['#portrait'].draws[0].slice(1),[0,0]);
  advance(1500);
  assert.equal(e['#status'].textContent,'พิมพ์ข้อความ');
  advance(2850);
  advance(3850);
  assert.equal(e['#portrait'].draws.length,1);
});

test('reduced motion shows the complete print after fallback decode',async()=>{
  const {events,e,images,resolve,advance}=simulate(true);
  events.print({...gift,source:'live',avatar:'https://example.org/image.jpg'});
  assert.equal(e['#demo'].textContent,'');
  assert.equal(images[0].src,'https://example.org/image.jpg');
  images[0].fail();
  await new Promise(setImmediate);
  advance(10);
  assert.equal(images[1].src,'/demo-avatar.svg');
  await resolve();
  assert.equal(e['.sheet'].style.clipPath,'none');
  assert.equal(e['#portrait'].draws[0][0].draws[0][0],images[1]);
});

test('alternating passes align the ink rectangles with the nozzle in both directions',async()=>{
  const {events,e,advance,resolve}=simulate();
  events.print(gift);
  await resolve();
  const x = () => parseFloat(e['.head'].style.transform.slice(11));
  const y = () => parseFloat(e['.gantry'].style.transform.slice(11));
  advance(390);
  const start=x(), firstY=y();
  assert.equal(e['#portrait'].draws.at(-1)[3],Math.round((start-21)*3));
  advance(435);
  assert.ok(x()>start);
  assert.equal(y(),firstY);
  advance(505);
  const reverse=x();
  assert.equal(e['#portrait'].draws.at(-1)[1],Math.round((reverse-21)*3));
  assert.ok(Math.abs(y()-firstY-16.8)<1e-6);
  advance(550);
  assert.ok(x()<reverse);
  advance(3100);
  assert.equal(y(),354);
  assert.equal(x(),125);
});

test('slow decode holds the head even if image.complete is true',async()=>{
  const {events,e,advance,resolve}=simulate();
  events.print({...gift,source:'live',avatar:'https://example.org/slow.jpg'});
  advance(850);
  assert.equal(e['#status'].textContent,'โหลดรูป');
  assert.equal(e['#portrait'].draws.length,0);
  await resolve();
  assert.equal(e.output.textContent,'0%');
  advance(1150);
  assert.equal(e['#status'].textContent,'พิมพ์รูปสี');
});

test('timed out photo cannot replace the fallback during a scan',async()=>{
  const {events,e,advance,images,resolve}=simulate();
  events.print(gift);
  advance(1200);
  assert.equal(images[1].src,'/demo-avatar.svg');
  await resolve(images[1]);
  advance(1800);
  await resolve(images[0]);
  advance(2100);
  assert.equal(e['#portrait'].draws.at(-1)[0].draws[0][0],images[1]);
});

test('clear cancels current and next decodes without affecting a new sender',async()=>{
  const {events,e,images,advance,resolve}=simulate();
  events.print(gift);
  events.preload({...gift,id:'b'});
  events.clear();
  events.print({...gift,id:'c'});
  await resolve(images[0]);
  await resolve(images[1]);
  advance(500);
  assert.equal(e['#portrait'].draws.length,0);
  await resolve(images[2]);
  advance(850);
  assert.equal(e['#portrait'].draws.at(-1)[0].draws[0][0],images[2]);
});

test('a queued TikTok gift prints from a second signed URL when the first fails', async()=>{
  const {events,e,images,advance,resolve}=simulate();
  const primary='https://cdn.example.org/medium.webp?x=4321&sig=s%2Fn%3D';
  const alternate='https://cdn2.example.org/medium.webp?expires=90&sig=a%2BB%2F3';
  const sender=normalizeGift({user:{
    nickname:'Mali',avatarMedium:{urlList:[primary,alternate]}
  },giftName:'Rose'});
  events.preload({id:sender.id,avatar:sender.avatar,avatarAlternates:sender.avatarAlternates});
  assert.equal(images[0].src,primary);
  images[0].fail();
  await new Promise(setImmediate);
  assert.equal(images[1].src,alternate);
  await resolve(images[1]);
  events.print({...sender,startedAt:0,duration:4000});
  advance(1000);
  assert.equal(images.length,2);
  assert.equal(e['#status'].textContent,'พิมพ์รูปสี');
  const [bitmap,...area]=e['#portrait'].draws.at(-1);
  assert.equal(bitmap.draws[0][0],images[1]);
  assert.ok(area.length && area[3] < 624);
  advance(2900);
  assert.equal(e['#portrait'].draws.at(-1)[0],bitmap);
  assert.equal(e['#name'].textContent,'Mali');
});

test('a sheet stays in the printer until the next gift and then slides down once',async()=>{
  const {events,e,advance,resolve,images}=simulate();
  events.recent([]);
  events.print(gift);
  await resolve();
  advance(3700);
  assert.equal(e['.sheet'].style.transform,'');
  assert.equal(e['.sheet'].style.opacity,'1');
  const bitmap = e['#portrait'].draws.at(-1)[0];
  events.completed(gift);
  events.completed(gift);
  events.state({current:null});
  events.clear();
  advance(60000);
  assert.equal(e['#recent'].children.length,0);
  assert.equal(e['.sheet'].style.opacity,'1');
  assert.equal(e['#name'].textContent,gift.name);
  const next = {...gift,id:'next',name:'B',startedAt:60000};
  events.print(next);
  events.state({current:next});
  events.preload({...gift,id:'third'});
  advance(60400);
  assert.match(e['.sheet'].style.transform,/translate.*scale/);
  assert.equal(e['#name'].textContent,gift.name);
  assert.equal(e['#recent'].children.length,0);
  await resolve(images[1]);
  advance(60710);
  assert.equal(e['#recent'].children.length,1);
  const [image,name,label,badge]=e['#recent'].children[0].children;
  assert.equal(image.draws[0][0],bitmap);
  assert.equal(name.textContent,gift.name);
  assert.equal(label.textContent,'Rose × 5');
  assert.equal(badge.textContent,'DEMO');
  assert.equal(images.length,3);
  assert.equal(e['#recent'].style.transform,'');
  assert.equal(e['#name'].textContent,'B');
  advance(61900);
  assert.equal(e['#portrait'].draws.at(-1)[0].draws[0][0],images[1]);
  advance(64000);
  events.print({...gift,id:'third',startedAt:64000});
  assert.equal(images.length,3);
});

test('a reconnect restores one full sheet plus four previous prints without duplicates',async()=>{
  const {events,e,advance,resolve}=simulate();
  const tray=e['#recent'];
  const ids=()=>tray.children.map(c=>c.dataset.id);
  events.recent(['4','3','2','1'].map(id=>({...gift,id})));
  events.completed({...gift,id:'5',source:'live'});
  events.state({current:null});
  await resolve();
  assert.deepEqual(ids(),['4','3','2','1']);
  assert.equal(e['#handle'].textContent,'@mali');
  assert.equal(e.output.textContent,'100%');
  assert.equal(e['.sheet'].style.opacity,'1');
  events.print(gift);
  advance(800);
  assert.deepEqual(ids(),['5','4','3','2']);
  assert.equal(tray.children[0].children.length,3);
  events.clear();
  assert.deepEqual(ids(),['5','4','3','2']);
  assert.equal(e['.idle'].style.display,'');
});

test('explicit display reset releases the held print and ignores late photo decodes',async()=>{
  const {events,e,resolve}=simulate();
  events.completed(gift);
  events.recent([]);
  events.completed(null);
  await resolve();
  assert.equal(e['.sheet'].style.opacity,'0');
  assert.equal(e['#recent'].children.length,0);
  assert.equal(e['.idle'].style.display,'');
});

test('reduced motion hands off immediately and an interrupted print is never saved',async()=>{
  const {events,e,resolve}=simulate(true);
  events.completed(gift);
  await resolve();
  events.print({...gift,id:'next',name:'New'});
  assert.equal(e['.sheet'].style.transform,'');
  assert.equal(e['#name'].textContent,'New');
  events.clear();
  assert.deepEqual(e['#recent'].children.map(card=>card.dataset.id),[gift.id]);
});
