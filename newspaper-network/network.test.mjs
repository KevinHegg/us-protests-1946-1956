import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parsePage, prepareEvents, filterEvents, summarize, quarterOf, attachProvenance, filterEvidence} from './network-core.mjs';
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

test('calendar quarter boundaries and quarter counts reconcile with annual counts',()=>{
  assert.equal(quarterOf('1946-03-31'),1);assert.equal(quarterOf('1946-04-01'),2);
  assert.equal(quarterOf('1956-06-30'),2);assert.equal(quarterOf('1956-07-01'),3);
  assert.equal(quarterOf('1956-09-30'),3);assert.equal(quarterOf('1956-10-01'),4);
  assert.equal(quarterOf('1956-13-01'),null);
  assert.equal(filterEvents(events,1946,false,'all',1).length,62);
  assert.equal(filterEvents(events,1946,false,'all',3).length,76);
  assert.equal(filterEvents(events,1956,false,'all',4).length,31);
  let count=0;
  for(let year=1946;year<=1956;year++){
    let perYear=0;
    for(let q=1;q<=4;q++){
      const n=filterEvents(events,year,false,'all',q).length;count+=n;perYear+=n;
      assert.equal(filterEvents(events,year,true,'all',q).length,count);
    }
    assert.equal(perYear,filterEvents(events,year,false).length);
    assert.equal(filterEvents(events,year,true,'all',4).length,filterEvents(events,year,true).length);
  }
  assert.equal(count,1125);
  assert.equal(filterEvents(events,1956,true,'sample',4).length,80);
  assert.equal(filterEvents(events,1956,true,'phrase',4).length,1045);
});

test('article-source pilot is page-scoped and does not change baseline counts',()=>{
  const evidence=read('./provenance.json');
  const enriched=attachProvenance(prepareEvents(raw.events,auth),evidence);
  const priority=enriched.filter(e=>new Set(e.pages.map(p=>p.city)).size>1);
  assert.equal(priority.length,evidence.scope.multiCityClusters);
  assert.equal(new Set(priority.flatMap(e=>e.pages.map(p=>p.key))).size,evidence.scope.priorityPages);
  assert.equal(evidence.scope.scanReviewedPages,4);
  assert.equal(evidence.verifiedPairs.length,2);
  assert.equal(evidence.comparators.length,2);
  assert.equal(filterEvidence(enriched,'all').length,1125);
  assert.equal(summarize(enriched).edges.size,all.edges.size);
  assert.equal(filterEvidence(enriched,'leads').length,9);
  assert.equal(filterEvidence(enriched,'wire_service').length,2);
  assert.equal(filterEvidence(enriched,'newspaper_credit').length,1);
  assert.equal(filterEvidence(enriched,'syndicated_feature').length,1);
  assert.equal(filterEvidence(enriched,'unclear_credit').length,3);
  assert.equal(filterEvidence(enriched,'rejected_adjacent').length,0);
  assert.equal(filterEvidence(filterEvents(enriched,1946,false,'all',1),'leads').length,1);
  const verified=filterEvidence(enriched,'verified');
  assert.equal(verified.length,2);
  const verifiedSummary=summarize(verified,{verifiedOnly:true});
  assert.equal(verifiedSummary.edges.size,1);assert.equal(verifiedSummary.pageCount,4);
  assert.equal([...verifiedSummary.edges.values()][0].events.length,2);
  assert.equal([...verifiedSummary.edges.values()][0].verifiedPairs.length,2);
  assert.equal(filterEvidence(filterEvents(enriched,1946,false,'all',1),'verified').length,1);
  const invalid=structuredClone(evidence);invalid.verifiedPairs[0].pageKeys[1]='not-a-page';
  assert.throws(()=>attachProvenance(prepareEvents(raw.events,auth),invalid));
  // A third city sharing this event must not acquire a verified edge.
  const third={...verified[0].pages[0],key:'synthetic-third',city:'Unverified City'};
  const synthetic={...verified[0],pages:[...verified[0].pages,third]};
  assert.equal(summarize([synthetic],{verifiedOnly:true}).edges.size,1);
  assert.equal(summarize([synthetic],{verifiedOnly:true}).cities.size,2);
  const one=enriched[14];assert.equal(one.observations[0].pageKey,one.pages[0].key);
  assert.equal(one.comparators[0].publication,'The Bend Bulletin');
  assert.throws(()=>attachProvenance(prepareEvents(raw.events,auth),{observations:[{...evidence.observations[0],pageKey:'not-a-page'}]}));
});
