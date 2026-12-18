const $ = selector => document.querySelector(selector);
const sheet = $('.sheet'), idle = $('.idle'), printer = $('section');
const meter = $('.meter'), display = $('#status'), output = $('output');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const sample = '/color-sample.svg';
const clamp = n => Math.min(1, Math.max(0, n));
const portrait = $('#portrait'), ink = portrait.getContext('2d');
let current = null, frame = 0, still = false, joinedAt = 0;
let active = null, upcoming = null, printStart = null, printedRow = -1;

// Each async operation writes to its own job, never to the visible canvas.
function prepare(item, fallback = false, size = portrait.width) {
  const job = {id:item.id, fallback, bitmap:null, failed:false};
  let photo, timer;
  const placeholder = '/demo-avatar.svg';
  const url = fallback || !item.avatar ? placeholder :
    item.avatar === placeholder && item.source !== 'live' ? sample : item.avatar;
  const urls = fallback ? [placeholder] : [url,...(item.avatarAlternates || [])].slice(0,3);
  async function decode(img,src) {
    img.referrerPolicy = 'no-referrer';
    img.decoding = 'async';
    if (typeof img.decode === 'function') {
      img.src = src;
      await img.decode();
    } else {
      await new Promise((resolve,reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = src;
      });
    }
  }
  async function load() {
    try {
      // Keep signed URLs intact. A failed or stalled CDN gets a bounded retry
      // on another URL for the same sender, within the current print slot.
      for (let i=0; i<urls.length; i++) {
        if (job.cancelled) return;
        photo = new Image();
        try {
          const pending = decode(photo,urls[i]);
          if (i === urls.length - 1) await pending;
          else await Promise.race([
            pending,
            new Promise((_,reject) => {
              timer = setTimeout(reject,Math.min(850,(item.duration || 6500) * .09));
            })
          ]);
          if (photo.naturalWidth && photo.naturalHeight) break;
        } catch {
          photo.removeAttribute('src');
          if (i === urls.length - 1) throw Error('Avatar unavailable');
        } finally {
          clearTimeout(timer);
        }
      }
      if (job.cancelled) return;
      const w = photo.naturalWidth, h = photo.naturalHeight, side = Math.min(w,h);
      if (!side) throw Error('Empty image');
      const buffer = document.createElement('canvas');
      buffer.width = buffer.height = size;
      const ctx = buffer.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = '#fff';
      ctx.fillRect(0,0,buffer.width,buffer.height);
      ctx.drawImage(photo,(w-side)/2,(h-side)/2,side,side,0,0,buffer.width,buffer.height);
      job.bitmap = buffer;
    } catch {
      job.failed = true;
    } finally {
      photo = null;
    }
  }
  job.cancel = () => {
    job.cancelled = true;
    clearTimeout(timer);
    photo?.removeAttribute('src');
    job.bitmap = null;
  };
  job.ready = load();
  return job;
}

function preload(item) {
  if (!item || item.id === current?.id || item.id === upcoming?.id) return;
  upcoming?.cancel();
  upcoming = prepare(item);
}

// Map the 208-rem photo on the sheet to its 624-pixel print buffer.
// Fill gaps from skipped frames before drawing the current partial band.
function paintBand(row, x, y, height, reverse) {
  if (!active.bitmap || printedRow === Infinity) return;
  const size = portrait.width;
  if (still || y >= 230) {
    ink.drawImage(active.bitmap,0,0);
    printedRow = Infinity;
    return;
  }
  const pixel = n => Math.round(clamp(n / 208) * size);
  const top = pixel(y - 22), bottom = pixel(y + height - 22);
  const edge = pixel(x - 21);
  if (row !== printedRow && top > 0) {
    ink.drawImage(active.bitmap,0,0,size,top,0,0,size,top);
  }
  printedRow = row;
  const left = reverse ? edge : 0;
  const width = reverse ? size - edge : edge;
  if (width && bottom > top) {
    ink.drawImage(active.bitmap,left,top,width,bottom-top,left,top,width,bottom-top);
  }
}
const ease = n => n * n * (3 - 2 * n);

const tray = $('.tray'), recent = $('#recent'), landing = $('.landing');
let destination = null;
let holding = false, transfer = null;
const slideTime = 700;

function makeCard(item, bitmap) {
  const card = document.createElement('li');
  card.dataset.id = item.id;
  const thumbnail = document.createElement('canvas');
  thumbnail.width = thumbnail.height = 180;
  const name = document.createElement('strong'), gift = document.createElement('small');
  name.textContent = item.name;
  gift.textContent = item.gift + ' × ' + item.count;
  card.append(thumbnail,name,gift);
  if (item.source === 'test') {
    const badge = document.createElement('b');
    badge.textContent = 'DEMO';
    card.append(badge);
  }
  const paint = source => thumbnail.getContext('2d').drawImage(source,0,0,180,180);
  if (bitmap) {
    paint(bitmap);
  } else {
    // Only a newly opened overlay needs to load old photos again.
    const job = prepare(item,false,180);
    job.ready.then(() => {
      if (job.bitmap) paint(job.bitmap);
      else thumbnail.style.backgroundImage = 'url(/demo-avatar.svg)';
    });
  }
  return card;
}

