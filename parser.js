// Erkennt Tage und Einsatzorte in den Textzeilen eines Dienstplans.
// Läuft im Browser (globale Funktionen) und in Node (für die Tests).

const DAY=/^(Mo|Di|Mi|Do|Fr|Sa|So)\s+(\d\d)\.(\d\d)\.(\d{4})/;

// Straßennamen mit typischer Endung, z. B. „Hauptstraße 12“, „Berliner Str. 5 a“, „Lindenweg 7“.
const STREET=/(?:[A-ZÄÖÜ][\wäöüß-]*\s(?:Str\.|Straße)|[\wäöüÄÖÜß-]*(?:[Ss]tr\.|[Ss]traße|[Ss]trasse|weg|platz|allee|gasse|ring|damm))\s*\d+\s?[a-zA-Z]?\b/;

// PLZ und Ort am Zeilenende, z. B. „12345 Berlin“ oder „79098 Freiburg im Breisgau“.
const PLZ=/(?:^|[\s,])(\d{5})\s+([A-ZÄÖÜ][A-Za-zÄÖÜäöüß.\-\/ ()]*?)\s*$/;

// Andere Straßennamen direkt vor der PLZ: „Am Markt 3“, „Unter den Linden 1“, „Platz der Republik 3“.
const WORD='[A-ZÄÖÜ][\\wäöüß.\\-]*';
const LINK='(?:den|der|dem|des|am|im|an|auf|bei|zum|zur|von|vom|in|und)';
const PREFIX='(?:Am|An|Im|In|Zum|Zur|Auf|Vor|Bei|Unter|Hinter|Obere|Untere|Alte|Neue)';
const GEN=new RegExp(`((?:${PREFIX}\\s)?${WORD}(?:\\s${LINK}\\s${WORD})*\\s*\\d+\\s?[a-zA-Z]?)\\s*$`);

// Was nach dem Ort noch in der Zeile stehen kann: Telefonnummern und Uhrzeiten.
const TRAILER=/(?:\s+(?:\+?\d[\d\/ \-]{5,}|\d\d:\d\d(?:\s*-\s*\d\d:\d\d)?))+\s*$/;
const TIMES=/\d\d:\d\d(-\d\d:\d\d)?/g;
const PHONE=/\b0\d{2,5}[\/ ]?\d{4,}\b/g;

// true, wenn eine Adresse eine Straße enthält. Ohne Straße landet die Route in der Ortsmitte.
function hasStreet(addr){
  return !/^\s*\d{5}\s/.test(addr||'');
}

const clean=line=>line.replace(TRAILER,'').replace(/[\s,;]+$/,'');

function parse(lines){
  const out=[];let cur=null;
  lines.forEach((line,i)=>{
    let m=line.match(DAY);
    if(m){
      cur={label:m[1]+' '+m[2]+'.'+m[3]+'.'+m[4],iso:m[4]+'-'+m[3]+'-'+m[2],gt8:false,stops:[]};
      out.push(cur);return;
    }
    if(!cur)return;
    const l=clean(line);
    m=l.match(PLZ);
    if(!m)return;
    const before=l.slice(0,m.index);
    const s=before.match(STREET);
    let st=s?s[0].trim():'';
    if(!st){
      const rest=before.replace(TIMES,' ').replace(PHONE,' ').replace(/[\s,;]+$/,'').replace(/\s+/g,' ').trim();
      const g=rest.match(GEN);if(g)st=g[1].trim();
    }
    if(!st&&i>0&&!PLZ.test(clean(lines[i-1]))&&!DAY.test(lines[i-1])){
      const q=lines[i-1].match(STREET);if(q)st=q[0].trim();
    }
    const addr=(st?st+', ':'')+m[1]+' '+m[2].trim();
    if(cur.stops[cur.stops.length-1]!==addr)cur.stops.push(addr);
  });
  return out;
}

if(typeof module==='object'&&module.exports)module.exports={parse,hasStreet};
