// Builds Margin's Wiktionary supplement: words WordNet lacks, from kaikki.org's English extract (CC BY-SA 4.0).
// Usage: node tools/build-wiktionary.mjs <supp.jsonl from tools/wiktionary-filter.py> <out dir>
import fs from 'fs';import readline from 'readline';import {execFileSync} from 'child_process';
const [,,IN,OUT]=process.argv;
const vowels=new Set(['AA','AE','AH','AO','AW','AY','EH','ER','EY','IH','IY','OW','OY','UH','UW']);
const V={AA:'ah',AE:'a',AH:'uh',AO:'aw',AW:'ow',AY:'eye',EH:'e',ER:'ur',EY:'ay',IH:'i',IY:'ee',OW:'oh',OY:'oy',UH:'uu',UW:'oo'};
const C={CH:'ch',DH:'th',HH:'h',JH:'j',NG:'ng',SH:'sh',TH:'th',ZH:'zh',Y:'y'};
const onsets=new Set(['S T','S P','S K','P L','P R','B L','B R','T R','D R','K L','K R','G L','G R','F L','F R','TH R','S T R','S P R','S K R','S L','S N','S M','S W','K W','T W']);
function respell(arp){
  const ph=arp.split(' ');const syl=[];let cur=[],stress=[];
  const idx=ph.map((p,i)=>vowels.has(p.replace(/\d/,''))?i:-1).filter(i=>i>=0);
  if(!idx.length)return null;
  let start=0;const bounds=[];
  for(let k=0;k<idx.length-1;k++){const a=idx[k],b=idx[k+1];const cons=ph.slice(a+1,b);let cut;
    if(cons.length<=1)cut=a+1;else{cut=b-1;for(let j=a+1;j<b-1;j++){if(onsets.has(ph.slice(j,b).join(' '))){cut=j;break}}}
    bounds.push(cut);}
  let s=0;const parts=[];for(const b of [...bounds,ph.length]){parts.push(ph.slice(s,b));s=b}
  return parts.map(pp=>{let st=false;const vi=pp.findIndex(p=>vowels.has(p.replace(/\d/,'')));
    // the "eye" vowel: "eye" alone, "y" after a consonant, with a silent e when the syllable closes (dyne, kwype)
    const t=pp.map((p,k)=>{const m=p.match(/^([A-Z]+)(\d)?$/);if(m[2]==='1')st=true;const b=m[1];
      if(b==='AY'&&k===vi&&vi>0)return 'y';return V[b]||C[b]||b.toLowerCase()}).join('')+(pp[vi]&&pp[vi].startsWith('AY')&&vi>0&&vi<pp.length-1?'e':'');
    return st?t.toUpperCase():t}).join('-');
}

// ---- pronunciations for words the CMU dictionary lacks: espeak-ng (free, offline), IPA -> ARPAbet -> respelling ----
const IPA=[['aɪ','AY'],['aʊ','AW'],['ɔɪ','OY'],['eɪ','EY'],['oʊ','OW'],['əʊ','OW'],['ɑː','AA'],['ɔː','AO'],['oː','AO'],['iː','IY'],['uː','UW'],['ɜː','ER'],
 ['tʃ','CH'],['dʒ','JH'],['ɑ','AA'],['ɔ','AO'],['ɒ','AA'],['o','OW'],['i','IY'],['u','UW'],['ɜ','ER'],['ɚ','ER'],['æ','AE'],['a','AE'],['ɛ','EH'],['e','EH'],
 ['ɪ','IH'],['ᵻ','IH'],['ʊ','UH'],['ʌ','AH'],['ə','AH'],['ɐ','AH'],['θ','TH'],['ð','DH'],['ʃ','SH'],['ʒ','ZH'],['ŋ','NG'],['ɹ','R'],['r','R'],['j','Y'],
 ['ɡ','G'],['g','G'],['ɾ','T'],['x','K'],['p','P'],['b','B'],['t','T'],['d','D'],['k','K'],['f','F'],['v','V'],['s','S'],['z','Z'],['m','M'],['n','N'],['l','L'],['w','W'],['h','HH']];
