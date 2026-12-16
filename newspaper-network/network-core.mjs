// Data model for the newspaper co-coverage map; also used by the audit test.
export function parsePage(raw) {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' || u.hostname !== 'www.loc.gov') return null;
    const match = u.pathname.match(/^\/resource\/([^/]+)\/(\d{4}-\d{2}-\d{2})\/(ed-\d+)\/?$/);
    if (!match) return null;
    const page = u.searchParams.get('sp') || '1';
    if (!/^\d+$/.test(page)) return null;
    return {id: match[1], date: match[2], key: match.slice(1).join('/') + '/sp=' + Number(page), url: raw, page: Number(page)};
  } catch { return null; }
}

export function prepareEvents(rows, authority) {
  return rows.map((row, index) => {
    const pages = new Map();
    let unresolved = 0, duplicates = 0;
    for (const raw of [row.url, ...(row.other_pages || [])]) {
      const p = parsePage(raw);
      if (!p || !authority.publications[p.id] || !authority.locations[authority.publications[p.id].city]) { unresolved++; continue; }
      if (pages.has(p.key)) { duplicates++; continue; }
      const pub = authority.publications[p.id];
      pages.set(p.key, {...p, city: pub.city, title: pub.title});
    }
    return {id:index, year:Number(row.year), date:row.date, description:row.description, sampleOnly:!!row.protest_sample_only,
      pages:[...pages.values()], unresolved, duplicates, rawCount:1+(row.other_pages || []).length};
  });
}

// Calendar quarters are determined by the event cluster's assigned date,
// not by the date of a particular corroborating page.
export function quarterOf(date) {
  const match = /^(\d{4})-(0[1-9]|1[0-2])-\d{2}$/.exec(date || '');
  return match ? Math.ceil(Number(match[2])/3) : null;
}

export function filterEvents(events, year, cumulative, foundBy = 'all', quarter = null) {
  return events.filter(e => {
    if (foundBy !== 'all' && (foundBy === 'sample') !== e.sampleOnly) return false;
    if (quarter === null) return cumulative ? e.year <= year : e.year === year;
    const q = quarterOf(e.date);
    if (q === null) return false;
    const eventPeriod = e.year*4+q-1, targetPeriod = year*4+quarter-1;
    return cumulative ? eventPeriod <= targetPeriod : eventPeriod === targetPeriod;
  });
}

export function summarize(events, {verifiedOnly=false}={}) {
  const cities = new Map(), edges = new Map(), titles = new Set();
  let pageCount = 0, multiCity = 0, rawCount = 0, duplicates = 0, unresolved = 0;
  for (const event of events) {
    const cityPages = new Map();
    const verifiedKeys=new Set((event.verifiedPairs||[]).flatMap(p=>p.pageKeys));
    const pages=verifiedOnly?event.pages.filter(p=>verifiedKeys.has(p.key)):event.pages;
    pageCount += pages.length;
    rawCount += event.rawCount; duplicates += event.duplicates; unresolved += event.unresolved;
    for (const page of pages) {
      if (!cityPages.has(page.city)) cityPages.set(page.city, []);
      cityPages.get(page.city).push(page);
      titles.add(page.id);
    }
    const names = [...cityPages.keys()].sort();
    if (names.length > 1) multiCity++;
    for (const city of names) {
      if (!cities.has(city)) cities.set(city, {name:city, events:[], pageCount:0, titles:new Map(), neighbors:new Map()});
      const node = cities.get(city);
      node.events.push(event); node.pageCount += cityPages.get(city).length;
      for (const p of cityPages.get(city)) node.titles.set(p.id, (node.titles.get(p.id)||0)+1);
    }
    for (let i=0; i<names.length; i++) for (let j=i+1; j<names.length; j++) {
      const a=names[i], b=names[j], key=JSON.stringify([a,b]);
      const verified=(event.verifiedPairs||[]).filter(p=>p.cityKey===key);
      if (verifiedOnly && !verified.length) continue;
      if (!edges.has(key)) edges.set(key, {key,a,b,events:[],verifiedPairs:[]});
      edges.get(key).events.push(event);edges.get(key).verifiedPairs.push(...verified);
      for (const [x,y] of [[a,b],[b,a]]) {
        const m=cities.get(x).neighbors; m.set(y,(m.get(y)||0)+1);
      }
    }
  }
  return {events,cities,edges,pageCount,multiCity,rawCount,duplicates,unresolved,titleCount:titles.size};
}

export const evidenceLabels = Object.freeze({
  wire_service:'Wire-service credit',
  newspaper_credit:'Newspaper credit / scissors-and-paste candidate',
  syndicated_feature:'Syndicated feature or caption candidate',
  byline:'Named byline',
  other_format:'Letter or statement candidate',
  unclear_credit:'Unresolved credit',
  rejected_adjacent:'Likely adjacent article — excluded'
});

export function attachProvenance(events, evidence) {
  const indexed = new Map(events.map(e => [e.date+'|'+e.pages[0]?.key,e]));
  for (const e of events) {
    e.observations=[];e.comparators=[];e.verifiedPairs=[];
  }
  for (const o of evidence.observations || []) {
    const e=indexed.get(o.eventKey);
    if (!e || !e.pages.some(p=>p.key===o.pageKey)) throw Error('Unmatched evidence page: '+o.pageKey);
    if (!Object.hasOwn(evidenceLabels,o.category)) throw Error('Unknown evidence category: '+o.category);
    if (!['excerpt_lead','excerpt_rejected_adjacent','scan_verified'].includes(o.status)) throw Error('Unknown evidence status: '+o.status);
    if (o.status==='scan_verified' && !(o.cropUrl && o.credit && o.note)) throw Error('Scan-verified evidence needs a reviewable crop, transcription and note');
    e.observations.push(o);
  }
  for (const c of evidence.comparators || []) {
    const e=indexed.get(c.eventKey);
    if (!e || c.status!=='external_text_match' || !c.url) throw Error('Unmatched external comparator');
    e.comparators.push(c);
  }
  const seen=new Set();
  for (const pair of evidence.verifiedPairs || []) {
    const e=indexed.get(pair.eventKey);
    if (!e || !Array.isArray(pair.pageKeys) || pair.pageKeys.length!==2 || !pair.source || !pair.note || pair.direction!=='unknown') throw Error('Invalid verified shared-source record');
    const pages=pair.pageKeys.map(k=>e.pages.find(p=>p.key===k));
    if (pages.some(p=>!p) || pages[0].city===pages[1].city ||
        !pair.pageKeys.every(k=>e.observations.some(o=>o.pageKey===k && o.status==='scan_verified' && o.category===pair.category && o.normalizedSource===pair.source))) throw Error('A verified relationship needs two reviewed articles with the same documented source');
    const pairKey=JSON.stringify([pair.eventKey,...pair.pageKeys.slice().sort()]);
    if(seen.has(pairKey))throw Error('Duplicate verified article pair');seen.add(pairKey);
    e.verifiedPairs.push({...pair,cityKey:JSON.stringify(pages.map(p=>p.city).sort())});
  }
  return events;
}

export function filterEvidence(events, mode='all') {
  if (mode==='all') return events;
  if (mode==='verified') return events.filter(e=>e.verifiedPairs?.length);
  return events.filter(e => (e.observations || []).some(o =>
    ['excerpt_lead','scan_verified'].includes(o.status) && (mode==='leads' || o.category===mode)));
}