function recordPrint(item) {
  if ([...recent.children].some(card => card.dataset.id === item.id)) return;
  const bitmap = item.id === current?.id ? active?.bitmap : null;
  recent.prepend(makeCard(item,bitmap));
  if (recent.children.length > 4) recent.lastElementChild.remove();
}

// The printer is scaled independently of the tray. Use the rendered positions
// to land the actual sheet over the first slot, including in the small preview.
function moveToTray(t) {
  if (!destination) {
    const from = $('.feed').getBoundingClientRect(), to = landing.getBoundingClientRect();
    if (!from.width || !to.width) return;
    destination = {
      x:100 * ((to.left + to.width/2) - (from.left + from.width/2)) / from.width,
      y:100 * ((to.top + to.height/2) - (from.top + from.height/2)) / from.height,
      scale:to.width/from.width
    };
    sheet.classList.toggle('arriving',true);
    tray.classList.toggle('arriving',true);
  }
  const p = ease(t), lift = Math.sin(Math.PI*t);
  const scale = 1 + (destination.scale-1)*p;
  sheet.style.transform = 'translate(' + destination.x*p + '%, ' +
    (destination.y*p - 7*lift) + '%) rotate(' + (-6*lift) + 'deg) scale(' + scale + ')';
  const slide = ease(clamp(t*1.5));
  recent.style.transform = 'translateX(' + 80*slide + 'rem)';
  if (recent.children.length === 4) recent.lastElementChild.style.opacity = String(1-slide);
}

function resetTrayMotion() {
  destination = null;
  sheet.style.transform = '';
  recent.style.transform = '';
  if (recent.lastElementChild) recent.lastElementChild.style.opacity = '';
  sheet.classList.toggle('arriving',false);
  tray.classList.toggle('arriving',false);
}

function readout(text, fraction) {
  const percent = Math.round(fraction * 100);
  if (display.textContent !== text) display.textContent = text;
  output.textContent = current ? percent + '%' : 'READY';
  meter.style.transform = 'scaleX(' + fraction + ')';
  printer.classList.toggle('printing', fraction > 0 && fraction < 1);
}

const gantry = $('.gantry'), head = $('.head');
function moveHead(x, y) {
  head.style.transform = 'translateX(' + x + 'rem)';
  gantry.style.transform = 'translateY(' + y + 'rem)';
}

// Coordinates match the 250 x 354 sheet. Each pass prints one band,
// then the carriage advances vertically while it reverses direction.
function scanSheet(fraction, approach, park) {
  const rows = still ? 8 : 20, top = still ? 235 : 9;
  const height = (345 - top) / rows;
  const step = fraction * rows;
  const row = Math.min(rows - 1, Math.floor(step));
  const phase = step - row;
  const travel = ease(clamp(phase / .88));
  const reverse = row % 2 === 1;
  const x = 10 + 230 * (reverse ? 1 - travel : travel);
  const y = top + row * height;
  const drop = row === rows - 1 ? 0 : ease(clamp((phase - .88) / .12));
  const tipY = y + height * (.5 + drop);

  paintBand(row,x,y,height,reverse);
  if (fraction === 1) {
    sheet.style.clipPath = 'none';
    moveHead(10 + 115 * park, tipY + (354 - tipY) * park);
    return;
  }
  moveHead(125 + (x - 125) * approach, 354 + (tipY - 354) * approach);
  const edge = x + 'rem', upper = y + 'rem', lower = (y + height) + 'rem';
  const right = reverse ? lower : upper;
  const left = reverse ? upper : lower;
  sheet.style.clipPath = 'polygon(0 0,100% 0,100% ' + right + ',' +
    edge + ' ' + right + ',' + edge + ' ' + left + ',0 ' + left + ')';
}
function clear(discardNext = true) {
  cancelAnimationFrame(frame);
  resetTrayMotion();
  current = null;
  holding = false;
  transfer?.job.cancel();
  transfer = null;
  active?.cancel();
  active = null;
  if (discardNext) {
    upcoming?.cancel();
    upcoming = null;
  }
  printedRow = -1;
  ink.clearRect(0,0,portrait.width,portrait.height);
  moveHead(125,354);
  sheet.style.opacity = '0';
  idle.style.display = '';
  readout('พร้อมพิมพ์', 0);
}

function takePhoto(item) {
  const job = upcoming?.id === item.id ? upcoming : prepare(item);
  if (job !== upcoming) upcoming?.cancel();
  upcoming = null;
  return job;
}