const VOW=new Set(['AY','AW','OY','EY','OW','AA','AO','IY','UW','ER','AE','EH','IH','UH','AH']);
function ipaToArpa(ipa){
  ipa=ipa.replace(/\([a-z-]+\)/g,'').replace(/[ˑ.‿ʔ]/g,'').trim();
  const out=[];let stress=0,i=0;
  while(i<ipa.length){
    const c=ipa[i];
    if(c==='ˈ'){stress=1;i++;continue} if(c==='ˌ'){stress=2;i++;continue}
    if(c==='ː'||c===' '||c==='-'){i++;continue}
    if(ipa[i+1]==='̩'){out.push('AH0');const m=IPA.find(([k])=>k===c);if(m)out.push(m[1]);i+=2;continue}
    const m=IPA.find(([k])=>ipa.startsWith(k,i));
    if(!m){i++;continue}
    if(VOW.has(m[1])){out.push(m[1]+(stress||0));stress=0}else if(!(m[1]==='R'&&out.length&&out[out.length-1].startsWith('ER')))out.push(m[1]);
    i+=m[0].length;
  }
  return out.some(x=>/\d/.test(x))?out.join(' '):null;
}
function espeakAll(words){
  const res=new Map();
  for(let i=0;i<words.length;i+=2000){
    const chunk=words.slice(i,i+2000);
    const outp=execFileSync('espeak-ng',['-q','--ipa','-v','en-us','--stdin'],{input:chunk.map(w=>w.replace(/-/g,' ')+'.').join('\n'),maxBuffer:64<<20}).toString().split('\n').filter(l=>l.trim());
    if(outp.length!==chunk.length){chunk.forEach(w=>{try{res.set(w,execFileSync('espeak-ng',['-q','--ipa','-v','en-us',w.replace(/-/g,' ')]).toString().trim())}catch(e){}});continue}
    chunk.forEach((w,k)=>res.set(w,outp[k].trim()));
  }
  return res;
}

// regular inflections Margin already resolves by itself (keep only irregular redirects)
function forms(w){const out=[w],add=(suf,rep)=>{if(w.endsWith(suf)&&w.length>suf.length+1)out.push(w.slice(0,-suf.length)+rep)};
  [["ies","y"],["ses","s"],["xes","x"],["zes","z"],["ches","ch"],["shes","sh"],["men","man"],["es","e"],["es",""],["s",""],["ied","y"],["ed","e"],["ed",""],["ing","e"],["ing",""],["ier","y"],["iest","y"],["er",""],["est",""],["er","e"],["est","e"],["ily","y"],["ly",""],["ness",""],["iness","y"]].forEach(([a,b])=>add(a,b));
  const m=w.match(/^(.*?)([bcdfgklmnprstvz])\2(ed|ing|er|est)$/);if(m)out.push(m[1]+m[2]);return out}
const words=new Map();
const rl=readline.createInterface({input:fs.createReadStream(IN)});
for await (const line of rl){const e=JSON.parse(line);const cur=words.get(e.w)||{s:[],ipa:null,r:null};
  if(e.s.length){for(const s of e.s)if(cur.s.length<6&&!cur.s.some(x=>x[1]===s[1]))cur.s.push(s)}else if(e.r&&!cur.r)cur.r=e.r;
  if(!cur.ipa&&e.ipa)cur.ipa=e.ipa;words.set(e.w,cur)}
const needSay=[...words].filter(([w,v])=>v.s.length&&!v.ipa).map(([w])=>w);
const esp=espeakAll(needSay);let espN=0;
const shards=Object.create(null);let n=0,red=0,said=0;
for(const [w,v] of words){
  let rec;
  if(v.s.length){let say=null;if(v.ipa){const ipa=v.ipa.replace(/^\/|\/$|^\[|\]$/g,'').split(/,|\//)[0];const a=ipaToArpa(ipa);if(a){say=respell(a);if(say)said++}}if(!say&&esp.has(w)){const a=ipaToArpa(esp.get(w));if(a){say=respell(a);if(say)espN++}}rec=[say,v.s];n++}
  else if(v.r&&!forms(w).includes(v.r)&&words.get(v.r)?.s?.length!==undefined){rec=v.r;red++}
  else if(v.r&&!forms(w).includes(v.r)){rec=v.r;red++}
  else continue;
  const k=w.slice(0,2).replace(/[^a-z]/g,'_');(shards[k]??=Object.create(null))[w]=rec;
}
fs.mkdirSync(OUT,{recursive:true});
for(const [k,v] of Object.entries(shards))fs.writeFileSync(`${OUT}/${k}.json`,JSON.stringify(v));
console.log(n,'words,',red,'irregular forms,',said,'pronunciations from Wiktionary,',espN,'from eSpeak NG,',Object.keys(shards).length,'files');
