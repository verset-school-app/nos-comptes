'use strict';
/* ---------- Outils ---------- */
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const eur=c=>(c/100).toLocaleString('fr-FR',{style:'currency',currency:'EUR',minimumFractionDigits:c%100?2:0,maximumFractionDigits:2});
const pad=n=>String(n).padStart(2,'0'),iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()),today=()=>iso(new Date());
const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(9)),b=>b.toString(36).padStart(2,'0')).join('');
const norm=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/œ/g,'oe').replace(/[^a-z0-9]+/g,' ').trim();
const cents=s=>{let t=String(s).replace(/[\s\u00a0\u202f€]/g,'').replace(',','.');return /^\d+(\.\d{0,2})?$/.test(t)?Math.round(parseFloat(t)*100):0};
const shift=(m,n)=>{const[y,k]=m.split('-').map(Number),d=new Date(y,k-1+n,1);return d.getFullYear()+'-'+pad(d.getMonth()+1)};
const mlabel=(m,o={month:'long',year:'numeric'})=>new Date(m+'-15T12:00').toLocaleDateString('fr-FR',o);
const ls={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch{}}};

/* ---------- Données de départ ---------- */
// Couleurs des billets : 5, 10, 20, 50, 100, 200, 500
const COL=['#5d6978','#b23b33','#2a62a5','#b4560f','#2f7a4a','#86680c','#74479a'];
const SEED=[
 ['maison','Maison',2,'d',[['loyer','Loyer ou crédit','🏠','loyer credit immobilier hypotheque'],['energie','Énergie et eau','💡','edf engie electricite gaz eau veolia chauffage'],['telecom','Internet et téléphone','📱','internet telephone forfait box orange sfr free bouygues sosh'],['assur','Assurances','🛡️','assurance mutuelle maif macif axa matmut'],['equip','Équipement','🛋️','meuble ikea action bricolage leroy merlin castorama electromenager vaisselle']]],
 ['quotidien','Quotidien',3,'d',[['courses','Courses','🛒','courses supermarche leclerc carrefour lidl aldi auchan intermarche super u monoprix casino boulangerie pain boucherie marche epicerie viande legumes picard'],['transport','Transport','🚗','essence carburant gasoil diesel train sncf bus metro navigo ticket peage parking garage uber taxi pneu'],['sante','Santé','💊','pharmacie medecin docteur dentiste medicament kine ophtalmo'],['resto','Restaurants','🍽️','resto restaurant mcdo macdo mcdonald kfc burger kebab pizza sushi cafe tacos deliveroo ubereats']]],
 ['famille','Famille',4,'d',[['enfants','Enfants','🧸','bebe couches lait creche nounou ecole cantine enfant jouet poussette biberon'],['vetements','Vêtements','👕','vetement chaussures chaussure pull pantalon robe zara kiabi hm vinted'],['loisirs','Loisirs et sport','⚽','cinema netflix spotify sport foot football salle sortie vacances livre jeu abonnement concert'],['cadeaux','Cadeaux','🎁','cadeau anniversaire noel fleurs'],['dons','Dons','🤝','don dons offrande association dime'],['divers','Divers','📦','divers amazon coiffeur banque frais']]],
 ['entrees',"Entrées d'argent",0,'r',[['salaire','Salaire','💼','salaire paie paye prime'],['aides','Aides et allocations','🏛️','caf allocation apl aide chomage'],['ventes','Ventes et extras','🏷️','vente vendu extra mission client'],['rembours','Remboursements','↩️','remboursement rembourse remboursé'],['autres','Autres entrées','➕','virement recu']]]
];
const KW={};
function seed(){const o={};SEED.forEach(([id,n,c,k,cats],i)=>{o['s-'+id]={id:'s-'+id,t:'sec',n,c,k,o:i,u:1};cats.forEach(([ci,cn,e],j)=>o['c-'+ci]={id:'c-'+ci,t:'cat',n:cn,e,s:'s-'+id,o:j,b:0,u:1})});return o}
SEED.forEach(s=>s[4].forEach(c=>KW['c-'+c[0]]=[...norm(c[3]).split(' '),...(c[0]=='courses'?['super u']:[])]));

/* ---------- Stockage : IndexedDB, chaque opération est une fiche ---------- */
let R={},dirty=new Set(),dbh=null,demo=ls.get('nc-demo')=='1',me=ls.get('nc-me')||'a',code=ls.get('nc-code')||'';
const idb=()=>new Promise((ok,ko)=>{const r=indexedDB.open('nos-comptes',1);r.onupgradeneeded=()=>{r.result.createObjectStore('r',{keyPath:'id'});r.result.createObjectStore('d')};r.onsuccess=()=>ok(r.result);r.onerror=()=>ko(r.error)});
const rq=r=>new Promise((ok,ko)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>ko(r.error)});
async function load(){
 R={};dirty=new Set();
 if(demo){R=demoData();return}
 try{dbh=dbh||await idb();const t=dbh.transaction(['r','d']);const[a,d]=await Promise.all([rq(t.objectStore('r').getAll()),rq(t.objectStore('d').getAllKeys())]);a.forEach(x=>R[x.id]=x);dirty=new Set(d)}catch(e){dbh=null;console.warn('stockage',e)}
}
let warned=false;
function persist(rows,mark){if(demo)return;if(!dbh){if(!warned){warned=true;toast("Ce navigateur n'enregistre pas les données. Ouvrez l'appli dans Chrome ou Safari.")}return}
 const t=dbh.transaction(['r','d'],'readwrite');rows.forEach(x=>{t.objectStore('r').put(x);if(mark)t.objectStore('d').put(1,x.id)});t.onabort=()=>toast("Enregistrement impossible : la mémoire du téléphone est peut-être pleine.")}
function put(...rows){rows=rows.map(x=>{const old=R[x.id];const n={...old,...x,u:Math.max(Date.now(),(old?.u||0)+1)};R[n.id]=n;dirty.add(n.id);return n});persist(rows,true);later();return rows}
function sys(rows){rows.forEach(x=>{R[x.id]=x;dirty.add(x.id)});persist(rows,true)}
const del=(...ids)=>put(...ids.map(id=>({id,d:1})));
const all=t=>Object.values(R).filter(x=>x.t==t&&!x.d);
const secs=()=>all('sec').sort((a,b)=>a.o-b.o),cats=s=>all('cat').filter(c=>!s||c.s==s).sort((a,b)=>a.o-b.o);
const cat=id=>{const c=R[id];return c&&!c.d?c:null},secOf=c=>c&&R[c.s]&&!R[c.s].d?R[c.s]:null,colr=c=>COL[secOf(c)?.c??0];
const ops=m=>all('op').filter(o=>!m||o.dt.slice(0,7)==m).sort((a,b)=>b.dt.localeCompare(a.dt)||b.u-a.u);
const sum=(l,f)=>l.reduce((s,o)=>f(o)?s+o.a:s,0);
const names=()=>({a:R.set?.a||'Moi',b:R.set?.b||'Mon conjoint',c:'Ensemble'});

