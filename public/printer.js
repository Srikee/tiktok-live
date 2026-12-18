const $ = id => document.getElementById(id);
const stage = document.querySelector('.stage');
const particles = document.querySelectorAll('.celebration span');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const socket = io();
const animations = [];
let activeId = null;
let hideTimer = null;

function clear() {
  clearTimeout(hideTimer);
  for (const animation of animations) animation.cancel();
  animations.length = 0;
  activeId = null;
  stage.classList.remove('active');
}

function animateGift(duration, elapsed, staticPortrait) {
  // Seek every effect to the same server timeline when a preview joins mid-print.
  function play(element, frames, length, delay = 0) {
    if (elapsed >= delay + length) return;
    const animation = element.animate(frames, { duration: length, delay, fill: 'both' });
    animation.currentTime = elapsed;
    animations.push(animation);
  }

  if (reducedMotion.matches || staticPortrait) {
    play($('paper'), [{ opacity: 1 }, { opacity: 1 }], duration);
    return;
  }

  const feed = Math.min(1500, duration * .28);
  const start = 240;
  play($('paper'), [
    { transform: 'translateY(-101%)', opacity: 1, easing: 'ease-out' },
    { transform: 'translateY(0)', opacity: 1, offset: feed / (duration - start) },
    { transform: 'translateY(0)', opacity: 1, offset: 1 - 480 / (duration - start), easing: 'ease-in' },
    { transform: 'translateY(12%)', opacity: 0 }
  ], duration - start, start);

  play(stage, [
    { transform: 'translateY(0)' },
    { transform: 'translateY(1rem)' },
    { transform: 'translateY(-.6rem)' },
    { transform: 'translateY(0)' }
  ], 380);

  particles.forEach((particle, index) => {
    const side = index < 3 ? -1 : 1;
    const n = index % 3;
    const x = side * [13, 5, 17][n];
    const y = [21, 13, 15][n];
    play(particle, [
      { transform: 'scale(.2)', opacity: 0 },
      { transform: 'translate(' + x * .6 + 'rem,-9rem) scale(1)', opacity: 1, offset: .32 },
      { opacity: 1, offset: .6 },
      { transform: 'translate(' + x + 'rem,-' + y + 'rem) rotate(' + side * 18 + 'deg) scale(.7)', opacity: 0 }
    ], 1450, start + n * 160 + (index >= 3 ? 90 : 0));
  });
}

function show(item) {
  if (!item || item.id === activeId) return;
  clear();
  const elapsed = Math.max(0, Date.now() - item.startedAt);
  if (elapsed >= item.duration) return;
  activeId = item.id;
  stage.classList.add('active');
  $('name').textContent = item.name;
  $('handle').textContent = item.username ? '@' + item.username : '';
  $('gift').textContent = item.gift + ' × ' + item.count;
  $('test').textContent = item.source === 'test' ? 'DEMO · ทดสอบ' : '';
  const avatar = $('avatar');
  avatar.referrerPolicy = 'no-referrer';
  avatar.onerror = () => {
    avatar.onerror = null;
    avatar.src = '/demo-avatar.svg';
  };
  avatar.src = item.avatar || '/demo-avatar.svg';
  animateGift(item.duration, elapsed, item.staticPortrait);
  hideTimer = setTimeout(clear, item.duration - elapsed);
}

socket.on('print', show);
socket.on('state', state => state.current ? show(state.current) : clear());
socket.on('clear', clear);
