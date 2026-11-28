# Reads kaikki.org English JSONL on stdin; writes a compact JSONL of words WordNet lacks.
import sys, json, re, glob, os
wn=set()
for f in glob.glob(os.path.join(sys.argv[1],'*.json')):
    wn.update(json.load(open(f)).keys())
POS={'noun':'n','verb':'v','adj':'adj','adv':'adv'}
ok=re.compile(r"^[a-z][a-z'-]*[a-z]$")
out=open(sys.argv[2],'w');n=kept=0
for line in sys.stdin:
    n+=1
    try: e=json.loads(line)
    except Exception: continue
    if e.get('lang_code')!='en': continue
    w=e.get('word','')
    if not ok.match(w) or w in wn: continue
    pos=e.get('pos','')
    if pos in ('name','character','symbol','prefix','suffix','infix','interfix','punct','romanization','abbrev','contraction'): continue
    senses=[];redirect=None
    for s in e.get('senses',[]):
        tags=set(s.get('tags',[]))
        if 'form-of' in tags or 'alt-of' in tags or s.get('form_of') or s.get('alt_of'):
            fo=(s.get('form_of') or s.get('alt_of') or [{}])[0].get('word')
            if fo and not redirect: redirect=fo
            continue
        if tags & {'obsolete','misspelling','nonstandard','rare-form','archaic-spelling'}: continue
        g=(s.get('glosses') or [''])[-1].strip()
        if not g or len(g)>260: continue
        ex=[]
        for x in s.get('examples',[])[:3]:
            t=(x.get('text') or '').strip()
            if t and len(t)<220 and w[:4].lower() in t.lower():
                ref=x.get('ref') or ''
                m=re.match(r"^\s*(?:\d{3,4}[^,]*,\s*)?([^,]+)",ref)
                ex.append([t,m.group(1).strip()] if ref and m and len(m.group(1))<40 else [t])
            if len(ex)>=2: break
        syn=[y['word'] for y in s.get('synonyms',[])[:4] if ' ' not in y.get('word',' ')]
        senses.append([POS.get(pos,pos),g.rstrip('.'),ex,syn])
        if len(senses)>=4: break
    ipa=None
    for so in e.get('sounds',[]):
        if so.get('ipa') and ('US' in so.get('tags',[]) or 'General-American' in so.get('tags',[])): ipa=so['ipa'];break
    if not ipa:
        for so in e.get('sounds',[]):
            if so.get('ipa'): ipa=so['ipa'];break
    if senses or redirect:
        out.write(json.dumps({'w':w,'s':senses,'ipa':ipa,'r':redirect if not senses else None})+'\n');kept+=1
    if n%500000==0: print('read',n,'kept',kept,flush=True)
print('done read',n,'kept',kept,flush=True)