/* ---------- Charges et revenus mensuels ---------- */
function recurring(){const out=[],now=today();all('rec').forEach(r=>{for(let m=r.from;m<=now.slice(0,7);m=shift(m,1)){const[y,k]=m.split('-').map(Number),dt=m+'-'+pad(Math.min(r.day,new Date(y,k,0).getDate())),id='r-'+r.id+'-'+m;if(dt<=now&&!R[id])out.push({id,t:'op',k:r.k,a:r.a,c:r.c,g:r.g||'',n:r.n,w:r.w,dt,r:r.id,u:2})}});if(out.length){sys(out);later()}}

/* ---------- Comprendre une phrase ---------- */
function guessCat(txt,k){const n=' '+norm(txt)+' ',words=n.trim().split(' ');
 const ok=id=>{const c=cat(id);return c&&(!k||secOf(c)?.k==k)};
 for(const w of words){const l=R['kw-'+w];if(l&&!l.d&&ok(l.c))return l.c}
 let best=null,len=0;
 for(const c of cats()){if(!ok(c.id))continue;for(const w of[norm(c.n),...norm(c.n).split(' ').filter(x=>x.length>3),...(KW[c.id]||[])])if(w.length>len&&(n.includes(' '+w+' ')||n.includes(' '+w+'s ')))best=c.id,len=w.length}
 return best}
