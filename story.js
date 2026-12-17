'use strict';

const study = window.HAPPINESS_DATA;
const countries = study.countries.map(row => Object.fromEntries(study.columns.map((key, index) => [key, row[index]])));
const byName = new Map(countries.map(country => [country.country, country]));
const metric = study.metrics;
const NS = 'http://www.w3.org/2000/svg';
const $ = selector => document.querySelector(selector);
const fixed = (value, digits = 2) => value == null ? 'Missing' : value.toFixed(digits);
const signed = (value, digits = 3) => `${value >= 0 ? '+' : '−'}${Math.abs(value).toFixed(digits)}`;

function svg(parent, tag, attributes = {}, content = null) {
  const element = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  if (content !== null) element.textContent = content;
  parent.append(element);
  return element;
}

function node(parent, tag, className, content) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (content !== undefined) element.textContent = content;
  parent.append(element);
  return element;
}

function mix(first, second, ratio) {
  const value = Math.max(0, Math.min(1, ratio));
  return first.map((channel, i) => Math.round(channel + (second[i] - channel) * value));
}

function updateButtons(selector, key, selected) {
  for (const button of document.querySelectorAll(selector)) button.setAttribute('aria-pressed', button.dataset[key] === String(selected));
}

function drawHero() {
  const chart = $('#hero-plot');
  const x = v => 45 + (v + .03) / 2.28 * 447;
  const y = v => 284 - (v - 1) / 7.25 * 244;
  svg(chart, 'rect', {x:x(metric.gdp_iqr[0]), y:40, width:x(metric.gdp_iqr[1])-x(metric.gdp_iqr[0]), height:244, fill:'#c4ddb0', opacity:'.05'});
  for (const score of [2,4,6,8]) {
    svg(chart, 'line', {x1:45, x2:492, y1:y(score), y2:y(score), stroke:'#416757', 'stroke-width':1});
    svg(chart, 'text', {x:34, y:y(score)+4, fill:'#d1dfcb', 'font-size':12, 'text-anchor':'end'}, String(score));
  }
  for (const gdp of [0,.5,1,1.5,2]) {
    svg(chart, 'line', {x1:x(gdp), x2:x(gdp), y1:40, y2:284, stroke:'#416757', 'stroke-width':1});
    svg(chart, 'text', {x:x(gdp), y:303, fill:'#d1dfcb', 'font-size':12, 'text-anchor':'middle'}, gdp.toFixed(1));
  }
  svg(chart, 'text', {x:45, y:26, fill:'#e1eddc', 'font-size':12}, 'Life evaluation');
  svg(chart, 'text', {x:270, y:323, fill:'#e1eddc', 'font-size':12, 'text-anchor':'middle'}, 'GDP contribution (points)');
  svg(chart, 'line', {x1:45, x2:492, y1:y(metric.med_life), y2:y(metric.med_life), stroke:'#95b197', 'stroke-dasharray':'4 5'});
  for (const country of countries) svg(chart, 'circle', {cx:x(country.gdp), cy:y(country.life), r:1.5 + 1.35 * Math.sqrt(country.social), fill:'#b7d3a4', opacity:'.53'});
  for (const [name, dx, dy, textX, alignment] of [['Finland',14,-15,20,'start'], ['Venezuela',16,-14,21,'start'], ['Afghanistan',21,7,25,'start']]) {
    const country = byName.get(name);
    const cx = x(country.gdp);
    const cy = y(country.life);
    svg(chart, 'circle', {cx,cy,r:5.4,fill:'#d7efa2',stroke:'#163d33','stroke-width':1.5});
    svg(chart, 'line', {x1:cx+4,y1:cy,x2:cx+dx,y2:cy+dy,stroke:'#c4daa6','stroke-width':1});
    svg(chart, 'text', {x:cx+textX,y:cy+dy+4,fill:'#e9f3ce','font-size':13,'font-weight':700,'text-anchor':alignment}, name);
  }
}

drawHero();

const scatter = $('#scatter-plot');
const picker = $('#country-picker');
const scatterGroups = {all:[], outliers:['Venezuela','Afghanistan'], match:['Colombia','Botswana']};
let scatterMode = 'all';
let selectedCountry = 'Colombia';
let scatterWidth = 0;
let plotPoints = [];

