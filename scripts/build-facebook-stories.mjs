import {readFileSync,writeFileSync,readdirSync,mkdirSync,existsSync,cpSync,statSync} from 'node:fs';
import {join,resolve,dirname,basename} from 'node:path';
import {fileURLToPath} from 'node:url';
const R=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const C=JSON.parse(readFileSync(join(R,'facebook-stories.config.json'),'utf8'));
const ROOT_OUTPUT=C.rootOutput||process.argv.includes('--root-output');
const OUT=ROOT_OUTPUT?R:join(R,'dist');
const source=join(R,'assets/data/facebook-stories-compiled.json');
if(!existsSync(source)){console.log('No Facebook stories imported');process.exit(0)}
const CONTENT=process.env.FACEBOOK_STORIES_CONTENT_DIR||resolve(R,'../content',C.site);
let records=JSON.parse(readFileSync(source,'utf8')).entries;
if((process.env.FACEBOOK_STORIES_CONTENT_DIR||process.env.FACEBOOK_STORIES_USE_MARKDOWN==='1')&&existsSync(CONTENT)){
 const walk=p=>readdirSync(p,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(join(p,e.name)):e.name==='article.md'?[join(p,e.name)]:[]);
 records=walk(CONTENT).map(file=>{
  const m=readFileSync(file,'utf8').match(/^---\s*\n([\s\S]*?)\n---\s*\n([\s\S]*)$/);if(!m)throw Error('Invalid article '+file);
  const e={...JSON.parse(m[1]),body:m[2].trim()},folder=dirname(file);
  if(e.status==='published'&&e.privacy==='public-approved'){
   const copy=(local,pub)=>{const src=resolve(folder,local);if(!src.startsWith(folder+'/'))throw Error('Media outside case folder');const dst=join(R,pub);mkdirSync(dirname(dst),{recursive:true});cpSync(src,dst)};
   for(const p of e.photos){if(p.file)copy(p.file,p.src);delete p.file}
   for(const v of e.videos){if(v.file)copy(v.file,v.src);copy('./videos/'+basename(v.poster),v.poster);delete v.file}
   if(e.thumbnail)copy('./photos/'+basename(e.thumbnail.src),e.thumbnail.src);
   if(e.cover)delete e.cover.file;
  }
  return e;
 });
 records.sort((a,b)=>b.publishedDate.localeCompare(a.publishedDate)||b.slug.localeCompare(a.slug));
}
// 沿用各攝影網站既有公開品牌名稱規則；原始本機 Markdown 與備份不改動。
const publicValue=x=>typeof x==='string'?x.replace(/富邦|fubon|華碩|asus/gi,'合作品牌'):Array.isArray(x)?x.map(publicValue):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).map(([k,v])=>[k,publicValue(v)])):x;
records=records.map(publicValue);
const reviewFile=join(R,'assets/data/facebook-story-thumbnail-review.json');
const thumbnailReviews=existsSync(reviewFile)?JSON.parse(readFileSync(reviewFile,'utf8')).stories:{};
function reviewedThumbnail(path){const review=thumbnailReviews[path];return review?.approved?review.thumbnail:null}
records=records.map(e=>({...e,thumbnail:reviewedThumbnail(e.path),thumbnailReviewApproved:!!thumbnailReviews[e.path]?.approved}));
writeFileSync(source,JSON.stringify({schemaVersion:1,site:C.site,entries:records.filter(e=>e.status==='published'&&e.privacy==='public-approved')}));
const all=records.filter(e=>e.status==='published'&&e.privacy==='public-approved');
if(new Set(all.map(e=>e.caseId)).size!==all.length)throw Error('Duplicate Facebook story caseId');
if(new Set(all.map(e=>e.slug)).size!==all.length)throw Error('Duplicate Facebook story slug');
const E=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const J=x=>JSON.stringify(x).replaceAll('<','\\u003c');
const publicPaths=[];
function write(p,body){const f=join(OUT,p);mkdirSync(dirname(f),{recursive:true});writeFileSync(f,typeof body==='string'?body.replace(/[ \t]+(?=\r?$)/gm,''):body)}
if(!ROOT_OUTPUT){cpSync(join(R,'assets/facebook-stories'),join(OUT,'assets/facebook-stories'),{recursive:true});mkdirSync(join(OUT,'assets/data'),{recursive:true});cpSync(source,join(OUT,'assets/data/facebook-stories-compiled.json'))}
const css=`.fbs-shell{max-width:72rem;margin:auto;padding:1.2rem;color:#25352e;font:1rem/1.85 system-ui,-apple-system,"Noto Sans TC",sans-serif}.fbs-header{border-bottom:1px solid #dce5df;background:#fff}.fbs-header>div{max-width:72rem;margin:auto;display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:1rem 1.2rem}.fbs-header a{color:inherit;text-decoration:none}.fbs-brand{font-size:1.2rem;font-weight:750}.fbs-header nav{display:flex;gap:1rem;flex-wrap:wrap}.fbs-shell a,.fbs-more a{color:#276445}.fbs-crumb{font-size:.9rem;margin:1rem 0}.fbs-shell h1{font-size:clamp(1.65rem,4vw,2.6rem);line-height:1.4;max-width:58rem}.fbs-shell h2{font-size:1.45rem;margin:2rem 0 1rem}.fbs-date,.fbs-note{font-size:.9rem;color:#55655c}.fbs-note{background:#f1f6f2;border-left:3px solid #649476;padding:1rem;margin:1.3rem 0}.fbs-prose{max-width:49rem;margin:1.8rem auto;overflow-wrap:anywhere}.fbs-prose p{margin:0 0 1.2rem}.fbs-hero{margin:1.5rem 0}.fbs-hero img{display:block;width:100%;max-height:48rem;height:auto;object-fit:contain;background:#f3f5f3}.fbs-gallery{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1.4rem}.fbs-gallery figure{margin:0;min-width:0}.fbs-gallery img{display:block;width:100%;height:auto}.fbs-gallery figcaption{font-size:.875rem;color:#59675e}.fbs-shell video{display:block;max-width:100%;height:auto;max-height:80vh;margin:auto;background:#111}.fbs-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1.4rem}.fbs-card{display:block;text-decoration:none;border:1px solid #dce5df;border-radius:.6rem;overflow:hidden;background:white}.fbs-card>img{width:100%;height:12rem;object-fit:contain;background:#f3f5f3;display:block}.fbs-card>div{padding:1rem}.fbs-card h2{font-size:1.12rem;margin:0 0 .5rem;line-height:1.55}.fbs-card p{font-size:.95rem;margin:0;color:#58645c;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.fbs-pages,.fbs-topics{display:flex;gap:.7rem;flex-wrap:wrap;margin:1.4rem 0}.fbs-pages a,.fbs-topics a{border:1px solid #becfc2;padding:.3rem .7rem;border-radius:.3rem}.fbs-more{font:1rem/1.65 system-ui,-apple-system,sans-serif;max-width:72rem;margin:2.5rem auto;padding:1.5rem 1.2rem;border-top:1px solid #dce5df;color:#25352e}.fbs-more h2{font-size:1.4rem;margin:0 0 1rem}.fbs-more-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1rem}.fbs-mini{display:grid;grid-template-columns:5.5rem 1fr;gap:.8rem;text-decoration:none;min-width:0;align-items:start}.fbs-mini img{width:5.5rem;height:5rem;object-fit:contain;background:#f3f5f3;border-radius:.35rem}.fbs-mini strong{font-size:1rem;line-height:1.5;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.fbs-mini p{font-size:.875rem;color:#5a665e;margin:.35rem 0 0;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.fbs-foot{background:#f2f6f3;padding:1.6rem;text-align:center;font:1rem/1.8 system-ui}.fbs-foot a{color:#276445}.fbs-shell summary{cursor:pointer;padding:1rem 0;font-weight:650}@media(max-width:760px){.fbs-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.fbs-more-grid{grid-template-columns:1fr}.fbs-gallery{gap:.7rem}.fbs-header>div{align-items:start;flex-direction:column}.fbs-card>img{height:10rem}}@media(max-width:450px){.fbs-grid,.fbs-gallery{grid-template-columns:1fr}.fbs-shell{padding:1rem}.fbs-header nav{gap:.8rem;font-size:.95rem}}`;
write('assets/css/facebook-stories.css',css);
const client=`(()=>{const el=document.querySelector('[data-facebook-recommendations]');if(!el)return;const run=async()=>{try{const r=await fetch('/assets/data/facebook-stories-articles.json');if(!r.ok)return;const {articles}=await r.json();const here=location.pathname.replace(/index\\.html$/,'').replace(/\\/$/,'');const a=articles.filter(x=>x.thumbnail&&x.path.replace(/\\/$/,'')!==here);for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}const n=Math.min(a.length,Math.random()<.5?2:3),box=el.querySelector('.fbs-more-grid');if(n<2)return;const frag=document.createDocumentFragment();for(const s of a.slice(0,n)){const link=document.createElement('a');link.className='fbs-mini';link.href=s.path;const im=document.createElement('img');im.src=s.thumbnail.src;im.alt=s.thumbnail.alt;im.width=s.thumbnail.width;im.height=s.thumbnail.height;im.loading='lazy';im.decoding='async';const div=document.createElement('div'),title=document.createElement('strong'),p=document.createElement('p');title.textContent=s.title;p.textContent=s.description;div.append(title,p);link.append(im,div);frag.append(link)}box.replaceChildren(frag)}catch{}};if('IntersectionObserver'in window){const o=new IntersectionObserver(v=>{if(v.some(x=>x.isIntersecting)){o.disconnect();run()}},{rootMargin:'200px'});o.observe(el)}else run()})();`;
write('assets/js/facebook-stories.js',client);
const publicItems=all.map(({slug,path,title,description,publishedDate,category,tags,cover,thumbnail})=>({slug,path,title,description:description.slice(0,115),publishedDate,category,tags,cover,thumbnail}));