function parse(txt){let s=' '+txt+' ',dt=today(),d=new Date();
 const cut=(re,f)=>{const m=s.match(re);if(m){const r=f(m);if(r!==false){s=s.replace(m[0],' ');dt=r}}};
 const back=n=>iso(new Date(d.getFullYear(),d.getMonth(),d.getDate()-n));
 cut(/\savant[- ]hier(?=\s)/i,()=>back(2));cut(/\shier(?=\s)/i,()=>back(1));cut(/\saujourd'?’?hui(?=\s)/i,()=>today());
 cut(/\s(?:le )?(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?=\s)/,m=>{let y=m[3]?+(m[3].length==2?'20'+m[3]:m[3]):d.getFullYear();let x=new Date(y,m[2]-1,+m[1]);if(x.getMonth()!=m[2]-1)return false;if(!m[3]&&x>d)x=new Date(y-1,m[2]-1,+m[1]);return iso(x)});
 cut(/\sle (\d{1,2})(?=\s)(?!\s*(?:€|euro))/i,m=>{let x=new Date(d.getFullYear(),d.getMonth(),+m[1]);if(+m[1]<1||x.getDate()!=+m[1])return false;if(x>d)x=new Date(d.getFullYear(),d.getMonth()-1,+m[1]);return x.getDate()==+m[1]?iso(x):false});
 const found=[...s.matchAll(/(?<![\w,.])(\+?)(\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+)(?:(?:[.,]|\s?€|\s?euros?\s)(\d{1,2})(?!\d))?(\s?(?:€|euros?|eur)(?!\w))?(?![\w])/gi)].map(m=>({raw:m[0],plus:m[1],a:+m[2].replace(/\D/g,'')*100+(m[3]?+m[3].padEnd(2,'0'):0),p:(m[4]||/€|euro/i.test(m[0])?2:0)+(m[3]?1:0)})).sort((a,b)=>b.p-a.p||b.a-a.a);
 const f=found[0];if(f)s=s.replace(f.raw,' ');
 let note=s.replace(/\s+/g,' ').trim().replace(/^((de|d'|pour|en|à|chez|j'ai (dépensé|payé))\s+)+/i,'').replace(/\s+(de|pour|à|chez)$/i,'');
 let c=guessCat(note,f?.plus?'r':null);const k=f?.plus?'r':c?secOf(cat(c))?.k||'d':'d';if(!c)c=cat(k=='r'?'c-autres':'c-divers')?.id||'';
 return{a:f?.a||0,c,k,n:note.charAt(0).toUpperCase()+note.slice(1),dt}}
function learn(note,c){if(!note||!c||guessCat(note)==c)return;const stop='pour avec chez dans les des une mon mes ses sur aux'.split(' ');const w=norm(note).split(' ').filter(x=>x.length>2&&!/^\d+$/.test(x)&&!stop.includes(x))[0];if(w)put({id:'kw-'+w,t:'kw',c,d:0})}

/* ---------- Affichage ---------- */
let view='mois',month=today().slice(0,7),q='',fcat='';
const opRow=o=>{const c=cat(o.c),g=R[o.g];const name=o.k=='g'?(g&&!g.d?g.n:'Épargne'):c?c.n:'Sans catégorie';
 return`<button class="op" data-a="edit" data-id="${esc(o.id)}"><span class="e">${esc(o.k=='g'?(g&&!g.d&&g.e||'🐷'):c?.e||'❔')}</span><span class="t">${esc(o.n||name)}<small>${o.n?esc(name)+', ':''}${esc(names()[o.w]||'')}${o.r?', chaque mois':''}</small></span><span class="num ${o.k=='r'?'in':''}">${o.k=='r'?'+ ':''}${eur(o.a)}</span></button>`};
const dayName=d=>d==today()?"Aujourd'hui":new Date(d+'T12:00').toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'}).replace(/^./,x=>x.toUpperCase());
function envelope(c,l,color){const s=sum(l,o=>o.k=='d'&&o.c==c.id),r=c.b-s,p=c.b?Math.max(0,Math.min(1,r/c.b)):0;
 return`<button class="env ${c.b&&r<0?'over':''}" style="--c:${color};--p:${p}" data-a="env" data-id="${esc(c.id)}">${c.b&&r>0?'<i class="bill"></i>':''}<span class="body"><b>${esc(c.e)} ${esc(c.n)}</b><small>${c.b?r>=0?`reste ${eur(r)}<br>sur ${eur(c.b)}`:`dépassé de ${eur(-r)}<br>sur ${eur(c.b)}`:s?`${eur(s)} dépensés`:'rien ce mois-ci'}</small></span></button>`}
function render(){
 document.body.dataset.v=view;$('demo').hidden=!demo;
 document.querySelectorAll('nav [data-v]').forEach(b=>b.dataset.v==view?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
 $('mname').textContent=mlabel(month).replace(/^./,x=>x.toUpperCase());
 const l=ops(month),inn=sum(l,o=>o.k=='r'),out=sum(l,o=>o.k=='d'),sav=sum(l,o=>o.k=='g');
 $('sum').innerHTML=`<p>${inn-out-sav<0?'Il manque':'Il vous reste'}</p><p class="left num">${eur(Math.abs(inn-out-sav))}</p><p class="inout"><span>Entré <b class="num">${eur(inn)}</b></span><span>Dépensé <b class="num">${eur(out)}</b></span>${sav?`<span>Épargné <b class="num">${eur(sav)}</b></span>`:''}</p>`;
 $('sum').insertAdjacentHTML('beforeend',outlook(inn-out-sav,inn));paintFreq();
 $('main').innerHTML=({mois:vMois,ops:vOps,bilan:vBilan,reg:vReg,start:vStart})[view](l,inn,out)}
// Ce qui doit encore tomber ce mois-ci (loyer, salaire…), pour ne pas dépenser l'argent des charges.
function outlook(left,inn){const now=today(),m=now.slice(0,7);if(month!=m)return'';const w=all('rec').filter(r=>r.from<=m&&!R['r-'+r.id+'-'+m]),o=sum(w,r=>r.k!='r'),i=sum(w,r=>r.k=='r');if(!inn&&!i)return'';
 const[y,k]=m.split('-').map(Number),days=new Date(y,k,0).getDate()-now.slice(8)+1,free=left+i-o,bits=[o&&eur(o)+' de charges',i&&eur(i)+" d'entrées"].filter(Boolean);
 if(!bits.length&&(free<=0||days<7))return'';return`<p class="look">${bits.length?'Encore à venir : '+bits.join(' et ')+'. ':''}${bits.length?(free>=0?`Après ça, il vous restera ${eur(free)}. `:`Il manquera ${eur(-free)}.`):''}${free>0&&days>6?`Cela fait environ <b class="num">${eur(Math.floor(free/days/100)*100)}</b> par jour jusqu'à la fin du mois.`:''}</p>`}
// Les dépenses notées souvent deviennent des boutons : il ne reste que le montant à taper.
function paintFreq(){const lim=new Date();lim.setDate(lim.getDate()-27);const d=iso(lim),n={};all('op').forEach(o=>{if(o.k=='d'&&!o.r&&o.dt>=d&&o.n&&!/\d/.test(o.n)){const k=norm(o.n);(n[k]=n[k]||{c:0,n:o.n}).c++}});
 $('freq').innerHTML=Object.values(n).filter(x=>x.c>1).sort((a,b)=>b.c-a.c).slice(0,3).map(x=>`<button type="button" data-a="freq" data-n="${esc(x.n)}">${esc(x.n)}</button>`).join('')}
let showAll=false;
function vMois(l){
 const live=c=>c.b||l.some(o=>o.c==c.id&&o.k=='d'),dc=cats().filter(c=>secOf(c)?.k=='d'),idle=dc.filter(c=>!live(c)).length,fresh=idle==dc.length,every=showAll||fresh;
 const known=new Set(cats().map(c=>c.id)),orphan=sum(l,o=>o.k=='d'&&!known.has(o.c)),anyB=cats().some(c=>c.b);
 return(anyB?'':`<section><h2>Donnez un budget à vos enveloppes</h2><p class="soft">Touchez une enveloppe et indiquez le montant du mois. Un billet en dépasse et descend au fil des dépenses.</p></section>`)
 +secs().filter(s=>s.k=='d').map(s=>{const cs=cats(s.id).filter(c=>every||live(c));if(!cs.length&&cats(s.id).length)return'';const b=cs.reduce((x,c)=>x+c.b,0),d=sum(l,o=>o.k=='d'&&cs.some(c=>c.id==o.c));return`<section><div class="sh"><h2>${esc(s.n)}</h2><span class="soft num">${eur(d)}${b?' sur '+eur(b):''}</span></div><div class="envs">${cs.map(c=>envelope(c,l,COL[s.c])).join('')}</div>${cs.length?'':`<button class="link" data-a="cat" data-s="${esc(s.id)}">Ajouter une catégorie</button>`}</section>`}).join('')
 +(idle&&!fresh?`<section><button class="btn alt" data-a="allEnv">${showAll?'Masquer les enveloppes vides':idle>1?`Voir les ${idle} enveloppes vides`:"Voir l'enveloppe vide"}</button></section>`:'')
 +(orphan?`<section><p>Sans catégorie : <b class="num">${eur(orphan)}</b>. <button class="link" data-a="orphans">Les ranger</button></p></section>`:'')
 +`<section><div class="sh"><h2>Nos projets</h2><button class="link" data-a="goal">Ajouter un projet</button></div>${all('goal').map(g=>{const v=g.s0+sum(ops(),o=>o.k=='g'&&o.g==g.id),p=Math.min(100,g.a?v/g.a*100:0);return`<button class="goal" data-a="goalOpen" data-id="${esc(g.id)}"><span class="gl"><b>${esc(g.e)} ${esc(g.n)}</b><span class="num">${eur(v)} sur ${eur(g.a)}</span></span><span class="bar"><i style="width:${p}%"></i></span></button>`}).join('')||'<p class="soft">Vacances, voiture, imprévus : fixez un montant et mettez de côté petit à petit.</p>'}</section>
 <section><div class="sh"><h2>Dernières opérations</h2>${l.length?'<button class="link" data-a="go" data-v="ops">Tout voir</button>':''}</div>${l.length?`<div class="list">${l.slice(0,5).map(opRow).join('')}</div>`:'<p class="soft">Rien de noté ce mois-ci. Écrivez par exemple « 12 pizza » en haut de l\'écran.</p>'}</section>`}
function opsList(l){const n=norm(q);l=l.filter(o=>(!fcat||(fcat=='?'?!cat(o.c)&&o.k!='g':o.c==fcat))&&(!n||norm([o.n,cat(o.c)?.n,R[o.g]?.n,names()[o.w],o.a/100].join(' ')).includes(n)));
 let d='';return l.map(o=>{let h='';if(o.dt!=d){d=o.dt;h=`<div class="day"><span>${dayName(d)}</span></div>`}return h+opRow(o)}).join('')||`<p class="soft" style="margin-top:20px">${n||fcat?'Aucune opération ne correspond.':'Rien de noté ce mois-ci. Touchez + pour commencer.'}</p>`}
function vOps(l){return`<input class="inp" id="search" type="search" placeholder="Chercher : Leclerc, essence…" aria-label="Chercher une opération" value="${esc(q)}">
 <select class="inp" id="fcat" aria-label="Filtrer par catégorie"><option value="">Toutes les catégories</option>${cats().map(c=>`<option value="${esc(c.id)}" ${fcat==c.id?'selected':''}>${esc(c.e)} ${esc(c.n)}</option>`).join('')}<option value="?" ${fcat=='?'?'selected':''}>Sans catégorie</option></select><div id="opl">${opsList(l)}</div>`}
function vBilan(l,inn,out){
 const prev=ops(shift(month,-1)),rows=cats().filter(c=>secOf(c)?.k=='d').map(c=>({c,v:sum(l,o=>o.k=='d'&&o.c==c.id),p:sum(prev,o=>o.k=='d'&&o.c==c.id)})),top=rows.filter(r=>r.v).sort((a,b)=>b.v-a.v),mx=top[0]?.v||1;
 const ms=[-5,-4,-3,-2,-1,0].map(n=>shift(month,n)).map(m=>{const x=ops(m);return{m,i:sum(x,o=>o.k=='r'),o:sum(x,o=>o.k=='d')}}),M=Math.max(1,...ms.flatMap(x=>[x.i,x.o])),N=names();
 const same=month==today().slice(0,7),diff=rows.map(r=>({...r,d:r.v-r.p})).filter(r=>r.d>0&&r.p).sort((a,b)=>b.d-a.d)[0],over=rows.filter(r=>r.c.b&&r.v>r.c.b);
 const say=[];if(out>inn&&inn)say.push(`Vous avez dépensé ${eur(out-inn)} de plus que ce qui est entré.`);else if(inn&&!same)say.push(`Il est resté ${eur(inn-out)} avant épargne, soit ${Math.round((inn-out)/inn*100)} % de vos entrées.`);
 if(over.length)say.push(`Budget dépassé : ${over.map(r=>r.c.n+' (+'+eur(r.v-r.c.b)+')').join(', ')}.`);if(diff)say.push(`${diff.c.n} : ${eur(diff.d)} de plus que le mois d'avant${same?', et le mois n\'est pas fini':''}.`);
 return(say.length?`<section><h2>À retenir</h2>${say.map(s=>`<p style="margin-top:6px">${esc(s)}</p>`).join('')}</section>`:'')
 +`<section><h2>Où part l'argent</h2>${top.map(r=>`<div class="goal" style="--c:${colr(r.c)}"><span class="gl"><span>${esc(r.c.e)} ${esc(r.c.n)}</span><b class="num">${eur(r.v)}</b></span><span class="bar"><i style="width:${r.v/mx*100}%"></i></span></div>`).join('')||'<p class="soft">Aucune dépense ce mois-ci.</p>'}</section>
 <section><h2>Sur six mois</h2><div class="cols">${ms.map(x=>`<div title="${esc(mlabel(x.m))} : entré ${eur(x.i)}, dépensé ${eur(x.o)}"><i style="height:${x.i/M*100}%;background:#2f8f58"></i><i style="height:${x.o/M*100}%;background:#d9722b"></i><span>${esc(mlabel(x.m,{month:'short'}))}</span></div>`).join('')}</div><p class="key"><span><i style="background:#2f8f58"></i>Entré</span><span><i style="background:#d9722b"></i>Dépensé</span></p></section>
 <section><h2>Qui a payé</h2>${['a','b','c'].map(w=>`<div class="row"><span>${esc(N[w])}</span><b class="num">${eur(sum(l,o=>o.k=='d'&&o.w==w))}</b></div>`).join('')}</section>`}
function syncText(){if(demo)return"Désactivé pendant l'exemple.";if(!CLOUD.url)return"Pas encore activé : pour l'instant, les comptes restent sur ce téléphone.";if(!code)return'Reliez vos deux téléphones pour voir les mêmes comptes.';if(!navigator.onLine)return`Hors ligne. ${dirty.size?dirty.size+' modification'+(dirty.size>1?'s partiront':' partira')+' au retour du réseau.':'Tout est à jour.'}`;if(syncErr)return'Le partage ne répond pas. Vos notes sont gardées ici et seront renvoyées automatiquement.';return dirty.size?'Envoi en cours…':'Vos deux téléphones sont à jour.'}
let installEvt=null;const standalone=()=>matchMedia('(display-mode:standalone)').matches||navigator.standalone;
function vReg(){const N=names(),ios=/iPhone|iPad/.test(navigator.userAgent);return`
 ${standalone()||window.claude?'':`<section><h2>Mettre l'appli sur l'écran d'accueil</h2>${installEvt?'<button class="btn" data-a="install">Installer Nos Comptes</button>':`<p class="soft">${ios?'Dans Safari, touchez Partager puis « Sur l\'écran d\'accueil ».':'Dans Chrome, ouvrez le menu ⋮ puis « Ajouter à l\'écran d\'accueil » ou « Installer l\'application ».'}</p>`}</section>`}
 <section><h2>À deux</h2><p class="soft" id="syn">${syncText()}</p>${CLOUD.url&&!demo?(code?'<button class="btn alt" data-a="invite">Inviter ou relier un autre téléphone</button>':'<button class="btn" data-a="invite">Partager nos comptes</button><button class="btn alt" data-a="join">J\'ai reçu un code</button>'):''}
 <div class="two"><label class="f">Prénom 1<input id="na" data-set="a" value="${esc(N.a)}"></label><label class="f">Prénom 2<input id="nb" data-set="b" value="${esc(N.b)}"></label></div>
 <p class="f">Ce téléphone est celui de</p><div class="seg">${['a','b'].map(w=>`<button data-a="me" data-w="${w}" aria-pressed="${me==w}">${esc(N[w])}</button>`).join('')}</div></section>
 <section><div class="sh"><h2>Sections et catégories</h2><button class="link" data-a="sec">Ajouter une section</button></div>${secs().map(s=>`<div class="secbar" style="--c:${COL[s.c]}"><span>${esc(s.n)}</span><button data-a="sec" data-id="${esc(s.id)}">Modifier</button></div>${cats(s.id).map(c=>`<button class="row" data-a="cat" data-id="${esc(c.id)}"><span>${esc(c.e)} ${esc(c.n)}</span><span class="soft num">${c.b?eur(c.b)+' par mois':''}</span></button>`).join('')}<button class="link" data-a="cat" data-s="${esc(s.id)}">Ajouter une catégorie</button>`).join('')}</section>
 <section><h2>Chaque mois, automatiquement</h2>${all('rec').map(r=>`<button class="row" data-a="rec" data-id="${esc(r.id)}"><span>${esc(r.n||cat(r.c)?.n||'Épargne')}<br><small class="soft">le ${r.day} du mois</small></span><b class="num ${r.k=='r'?'in':''}">${r.k=='r'?'+ ':''}${eur(r.a)}</b></button>`).join('')||'<p class="soft">Loyer, salaire, abonnements : ajoutez l\'opération avec + et cochez « Répéter chaque mois ».</p>'}</section>
 <section><h2>Sauvegarde</h2>${demo||window.claude?'<p class="soft">Disponible dans l\'appli installée, avec vos vraies données.</p>':`<button class="btn alt" data-a="backup">Télécharger une sauvegarde</button><button class="btn alt" data-a="csv">Exporter les opérations pour Excel</button><label class="btn alt" style="display:grid;place-content:center" tabindex="0">Restaurer une sauvegarde<input id="restore" type="file" accept=".json,application/json" hidden></label><button class="btn del" data-a="wipe">Effacer les comptes de ce téléphone</button>`}</section>`}
function vStart(){const inv=pendingCode;return`<div class="start"><div class="envs">${[['🛒','Courses','reste 180 €',3,.65],['🧸','Enfants','reste 45 €',4,.3]].map(([e,n,t,c,p])=>`<div class="env" style="--c:${COL[c]};--p:${p}"><i class="bill"></i><span class="body"><b>${e} ${n}</b><small>${t}</small></span></div>`).join('')}</div>
 <h2>Le budget de la maison, à deux</h2><p>Notez « 45 courses » : l'appli range la dépense et vous montre ce qu'il reste. Avec ou sans réseau.</p>
 ${inv?'<button class="btn" data-a="joinGo">Rejoindre les comptes partagés</button>':`<form id="begin"><div class="two"><label class="f">Votre prénom<input id="sa" required maxlength="30"></label><label class="f">Prénom de votre conjoint<input id="sb" required maxlength="30"></label></div><button class="btn">Commencer</button></form>${CLOUD.url?'<button class="btn alt" data-a="join">J\'ai reçu un code</button>':''}<button class="btn alt" data-a="startDemo">Voir avec un exemple</button>`}</div>`}

/* ---------- Fenêtres ---------- */
const sheet=$('sheet');let F=null;
const head=t=>`<div class="sh"><h2>${esc(t)}</h2><button class="x" type="button" data-a="close" aria-label="Fermer">×</button></div>`;
function open(html){sheet.innerHTML=html;if(!sheet.open)sheet.showModal();sheet.scrollTop=0}
const close=()=>sheet.open&&sheet.close();
sheet.addEventListener('click',e=>{if(e.target==sheet)close()});
const val=c=>c?String(c/100).replace('.',','):'';
function opSheet(o,isNew){F={kind:'op',isNew,o:{...o},touched:!isNew};const N=names(),gs=all('goal');
 open(`<form id="sf">${head(isNew?'Nouvelle opération':"Modifier l'opération")}
 <div class="seg" id="k">${[['d','Dépense'],['r','Entrée'],...(gs.length?[['g','Épargne']]:[])].map(([k,t])=>`<button type="button" data-a="k" data-k="${k}">${t}</button>`).join('')}</div>
 <input class="amt num" id="amt" inputmode="decimal" placeholder="0,00" aria-label="Montant en euros" value="${val(o.a)}">
 <label class="f">Quoi ? (facultatif)<input id="note" maxlength="80" value="${esc(o.n)}" placeholder="Leclerc, pharmacie, salaire…"></label><div id="cs"></div>
 <div class="two"><label class="f">Date<input id="dt" type="date" value="${o.dt}" required></label><label class="f">Qui<select id="who">${['a','b','c'].map(w=>`<option value="${w}" ${o.w==w?'selected':''}>${esc(N[w])}</option>`).join('')}</select></label></div>
 ${isNew?'<label class="chk"><input type="checkbox" id="rep"> Répéter chaque mois</label>':''}<p class="bad" id="err" role="alert"></p><button class="btn">${isNew?'Ajouter':'Enregistrer'}</button>${isNew?'':'<button type="button" class="btn del" data-a="delOp">Supprimer</button>'}</form>`);paintCats();if(isNew&&!o.a)$('amt').focus()}
function paintCats(){const o=F.o;document.querySelectorAll('#k button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.k==o.k));
 $('cs').innerHTML=o.k=='g'?`<p class="cg">Projet</p><div class="cats" style="--c:${COL[4]}">${all('goal').map(g=>`<button type="button" data-a="g" data-id="${esc(g.id)}" aria-pressed="${o.g==g.id}">${esc(g.e)} ${esc(g.n)}</button>`).join('')}</div>`:secs().filter(s=>s.k==o.k).map(s=>`<p class="cg">${esc(s.n)}</p><div class="cats" style="--c:${COL[s.c]}">${cats(s.id).map(c=>`<button type="button" data-a="c" data-id="${esc(c.id)}" aria-pressed="${o.c==c.id}">${esc(c.e)} ${esc(c.n)}</button>`).join('')}</div>`).join('')}
const blank=x=>({id:uid(),t:'op',k:'d',a:0,c:'',g:'',n:'',w:me,dt:month==today().slice(0,7)?today():month+'-01',...x});
function avg(c){const ms=[1,2,3].map(n=>shift(today().slice(0,7),-n)).filter(m=>ops(m).length);if(!ms.length)return'';const v=Math.round(ms.reduce((t,m)=>t+sum(ops(m),o=>o.k=='d'&&o.c==c.id),0)/ms.length/100);return v?`<button type="button" class="link" data-a="useAvg" data-v="${v}">Vous dépensez environ ${eur(v*100)} par mois. Utiliser ce montant</button>`:''}
function catSheet(id,s){const c=id?R[id]:{id:'c-'+uid(),t:'cat',n:'',e:'🏷️',s,o:99,b:0};F={kind:'cat',o:c};const inc=R[c.s]?.k=='r';
 open(`<form id="sf">${head(id?'Modifier la catégorie':'Nouvelle catégorie')}<div class="two" style="grid-template-columns:84px 1fr"><label class="f">Icône<input id="ce" value="${esc(c.e)}" maxlength="8"></label><label class="f">Nom<input id="cn" value="${esc(c.n)}" required maxlength="30"></label></div>
 ${inc?'':`<label class="f">Budget par mois, en euros (facultatif)<input id="cb" inputmode="decimal" value="${val(c.b)}" placeholder="Pas de budget"></label>${avg(c)}`}
 <label class="f">Section<select id="cs2">${secs().filter(x=>x.k==(R[c.s]?.k||'d')).map(x=>`<option value="${esc(x.id)}" ${x.id==c.s?'selected':''}>${esc(x.n)}</option>`).join('')}</select></label><p class="bad" id="err" role="alert"></p><button class="btn">${id?'Enregistrer':'Ajouter la catégorie'}</button>${id?'<button type="button" class="btn del" data-a="delCat">Supprimer la catégorie</button>':''}</form>`)}
function secSheet(id){const s=id?R[id]:{id:'s-'+uid(),t:'sec',n:'',c:6,k:'d',o:Math.max(0,...secs().map(x=>x.o))+1};F={kind:'sec',o:{...s}};
 open(`<form id="sf">${head(id?'Modifier la section':'Nouvelle section')}<label class="f">Nom<input id="cn" value="${esc(s.n)}" required maxlength="30" placeholder="Ex. : Voiture, Projets pro…"></label>${id?'':`<p class="f">Elle regroupe</p><div class="seg"><button type="button" data-a="sk" data-k="d" aria-pressed="true">Des dépenses</button><button type="button" data-a="sk" data-k="r" aria-pressed="false">Des entrées</button></div>`}
 <p class="f">Couleur</p><div class="sw">${COL.map((c,i)=>`<button type="button" data-a="sc" data-c="${i}" style="--c:${c}" aria-label="Couleur ${i+1}" aria-pressed="${s.c==i}"></button>`).join('')}</div><button class="btn">${id?'Enregistrer':'Ajouter la section'}</button>${id?`<button type="button" class="btn alt" data-a="up">Monter dans la liste</button><button type="button" class="btn del" data-a="delSec">Supprimer la section</button>`:''}</form>`)}
function goalSheet(id){const g=id?R[id]:{id:'g-'+uid(),t:'goal',n:'',e:'🏖️',a:0,s0:0};F={kind:'goal',o:g};
 open(`<form id="sf">${head(id?'Modifier le projet':'Nouveau projet')}<div class="two" style="grid-template-columns:84px 1fr"><label class="f">Icône<input id="ce" value="${esc(g.e)}" maxlength="8"></label><label class="f">Nom<input id="cn" value="${esc(g.n)}" required maxlength="30" placeholder="Vacances d'été"></label></div><label class="f">Montant à atteindre, en euros<input id="cb" inputmode="decimal" value="${val(g.a)}" required></label><label class="f">Déjà de côté, en euros<input id="c0" inputmode="decimal" value="${val(g.s0)}" placeholder="0"></label><p class="bad" id="err" role="alert"></p><button class="btn">${id?'Enregistrer':'Ajouter le projet'}</button>${id?'<button type="button" class="btn del" data-a="delGoal">Supprimer le projet</button>':''}</form>`)}
function recSheet(id){const r=R[id];F={kind:'rec',o:r};open(`<form id="sf">${head('Opération mensuelle')}<p>${esc(r.n||cat(r.c)?.n||'')}</p><div class="two"><label class="f">Montant, en euros<input id="cb" inputmode="decimal" value="${val(r.a)}"></label><label class="f">Jour du mois<input id="rd" type="number" min="1" max="31" value="${r.day}"></label></div><p class="soft" style="margin-top:8px">Le changement vaut pour les prochains mois.</p><p class="bad" id="err" role="alert"></p><button class="btn">Enregistrer</button><button type="button" class="btn del" data-a="delRec">Arrêter la répétition</button></form>`)}
function ask(title,txt,label,fn){F={fn};open(`${head(title)}<p>${esc(txt)}</p><button class="btn" data-a="yes">${esc(label)}</button><button class="btn alt" data-a="close">Annuler</button>`)}
let tt;function toast(msg,label,fn){const t=$('toast');t.innerHTML=`<span>${esc(msg)}</span>${label?`<button>${esc(label)}</button>`:''}`;t.hidden=false;if(label)t.querySelector('button').onclick=()=>{t.hidden=true;fn()};clearTimeout(tt);tt=setTimeout(()=>t.hidden=true,label?6500:4000)}
function delUndo(msg,ids){const old=ids.map(i=>({...R[i]}));del(...ids);close();render();toast(msg,'Annuler',()=>{put(...old.map(o=>({...o,d:0})));render()})}

/* ---------- Actions ---------- */
const A={
 prev(){month=shift(month,-1);render()},next(){month=shift(month,1);render()},
 go(b){view=b.dataset.v;q=fcat='';render();scrollTo(0,0)},add(){opSheet(blank(),true)},close,
 allEnv(){showAll=!showAll;render()},freq(b){const i=$('q');i.value=' '+b.dataset.n;i.focus();i.setSelectionRange(0,0)},useAvg(b){$('cb').value=b.dataset.v},
 edit(b){opSheet(R[b.dataset.id])},
 k(b){F.o.k=b.dataset.k;F.o.c='';F.touched=false;if(F.o.k=='g')F.o.g=F.o.g||all('goal')[0]?.id;else F.o.c=guessCat($('note').value,F.o.k)||'';paintCats()},
 c(b){F.o.c=b.dataset.id;F.touched=true;paintCats()},g(b){F.o.g=b.dataset.id;paintCats()},
 delOp(){delUndo('Opération supprimée',[F.o.id])},
 env(b){const c=R[b.dataset.id],l=ops(month).filter(o=>o.c==c.id);F={o:c};open(`${head(c.e+' '+c.n)}<button class="btn" data-a="addIn" data-id="${esc(c.id)}">Noter une dépense</button><button class="btn alt" data-a="cat" data-id="${esc(c.id)}">${c.b?'Changer le budget ('+eur(c.b)+')':'Fixer un budget'}</button><div style="margin-top:16px">${l.length?`<div class="list">${l.map(opRow).join('')}</div>`:'<p class="soft">Rien ce mois-ci.</p>'}</div>`)},
 addIn(b){opSheet(blank({c:b.dataset.id}),true);F.touched=true},
 cat(b){catSheet(b.dataset.id,b.dataset.s)},sec(b){secSheet(b.dataset.id)},goal(){goalSheet()},rec(b){recSheet(b.dataset.id)},
 sk(b){F.o.k=b.dataset.k;b.parentNode.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x==b))},sc(b){F.o.c=+b.dataset.c;b.parentNode.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x==b))},
 up(){const l=secs(),i=l.findIndex(s=>s.id==F.o.id);if(i>0){[l[i-1],l[i]]=[l[i],l[i-1]];put(...l.map((s,o)=>({id:s.id,o})))}close();render()},
 delCat(){delUndo(`Catégorie supprimée. Ses opérations sont gardées, sans catégorie.`,[F.o.id])},
 delSec(){const s=F.o,cs=cats(s.id);ask(`Supprimer « ${s.n} » ?`,cs.length?`La section et ses ${cs.length} catégories disparaissent. Les opérations déjà notées sont gardées, sans catégorie.`:'Cette section est vide.','Supprimer la section',()=>delUndo('Section supprimée',[s.id,...cs.map(c=>c.id)]))},
 goalOpen(b){const g=R[b.dataset.id];open(`${head(g.e+' '+g.n)}<button class="btn" data-a="addGoal" data-id="${esc(g.id)}">Mettre de l'argent de côté</button><button class="btn alt" data-a="goalEdit" data-id="${esc(g.id)}">Modifier le projet</button><div style="margin-top:16px" class="list">${ops().filter(o=>o.g==g.id&&o.k=='g').slice(0,20).map(opRow).join('')}</div>`)},
 addGoal(b){opSheet(blank({k:'g',g:b.dataset.id}),true)},goalEdit(b){goalSheet(b.dataset.id)},delGoal(){delUndo('Projet supprimé. Les versements restent dans les opérations.',[F.o.id])},
 delRec(){delUndo('Répétition arrêtée',[F.o.id])},orphans(){view='ops';fcat='?';render()},yes(){F.fn()},
 me(b){me=b.dataset.w;ls.set('nc-me',me);render()},
 async startDemo(){demo=true;ls.set('nc-demo','1');await load();view='mois';render();scrollTo(0,0)},
 async quitDemo(){demo=false;ls.set('nc-demo',null);await load();boot2()},
 async install(){installEvt.prompt();await installEvt.userChoice;installEvt=null;render()},
 backup(){dl('nos-comptes-'+today()+'.json',JSON.stringify({app:'nos-comptes',v:1,rows:Object.values(R)}),'application/json')},
 csv(){const N=names(),cell=s=>{s=String(s??'');if(/^[=+\-@\t]/.test(s))s="'"+s;return'"'+s.replace(/"/g,'""')+'"'};dl('operations-'+today()+'.csv','\ufeffDate;Type;Section;Catégorie;Quoi;Qui;Montant\r\n'+ops().map(o=>[o.dt,{d:'Dépense',r:'Entrée',g:'Épargne'}[o.k],cell(secOf(cat(o.c))?.n),cell(o.k=='g'?R[o.g]?.n:cat(o.c)?.n),cell(o.n),cell(N[o.w]),((o.k=='r'?1:-1)*o.a/100).toFixed(2).replace('.',',')].join(';')).join('\r\n'),'text/csv')},
 wipe(){ask('Effacer les comptes de ce téléphone ?',code?"Les données partagées restent sur l'autre téléphone. Vous pourrez revenir avec le code de partage.":"Tout sera perdu si vous n'avez pas de sauvegarde. Impossible d'annuler.",'Effacer',async()=>{if(dbh){const t=dbh.transaction(['r','d'],'readwrite');t.objectStore('r').clear();t.objectStore('d').clear();await new Promise(r=>t.oncomplete=r)}['nc-code','nc-cur','nc-me'].forEach(k=>ls.set(k,null));code='';me='a';close();await load();boot2()})},
 async invite(){if(!code){code=newCode();ls.set('nc-code',code);ls.set('nc-cur',null);const rows=Object.values(R);rows.forEach(r=>dirty.add(r.id));persist(rows,true);sync()}
  const url=location.href.split('#')[0]+'#rejoindre='+code.replace(/-/g,'');const qr=qrcode(0,'M');qr.addData(url);qr.make();
  open(`${head("Relier l'autre téléphone")}<p>Scannez ce code avec l'autre téléphone, ou envoyez le lien.</p><div class="qr">${qr.createSvgTag({scalable:true,margin:0})}</div><button class="btn" data-a="share" data-u="${esc(url)}">Envoyer le lien</button><p style="margin-top:16px">Si l'appli y est déjà installée, touchez « J'ai reçu un code » et collez :</p><p class="code">${esc(code)}</p><p class="soft" style="margin-top:10px">Ce code ouvre vos comptes : ne le donnez qu'à votre conjoint, et gardez-le pour retrouver vos données si vous changez de téléphone.</p>`)},
 async share(b){try{if(navigator.share)await navigator.share({title:'Nos Comptes',text:'Rejoins nos comptes :',url:b.dataset.u});else{await navigator.clipboard.writeText(b.dataset.u);toast('Lien copié')}}catch{}},
 join(){F={kind:'join'};open(`<form id="sf">${head('Rejoindre avec un code')}<label class="f">Code reçu<input id="jc" value="${esc(pendingCode)}" autocapitalize="characters" autocomplete="off"></label><p class="bad" id="err" role="alert"></p><button class="btn">Rejoindre</button></form>`)},
 joinGo(){doJoin(pendingCode)}
};
async function doJoin(c){c=fmtCode(c);if(!c)return joinErr('Ce code est incomplet. Copiez-le en entier.');if(!navigator.onLine)return joinErr('Il faut du réseau la première fois. Réessayez une fois connecté.');
 const n=await pullAll(c).catch(()=>-1);if(n<0)return joinErr('Le partage ne répond pas. Réessayez dans un instant.');if(!n)return joinErr("Aucun compte avec ce code. Vérifiez-le, et que l'autre téléphone a bien du réseau.");
 // Si chacun avait commencé de son côté, les prénoms peuvent être dans l'ordre inverse : on remet les dépenses au bon nom.
 if(R.set){const s=await remoteSet(c).catch(()=>null);if(s){const L=R.set,x=norm;if(x(L.a)!=x(s.a)&&(x(L.a)==x(s.b)||x(L.b)==x(s.a))){const f=[...all('op'),...all('rec')].filter(o=>o.w!='c');if(f.length)put(...f.map(o=>({id:o.id,w:o.w=='a'?'b':'a'})))}R.set=s;persist([s],false)}}
 code=c;ls.set('nc-code',c);ls.set('nc-cur',null);if(!R.set){R=seed();const rows=Object.values(R);persist(rows,false)}else{const rows=Object.values(R);rows.forEach(r=>dirty.add(r.id));persist(rows,true)}
 await sync();pendingCode='';history.replaceState(null,'',location.pathname+location.search);close();
 const N=names();open(`${head('Comptes reliés')}<p>Ce téléphone est celui de</p><button class="btn" data-a="iam" data-w="a">${esc(N.a)}</button><button class="btn" data-a="iam" data-w="b">${esc(N.b)}</button>`);view='mois';render()}
A.iam=b=>{A.me(b);close()};
const joinErr=m=>{const e=$('err');if(e&&sheet.open)e.textContent=m;else toast(m)};
function dl(name,txt,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([txt],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5e3)}
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b){const f=A[b.dataset.a];f&&f(b)}});
document.addEventListener('input',e=>{const t=e.target;
 if(t.id=='q'){const p=parse(t.value);$('guess').textContent=!t.value.trim()?'':p.a?`${p.k=='r'?'Entrée':'Dépense'} de ${eur(p.a)}, ${cat(p.c)?.n||'sans catégorie'}, ${dayName(p.dt).toLowerCase()}`:'Ajoutez un montant, par exemple 45,90'}
 if(t.id=='search'){q=t.value;$('opl').innerHTML=opsList(ops(month))}
 if(t.id=='note'&&F?.isNew&&!F.touched&&F.o.k!='g'){F.o.c=guessCat(t.value,F.o.k)||'';paintCats()}});
document.addEventListener('change',e=>{const t=e.target;if(t.id=='fcat'){fcat=t.value;$('opl').innerHTML=opsList(ops(month))}
 if(t.dataset.set&&t.value.trim()){put({id:'set',t:'set',[t.dataset.set]:t.value.trim()});setTimeout(render)}
 if(t.id=='restore'&&t.files[0])t.files[0].text().then(x=>{const j=JSON.parse(x);if(j.app!='nos-comptes'||!Array.isArray(j.rows))throw 0;const rows=j.rows.filter(r=>r&&typeof r.id=='string'&&(!R[r.id]||r.u>R[r.id].u));sys(rows);later();render();toast(rows.length+' éléments restaurés')}).catch(()=>toast("Ce fichier n'est pas une sauvegarde de Nos Comptes."))});
document.addEventListener('submit',e=>{e.preventDefault();const id=e.target.id;
 if(id=='begin'){const a=$('sa').value.trim(),b=$('sb').value.trim();R=seed();sys(Object.values(R));put({id:'set',t:'set',a,b});me='a';ls.set('nc-me','a');navigator.storage?.persist?.();view='mois';render();scrollTo(0,0)}
 if(id=='quick'){const p=parse($('q').value);if(!p.a){$('guess').textContent='Ajoutez un montant, par exemple 45,90';return}
  const[o]=put(blank(p));$('q').value=$('guess').textContent='';month=o.dt.slice(0,7);render();toast(`${eur(o.a)} dans ${cat(o.c)?.n||'Sans catégorie'}`,'Modifier',()=>opSheet(R[o.id]))}
 if(id=='sf'){const err=m=>{$('err').textContent=m},o=F.o;
  if(F.kind=='join')return doJoin($('jc').value);
  if(F.kind=='op'){const a=cents($('amt').value);if(!a){$('amt').focus();return err('Indiquez un montant, par exemple 12,50.')}if(o.k=='g'?!o.g:!o.c)return err(o.k=='g'?'Choisissez un projet.':'Choisissez une catégorie.');const n=$('note').value.trim(),dt=$('dt').value;if(!dt)return err('Choisissez une date.');
   const rep=$('rep')?.checked;const x={...o,a,n,dt,w:$('who').value,...(o.k=='g'?{c:''}:{g:''})};
   if(rep){const rid=uid(),from=dt.slice(0,7);x.id='r-'+rid+'-'+from;x.r=rid;put(x,{id:rid,t:'rec',k:x.k,a,c:x.c,g:x.g,n,w:x.w,day:+dt.slice(8),from});recurring()}else put(x);
   if(o.k!='g'&&F.touched)learn(n,o.c);month=dt.slice(0,7);toast(F.isNew?'Ajouté : '+eur(a):'Enregistré')}
  if(F.kind=='cat'){const n=$('cn').value.trim(),raw=$('cb')?.value.trim()||'',b=cents(raw);if(!n)return err('Donnez un nom.');if(raw&&!b&&!/^0+([.,]0*)?$/.test(raw))return err('Le budget doit être un nombre, par exemple 300.');put({...o,n,e:$('ce').value.trim()||'🏷️',b,s:$('cs2').value})}
  if(F.kind=='sec'){const n=$('cn').value.trim();if(!n)return;put({...o,n})}
  if(F.kind=='goal'){const a=cents($('cb').value);if(!a)return err('Indiquez le montant à atteindre.');put({...o,n:$('cn').value.trim(),e:$('ce').value.trim()||'🐷',a,s0:cents($('c0').value)})}
  if(F.kind=='rec'){const a=cents($('cb').value),day=+$('rd').value;if(!a||day<1||day>31)return err('Vérifiez le montant et le jour.');put({id:o.id,a,day})}
  close();render()}});

/* ---------- Partage chiffré ---------- */
// Le code reste sur les deux téléphones. Le serveur ne reçoit qu'une empreinte et des fiches illisibles.
const AB='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let pendingCode='',syncErr=false,busy=false,again=false,timer,ck={};
const newCode=()=>fmtCode(Array.from(crypto.getRandomValues(new Uint8Array(28)),b=>AB[b&31]).join(''));
function fmtCode(s){s=String(s).split('rejoindre=').pop().toUpperCase().replace(/[^A-Z0-9]/g,'');return s.length==28?s.match(/.{4}/g).join('-'):''}
const b64=u=>{let s='';u.forEach(b=>s+=String.fromCharCode(b));return btoa(s)},un64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function keys(c){if(ck.c==c)return ck;const e=new TextEncoder(),raw=await crypto.subtle.importKey('raw',e.encode(c),'HKDF',false,['deriveKey','deriveBits']),h=i=>({name:'HKDF',hash:'SHA-256',salt:e.encode('nos-comptes-v1'),info:e.encode(i)});
 const room=Array.from(new Uint8Array(await crypto.subtle.deriveBits(h('salon'),raw,256)),b=>b.toString(16).padStart(2,'0')).join('');
 return ck={c,room,key:await crypto.subtle.deriveKey(h('cle'),raw,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}}
async function enc(k,o){const iv=crypto.getRandomValues(new Uint8Array(12)),d=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},k,new TextEncoder().encode(JSON.stringify(o)))),r=new Uint8Array(12+d.length);r.set(iv);r.set(d,12);return b64(r)}
async function dec(k,s){const r=un64(s);return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:r.slice(0,12)},k,r.slice(12))))}
async function rpc(fn,body){const r=await fetch(CLOUD.url+'/rest/v1/rpc/'+fn,{method:'POST',headers:{apikey:CLOUD.key,'Content-Type':'application/json'},body:JSON.stringify(body)});if(!r.ok)throw Error(r.status+' '+await r.text());return r.json()}
const pullAll=async c=>(await rpc('nc_pull',{p_room:(await keys(c)).room,p_since:0})).length;
async function remoteSet(c){const{room,key}=await keys(c);for(let cur=0;;){const rows=await rpc('nc_pull',{p_room:room,p_since:cur}),x=rows.find(r=>r.id=='set');if(x)return dec(key,x.data);if(rows.length<500)return null;cur=rows.at(-1).seq}}
let news=[];
async function take(k,rows){const got=[];for(const x of rows){let o;try{o=await dec(k,x.data)}catch{continue}if(o.id!==x.id)continue;const l=R[o.id];if(!l||o.u>=l.u){if(!l&&o.t=='op'&&!o.d&&!o.r)news.push(o);R[o.id]=o;got.push(o)}}
 if(got.length){persist(got,false);const t=dbh?.transaction('d','readwrite');got.forEach(o=>{dirty.delete(o.id);t?.objectStore('d').delete(o.id)})}return got.length}