for (const country of [...countries].sort((a,b) => a.country.localeCompare(b.country))) {
  picker.append(new Option(country.country, country.country));
}

function updateCountry(name, focus = false) {
  selectedCountry = name;
  picker.value = name;
  const detail = $('#country-detail');
  detail.replaceChildren();
  const country = byName.get(name);
  node(detail, 'p', 'country-name', name);
  const list = node(detail,'dl','country-detail-list');
  for (const [label, value] of [['Life evaluation',fixed(country.life,3)],['GDP contribution',fixed(country.gdp,3)],['Social support',fixed(country.social,3)],['Freedom',fixed(country.freedom,3)]]) {
    const line = node(list,'div');
    node(line,'dt',null,label);
    node(line,'dd',null,value);
  }
  drawScatter();
  if (focus) [...scatter.querySelectorAll('.scatter-hit')].find(element => element.dataset.country === name)?.focus({preventScroll:true});
}

function nudgePoints(points) {
  for (let step = 0; step < 54; step++) {
    for (let i = 0; i < points.length; i++) {
      const a = points[i];
      for (let j = i + 1; j < points.length; j++) {
        const b = points[j];
        const dx = b.x - a.x || .001;
        const dy = b.y - a.y || .001;
        const distance = Math.hypot(dx, dy);
        const overlap = a.radius + b.radius + .95 - distance;
        if (overlap <= 0) continue;
        const fraction = overlap / distance * .34;
        a.x -= dx * fraction; a.y -= dy * fraction;
        b.x += dx * fraction; b.y += dy * fraction;
      }
    }
    for (const point of points) {
      const dx = (point.x - point.x0) * .94;
      const dy = (point.y - point.y0) * .94;
      const limit = Math.min(1, 6 / Math.max(.01, Math.hypot(dx, dy)));
      point.x = point.x0 + dx * limit;
      point.y = point.y0 + dy * limit;
    }
  }
  return points;
}

function scatterKey(event, point) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault(); updateCountry(point.country.country, true); return;
  }
  const directions = {ArrowLeft:[-1,0], ArrowRight:[1,0], ArrowUp:[0,-1], ArrowDown:[0,1]};
  const axis = directions[event.key];
  if (!axis) return;
  event.preventDefault();
  let best = null;
  let distance = Infinity;
  for (const target of plotPoints) {
    const dx = target.x - point.x;
    const dy = target.y - point.y;
    const forward = dx * axis[0] + dy * axis[1];
    if (forward <= 0) continue;
    const cost = forward + 2 * Math.abs(dx * axis[1] - dy * axis[0]);
    if (cost < distance) { best = target; distance = cost; }
  }
  if (best) updateCountry(best.country.country, true);
}