if(C.legacyIndex){
 const legacyPath=join(OUT,C.legacyIndex);
 if(existsSync(legacyPath)){
  const payload=JSON.parse(readFileSync(legacyPath,'utf8'));const rows=Array.isArray(payload)?payload:payload.articles||[];const seen=new Set(publicItems.map(e=>e.path));
  for(const x of rows){
   if(x.facebookImported)continue;
   let path=x.path||x.url||((C.site==='van'?'/trip-stories/':'/stories/')+x.slug+'/');
   if(path.startsWith(C.base))path=path.slice(C.base.length);if(!path.startsWith('/')||seen.has(path))continue;
   const src=x.thumbnailImage||x.listImage||x.listVideoPoster||x.coverImage;
   const originalPicture=src?{src,width:Number(x.thumbnailImageWidth||x.listImageWidth||x.coverImageWidth)||480,height:Number(x.thumbnailImageHeight||x.listImageHeight||x.coverImageHeight)||320,alt:x.thumbnailImageAlt||x.listImageAlt||x.coverImageAlt||x.title}:null;
   const picture=reviewedThumbnail(path);
   publicItems.push({slug:x.slug,path,title:x.title,description:String(x.description||'').slice(0,115),publishedDate:String(x.publishedDate||x.date||'').split('T')[0],category:x.category||C.label,tags:x.tags||[],cover:picture,thumbnail:picture});seen.add(path);
  }
  publicItems.sort((a,b)=>String(b.publishedDate).localeCompare(String(a.publishedDate)));
 }
}
write('assets/data/facebook-stories-articles.json',J({schemaVersion:1,articles:publicItems}));
const pool=publicItems.filter(x=>x.thumbnail);
function image(p,eager=false){return `<img src="${E(p.src)}" width="${p.width}" height="${p.height}" alt="${E(p.alt)}" title="${E(p.title||p.alt)}" loading="${eager?'eager':'lazy'}" decoding="async"${eager?' fetchpriority="high"':''}>`}
function mini(e){return `<a class="fbs-mini" href="${e.path}">${image(e.thumbnail)}<div><strong>${E(e.title)}</strong><p>${E(e.description)}</p></div></a>`}
function recommendations(path){const choices=pool.filter(e=>e.path!==path);let seed=[...path].reduce((n,c)=>n+c.charCodeAt(0),0);const selected=[];for(let i=0;i<Math.min(3,choices.length);i++){const n=(seed+i*47)%choices.length;selected.push(choices.splice(n,1)[0])}return `<section class="fbs-more" data-facebook-recommendations aria-label="更多${E(C.label)}"><h2>再看幾篇${E(C.label)}</h2><div class="fbs-more-grid">${selected.map(mini).join('')}</div><p><a href="/stories/">瀏覽全部${E(C.label)}</a></p></section>`}
function page(path,title,description,body,cover,schema){
 const preview=cover||(schema?.['@type']==='Article'?null:pool[0]?.thumbnail||null);
 const graph=[{'@type':'WebSite',name:C.brand,url:C.base,inLanguage:'zh-Hant-TW'},{'@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:'首頁',item:C.base+'/'},{'@type':'ListItem',position:2,name:C.label,item:C.base+'/stories/'},...(path==='/stories/'?[]:[{'@type':'ListItem',position:3,name:title,item:C.base+path}])]},...(schema?[schema]:[])];
 const html=`<!doctype html><html lang="zh-Hant-TW"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${E(title)}｜${E(C.brand)}</title><meta name="description" content="${E(description)}"><link rel="canonical" href="${C.base+path}"><meta name="robots" content="index,follow,max-image-preview:large"><meta property="og:type" content="${schema?.['@type']==='Article'?'article':'website'}"><meta property="og:title" content="${E(title)}"><meta property="og:description" content="${E(description)}"><meta property="og:url" content="${C.base+path}"><meta property="og:locale" content="zh_TW">${preview?`<meta property="og:image" content="${C.base+preview.src}"><meta property="og:image:alt" content="${E(preview.alt)}"><meta name="twitter:card" content="summary_large_image">`:''}<link rel="stylesheet" href="/assets/css/facebook-stories.css?v=20261201-visual"><script defer src="/assets/js/facebook-stories.js?v=20261201-visual"></script><script type="application/ld+json">${J({'@context':'https://schema.org','@graph':graph})}</script></head><body><header class="fbs-header"><div><a class="fbs-brand" href="/">${E(C.brand)}</a><nav aria-label="主選單"><a href="/">作品與服務</a><a href="/stories/">${E(C.label)}</a><a href="${E(C.contactPath)}">聯絡我們</a></nav></div></header><main class="fbs-shell" id="main"><nav class="fbs-crumb" aria-label="麵包屑"><a href="/">首頁</a> / <a href="/stories/">${E(C.label)}</a></nav>${body}</main>${recommendations(path)}<footer class="fbs-foot"><p>${E(C.brand)} · 小巴老師 陳在紳</p><p><a href="/">回網站首頁</a> · <a href="https://line.me/R/ti/p/@281uducw">LINE 聯絡</a> · <a href="/stories/">所有${E(C.label)}</a></p></footer></body></html>`;
 write(path.replace(/^\//,'' )+'index.html',html);publicPaths.push(path)
}
function textBody(text){return text.split(/\n\s*\n/).map(p=>'<p>'+E(p).replace(/https?:\/\/[^\s<]+/g,u=>`<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`).replaceAll('\n','<br>')+'</p>').join('\n')}
for(const e of all){
 const facts=`<p class="fbs-date"><time datetime="${e.publishedDate}">${e.publishedDate}</time> · ${e.tags.map(E).join(' · ')}</p>`;
 const hero=e.thumbnail&&e.cover?`<figure class="fbs-hero">${image(e.cover,true)}</figure>`:'';
 const note=/(?:[$＄]|NT\$|費用|報價|優惠)/i.test(e.body)?`<p class="fbs-date">方案資訊請參考<a href="/">服務介紹</a>並洽詢確認。</p>`:'';
 const editorial=e.editorialIntro?`<section class="fbs-prose"><h2>拍攝筆記</h2><p>${E(e.editorialIntro)}</p></section>`:'';
 const prose=e.body?`<article class="fbs-prose">${textBody(e.body)}</article>`:'';
 const photos=e.photos.filter(p=>!hero||p.src!==e.cover?.src);
 const figures=a=>a.map(p=>`<figure>${image(p)}<figcaption>${E(p.alt)}</figcaption></figure>`).join('');
 const gallery=photos.length?`<section><h2>照片</h2><div class="fbs-gallery">${figures(photos.slice(0,24))}</div>${photos.length>24?`<details><summary>繼續看其餘 ${photos.length-24} 張照片</summary><div class="fbs-gallery">${figures(photos.slice(24))}</div></details>`:''}</section>`:'';
 const clips=e.videos.length?`<section><h2>影片</h2>${e.videos.map(v=>`<figure><video controls playsinline preload="none" poster="${E(v.poster)}" width="${v.width}" height="${v.height}" aria-label="${E(v.title)}"><source src="${E(v.src)}" type="video/mp4"><a href="${E(v.src)}">開啟影片</a></video><figcaption>${E(v.title)}</figcaption></figure>`).join('')}</section>`:'';
 const attribution=`<p class="fbs-note">Facebook：<a href="${E(e.sourcePageUrl)}" rel="noopener noreferrer" target="_blank">${E(e.sourcePage)}</a></p>`;
 const duration=n=>'PT'+Math.round(n)+'S';
 const schema={'@type':'Article',headline:e.title,description:e.description,inLanguage:'zh-Hant-TW',author:{'@type':'Person',name:'陳在紳',alternateName:'小巴老師'},publisher:{'@type':'Organization',name:C.brand,url:C.base},datePublished:e.sourcePublishedAt,dateModified:'2026-12-01',mainEntityOfPage:C.base+e.path,url:C.base+e.path,keywords:e.tags.join('、'),articleBody:e.body,...(e.thumbnail?{image:[C.base+e.thumbnail.src]}:{}),...(e.videos.length?{video:e.videos.map(v=>({'@type':'VideoObject',name:v.title,description:e.description,thumbnailUrl:C.base+v.poster,contentUrl:C.base+v.src,duration:duration(v.duration),uploadDate:e.sourcePublishedAt}))}:{})};
 page(e.path,e.title,e.description,`<h1>${E(e.title)}</h1>${facts}${hero}${prose}${editorial}${note}${gallery}${clips}${attribution}`,e.thumbnail,schema);
}
function card(e){return `<a class="fbs-card" href="${e.path}">${e.thumbnail?image(e.thumbnail):''}<div><p>${E(e.publishedDate)} · ${E(e.tags.join(' · '))}</p><h2>${E(e.title)}</h2><p>${E(e.description)}</p></div></a>`}
const total=Math.ceil(publicItems.length/24);
for(let n=1;n<=total;n++){
 const path=n===1?'/stories/':`/stories/page/${n}/`,items=publicItems.slice((n-1)*24,n*24);
 const title=C.label+(n>1?`｜第 ${n} 頁`:'');
 const pager=`<nav class="fbs-pages" aria-label="故事分頁">${Array.from({length:total},(_,i)=>`<a href="${i?'/stories/page/'+(i+1)+'/':'/stories/'}"${i+1===n?' aria-current="page"':''}>${i+1}</a>`).join('')}</nav>`;
 page(path,title,`${C.brand}的${C.label}，收錄 ${publicItems.length} 篇圖文、作品相簿與影片，分享拍攝工作、旅程與相聚。${n>1?'第 '+n+' 頁。':''}`,`<h1>${E(title)}</h1><p>從照片、影片和文字，認識我們拍過的作品、一起走過的旅程與相聚時刻。共 ${publicItems.length} 篇故事。</p>${pager}<div class="fbs-grid">${items.map(card).join('')}</div>${pager}`,items[0]?.cover,{'@type':'CollectionPage',name:title,url:C.base+path,hasPart:items.map(e=>({'@type':'Article',headline:e.title,url:C.base+e.path}))});
}
// 保留現有森林故事與露營車故事索引，加入相容欄位供既有列表閱讀。
if(C.legacyIndex){const f=join(OUT,C.legacyIndex);if(existsSync(f)){
 const data=JSON.parse(readFileSync(f,'utf8'));const items=Array.isArray(data)?data:data.articles||[];const kept=items.filter(x=>!x.facebookImported).map(x=>{let path=x.path||x.url||((C.site==='van'?'/trip-stories/':'/stories/')+x.slug+'/');if(path.startsWith(C.base))path=path.slice(C.base.length);return {...x,thumbnailReviewApproved:!!thumbnailReviews[path]?.approved,reviewedThumbnail:reviewedThumbnail(path)}});
 for(const e of all){if(!e.cover)continue;kept.push({storyId:e.caseId,slug:e.slug,title:e.title,description:e.description,publishedDate:e.publishedDate,date:e.publishedDate,modifiedDate:e.modifiedDate,category:C.site==='camp'?'森林故事':e.category,tags:e.tags,status:'published',privacy:'public',path:e.path,url:C.base+e.path,coverImage:e.cover.src,coverImageAlt:e.cover.alt,coverImageWidth:e.cover.width,coverImageHeight:e.cover.height,thumbnailImage:e.thumbnail?.src||"",thumbnailImageAlt:e.thumbnail?.alt||"",thumbnailImageWidth:e.thumbnail?.width||0,thumbnailImageHeight:e.thumbnail?.height||0,readingTime:Math.max(1,Math.ceil(e.body.length/650))+' 分鐘',facebookImported:true,thumbnailReviewApproved:e.thumbnailReviewApproved,reviewedThumbnail:e.thumbnail})}
 kept.sort((a,b)=>String(b.publishedDate||b.date).localeCompare(String(a.publishedDate||a.date)));write(C.legacyIndex,J(Array.isArray(data)?kept:{...data,articles:kept}));
}}
const skip=new Set(['.git','.wrangler','node_modules','assets','content','scripts','src','data','reports','functions','templates','components','dist','admin','clients','client','projects','private','en']);
function htmlFiles(p=OUT){return readdirSync(p,{withFileTypes:true}).flatMap(e=>e.isDirectory()&&!skip.has(e.name)?htmlFiles(join(p,e.name)):e.isFile()&&e.name.endsWith('.html')?[join(p,e.name)]:[])}
let footers=0;
for(const f of htmlFiles()){
 let s=readFileSync(f,'utf8');const rel=f.slice(OUT.length).replace(/index\.html$/,'');
 if(publicPaths.includes(rel)||/noindex|admin-revenue|staff-availability|password_protected/i.test(s)||/\/pages\/(?:admin|staff|contract)|404\.html/.test(f))continue;
 if(C.site==='van')continue; // 既有站已具兩則隨機故事 footer，沿用其共用元件。
 if(C.site==='camp'||C.site==='van'){
  const targets=C.site==='camp'?new Set(['assets/css/main.css','assets/js/camp-stories-hub.js']):new Set(['assets/css/style.css','assets/js/main.js','assets/js/trip-hub.js','assets/js/trip-hub-filter-v3.js']);
  const updated=s.replace(/((?:src|href)=["'])((?:\/|(?:\.\.\/)*)assets\/(?:css|js)\/[^"'?]+)(?:\?[^"']*)?(["'])/g,(full,start,path,end)=>targets.has(path.replace(/^(?:\/|\.\.\/)+/,''))?start+path+'?v=20261201-visual'+end:full);
  if(updated!==s){s=updated;writeFileSync(f,s.replace(/[ \t]+(?=\r?$)/gm,''))}
 }
 if(!/\/(?:stories|trip-stories|works|articles|blog|case|news)\//.test(rel)&&!rel.includes('/pages/resources/'))continue;
 s=s.replace(/<section class="fbs-more" data-facebook-recommendations[\s\S]*?<\/section>/g,'').replace(/<link[^>]*href="\/assets\/css\/facebook-stories\.css[^>]*>/g,'').replace(/<script[^>]*src="\/assets\/js\/facebook-stories\.js[^>]*><\/script>/g,'');
 s=s.replace(/<section\b[^>]*aria-labelledby="related-stories-title"[\s\S]*?<\/section>/,'');
 s=s.replace('</head>','<link rel="stylesheet" href="/assets/css/facebook-stories.css?v=20261201-visual"><script defer src="/assets/js/facebook-stories.js?v=20261201-visual"></script></head>');
 const more=recommendations(rel);s=s.includes('</main>')?s.replace('</main>','</main>'+more):s.replace('</body>',more+'</body>');
 writeFileSync(f,s.replace(/[ \t]+(?=\r?$)/gm,''));footers++;
}
const sitemap=join(OUT,'sitemap.xml');if(existsSync(sitemap)){let s=readFileSync(sitemap,'utf8');const missing=publicPaths.filter(p=>!s.includes('<loc>'+C.base+p+'</loc>'));s=s.replace('</urlset>',missing.map(p=>`<url><loc>${E(C.base+p)}</loc><lastmod>2026-12-01</lastmod></url>`).join('')+'</urlset>');writeFileSync(sitemap,s)}
const llms=join(OUT,'llms.txt');if(existsSync(llms)){let s=readFileSync(llms,'utf8');if(!s.includes(C.base+'/stories/'))writeFileSync(llms,s+`\n- [${C.label}](${C.base}/stories/)\n`)}
mkdirSync(join(R,'reports'),{recursive:true});writeFileSync(join(R,'reports/facebook-stories-build.json'),J({articles:all.length,pages:publicPaths.length,photos:all.reduce((n,e)=>n+e.photos.length,0),videos:all.reduce((n,e)=>n+e.videos.length,0),existingPagesWithRecommendations:footers,paths:publicPaths}));
console.log(`${C.site}: ${all.length} Facebook stories, ${publicPaths.length} pages, ${footers} existing pages with story recommendations`);
