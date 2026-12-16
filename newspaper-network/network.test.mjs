import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parsePage, prepareEvents, filterEvents, summarize} from './network-core.mjs';
const read = path => JSON.parse(fs.readFileSync(new URL(path, import.meta.url),'utf8'));
const auth=read('./authority.json'), geo=read('./geometry.json'), raw=read('../events_final.json');
const events=prepareEvents(raw.events,auth), all=summarize(events);

test('all event rows and original URL entries accounted for',()=>{
  assert.equal(events.length,1125);assert.equal(all.rawCount,1367);
  assert.equal(all.unresolved,0);assert.equal(all.rawCount,all.pageCount+all.duplicates+all.unresolved);
  assert.equal(all.titleCount,116);assert.equal(all.cities.size,91);
  for(const c of all.cities.values()){assert.ok(geo.points[c.name],c.name);assert.equal(new Set(c.events.map(e=>e.id)).size,c.events.length);}
});
test('page identities exclude search query parameters',()=>{
  const sample='https://www.loc.gov/resource/sn83045462/1946-01-04/ed-1/?sp=2';
  assert.equal(parsePage(sample+'&q=protest').key,parsePage(sample+'&q=boycott&st=text').key);
  assert.notEqual(parsePage(sample).key,parsePage(sample.replace('sp=2','sp=3')).key);
  assert.equal(parsePage('https://example.com/resource/sn83045462/1946-01-04/ed-1/?sp=2'),null);
});
test('edge weights are unique per event cluster and symmetric',()=>{
  for(const e of all.edges.values()){
    assert.notEqual(e.a,e.b);assert.equal(new Set(e.events.map(v=>v.id)).size,e.events.length);
    assert.equal(all.cities.get(e.a).neighbors.get(e.b),e.events.length);
    assert.equal(all.cities.get(e.b).neighbors.get(e.a),e.events.length);
    for(const v of e.events){assert.ok(v.pages.some(p=>p.city===e.a));assert.ok(v.pages.some(p=>p.city===e.b));}
  }
});
test('year and discovery filters reconcile with published totals',()=>{
  assert.equal(filterEvents(events,1956,true).length,1125);
  assert.equal(filterEvents(events,1946,false).length,194);
  assert.equal(filterEvents(events,1956,false).length,112);
  assert.equal(filterEvents(events,1956,true,'sample').length,80);
  assert.equal(filterEvents(events,1956,true,'phrase').length,1045);
  assert.equal(Array.from({length:11},(_,i)=>filterEvents(events,1946+i,false).length).reduce((a,b)=>a+b),1125);
});
test('all city markers inside map and all titles point to LOC',()=>{
  for(const [name,xy] of Object.entries(geo.points)){assert.ok(auth.locations[name]);assert.ok(xy[0]>=0&&xy[0]<=1080&&xy[1]>=0&&xy[1]<=660);}
  for(const [id,p] of Object.entries(auth.publications)){assert.ok(auth.locations[p.city]);assert.equal(p.catalog,'https://www.loc.gov/item/'+id+'/');}
});
