const $ = id => document.getElementById(id);
const roll = $('roll');
const stage = document.querySelector('.stage');
const socket = io();

const MAX_SLIPS = 10;
let animation = null;
let feedTimer = null;
let initialized = false;
let seq = 0;
const printedIds = new Set();

function formatTime(ts) {
  const d = new Date(ts || Date.now());
  return d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
}

function createSlip(item, orderNum) {
  const slip = document.createElement('article');
  slip.className = 'slip';

  const head = document.createElement('div');
  head.className = 'slip-head';
  const orderEl = document.createElement('span');
  orderEl.textContent = '#' + String(orderNum).padStart(4, '0');
  const timeEl = document.createElement('span');
  timeEl.textContent = formatTime(item.startedAt);
  head.append(orderEl, timeEl);

  const top = document.createElement('div');
  top.className = 'receipt-top';
  top.textContent = 'A LITTLE THANK YOU';

  const avatarWrap = document.createElement('div');
  avatarWrap.className = 'avatar';
  const img = document.createElement('img');
  img.alt = 'รูปโปรไฟล์';
  img.onerror = () => {
    img.onerror = null;
    img.src = '/demo-avatar.svg';
  };
  img.src = item.avatar || '/demo-avatar.svg';
  avatarWrap.append(img);

  const name = document.createElement('div');
  name.className = 'name';
  name.textContent = item.name || 'Guest';

  const handle = document.createElement('div');
  handle.className = 'handle';
  handle.textContent = item.username ? '@' + item.username : '';

  const line1 = document.createElement('div');
  line1.className = 'line';

  const gift = document.createElement('div');
  gift.className = 'gift';
  const icon = document.createElement('span');
  icon.textContent = '✿';
  const giftLabel = document.createElement('div');
  giftLabel.textContent = `${item.gift} × ${item.count}`;
  gift.append(icon, giftLabel);

  const metaItem = document.createElement('div');
  metaItem.className = 'meta-row';
  const metaLeft = document.createElement('span');
  metaLeft.textContent = 'ITEM';
  const metaRight = document.createElement('strong');
  metaRight.textContent = item.gift;
  metaItem.append(metaLeft, metaRight);

  const metaQty = document.createElement('div');
  metaQty.className = 'meta-row';
  const qtyLeft = document.createElement('span');
  qtyLeft.textContent = 'QTY';
  const qtyRight = document.createElement('strong');
  qtyRight.textContent = String(item.count);
  metaQty.append(qtyLeft, qtyRight);

  const line2 = document.createElement('div');
  line2.className = 'line';

  const thanks = document.createElement('div');
  thanks.className = 'thanks';
  thanks.textContent = 'THANK YOU FOR YOUR SUPPORT';

  const barcode = document.createElement('div');
  barcode.className = 'barcode';

  slip.append(head, top, avatarWrap, name, handle, line1, gift, metaItem, metaQty, line2, thanks, barcode);

  if (item.source === 'test') {
    const test = document.createElement('div');
    test.className = 'test';
    test.textContent = 'DEMO · ทดสอบ';
    slip.append(test);
  }

  return slip;
}

function stopFeedAnimation() {
  clearTimeout(feedTimer);
  feedTimer = null;
  if (animation) {
    animation.cancel();
    animation = null;
  }
  stage.classList.remove('printing');
}

function clear() {
  stopFeedAnimation();
  roll.replaceChildren();
  printedIds.clear();
  stage.classList.remove('active');
}

function trimRoll() {
  while (roll.children.length > MAX_SLIPS) {
    roll.lastElementChild.remove();
  }
}

function printSlip(item) {
  if (!item || !item.id || printedIds.has(item.id)) return;
  printedIds.add(item.id);
  if (printedIds.size > 200) {
    printedIds.delete(printedIds.values().next().value);
  }

  stopFeedAnimation();
  stage.classList.add('active', 'printing');

  seq += 1;
  const slip = createSlip(item, seq);
  roll.prepend(slip);
  trimRoll();

  const height = slip.getBoundingClientRect().height || 260;
  const feedDuration = Math.min(2200, Math.max(1200, (item.duration || 6500) * 0.35));
  const offset = Math.max(0, Date.now() - (item.startedAt || Date.now()));

  if (offset < feedDuration) {
    // Stepped mechanical feed keyframes to mimic thermal receipt printing
    animation = roll.animate(
      [
        { transform: `translateY(-${height}px)`, offset: 0 },
        { transform: `translateY(-${height * 0.78}px)`, offset: 0.22 },
        { transform: `translateY(-${height * 0.74}px)`, offset: 0.3 },
        { transform: `translateY(-${height * 0.45}px)`, offset: 0.56 },
        { transform: `translateY(-${height * 0.41}px)`, offset: 0.64 },
        { transform: `translateY(-${height * 0.14}px)`, offset: 0.86 },
        { transform: 'translateY(0)', offset: 1 }
      ],
      { duration: feedDuration, easing: 'ease-out', fill: 'forwards' }
    );
    animation.currentTime = offset;
    feedTimer = setTimeout(() => {
      stage.classList.remove('printing');
      animation = null;
    }, feedDuration - offset);
  } else {
    stage.classList.remove('printing');
  }
}

socket.on('print', printSlip);
socket.on('state', s => {
  if (!initialized) {
    initialized = true;
    if (s.current) {
      printSlip(s.current);
    }
  }
});
socket.on('clear', clear);