function drawScatter() {
  const width = Math.max(280, Math.floor(scatter.parentElement.getBoundingClientRect().width));
  const height = width < 520 ? 265 : 333;
  scatterWidth = width;
  scatter.setAttribute('viewBox', `0 0 ${width} ${height}`);
  scatter.replaceChildren();
  const left = 39, right = width - 17, top = 26, bottom = height - 40;
  const X = value => left + (value + .07) / 2.34 * (right - left);
  const Y = value => bottom - (value - 1) / 7.25 * (bottom - top);
  svg(scatter,'rect',{x:X(metric.gdp_iqr[0]),y:top,width:X(metric.gdp_iqr[1])-X(metric.gdp_iqr[0]),height:bottom-top,fill:'#edf3ee'});
  svg(scatter,'rect',{x:left,y:Y(metric.life_iqr[1]),width:right-left,height:Y(metric.life_iqr[0])-Y(metric.life_iqr[1]),fill:'#e7eee9',opacity:'.65'});
  for (const score of [2,4,6,8]) {
    svg(scatter,'line',{x1:left,x2:right,y1:Y(score),y2:Y(score),class:'scatter-grid'});
    svg(scatter,'text',{x:left-9,y:Y(score)+4,'text-anchor':'end',class:'svg-tick'},String(score));
  }
  for (const score of [0,.5,1,1.5,2]) {
    svg(scatter,'line',{x1:X(score),x2:X(score),y1:top,y2:bottom,class:'scatter-grid'});
    svg(scatter,'text',{x:X(score),y:bottom+17,'text-anchor':'middle',class:'svg-tick'},score.toFixed(1));
  }
  svg(scatter,'line',{x1:X(metric.med_gdp),x2:X(metric.med_gdp),y1:top,y2:bottom,class:'scatter-median'});
  svg(scatter,'line',{x1:left,x2:right,y1:Y(metric.med_life),y2:Y(metric.med_life),class:'scatter-median'});
  svg(scatter,'text',{x:left,y:15,class:'svg-label'},'Life evaluation (0–10)');
  svg(scatter,'text',{x:(left+right)/2,y:height-6,'text-anchor':'middle',class:'svg-label'},'GDP contribution (points)');
  svg(scatter,'line',{x1:left,x2:right,y1:bottom,y2:bottom,stroke:'#a4b7ad'});
  const highlighted = scatterGroups[scatterMode];
  if (scatterMode === 'match') {
    const [a,b] = highlighted.map(name => byName.get(name));
    svg(scatter,'line',{x1:X(a.gdp),x2:X(b.gdp),y1:Y(a.life),y2:Y(b.life),stroke:'#b26547','stroke-width':1.3,'stroke-dasharray':'4 3'});
  }
  plotPoints = nudgePoints(countries.map(country => {
    const x0 = X(country.gdp), y0 = Y(country.life);
    const radius = country.social === 0 ? 2.6 : (width < 520 ? 3.0 : 4.15) * Math.sqrt(country.social / 1.72);
    return {country,x0,y0,x:x0,y:y0,radius};
  }));
  const active = point => point.country.country === selectedCountry || highlighted.includes(point.country.country);
  const ordered = [...plotPoints].sort((a,b) => Number(active(a)) - Number(active(b)));
  for (const point of ordered) {
    const {country,x,y,x0,y0,radius} = point;
    const focus = active(point);
    const muted = highlighted.length && !focus;
    if (focus) {
      svg(scatter,'line',{x1:x0,x2:x0,y1:Y(country.lo),y2:Y(country.hi),stroke:'#537f6e','stroke-width':1});
      if (Math.hypot(x-x0,y-y0) > 1) {
        svg(scatter,'line',{x1:x0,y1:y0,x2:x,y2:y,class:'focus-tether'});
        svg(scatter,'path',{d:`M${x0-2},${y0}h4 M${x0},${y0-2}v4`,class:'focus-tether'});
      }
      svg(scatter,'circle',{cx:x,cy:y,r:radius+2.6,fill:'#fffefa',stroke:'#2c674e','stroke-width':country.country===selectedCountry ? 1.45 : 1});
    }
    const fill = `rgb(${mix([142,188,221],[24,65,107],country.freedom / 1.15).join(',')})`;
    if (country.freedom == null) {
      svg(scatter,'path',{d:`M ${x} ${y-radius-1} l ${radius+1} ${radius+1} l ${-radius-1} ${radius+1} l ${-radius-1} ${-radius-1} Z`,fill:'none',stroke:'#4a7294',opacity:muted?.25:.9});
    } else {
      svg(scatter,'circle',{cx:x,cy:y,r:radius,fill:country.social===0?'#fffefa':fill,stroke:country.social===0?'#275479':'none',opacity:muted?.21:focus?1:.71});
    }
  }
  for (const point of ordered) {
    const {country,x,y,radius} = point;
    if (active(point)) {
      const align = x > width * .75 ? 'end' : 'start';
      svg(scatter,'text',{x:x+(align==='end'?-1:1)*(radius+5),y:y-8,'text-anchor':align,class:'point-callout'},country.country);
    }
    const hit = svg(scatter,'circle',{cx:x,cy:y,r:Math.max(radius+1.3,4),class:'scatter-hit',role:'button',tabindex:country.country===selectedCountry?0:-1,'aria-label':`${country.country}, life evaluation ${fixed(country.life,3)}, GDP contribution ${fixed(country.gdp,3)}`});
    hit.dataset.country = country.country;
    svg(hit,'title',{},`${country.country} · ${fixed(country.life,3)} life evaluation`);
    hit.addEventListener('click',() => updateCountry(country.country));
    hit.addEventListener('keydown',event => scatterKey(event,point));
  }
}

