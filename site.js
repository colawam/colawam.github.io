'use strict';
const viewer = document.querySelector('#viewer');
const scene = viewer.querySelector('.viewer-body');
const title = viewer.querySelector('h2');
const trials = viewer.querySelector('#trials');
const strip = trials.querySelector('.trial-strip');
const previous = trials.querySelector('.previous');
const next = trials.querySelector('.next');
const summary = document.querySelector('#summary video');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let visible = false;
let wantsPlayback = !reduceMotion.matches;
// Respect an explicit pause when the summary re-enters the viewport.
function inView() {
  return visible && !document.hidden && !viewer.open;
}
function playback() {
  if (!inView()) summary.pause();
  else if (wantsPlayback && summary.paused && !summary.ended) summary.play().catch(() => {});
}
summary.onplay = () => { wantsPlayback = true };
summary.onpause = () => { if (summary.paused && inView()) wantsPlayback = false };
const chapters = document.querySelector('.chapters');
const chapterButtons = [...chapters.querySelectorAll('button')];
const starts = chapterButtons.map(button => Number(button.dataset.time));
let currentChapter = -1;
function updateChapter() {
  const now = summary.currentTime;
  // Keep the first task selected through the short opening title.
  let index = 0;
  while (index + 1 < starts.length && starts[index + 1] <= now) index++;
  const button = chapterButtons[index];
  if (currentChapter !== index) {
    chapterButtons[currentChapter]?.removeAttribute('aria-current');
    button.setAttribute('aria-current','true');
    currentChapter = index;
  }
  const end = starts[index + 1] ?? summary.duration;
  const portion = (now - starts[index]) / (end - starts[index]);
  button.style.setProperty('--played', Math.max(0, Math.min(1, portion || 0)));
}
for (const button of chapterButtons) {
  button.onclick = () => {
    summary.currentTime = Number(button.dataset.time);
    updateChapter();
    summary.play().catch(() => {});
    const rect = summary.getBoundingClientRect();
    if (rect.top < 0 || rect.bottom > innerHeight) summary.scrollIntoView({block:'center'});
  };
}
for (const event of ['loadedmetadata','timeupdate','seeking','ended']) {
  summary.addEventListener(event,updateChapter);
}
updateChapter();
chapters.hidden = false;
new IntersectionObserver(([e]) => {
  visible = e.isIntersecting;
  playback();
}).observe(summary);
reduceMotion.addEventListener('change', e => {
  wantsPlayback = !e.matches;
  if (!wantsPlayback) summary.pause();
  else playback();
});
document.addEventListener('visibilitychange', playback);
function show(name, media) {
  title.textContent = name;
  scene.replaceChildren(media);
  viewer.classList.toggle('movie', media.tagName === 'VIDEO');
  viewer.showModal();
  scene.scrollTo(0,0);
  playback();
}
viewer.querySelector('button.delete').onclick = () => viewer.close();
viewer.onclick = e => {
  if (e.target !== viewer) return;
  const b = viewer.getBoundingClientRect();
  if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) viewer.close();
};
viewer.onclose = () => {
  scene.querySelector('video')?.pause();
  scene.replaceChildren();
  strip.replaceChildren();
  previous.onclick = next.onclick = viewer.onkeydown = null;
  trials.hidden = true;
  playback();
};
function intercept(e) {
  if (!viewer.showModal || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return false;
  e.preventDefault();
  return true;
}
document.querySelectorAll('.art').forEach(link => link.onclick = e => {
  if (!intercept(e)) return;
  const image = new Image();
  image.src = link.href;
  image.alt = link.querySelector('img').alt;
  image.tabIndex = 0;
  image.setAttribute('role','button');
  image.setAttribute('aria-label','Zoom ' + link.dataset.title);
  image.setAttribute('aria-pressed','false');
  image.onclick = event => {
    const rect = image.getBoundingClientRect();
    const x = event.detail ? (event.clientX - rect.left)/rect.width : .5;
    const y = event.detail ? (event.clientY - rect.top)/rect.height : .5;
    image.setAttribute('aria-pressed', image.classList.toggle('full'));
    scene.scrollTo(x*image.clientWidth-scene.clientWidth/2, y*image.clientHeight-scene.clientHeight/2);
  };
  image.onkeydown = event => {
    if (['Enter',' '].includes(event.key)) { event.preventDefault(); image.click() }
  };
  show(link.dataset.title,image);
});
function openTask(task) {
  const name = task.dataset.task;
  const links = [...task.querySelectorAll('.trial-thumb')];
  const clip = document.createElement('video');
  clip.controls = clip.muted = clip.playsInline = true;
  clip.loop = !reduceMotion.matches;
  let current = 0;

  function play(index) {
    current = (index + links.length) % links.length;
    const link = links[current];
    title.textContent = name;
    if (links.length > 1) {
      const position = document.createElement('span');
      position.textContent = 'Trial ' + (current+1) + ' of ' + links.length;
      title.append(' ', position);
      strip.querySelector('[aria-current]')?.removeAttribute('aria-current');
      const selected = strip.children[current];
      selected.setAttribute('aria-current', 'true');
      // Scroll only the filmstrip so switching clips never moves the page.
      const dx = selected.getBoundingClientRect().left - strip.getBoundingClientRect().left;
      strip.scrollLeft += dx - (strip.clientWidth - selected.offsetWidth) / 2;
    }
    clip.setAttribute('aria-label', link.getAttribute('aria-label'));
    clip.poster = link.querySelector('img').src;
    clip.src = link.href;
    clip.play().catch(() => {});
  }

  if (links.length > 1) {
    for (const [index,link] of links.entries()) {
      const thumb = link.cloneNode(true);
      thumb.onclick = event => { if (intercept(event)) play(index); };
      strip.append(thumb);
    }
    trials.hidden = false;
    previous.onclick = () => play(current-1);
    next.onclick = () => play(current+1);
    viewer.onkeydown = event => {
      // Leave the native player's seek and volume controls alone.
      if (event.target === clip || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      play(current + (event.key === 'ArrowRight' ? 1 : -1));
      if (strip.contains(event.target)) strip.children[current].focus({preventScroll:true});
    };
  }
  show(name,clip);
  play(0);
}

if (viewer.showModal) {
  for (const task of document.querySelectorAll('#tasks .task')) {
    task.querySelector('.trial-options').hidden = true;
    const cover = task.querySelector('.take');
    cover.setAttribute('aria-haspopup', 'dialog');
    cover.onclick = event => { if (intercept(event)) openTask(task); };
  }
}

const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const examples={
  pudding:[
    ['the chocolate pudding',34,'both streams concentrate on the chocolate pudding.'],
    ['the basket',99,'the gripper carries the pudding and both attention peaks move to the basket.']
  ],
  bottle:[
    ['the wine bottle',60,'attention concentrates near the wine bottle beneath the gripper.'],
    ['the rack',108,'attention shifts to the rack on the left side of the table.']
  ]
};
function switchGroup(data,callback){
  const buttons=all('[data-'+data+']');
  buttons.forEach(b=>b.onclick=()=>{
    buttons.forEach(btn=>btn.setAttribute('aria-pressed',String(btn===b)));
    callback(b.dataset[data]);
  });
}
let example='pudding',phase='0';
function displayMaps(){
  const [subject,frame,caption]=examples[example][phase];
  const suffix=['obs_'+phase,'clean_'+phase+'_sem','clean_'+phase+'_geo'];
  const label=['Scene with ','DINOv3 attention on ','Depth Anything 3 attention on '];
  all('.triptych img').forEach((img,i)=>{
    img.src='assets/figures/'+example+'-'+suffix[i]+'.webp';
    img.alt=label[i]+subject;
    img.closest('a').href = img.getAttribute('src');
  });
  $('#attention-caption').textContent='At frame '+frame+', '+caption;
}
switchGroup('example',key=>{example=key;displayMaps()});
switchGroup('phase',key=>{phase=key;displayMaps()});

$('.switches').hidden = false;
function showBenchmark(id) {
  all('.benchmark').forEach(section => section.hidden = section.id !== id);
  all('[data-benchmark]').forEach(button =>
    button.setAttribute('aria-pressed', String(button.dataset.benchmark === id)));
}
switchGroup('benchmark',showBenchmark);
$('.benchmarks').hidden = false;
showBenchmark(location.hash === '#libero' ? 'libero' : 'plus');
addEventListener('hashchange',() => {
  if (['#plus','#libero'].includes(location.hash)) showBenchmark(location.hash.slice(1));
});