function putOnPanel(item, job) {
  clear(false);
  current = item;
  active = job;
  still = item.staticPortrait === true;
  idle.style.display = 'none';
  $('#name').textContent = item.name;
  $('#handle').textContent = item.username ? '@' + item.username : '';
  $('#gift').textContent = item.gift + ' × ' + item.count;
  $('#demo').textContent = item.source === 'test' ? ' · DEMO' : '';
}

// Once printed, keep exactly one sheet on the bed without a running timer.
function hold(item) {
  if (!item) {
    if (transfer) finishTransfer(false);
    else if (holding) clear(false);
    return;
  }
  if (holding && current.id === item.id) return;
  if (transfer?.item.id === item.id) finishTransfer();
  if (item.id !== current?.id) putOnPanel(item,takePhoto(item));
  cancelAnimationFrame(frame);
  holding = true;
  function displayFinished(job) {
    if (active !== job || !holding) return;
    if (!job.bitmap && !job.fallback) {
      const fallback = prepare(current,true);
      active = fallback;
      fallback.ready.then(()=>displayFinished(fallback));
      return;
    }
    scanSheet(1,1,1);
    sheet.style.opacity = '1';
    readout('พิมพ์เสร็จแล้ว',1);
  }
  const job = active;
  if (job.bitmap) displayFinished(job);
  else job.ready.then(()=>displayFinished(job));
}

// The incoming image can decode while the previous sheet moves to the tray.
// Keep the server's original end time, even with several gifts in the queue.
function finishTransfer(archive = true) {
  const {item,job} = transfer;
  transfer = null;
  if (archive) recordPrint(current);
  const delay = Math.min(slideTime,Math.max(0,Date.now()-item.startedAt));
  startPrint({...item,startedAt:item.startedAt+delay,duration:item.duration-delay},job);
}

function slide() {
  const t = clamp((Date.now() - transfer.item.startedAt) / slideTime);
  if (t >= 1 || reduced.matches || still) return finishTransfer();
  moveToTray(t);
  readout('จัดเก็บใบพิมพ์',1);
  frame = requestAnimationFrame(slide);
}

function startPrint(item,job) {
  putOnPanel(item,job);
  joinedAt = Date.now() - item.startedAt;
  printStart = null;
  draw();
}

function show(item) {
  if (!item) {
    if (holding) return;
    if (current && Date.now() >= current.startedAt + current.duration - 50) return hold(current);
    return clear();
  }
  if (item.id === current?.id || item.id === transfer?.item.id) return;
  if (Date.now() >= item.startedAt + item.duration) return;
  if (current && !holding && Date.now() >= current.startedAt + current.duration - 50) hold(current);
  if (holding) {
    transfer = {item,job:takePhoto(item)};
    slide();
  } else {
    startPrint(item,takePhoto(item));
  }
}

function draw() {
  if (!current || holding) return;
  const elapsed = Date.now() - current.startedAt;
  if (elapsed >= current.duration) return hold(current);

  const warmup = Math.min(550, current.duration * .09);
  const waited = elapsed - joinedAt;
  if (!active.bitmap && !active.fallback && (active.failed || waited > current.duration * .28)) {
    active.cancel();
    active = prepare(current,true);
  }
  if (!active.bitmap && waited < current.duration * .4 && !active.failed) {
    readout('โหลดรูป',0);
    frame = requestAnimationFrame(draw);
    return;
  }
  if (printStart === null) {
    if (!active.bitmap) active.cancel();
    printStart = joinedAt > warmup ? warmup : Math.max(warmup, Math.min(elapsed, current.duration * .4));
  }
  const finish = still ? current.duration * .52 : Math.min(warmup + 6200,current.duration * .65);
  const feed = reduced.matches ? 1 : clamp((elapsed - printStart) / (finish - printStart));
  scanSheet(feed,ease(clamp(elapsed / warmup)),reduced.matches ? 1 : ease(clamp((elapsed-finish)/240)));
  sheet.style.opacity = '1';
  const label = feed === 0 ? 'เตรียมพิมพ์' :
    !still && feed < .67 ? 'พิมพ์รูปสี' :
    feed < 1 ? 'พิมพ์ข้อความ' : 'พิมพ์เสร็จแล้ว';
  readout(label,feed);
  frame = requestAnimationFrame(draw);
}

clear();
const socket = io();
socket.on('recent',items=>{
  if (holding && !transfer) clear(false);
  recent.replaceChildren(...items.slice(0,4).map(item=>makeCard(item)));
});
socket.on('completed',hold);
socket.on('preload',preload);
socket.on('print',show);
socket.on('state',state => show(state.current));
socket.on('clear',()=>{
  upcoming?.cancel();
  upcoming = null;
  if (transfer) recordPrint(current);
  if (!holding || transfer) clear();
});