picker.addEventListener('change',() => updateCountry(picker.value));
$('#scatter-controls').addEventListener('click', event => {
  const button = event.target.closest('[data-scatter]');
  if (!button) return;
  scatterMode = button.dataset.scatter;
  updateButtons('[data-scatter]','scatter',scatterMode);
  updateCountry(scatterGroups[scatterMode][0] ?? selectedCountry);
});
updateCountry(selectedCountry);
new ResizeObserver(() => {
  if (Math.abs(scatterWidth - scatter.parentElement.clientWidth) > 1) drawScatter();
}).observe(scatter.parentElement);

const heatTable = $('#heat-table');
const yearCount = study.years.length;
let heatMode = 'both';
let trendCountry = 'Serbia';
let trendIndex = yearCount-1;
let visibleTrends = [];
const heatGroups = [
  {id:'gain',label:'Largest increases',countries:study.gainers,color:'#287854',light:[241,248,238],dark:[22,91,63]},
  {id:'loss',label:'Largest declines',countries:study.losers,color:'#a7473c',light:[252,241,237],dark:[138,49,44]},
];

function heatColor(score, group) {
  if (score == null) return ['#e3e8e3','#4a5a52'];
  const colors = mix(group.light,group.dark,(score-1)/6.5);
  const relative = colors.map(channel => {const n=channel/255; return n<=.04045 ? n/12.92 : ((n+.055)/1.055)**2.4;});
  const luminance = relative[0]*.2126 + relative[1]*.7152 + relative[2]*.0722;
  return [`rgb(${colors.join(',')})`,luminance>.179 ? '#101d17' : '#ffffff'];
}

function drawHeat() {
  heatTable.querySelectorAll('thead,tbody').forEach(element => element.remove());
  const headings = heatTable.createTHead().insertRow();
  for (const title of ['Country',...study.years,'Change']) {
    const heading = node(headings,'th',null,String(title)); heading.scope = 'col';
  }
  visibleTrends = [];
  for (const group of heatGroups.filter(group => heatMode === 'both' || heatMode === group.id)) {
    const body = heatTable.createTBody();
    const groupRow = body.insertRow();
    groupRow.className = `group-row ${group.id}`;
    const groupLabel = node(groupRow,'th',null,group.label);
    groupLabel.colSpan = yearCount+2; groupLabel.scope = 'rowgroup';
    for (const country of group.countries) {
      visibleTrends.push(country);
      const row = body.insertRow(); row.className = 'country-row';
      const label = node(row,'th'); label.scope = 'row';
      const countryButton = node(label,'button',null,country);
      countryButton.type = 'button'; countryButton.dataset.trend = country; countryButton.dataset.year = String(yearCount-1);
      const scores = study.trends[country];
      for (const [index,score] of scores.entries()) {
        const cell = row.insertCell(); cell.className = 'heat-cell';
        [cell.style.backgroundColor,cell.style.color] = heatColor(score,group);
        const button = node(cell,'button',null,score == null ? 'NA' : fixed(score));
        button.type = 'button'; button.dataset.trend = country; button.dataset.year = String(index);
        button.setAttribute('aria-label',`${country}, ${study.years[index]}, ${score == null ? 'missing score' : fixed(score)}`);
      }
      const change = row.insertCell(); change.className = `delta ${group.id}-ink`;
      change.textContent = signed(scores.at(-1)-scores[0]);
    }
  }
  if (!visibleTrends.includes(trendCountry)) { trendCountry = visibleTrends[0]; trendIndex = yearCount-1; }
  updateTrend(trendCountry,trendIndex);
}

