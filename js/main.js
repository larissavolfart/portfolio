(function(){
const IMG={cel1:'assets/images/celina-flor.jpg',book:'assets/images/bookbrew.jpg',og:'assets/images/open-gallery.jpg'};
const PROJ=[
 {id:'celina-flor',t:'Celina Flôr',img:IMG.cel1,url:'https://celinaflor.com.br',host:'celinaflor.com.br',live:1,year:'2026',
  tech:['React','TypeScript','Vite'],
  pt:{k:'E-commerce',d:'Loja virtual de uma marca independente de óculos de sol.'},
  en:{k:'E-commerce',d:'Online store for an independent sunglasses brand.'}},
 {id:'bookbrew',t:'Bookbrew',img:IMG.book,url:'https://bookbrew.com.br',host:'bookbrew.com.br',live:1,year:'2026',
  tech:['React','TypeScript','Vite','Books API'],
  pt:{k:'Site interativo',d:'Livraria e cafeteria ilustrada. Livros e cafés ficam em prateleiras por categoria, com dados de API de livros.'},
  en:{k:'Interactive site',d:'An illustrated bookshop and café. Books and coffees sit on shelves by category, with data from a books API.'}},
 {id:'open-gallery',t:'Open Gallery',img:IMG.og,url:{pt:'https://opengallery.larissavolfart.com.br/pt',en:'https://opengallery.larissavolfart.com.br/en'},host:'opengallery.larissavolfart.com.br',live:1,year:'2026',
  tech:['React','TypeScript','Museum APIs','i18n'],
  pt:{k:'Galeria de arte',d:'Galeria de história da arte construída sobre APIs abertas de museus, com linha do tempo por eras, filtro por cultura e versões em português e inglês.'},
  en:{k:'Art gallery',d:'An art history gallery built on open museum APIs, with a timeline by era, a culture filter and Portuguese and English versions.'}}
];
const ITEMS=PROJ.map(p=>({src:p.img,title:p.t,aspect:3/4}));
const T={pt:{nProj:'Projetos',nSobre:'Sobre',role:'Desenvolvedora full stack',view:'Ver',back:'Voltar',tech:'Tecnologias',visit:'Visitar',soon:'Em breve',live:'No ar',of:'de',
  aboutT:'Sobre',bio:'Desenvolvo produtos web de ponta a ponta, do banco de dados à interface. Vim da odontologia e da gestão em saúde, e trago de lá a precisão e o cuidado com quem está do outro lado. É assim que construo software.',
  fStack:'Stack',fLang:'Idiomas',fLangV:'Português nativo · Inglês',fMail:'E-mail',fNet:'Redes',nogl:'Este carrossel precisa de WebGL, que não está disponível neste navegador.'},
 en:{nProj:'Work',nSobre:'About',role:'Full stack developer',view:'View',back:'Back',tech:'Technologies',visit:'Visit',soon:'Coming soon',live:'Live',of:'of',
  aboutT:'About',bio:'I build web products end to end, from the database to the interface. I came to software from dentistry and healthcare management, and brought precision and care for the people who use what I build. That\'s how I work.',
  fStack:'Stack',fLang:'Languages',fLangV:'Native Portuguese · English',fMail:'Email',fNet:'Elsewhere',nogl:'This carousel needs WebGL, which is unavailable in this browser.'}};
let L='pt';try{if(localStorage.getItem('lv-lang')==='en')L='en'}catch(e){}
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const pad=n=>String(n).padStart(2,'0');
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let active=0,engine=null,route='';

function onActive(i){active=i;const p=PROJ[i];$('ttl').textContent=p.t;$('live').textContent=`${p.t}, ${i+1} ${T[L].of} ${PROJ.length}`}
function projHTML(p){const x=p[L],t=T[L];return `<div class="wrap px"><figure class="shot" style="margin:0"><img src="${p.img}" alt="${esc(p.t)}"></figure>
  <div class="txt"><a class="back" href="#">${t.back}</a><h2>${esc(p.t)}</h2><p class="meta">${esc(x.k)} · ${p.year}${p.live?' · '+t.live:''}</p>
  <p class="desc">${esc(x.d)}</p><p class="lbl">${t.tech}</p><ul class="tech">${p.tech.map(s=>`<li>${esc(s)}</li>`).join('')}</ul>
  ${p.url?`<a class="go" href="${esc(typeof p.url==='object'?p.url[L]:p.url)}" target="_blank" rel="noopener">${t.visit} ${esc(p.host)}</a>`:`<span class="soon">${t.soon}</span>`}</div></div>`}
function aboutHTML(){const t=T[L];return `<div class="wrap px"><div class="txt"><a class="back" href="#">${t.back}</a>
  <p class="sig2" aria-hidden="true">Larissa Volfart</p><h2 class="sr">${t.aboutT}</h2><p class="desc">${t.bio}</p>
  <ul class="facts"><li><span>${t.fStack}</span><span>React, Next.js, Node.js, NestJS, TypeScript, JavaScript, HTML, CSS</span></li>
  <li><span>${t.fLang}</span><span>${t.fLangV}</span></li>
  <li><span>${t.fMail}</span><span><a href="mailto:larissavolfart@gmail.com">larissavolfart@gmail.com</a></span></li>
  <li><span>${t.fNet}</span><span><a href="https://www.linkedin.com/in/larissa-volfart-rocha/" target="_blank" rel="noopener">LinkedIn</a> &nbsp; <a href="https://github.com/larissavolfart" target="_blank" rel="noopener">GitHub</a></span></li></ul></div></div>`}

function renderText(){
  document.querySelectorAll('[data-i]').forEach(e=>{e.textContent=T[L][e.dataset.i]});
  document.documentElement.lang=L==='pt'?'pt-BR':'en';
  $('lang').textContent=L==='pt'?'EN':'PT';$('lang').setAttribute('aria-label',L==='pt'?'Switch to English':'Mudar para português');
  onActive(active);show(true);
}
/* hash routes: #celina-flor, #bookbrew, #open-gallery, #sobre */
function show(force){
  const h=location.hash.slice(1);if(h===route&&!force)return;route=h;
  const p=PROJ.find(o=>o.id===h),proj=$('proj'),ab=$('about');
  if(p){proj.innerHTML=projHTML(p);proj.scrollTop=0;requestAnimationFrame(()=>proj.classList.add('on'))}else proj.classList.remove('on');
  if(h==='sobre'){ab.innerHTML=aboutHTML();ab.scrollTop=0;requestAnimationFrame(()=>ab.classList.add('on'))}else ab.classList.remove('on');
  $('nav-sobre').setAttribute('aria-current',h==='sobre'?'page':'false');
  $('nav-home').setAttribute('aria-current',!p&&h!=='sobre'?'page':'false');
  const onPage=!!p||h==='sobre';
  if(engine){engine.setPaused(onPage);if(!onPage)engine.closeFocus();if(p)engine.goToNow(PROJ.indexOf(p))}
  
}
addEventListener('hashchange',()=>show());
$('lang').addEventListener('click',()=>{L=L==='pt'?'en':'pt';try{localStorage.setItem('lv-lang',L)}catch(e){}renderText()});

/* name: each letter slides up from behind an overflow:hidden "window", one after another */
function drawSig(){let k=0;$('sig').innerHTML='LARISSA VOLFART'.split(' ').map(w=>`<span class="w" aria-hidden="true">${[...w].map(ch=>`<span class="c" style="--t:${(.25+(k++)*.045).toFixed(3)}s">${esc(ch)}</span>`).join('')}</span>`).join('')}
const fontReady=document.fonts&&document.fonts.load?Promise.race([document.fonts.load('500 46px Oswald'),new Promise(r=>setTimeout(r,2000))]):Promise.resolve();
fontReady.then(drawSig,drawSig);


const car=$('car');
if(window.THREE&&window.gsap){
  engine=createCarousel($('mount'),$('view'),{items:ITEMS,panelHeight:450,gap:12,background:'#ffffff',entry:!location.hash,
    onActiveChange:i=>onActive(i),
    onFocusChange:o=>{car.classList.toggle('focus',o);if(o&&!PROJ.some(p=>'#'+p.id===location.hash))setTimeout(()=>{location.hash=PROJ[active].id},reduced?0:650)},
    onEntryDone:d=>car.classList.toggle('ready',d)});
}
if(!engine){$('mount').innerHTML=`<p class="fallback">${esc(T[L].nogl)}</p>`;car.classList.add('ready')}
car.addEventListener('keydown',e=>{if(!engine||location.hash)return;if(e.key==='ArrowRight'){e.preventDefault();engine.next()}else if(e.key==='ArrowLeft'){e.preventDefault();engine.previous()}else if(e.key==='Enter'){e.preventDefault();location.hash=PROJ[active].id}});
addEventListener('keydown',e=>{if(e.key==='Escape'&&location.hash)location.hash=''});

renderText();
})();
