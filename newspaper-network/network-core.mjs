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

export function summarize(events) {
  const cities = new Map(), edges = new Map(), titles = new Set();
  let pageCount = 0, multiCity = 0, rawCount = 0, duplicates = 0, unresolved = 0;
  for (const event of events) {
    const cityPages = new Map();
    pageCount += event.pages.length;
    rawCount += event.rawCount; duplicates += event.duplicates; unresolved += event.unresolved;
    for (const page of event.pages) {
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
      if (!edges.has(key)) edges.set(key, {key,a,b,events:[]});
      edges.get(key).events.push(event);
      for (const [x,y] of [[a,b],[b,a]]) {
        const m=cities.get(x).neighbors; m.set(y,(m.get(y)||0)+1);
      }
    }
  }
  return {events,cities,edges,pageCount,multiCity,rawCount,duplicates,unresolved,titleCount:titles.size};
}