function updateTrend(country,index) {
  trendCountry = country; trendIndex = index;
  for (const button of heatTable.querySelectorAll('[data-trend]')) {
    const row = button.closest('th');
    const current = button.dataset.trend === country && (row || Number(button.dataset.year) === index);
    button.setAttribute('aria-pressed',String(Boolean(current)));
    if (!row) button.tabIndex = current ? 0 : -1;
  }
  const detail = $('#trend-detail');
  detail.replaceChildren();
  const scores = study.trends[country];
  const delta = scores.at(-1)-scores[0];
  const color = delta > 0 ? '#287854' : '#a7473c';
  const summary = node(detail,'div');
  node(summary,'p','trend-name',country);
  node(summary,'p','trend-sub',`${fixed(scores[0])} → ${fixed(scores.at(-1))} from 2015 to 2025`);
  node(summary,'p',`trend-delta ${delta>0?'gain':'loss'}-ink`,`${signed(delta)} points`);
  const graph = svg(detail,'svg',{viewBox:'0 0 310 56',class:'sparkline',role:'img','aria-label':`${country} life evaluation across workbook years, with gaps for missing observations`});
  const x = i => 8 + i * 29.4, y = value => 50 - (value - 1)/6 * 45;
  svg(graph,'line',{x1:8,x2:302,y1:52,y2:52,stroke:'#c2d0c4'});
  svg(graph,'line',{x1:x(index),x2:x(index),y1:4,y2:52,stroke:'#95ac9d','stroke-dasharray':'2 3'});
  for (const [i,score] of scores.entries()) {
    if (score == null) continue;
    if (i>0 && scores[i-1]!=null) svg(graph,'line',{x1:x(i-1),x2:x(i),y1:y(scores[i-1]),y2:y(score),stroke:color,'stroke-width':2});
    svg(graph,'circle',{cx:x(i),cy:y(score),r:i===index?4:2.5,fill:color,stroke:'#edf2e9','stroke-width':1});
  }
  const selected = node(detail,'p','trend-selected',String(study.years[index]));
  node(selected,'strong',null,scores[index] == null ? 'No observation' : `${fixed(scores[index],3)} life evaluation`);
}