async function sync(){if(!CLOUD.url||!code||demo||!navigator.onLine)return paintSync();if(busy){again=true;return}busy=true;let ch=0;const first=!+ls.get('nc-cur');news=[];
 try{const{room,key}=await keys(code);
  for(;;){const cur=+ls.get('nc-cur')||0,rows=await rpc('nc_pull',{p_room:room,p_since:cur});if(!rows.length)break;ch+=await take(key,rows);ls.set('nc-cur',rows.at(-1).seq);if(rows.length<500)break}
  while(dirty.size){const b=[...dirty].slice(0,200).map(i=>R[i]).filter(Boolean);if(!b.length){dirty.clear();break}
   const sent=await Promise.all(b.map(async o=>({id:o.id,u:o.u,data:await enc(key,o)})));const newer=await rpc('nc_push',{p_room:room,p_rows:sent});
   const t=dbh?.transaction('d','readwrite');b.forEach(o=>{if(R[o.id].u==o.u){dirty.delete(o.id);t?.objectStore('d').delete(o.id)}});ch+=await take(key,newer)}
  syncErr=false}catch(e){syncErr=true;console.warn('partage',e)}
 busy=false;if(ch&&!sheet.open&&!/^(q|search|na|nb)$/.test(document.activeElement?.id||''))render();else if(ch)stale=true;paintSync();if(news.length&&!first){const w=names()[me=='a'?'b':'a'],o=news[0];toast(news.length==1?`${w} a noté : ${o.n||cat(o.c)?.n||'opération'}, ${eur(o.a)}`:`${w} a noté ${news.length} opérations`)}if(again){again=false;sync()}}
