import {prepareEvents, filterEvents, summarize, attachProvenance, filterEvidence, evidenceLabels} from './network-core.mjs?v=verified-20261216';
const $=id=>document.getElementById(id), fmt=n=>n.toLocaleString('en-US');
const SVG='http://www.w3.org/2000/svg';
function elt(tag, cls, txt){const el=document.createElement(tag);if(cls)el.className=cls;if(txt!==undefined)el.textContent=txt;return el;}
function svg(tag, attrs={}, parent){const e=document.createElementNS(SVG,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(parent)parent.append(e);return e;}
function external(label, url){const a=elt('a', '',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;}
function safeFetch(url){return fetch(url).then(r=>{if(!r.ok)throw Error(url+' returned '+r.status);return r.json();});}
let authority,geo,allEvents,summary,visibleCities=[],visibleEdges=[],selectedCity=null,selectedEdge=null,limit=24,timer=null;
let box=[0,0,1080,660],zoom=1,drag=null;
const map=$('map');
function setupMap(){
  for(const path of geo.paths)svg('path',{class:'land',d:path.d,'fill-rule':'evenodd'},$('base'));
}
function radius(node){return 3.5+1.05*Math.sqrt(node.events.length);}
function lineWidth(edge){return .7+1.1*Math.sqrt(edge.events.length);}
function edgePath(a,b){
  const [x1,y1]=geo.points[a], [x2,y2]=geo.points[b];const dx=x2-x1,dy=y2-y1,dist=Math.hypot(dx,dy);
  const bend=Math.min(57,dist*.16),k=dist?bend/dist:0;
  return 'M '+x1+' '+y1+' Q '+((x1+x2)/2-dy*k)+' '+((y1+y2)/2+dx*k)+' '+x2+' '+y2;
}
function pickCity(name, keyboard=false){
  selectedCity=selectedCity===name?null:name;selectedEdge=null;limit=24;renderSelection();
  if(keyboard)$('city-list').querySelectorAll('button').forEach(b=>{if(b.dataset.city===name)b.focus();});
}
function pickEdge(key, keyboard=false){selectedEdge=selectedEdge===key?null:key;selectedCity=null;limit=24;renderSelection();if(keyboard)$('detail-title').setAttribute('tabindex','-1'),$('detail-title').focus();}
function clearSelection(){selectedCity=null;selectedEdge=null;limit=24;renderSelection();}
function renderMap(){
  const links=$('links'),nodes=$('nodes'),labels=$('labels');
  links.replaceChildren();nodes.replaceChildren();labels.replaceChildren();
  const activeEdge=selectedEdge?summary.edges.get(selectedEdge):null;
  const neighbors=selectedCity?new Set(visibleEdges.filter(e=>[e.a,e.b].includes(selectedCity)).flatMap(e=>[e.a,e.b])):new Set(activeEdge?[activeEdge.a,activeEdge.b]:[]);
  const selection=Boolean(selectedCity||activeEdge),linked=new Set(visibleEdges.flatMap(e=>[e.a,e.b]));
  for(const e of [...visibleEdges].sort((a,b)=>a.events.length-b.events.length)){
    const isSelected=e.key===selectedEdge,focus=selectedCity&&(e.a===selectedCity||e.b===selectedCity);
    const group=svg('g',{},links);const d=edgePath(e.a,e.b);
    const hit=svg('path',{d,class:'link-hit','data-edge':e.key,'aria-label':e.a+' and '+e.b+': '+e.events.length+' shared event clusters'},group);
    const title=svg('title',{},hit);title.textContent=e.a+' ↔ '+e.b+' · '+e.events.length+' shared event cluster'+(e.events.length===1?'':'s');
    hit.addEventListener('click',()=>pickEdge(e.key));
    svg('path',{d,class:'net-link'+($('evidence').value==='verified'?' verified-link':$('evidence').value!=='all'?' lead-filter':'')+(isSelected?' selected':focus?' focused':selection?' faded':''),'stroke-width':lineWidth(e)},group);
  }
  const sorted=[...visibleCities].sort((a,b)=>b.events.length-a.events.length||a.name.localeCompare(b.name));
  for(const c of sorted){
    const [x,y]=geo.points[c.name],isSelected=c.name===selectedCity||activeEdge&&[activeEdge.a,activeEdge.b].includes(c.name);
    const focus=selection&&neighbors.has(c.name),isDim=selection&&!isSelected&&!focus;
    const circle=svg('circle',{cx:x,cy:y,r:radius(c),class:'node'+(linked.has(c.name)?'':' isolated')+(isSelected?' selected':focus?' focused':isDim?' dimmed':''),
      role:'button',tabindex:'0','aria-pressed':String(!!isSelected),'aria-label':c.name+': '+c.events.length+' event clusters, '+c.pageCount+' page citations','data-city':c.name},nodes);
    svg('title',{},circle).textContent=c.name+' · '+c.events.length+' event clusters · '+c.pageCount+' event–page citations';
    circle.addEventListener('click',()=>pickCity(c.name));
    circle.addEventListener('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();const name=c.name;pickCity(name);[...nodes.children].find(n=>n.dataset.city===name)?.focus();}});
  }
  // Labels favor selected places and leaders; reserve enough space to avoid most collisions.
  const reserved=[], nameSet=new Set();
  const leaders=selection?sorted.filter(c=>neighbors.has(c.name)||c.name===selectedCity).slice(0,9):sorted.slice(0,9);
  const selectedNames=activeEdge?[activeEdge.a,activeEdge.b]:selectedCity?[selectedCity]:[];
  for(const c of [...selectedNames.map(n=>summary.cities.get(n)).filter(Boolean),...leaders]){
    if(nameSet.has(c.name)||!geo.points[c.name])continue;nameSet.add(c.name);
    const [x,y]=geo.points[c.name],r=radius(c)+3,w=c.name.length*7.05,h=13;
    const candidates=[[x+r,y+4,'start'],[x-r,y+4,'end'],[x,y-r,'middle'],[x,y+r+10,'middle']];
    for(const [tx,ty,anchor] of candidates){
      const left=anchor==='start'?tx:anchor==='end'?tx-w:tx-w/2,rect=[left,ty-h,left+w,ty+3];
      if(rect[0]<4||rect[2]>1076||rect[1]<4||rect[3]>655||reserved.some(o=>rect[0]<o[2]+3&&rect[2]>o[0]-3&&rect[1]<o[3]+3&&rect[3]>o[1]-3))continue;
      reserved.push(rect);const label=svg('text',{x:tx,y:ty,'text-anchor':anchor,class:'geo-label'+(selectedNames.includes(c.name)?' selected':'')},labels);label.textContent=c.name;break;
    }
  }
}
function rankButton(label,count,max,onClick,selected=false){
  const b=elt('button','rank');b.type='button';b.setAttribute('aria-pressed',String(selected));
  b.append(elt('span','',label));const rail=elt('span');const bar=elt('span','bar');bar.style.display='block';bar.style.width=(100*count/Math.max(1,max))+'%';rail.append(bar);b.append(rail,elt('span','n',fmt(count)));b.addEventListener('click',e=>onClick(e.detail===0));return b;
}
function renderCityList(){
  const target=$('city-list');target.replaceChildren();
  const q=$('search-city').value.trim().toLowerCase();
  const sorted=[...visibleCities].sort((a,b)=>b.events.length-a.events.length||a.name.localeCompare(b.name));
  const max=sorted[0]?.events.length||1;
  const matches=sorted.filter(c=>c.name.toLowerCase().includes(q));
  if(!matches.length){target.append(elt('p','empty','No cities match the current filters.'));return;}
  for(const c of matches){const b=rankButton(c.name,c.events.length,max,k=>pickCity(c.name,k),selectedCity===c.name);b.dataset.city=c.name;target.append(b);}
}
function eventList(container,events,cityNames){
  const relevant=new Set(cityNames);const list=elt('ol','event-list');
  const sorted=[...events].sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id);
  for(const e of sorted.slice(0,limit)){
    const row=elt('li','event');const time=elt('time','',e.date);time.dateTime=e.date;row.append(time);
    row.append(elt('p','',e.description||'No representative-page OCR available.'));
    const links=elt('div','event-links');
    const cited=e.pages.filter(p=>relevant.has(p.city));
    for(const p of cited)links.append(external(p.title+' · '+p.city+' · '+p.date+' · p. '+p.page+' ↗',p.url));
    const other=e.pages.length-cited.length;if(other)links.append(elt('span','more','+'+other+' other mapped citation'+(other===1?'':'s')));
    row.append(links);
    if(e.observations?.length || e.comparators?.length){
      const research=elt('div','research-evidence');
      research.append(elt('strong','','Article-source evidence'));
      for(const o of e.observations || []){
        const source=e.pages.find(p=>p.key===o.pageKey);
        const item=elt('div','research-item');
        item.append(elt('span','evidence-label',evidenceLabels[o.category]+' · '+(o.status==='scan_verified'?'Scan reviewed':o.status==='excerpt_rejected_adjacent'?'Excluded OCR cue':'Unverified OCR cue')));
        item.append(external(source.title+' · '+source.date+' · p. '+source.page+' ↗',source.url));
        if(o.headline)item.append(elt('p','',o.headline));
        item.append(elt('p','','“'+o.credit+'”'));
        item.append(elt('p','evidence-note',o.note));
        if(o.cropUrl)item.append(external('Review re-OCRed scan crop ↗',o.cropUrl));
        research.append(item);
      }
      for(const c of e.comparators || []){
        const item=elt('div','research-item');
        item.append(elt('span','evidence-label','Independent archival text match — not a mapped target scan'));
        item.append(external(c.publication+' · '+c.issue+' · p. '+c.page+' ↗',c.url));
        item.append(elt('p','','“'+c.credit+'”'));
        item.append(elt('p','evidence-note',c.note));
        research.append(item);
      }
      row.append(research);
    } else if(new Set(e.pages.map(p=>p.city)).size>1){
      row.append(elt('p','evidence-note','Priority pilot: no source-credit lead in representative excerpt; original pages not scan-reviewed.'));
    }
    list.append(row);
  }
  container.append(list);
  if(sorted.length>limit){const btn=elt('button','','Show '+Math.min(24,sorted.length-limit)+' more ('+fmt(sorted.length-limit)+' remaining)');btn.id='more-events';btn.type='button';btn.addEventListener('click',()=>{limit+=24;renderDetails();$('more-events')?.focus();});container.append(btn);}
}
function renderDetails(){
  const box=$('details');box.replaceChildren();const edge=selectedEdge?summary.edges.get(selectedEdge):null,node=selectedCity?summary.cities.get(selectedCity):null;
  $('clear-selection').hidden=!(node||edge);
  if(edge){
    $('detail-title').textContent=edge.a+' ↔ '+edge.b;
    $('detail-sub').textContent='Undirected '+($('evidence').value==='verified'?'verified shared-source coverage':'co-coverage')+' in '+fmt(edge.events.length)+' distinct event cluster'+(edge.events.length===1?'':'s')+'.';
    if(edge.verifiedPairs.length){const evidence=elt('div','research-evidence');evidence.append(elt('strong','',fmt(edge.verifiedPairs.length)+' verified article-pair relationship'+(edge.verifiedPairs.length===1?'':'s')));for(const p of edge.verifiedPairs)evidence.append(elt('p','',p.eventKey.split('|')[0]+' · '+p.source+' · '+p.note));box.append(evidence);}
    const keys=elt('div','key-links');
    for(const name of [edge.a,edge.b]){const b=elt('button','',name);b.addEventListener('click',()=>pickCity(name));keys.append(b);}box.append(keys);
    box.append(elt('h3','subheading','Representative-page OCR and source pages'));
    eventList(box,edge.events,[edge.a,edge.b]);return;
  }
  if(node){
    $('detail-title').textContent=node.name;
    $('detail-sub').textContent=fmt(node.events.length)+' event clusters · '+fmt(node.pageCount)+' event–page citations · '+node.titles.size+' newspaper title'+(node.titles.size===1?'':'s');
    box.append(elt('h3','subheading','Newspapers'));
    const titleList=elt('ul','title-list');for(const [id,n] of [...node.titles].sort((a,b)=>b[1]-a[1])){
      const p=authority.publications[id],li=elt('li');const a=external(p.title+' ↗',p.catalog);if(p.note)a.title=p.note;li.append(a,elt('small','',fmt(n)+' citation'+(n===1?'':'s')));titleList.append(li);
    }box.append(titleList);
    box.append(elt('h3','subheading','Connected cities'));
    const edges=visibleEdges.filter(e=>e.a===node.name||e.b===node.name).sort((a,b)=>b.events.length-a.events.length);
    if(!edges.length)box.append(elt('p','empty','No links meet the current filters.'));
    else for(const e of edges)box.append(rankButton(e.a===node.name?e.b:e.a,e.events.length,edges[0].events.length,k=>pickEdge(e.key,k)));
    box.append(elt('h3','subheading','Representative-page OCR and source pages'));eventList(box,node.events,[node.name]);return;
  }
  $('detail-title').textContent='Shared coverage';
  $('detail-sub').textContent='Strongest visible links, ranked by the number of shared event clusters.';
  const edges=[...visibleEdges].sort((a,b)=>b.events.length-a.events.length||a.a.localeCompare(b.a)||a.b.localeCompare(b.b));
  if(!edges.length){box.append(elt('p','empty','No city pairs meet the current filters.'));return;}
  const connections=elt('div','list');connections.setAttribute('aria-label','City connections');
  for(const e of edges)connections.append(rankButton(e.a+' ↔ '+e.b,e.events.length,edges[0].events.length,k=>pickEdge(e.key,k)));
  box.append(connections);
}
function renderSelection(){renderMap();renderCityList();renderDetails();}
const FIRST_YEAR=1946,LAST_YEAR=1956;
let timelineMode='quarter';
function timelinePeriod(){
  const i=Number($('year').value);
  return timelineMode==='quarter'?{year:FIRST_YEAR+Math.floor(i/4),quarter:i%4+1}:{year:FIRST_YEAR+i,quarter:null};
}
function configureTimeline(mode,period){
  timelineMode=mode;
  $('year').max=String(mode==='quarter'?(LAST_YEAR-FIRST_YEAR+1)*4-1:LAST_YEAR-FIRST_YEAR);
  $('year').value=String(mode==='quarter'?(period.year-FIRST_YEAR)*4+(period.quarter||4)-1:period.year-FIRST_YEAR);
  $('time-step').value=mode;
  $('timeline-ticks').lastElementChild.textContent=mode==='quarter'?'1956 Q4':'1956';
}
function refresh(){
  const {year,quarter}=timelinePeriod(),cum=$('cumulative').checked,minimum=Number($('minimum').value);
  const period=String(year)+(quarter?' Q'+quarter:'');
  const first=year===FIRST_YEAR&&(quarter===null||quarter===1);
  $('year-label').textContent=cum&&!first?FIRST_YEAR+'–'+period:period;
  $('year').setAttribute('aria-valuetext',cum&&!first?(quarter?'1946 Q1 to ':'1946 to ')+period:period);
  const temporal=filterEvents(allEvents,year,cum,$('found').value,quarter);
  const filtered=filterEvidence(temporal,$('evidence').value);
  summary=summarize(filtered,{verifiedOnly:$('evidence').value==='verified'});
  $('lead-count').textContent=fmt(filterEvidence(temporal,'leads').length);
  $('evidence-note').textContent=$('evidence').value==='all'?'Every line is co-coverage, not an inferred transmission route.':$('evidence').value==='verified'?'Solid green lines show only article pairs with a verified shared source. They do not establish the direction of transmission.':'Dashed lines show co-coverage in clusters with matching article-source leads; they do not establish that both newspapers used that source.';
  visibleEdges=[...summary.edges.values()].filter(e=>e.events.length>=minimum&&geo.points[e.a]&&geo.points[e.b]);
  const linked=new Set(visibleEdges.flatMap(e=>[e.a,e.b]));
  visibleCities=[...summary.cities.values()].filter(c=>geo.points[c.name]&&(!$('connected').checked||linked.has(c.name)));
  if(selectedCity&&!visibleCities.some(c=>c.name===selectedCity))selectedCity=null;
  if(selectedEdge&&!visibleEdges.some(e=>e.key===selectedEdge))selectedEdge=null;
  $('event-count').textContent=fmt(summary.events.length);
  $('page-count').textContent=fmt(summary.pageCount);
  $('city-count').textContent=fmt(summary.cities.size);
  $('co-count').textContent=fmt(summary.multiCity);
  $('edge-count').textContent=fmt(visibleEdges.length);
  $('shown-note').textContent='Showing '+visibleCities.length+' of '+summary.cities.size+' cities and '+visibleEdges.length+' of '+summary.edges.size+' links.';
  limit=24;renderSelection();
}
function stopPlay(){if(timer){clearInterval(timer);timer=null;}$('play').textContent='▶ Play';$('play').setAttribute('aria-label','Play timeline');}
function play(){
  if(timer){stopPlay();return;}
  if(Number($('year').value)>=Number($('year').max)){$('year').value='0';refresh();}
  $('play').textContent='Ⅱ Pause';$('play').setAttribute('aria-label','Pause timeline');
  timer=setInterval(()=>{const next=Number($('year').value)+1,max=Number($('year').max);if(next>max){stopPlay();return;}$('year').value=String(next);refresh();if(next===max)stopPlay();},timelineMode==='quarter'?500:750);
}
function resetView(){zoom=1;box=[0,0,1080,660];updateBox();}
function updateBox(){box[0]=Math.max(0,Math.min(1080-box[2],box[0]));box[1]=Math.max(0,Math.min(660-box[3],box[1]));map.setAttribute('viewBox',box.join(' '));map.classList.toggle('zoomed',zoom>1);$('zoom-out').disabled=zoom<=1;$('zoom-in').disabled=zoom>=4;}
function changeZoom(factor){const center=[box[0]+box[2]/2,box[1]+box[3]/2];zoom=Math.max(1,Math.min(4,zoom*factor));box=[center[0]-540/zoom,center[1]-330/zoom,1080/zoom,660/zoom];updateBox();}
map.addEventListener('pointerdown',e=>{if(zoom<=1||e.target.closest('[data-city],[data-edge]'))return;drag={px:e.clientX,py:e.clientY,x:box[0],y:box[1]};map.setPointerCapture(e.pointerId);map.classList.add('dragging');});
map.addEventListener('pointermove',e=>{if(!drag)return;const rect=map.getBoundingClientRect(),scale=Math.min(rect.width/box[2],rect.height/box[3]);box[0]=drag.x-(e.clientX-drag.px)/scale;box[1]=drag.y-(e.clientY-drag.py)/scale;updateBox();});
for(const type of ['pointerup','pointercancel','lostpointercapture'])map.addEventListener(type,()=>{drag=null;map.classList.remove('dragging');});
$('zoom-in').addEventListener('click',()=>changeZoom(1.5));$('zoom-out').addEventListener('click',()=>changeZoom(1/1.5));$('zoom-reset').addEventListener('click',resetView);
$('year').addEventListener('input',()=>{stopPlay();refresh();});
$('time-step').addEventListener('change',()=>{stopPlay();const period=timelinePeriod();configureTimeline($('time-step').value,period);refresh();});
for(const id of ['cumulative','connected','found','minimum','evidence'])$(id).addEventListener('change',()=>{stopPlay();refresh();});
$('search-city').addEventListener('input',renderCityList);
$('clear-selection').addEventListener('click',clearSelection);
$('play').addEventListener('click',play);
$('reset').addEventListener('click',()=>{stopPlay();configureTimeline('quarter',{year:LAST_YEAR,quarter:4});$('cumulative').checked=true;$('connected').checked=false;$('found').value='all';$('evidence').value='all';$('minimum').value='1';$('search-city').value='';selectedCity=null;selectedEdge=null;resetView();refresh();});
try{
  const [data,a,g,provenance]=await Promise.all([safeFetch('../events_final.json'),safeFetch('authority.json'),safeFetch('geometry.json'),safeFetch('provenance.json?v=verified-20261216')]);authority=a;geo=g;
  allEvents=attachProvenance(prepareEvents(data.events,authority),provenance);const audit=summarize(allEvents);
  const scope=provenance.scope;
  $('pilot-status').textContent=fmt(scope.scanReviewedPages)+' of '+fmt(scope.priorityPages)+' priority pages scan-reviewed · '+fmt(scope.screenedRepresentativeExcerpts)+' representative excerpts screened · '+fmt(provenance.comparators.length)+' independent archival text matches · '+fmt(provenance.verifiedPairs.length)+' verified article-pair relationships';
  $('pilot-method').textContent=scope.method;
  $('audit').textContent='Full-corpus audit: '+fmt(audit.rawCount)+' original URL entries; '+fmt(audit.duplicates)+' duplicate entries within event clusters; '+fmt(audit.pageCount)+' mapped event–page citations; '+fmt(audit.unresolved)+' unresolved entries. '+fmt(audit.titleCount)+' newspaper titles across '+fmt(audit.cities.size)+' publication cities.';
  setupMap();resetView();refresh();$('loading').hidden=true;$('content').hidden=false;
}catch(error){
  stopPlay();$('loading').textContent='Unable to load the network data. Please reload or return to the events table.';$('loading').setAttribute('role','alert');console.error(error);
}