heatTable.addEventListener('click',event => {
  const button = event.target.closest('[data-trend]');
  if (button) updateTrend(button.dataset.trend,Number(button.dataset.year));
});
heatTable.addEventListener('keydown',event => {
  const button = event.target.closest('td [data-trend]');
  if (!button || !['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) return;
  event.preventDefault();
  const row = visibleTrends.indexOf(button.dataset.trend);
  const column = Number(button.dataset.year);
  const nextRow = Math.max(0,Math.min(visibleTrends.length-1,row+(event.key==='ArrowDown'?1:event.key==='ArrowUp'?-1:0)));
  const nextColumn = Math.max(0,Math.min(yearCount-1,column+(event.key==='ArrowRight'?1:event.key==='ArrowLeft'?-1:0)));
  updateTrend(visibleTrends[nextRow],nextColumn);
  heatTable.querySelector('td button[tabindex="0"]')?.focus();
});
$('#heat-controls').addEventListener('click',event => {
  const button = event.target.closest('[data-heat]');
  if (!button) return;
  heatMode = button.dataset.heat;
  updateButtons('[data-heat]','heat',heatMode);
  drawHeat();
});
drawHeat();

const factors = [['gdp','GDP'],['social','Social support'],['health','Healthy life expectancy'],['freedom','Freedom'],['generosity','Generosity'],['corruption','Corruption perceptions']];
const pairContent = $('#pair-content');
let pairIndex = 1;
let selectedFactor = 'social';

function updateFactor(key) {
  selectedFactor = key;
  updateButtons('.factor-row','key',key);
  const [,first,second] = study.pairs[pairIndex];
  const a = byName.get(first)[key]; const b = byName.get(second)[key];
  const gap = Math.abs(a-b);
  const note = $('#factor-note');
  note.replaceChildren();
  const label = factors.find(factor => factor[0] === key)[1];
  node(note,'strong',null,`${label} · ${fixed(gap)}-point gap`);
  note.append(document.createTextNode(`. ${a>=b?first:second} has the larger model contribution.`));
}

function drawPair() {
  const [, first,second] = study.pairs[pairIndex];
  const a = byName.get(first); const b = byName.get(second);
  pairContent.replaceChildren(); pairContent.className = 'pair-content';
  const summary = node(pairContent,'div','pair-summary');
  for (const [label,value,modifier] of [[first,fixed(a.life,3),''],[second,fixed(b.life,3),'second'],['Score gap',fixed(Math.abs(a.life-b.life),3),'gap']]) {
    const stat = node(summary,'div',`pair-stat ${modifier}`);
    node(stat,'span',null,label); node(stat,'strong',null,value);
  }
  const axis = node(pairContent,'div','factor-axis'); axis.setAttribute('aria-hidden','true');
  node(axis,'span',null,'Model contribution');
  const ticks = node(axis,'span');
  for (const tick of ['0','0.5','1.0','1.5','2.0']) node(ticks,'span',null,tick);
  node(axis,'span',null,'Points');
  const rows = node(pairContent,'div','factor-list');
  for (const [key,label] of factors) {
    const button = node(rows,'button','factor-row'); button.type='button'; button.dataset.key=key;
    button.setAttribute('aria-label',`${label}, ${first} ${fixed(a[key])}, ${second} ${fixed(b[key])}`);
    node(button,'span','factor-name',label);
    const bars = node(button,'span','factor-bars'); bars.setAttribute('aria-hidden','true');
    for (const value of [a[key],b[key]]) node(bars,'i').style.width = `${value / 2.2 * 100}%`;
    const numbers = node(button,'span','factor-values'); numbers.setAttribute('aria-hidden','true');
    for (const value of [a[key],b[key]]) node(numbers,'span',null,fixed(value));
    button.addEventListener('click',() => updateFactor(key));
  }
  const note = node(pairContent,'p','factor-note'); note.id = 'factor-note'; note.setAttribute('aria-live','polite');
  updateButtons('[data-pair]','pair',pairIndex);
  updateFactor(selectedFactor);
}

$('#pair-controls').addEventListener('click',event => {
  const button = event.target.closest('[data-pair]');
  if (!button) return;
  pairIndex = Number(button.dataset.pair);
  selectedFactor = pairIndex===0?'corruption':pairIndex===1?'social':'gdp';
  drawPair();
});
for (const button of document.querySelectorAll('[data-jump-pair]')) button.addEventListener('click',() => {
  pairIndex = Number(button.dataset.jumpPair); selectedFactor = button.dataset.factor;
  drawPair();
  $('#pair-title').closest('figure').scrollIntoView({block:'start'});
  document.querySelector(`[data-pair="${pairIndex}"]`).focus({preventScroll:true});
});
drawPair();

const dialog = $('#original-dialog');
const dialogImage = dialog.querySelector('.dialog-image');
const dialogZoom = $('#dialog-zoom');
const profileOriginal = $('#profile-original');
let figureOpener = null;
const figureDescriptions = {
  1:'GDP contribution and life evaluation for 147 countries and territories.',
  2:'The five largest gains and five largest declines in life evaluation from 2015 to 2025.',
};
for (const button of document.querySelectorAll('[data-figure]')) button.addEventListener('click',() => {
  const number = button.dataset.figure;
  const isProfile = number === '3';
  figureOpener = button;
  const asset = isProfile ? profileOriginal.src : window.HAPPINESS_IMAGES?.[number] ?? `assets/graph-${number}.png`;
  dialog.classList.toggle('figure-fullscreen', isProfile);
  dialog.classList.remove('figure-zoomed');
  dialogZoom.hidden = !isProfile;
  dialogZoom.textContent = 'Zoom in';
  $('#original-title').textContent = isProfile ? 'Figure 3 · Contrasting factor profiles' : `Original figure ${number}`;
  $('#original-image').alt = isProfile ? profileOriginal.alt : figureDescriptions[number];
  $('#original-image').src = asset;
  const download = $('#original-download'); download.href = asset; download.download = `Graph${number}.png`;
  dialog.showModal();
  dialogImage.scrollTo(0, 0);
});
dialogZoom.addEventListener('click', () => {
  const zoomed = dialog.classList.toggle('figure-zoomed');
  dialogZoom.textContent = zoomed ? 'Fit to screen' : 'Zoom in';
  dialogImage.scrollTo(0, 0);
});
$('#dialog-close').addEventListener('click',() => dialog.close());
dialog.addEventListener('close',() => figureOpener?.focus({preventScroll:true}));
dialog.addEventListener('click',event => { if (event.target === dialog) dialog.close(); });

const nav = [...document.querySelectorAll('[data-chapter]')];
const sections = nav.map(link => document.getElementById(link.dataset.chapter));
let navScheduled = false;
function updateNav() {
  navScheduled = false;
  const maximum = document.documentElement.scrollHeight - window.innerHeight;
  $('#reading-progress').style.width = `${maximum > 0 ? Math.min(100,Math.max(0,scrollY/maximum*100)) : 0}%`;
  let current = null;
  for (const section of sections) if (section.getBoundingClientRect().top <= 135) current = section.id;
  for (const link of nav) {
    if (link.dataset.chapter === current) link.setAttribute('aria-current','location');
    else link.removeAttribute('aria-current');
  }
}
window.addEventListener('scroll',() => { if (!navScheduled) { navScheduled = true; requestAnimationFrame(updateNav); } }, {passive:true});
window.addEventListener('resize',updateNav);
updateNav();