let stale=false;sheet.addEventListener('close',()=>{if(stale){stale=false;render()}});
const paintSync=()=>{const e=$('syn');if(e)e.textContent=syncText()};
const later=()=>{clearTimeout(timer);timer=setTimeout(sync,1200)};
addEventListener('online',()=>sync());addEventListener('offline',paintSync);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&R.set){recurring();sync()}});
setInterval(()=>{if(!document.hidden)sync()},30000);

/* ---------- Exemple ---------- */
function demoData(){const o=seed(),m=today().slice(0,7);o.set={id:'set',t:'set',a:'Paul',b:'Léa',u:1};Object.entries({loyer:780,energie:120,telecom:55,assur:90,courses:450,transport:160,resto:80,enfants:150,vetements:60,loisirs:70,sante:40}).forEach(([k,b])=>o['c-'+k].b=b*100);
 o.gv={id:'gv',t:'goal',n:'Vacances',e:'🏖️',a:120000,s0:35000,u:1};let i=0;const last=+today().slice(8);
 const L=[[1,'r','salaire',1720,'Salaire','a'],[1,'r','salaire',1580,'Salaire','b'],[2,'d','loyer',780,'Loyer','c'],[3,'d','courses',96.4,'Leclerc','b'],[3,'d','telecom',49.98,'Box et forfaits','a'],[4,'d','enfants',38.5,'Couches','b'],[5,'d','transport',62,'Essence','a'],[6,'d','resto',27.8,'Pizza','c'],[8,'d','courses',84.15,'Lidl','a'],[10,'d','energie',94,'EDF','c'],[12,'d','loisirs',32,'Salle de sport','a'],[14,'d','courses',71.3,'Marché','b'],[16,'d','resto',64,'Restaurant','c'],[18,'d','sante',12.6,'Pharmacie','b']];
 for(let n=-5;n<=0;n++)for(const[d,k,c,a,t,w]of L){if(!n&&d>last)continue;const x=k=='d'&&!['loyer','telecom'].includes(c)?1+((d*7+n*13)%9)/30:1;const id='x'+i++;o[id]={id,t:'op',k,c:'c-'+c,g:'',a:Math.round(a*100*x),n:t,w,dt:shift(m,n)+'-'+pad(d),u:1}}
 o.xg={id:'xg',t:'op',k:'g',g:'gv',c:'',a:10000,n:'',w:'c',dt:m+'-01',u:1};return o}

/* ---------- Démarrage ---------- */
function boot2(){if(!R.set){view='start';render();return}if(view=='start')view='mois';if(!demo)recurring();render();sync()}
function hash(){const h=location.hash;if(h.startsWith('#rejoindre=')){pendingCode=fmtCode(h);if(R.set&&pendingCode&&pendingCode!=code)A.join()}if(h=='#ajouter'&&R.set){history.replaceState(null,'',location.pathname);A.add()}}
addEventListener('hashchange',()=>{hash();if(!R.set)render()});
addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvt=e;if(view=='reg')render()});
if('serviceWorker'in navigator&&!window.claude&&location.protocol!='file:'){const had=!!navigator.serviceWorker.controller;let upd=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{upd=had});document.addEventListener('visibilitychange',()=>{if(document.hidden&&upd&&!sheet.open&&!$('q').value)location.reload()});navigator.serviceWorker.register('sw.js').catch(()=>{})}
load().then(()=>{if(location.hash.startsWith("#rejoindre="))pendingCode=fmtCode(location.hash);boot2();hash()});
