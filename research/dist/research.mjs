import {setupReflections} from './reflections.mjs';
import {renderNoorEvidence} from './noor-evidence.mjs';
import {renderNoorCorpus} from './noor-corpus.mjs';
import {renderNoorSurahProfile} from './noor-surah-profile.mjs';
import {renderNajmArchive} from './najm-archive.mjs';
import {createPersonalStore,createVerseDrafts} from './personal-store.mjs';
import {setupResearchCourt} from './research-court.mjs';
import {groupLibrary, prepareEvidence, sourceCards} from './research-fusion.mjs';
import {setupMotionPolish} from './motion-polish.mjs';
import {setupGemini,verseAssistant,pageAssistant} from './gemini-studio.mjs';
import {renderTafsirQA} from './tafsir-qa.mjs';
import {setupWorkspaceShell} from './workspace-shell.mjs';
import {setupObservatoryDashboard} from './observatory-dashboard.mjs';
import {setupSearchEngine6,parseSearchQuery6,matchesSearchQuery6} from './search-engine-6.mjs';
import {createMigrationBackup} from './migration-engine.mjs';
import {setupOrbitNavigation} from './orbit-navigation.mjs';
import {installLanguageControls, authoredLabel, joinText, localizedNumber, msg, uiAttr, uiMarkup, uiText} from './i18n.mjs';
import {createNotebook} from './notebook.mjs';
import {renderBookmarkPanel,bookmarkRows} from './bookmark-folders.mjs';
import {migrateLegacy} from './legacy-state.mjs';
import {setupSearch} from './library-search.mjs';
import {setupFolio, evidenceButton} from './folio.mjs';
import {setupStudy} from './study.mjs';
import {setupKhatmTracker} from './khatm-tracker.mjs';
import {createExperience} from './experience.mjs';
import {createGrammarReader} from './grammar-reader.mjs';
import {createPackManager} from './book-packs-ui.mjs';
import {createBookReader} from './book-reader.mjs';
import {createWordReader} from './word-reader.mjs';
import {createReadingPane} from './reading-pane.mjs';
import {normalize,matches,validateBackup,mergeBackup,verseReference} from './research-core.mjs';
const $=id=>document.getElementById(id),fa=n=>Number(n).toLocaleString('fa-IR');
const KEY='mansour-research-v1';
let personal={format:KEY,notes:[],bookmarks:[]};
let preferences={surah:1,verse:1,dark:false,font:19,spacing:2.15,layout:'side'};
let notebook, returningReader = false;
let startupWarning='',readingPane,bookReader,wordReader,grammarReader,fullManifest,packManager;
try{migrateLegacy(localStorage,plain)}catch{startupWarning='همهٔ داده‌های قدیمی وارد نشدند. نسخهٔ اصلی آن‌ها روی این دستگاه محفوظ است.'}
const personalStore=createPersonalStore(localStorage);personal=personalStore.model;
try{const p=JSON.parse(localStorage.getItem(KEY+'-prefs')||'{}');preferences={...preferences,...p};returningReader=Boolean(p?.surah);}catch{startupWarning='ذخیرهٔ قبلی قابل خواندن نیست. پیش از ذخیرهٔ جدید، فایل پشتیبان خود را بررسی کنید.';}
let content,catalog,noorManifest,offlineManifest,selected,tab='tafsir',activeView='reader',renderTicket=0,libraryLimit=36,bookMatches=[],mizanCatalog,mizanRows=[],mizanTicket=0;
const cache=new Map(),drafts=createVerseDrafts(localStorage);
const titles={home:'خانهٔ منصور',notebook:'دفتر منصور',community:'همراهی با منصور',packs:'بسته‌های کتابخانهٔ آفلاین',book:'کتاب‌خوان منصور',words:'واژه‌ها، ریشه‌ها و کاربردها',reader:'مطالعه، در کنار پژوهش',library:'کتابخانهٔ پژوهشی منصور',mizan:'کتاب‌خوان المیزان',notes:'دفتر پژوهش',settings:'تنظیمات نمایش',sources:'منابع و پوشش محتوا'};
function toast(message){uiText($('toast'), authoredLabel(message));$('toast').hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('toast').hidden=true,4000);}
function el(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)uiText(e, text);if(cls)e.className=cls;return e;}
function plain(value){const parsed=new DOMParser().parseFromString(String(value??''),'text/html');parsed.querySelectorAll('script,style').forEach(e=>e.remove());parsed.querySelectorAll('br').forEach(e=>e.replaceWith('\n'));return parsed.body.textContent||'';}
function withoutAddresses(value){return String(value??'').replace(/\b(?:https?:\/\/|www\.)\S+/gi,'').trim();}
function remember(){try{localStorage.setItem(KEY+'-prefs',JSON.stringify(preferences));}catch{toast(msg("research.settings_could_not_be_saved_check_available"));}}
function showPersonalRecovery(){
  if(!personalStore.blocked||$('personal-recovery'))return;
  const box=el('aside',undefined,'empty');box.id='personal-recovery';box.setAttribute('role','alert');
  box.append(el('p',msg('recovery.personalBlocked')));
  const button=el('button',msg('recovery.rawBackup'));button.type='button';button.disabled=personalStore.raw===null;
  button.onclick=()=>download('mansour-research-recovery.txt',personalStore.raw,'text/plain;charset=utf-8');
  box.append(button);document.querySelector('main').prepend(box);
}
function persist(next){
  const result=personalStore.commit(next);personal=personalStore.model;
  if(result.status==='saved')return true;
  if(result.status==='blocked'){showPersonalRecovery();toast(msg('recovery.personalBlocked'));}
  else if(result.status==='conflict'){renderNotes();toast(msg('research.data_changed_in_another_window_please_select'));}
  else toast(msg('research.save_failed_back_up_your_notes_and'));
  return false;
}
async function data(url,optional=false){if(!cache.has(url)&&cache.size>=40)cache.delete(cache.keys().next().value);if(!cache.has(url))cache.set(url,fetch(url).then(r=>{if(!r.ok)throw Error(`فایل در دسترس نیست: ${url}`);return r.json();}).catch(e=>{cache.delete(url);throw e}));try{return await cache.get(url);}catch(e){if(optional)return null;throw e;}}
function option(value,text){const o=el('option',text);o.value=value;return o;}
function currentLabel(a=selected){return `${content.surahs.find(s=>s.id===a.surah_id)?.name_ar}، آیهٔ ${fa(a.number)}`;}
function setView(view){if(activeView!==view)document.dispatchEvent(new CustomEvent('mansour-leave',{detail:activeView}));activeView=view;document.body.dataset.view=view;document.querySelectorAll('.view').forEach(v=>v.hidden=v.id!==view);document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('active',b.dataset.view===view));uiText($('page-title'), authoredLabel(titles[view]));document.dispatchEvent(new CustomEvent('mansour-view',{detail:view}));if(view==='library')renderLibrary();if(view==='packs')packManager?.refresh().catch(e=>toast(e.message));if(view==='notes')renderNotes();if(view==='sources'){renderSources();renderNoorCoverage().catch(e=>toast(e.message));}if(view==='mizan'&&!mizanCatalog)loadMizan().catch(e=>toast(e.message));}
function setSurah(id,verse=1){const surah=content.surahs.find(s=>s.id===Number(id))||content.surahs[0];$('surah').value=surah.id;$('verse').replaceChildren(...Array.from({length:surah.ayah_count},(_,i)=>option(i+1,localizedNumber(i+1))));$('verse').value=Math.min(Math.max(1,Number(verse)||1),surah.ayah_count);selectVerse();if($('surah-profile')?.open)showSurahProfile(surah.id);}
let profileTicket=0;
async function showSurahProfile(surah){const ticket=++profileTicket,host=$('surah-profile-body');host.replaceChildren(el('p','در حال خواندن معرفی سوره…'));try{const node=await renderNoorSurahProfile({surah,load:data,plain});if(ticket===profileTicket)host.replaceChildren(node);}catch(error){if(ticket===profileTicket)host.replaceChildren(el('p',error.message));}}
$('surah-profile').addEventListener('toggle',()=>{if($('surah-profile').open&&content)showSurahProfile(Number($('surah').value));});
function selectVerse(){selected=content.ayahs.find(a=>a.surah_id===Number($('surah').value)&&a.number===Number($('verse').value));$('juz-jump').value=selected.juz;$('page-jump').value=selected.page;preferences.surah=selected.surah_id;preferences.verse=selected.number;remember();uiText($('quran-text'), selected.text_original);uiText($('surah-title'), msg("research.surah_0", content.surahs.find(s=>s.id===selected.surah_id).name_ar));uiText($('verse-meta'), msg("research.verse_0_juz_1_page_2", localizedNumber(selected.number), localizedNumber(selected.juz), localizedNumber(selected.page)));uiText($('location'), msg('research.0_verse_1',content.surahs[selected.surah_id-1].name_ar,selected.number));uiText($('bookmark'), (personal.bookmarks.includes(selected.id) ? msg("research.bookmarked") : msg("research.bookmark")));showVerseNote();$('prev').disabled=selected.id===1;$('next').disabled=selected.id===6236;document.dispatchEvent(new CustomEvent('mansour-verse'));renderTranslation();renderResearch();readingPane?.render().catch(e=>toast(e.message));}
let translationTicket=0;
async function renderTranslation(){$('translation-text').textContent='';const ticket=++translationTicket,a=selected,choice=$('translation').value;let text='',footnotes='';try{if(choice.startsWith('noor:')){const d=await data(`research-data/${a.surah_id}.json`);text=(d.translations[a.number]||[]).find(t=>String(t.bookId)===choice.slice(5))?.text||'ترجمه‌ای برای این آیه در این منبع ثبت نشده است.';}else{const e=content.books.find(b=>b.id===choice)?.entries.find(e=>e.ayah_id===a.id);text=e?.text||'ترجمه در دسترس نیست.';footnotes=e?.footnotes||'';}if(ticket!==translationTicket)return;uiText($('translation-text'), plain(text));uiText($('translation-footnotes'), plain(footnotes));}catch(e){if(ticket===translationTicket)uiText($('translation-text'), e.message);}}
function empty(text){return el('div',authoredLabel(text),'empty');}
const openLibraryGroups=new Set();
async function renderResearch(){const ticket=++renderTicket,a=selected,which=tab;$('research-body').replaceChildren(el('p',msg("research.loading_source"),'footnote'));$('tafsir-controls').hidden=which!=='tafsir';try{let node;if(which==='noor'){node=await renderNoorCorpus({ayah:a,data,plain,notebook,onOpenNote:id=>{setView('notebook');notebook.open(id)}});}else if(which==='najm'){node=await renderNajmArchive({ayah:a,data,notebook,onOpenNote:id=>{setView('notebook');notebook.open(id)},go:setSurah});}else if(which==='grammar'||which==='rhetoric'){node=await grammarReader.renderVerse(a,which);}else if(which==='words'){node=await wordReader.renderVerse(a);}else if(which==='qa'){node=await renderTafsirQA({assistant:verseAssistant,ayah:a,label:currentLabel(a),content,offlineManifest,data,plain,copyText,toast,notebook,onOpenNote:id=>{setView('notebook');notebook.open(id)}});}else if(which==='references'){const d=await data(`research-data/${a.surah_id}.json`),refs=d.references[a.number]||[];node=el('div');node.append(el('p',msg("research.0_source_references_these_are_pointers_to", localizedNumber(refs.length)), 'footnote'));for(const r of refs){const card=el('article',undefined,'ref-card');card.append(el('h3',(r.title || msg("research.unrecorded_title"))),el('p',msg("research.vol_0_page_1_paragraph_2", r.volume??'—', r.page??'—', r.startParagraph??'—')));const id=String(r.automation).padStart(5,'0'),book=catalog.find(b=>b.id===id);if(book){const btn=el('button',msg("research.view_in_library_catalogue"));btn.onclick=()=>{$('library-search').value=book.title;setView('library');};card.append(btn);if(availableBook(id)){const read=el('button',msg("research.open_book_page"),'primary');read.onclick=()=>openCatalogBook(id,{volumeId:r.volume,label:r.page}).catch(e=>toast(e.message));card.append(read);}}node.append(card);}if(!refs.length)node.append(empty('برای این آیه ارجاعی در دادهٔ واردشده ثبت نشده است.')); }else if(which==='related'){
 const d=await data('offline/similarity/'+a.surah_id+'.json',true),rows=d?.[a.number]||[];node=el('div');
 node.append(el('p',msg("research.these_are_recorded_links_in_the_offline"),'footnote'));
 const filter=el('input');uiAttr(filter, "placeholder", msg("research.find_a_related_verse_or_surah"));uiAttr(filter, 'aria-label', msg("research.search_related_verses"));filter.className='wide-input';const list=el('div');
 const render=()=>{list.replaceChildren();let count=0;for(const r of rows){const target=content.ayahs.find(v=>v.id===r.id);if(!target||!matches(currentLabel(target)+' '+target.text_original,filter.value))continue;count++;const card=el('article',undefined,'related-card ref-card'),go=el('button',msg("research.read_verse"));go.onclick=()=>{setSurah(target.surah_id,target.number);window.scrollTo(0,0)};card.append(el('h3',currentLabel(target)),el('p',target.text_original,'source-text'),el('small',joinText(msg("research.recorded_value"), " ", localizedNumber(r.p), " ", msg("research.relation_code"), " ", localizedNumber(r.type))),go);list.append(card)}if(!count)list.append(empty('پیوندی با این مشخصات در بستهٔ موجود نیست.'))};filter.oninput=render;render();node.append(filter,list);
 }else if(which==='hadith'){
const d=await data(`offline/hadith/${a.surah_id}.json`,true);node=el('div');node.append(el('p',msg("research.up_to_eight_excerpts_per_verse_from"),'footnote'));const rows=d?.[a.number]||[];for(const r of rows){const card=el('article',undefined,'excerpt');card.append(el('h3',(r.title || msg("research.narration"))),el('div',plain(r.text),'source-text'),el('p',msg("research.vol_0_page_1_mansour_offline_pack", r.volume??'—', r.page??'—'),'citation'));node.append(card);}if(!rows.length)node.append(empty('روایتی برای این آیه در بستهٔ موجود نیست.'));}else{const ids=[$('tafsir-one').value,$('tafsir-two').value].filter(Boolean);node=el('div',undefined,`tafsir-columns${ids.length>1?' comparing':''}`);for(const id of ids)node.append(await tafsirColumn(id,a));}if(ticket===renderTicket)$('research-body').replaceChildren(prepareEvidence(node,a,notebook,id=>{setView('notebook');notebook.open(id)}));}catch(e){if(ticket===renderTicket)$('research-body').replaceChildren(empty(e.message));}}
async function tafsirColumn(id,a){const section=el('section'),header=el('div',undefined,'source-heading');const name=id==='moyassar'?'التفسير الميسر':offlineManifest.books[id];header.append(el('h3',name));section.append(header);if(id==='moyassar'){const book=content.books.find(b=>b.id===id),entry=book?.entries.find(e=>e.ayah_id===a.id);section.append(el('div',plain(entry?.text||'متن موجود نیست.'),'source-text'));if(entry?.footnotes)section.append(el('p',plain(entry.footnotes),'footnote'));section.append(el('p',msg("research.0_quranenc_edition_1", book?.author||'', book?.version||'ثبت‌نشده'),'citation'));if(entry?.text) section.append(evidenceButton({a,id,title:name,quote:plain(entry.text),edition:book?.version,documentId:'content.json',sectionId:'books/'+content.books.indexOf(book)+'/entries/'+book.entries.indexOf(entry)}));return section;}const d=await data(`offline/tafsir/${id}/${a.surah_id}.json`,true),rows=d?.[a.number]||[];section.append(el('p',msg("research.excerpts_linked_to_the_verse_may_begin"),'footnote'));for(const group of rows){for(const p of group.pages||[]){const block=el('article',undefined,'excerpt');block.append(el('div',plain(p.text),'source-text'),el('p',msg("research.0_vol_1_page_2", group.title||name, group.volume??'—', p.page??'—'),'citation'));if(p.text)block.append(evidenceButton({a,id,title:group.title||name,quote:plain(p.text),volume:group.volume,page:p.page,position:section.childElementCount,edition:String(offlineManifest.version),documentId:'offline/tafsir/'+id+'/'+a.surah_id+'.json',sectionId:a.number+'/'+rows.indexOf(group)+'/pages/'+group.pages.indexOf(p)}));section.append(block);}}if(!rows.length)section.append(empty('برای این آیه متنی در این بسته موجود نیست. منبع دیگری را انتخاب کنید.'));return section;}
function availableBook(id){return fullManifest?.books.find(b=>b.id===id)||((fullManifest?.booklets||[]).some(b=>b.seriesId===id&&b.available)?fullManifest.books.find(b=>b.id===fullManifest.booklets.find(x=>x.seriesId===id).mainSeriesId):null);}
async function openCatalogBook(id,options={}){const full=availableBook(id);if(!full)return toast(msg("research.source_text_unavailable_in_the_current_pack"));if(fullManifest.packaging==='packs'){await packManager.refresh();if(!packManager.hasBook(full)){setView('packs');toast(joinText(msg("research.for_this_book_import_packs"), " ", full.packs.map(p=>p.split('-')[1]).join('، '), " ", msg("research.to_read")));return;}}const booklet=(fullManifest.booklets||[]).find(b=>b.seriesId===id&&b.available);await bookReader.open(full.id,booklet?{volumeId:booklet.mainDocumentId,booklet,...options}:options);}
function renderLibrary(){const query=$('library-search').value;bookMatches=catalog.filter(b=>($('library-content').value==='all'||availableBook(b.id))&&matches([b.title,b.author,b.publisher,...b.subjects].join(' '),query)&&(!$('library-language').value||b.languages.includes($('library-language').value))&&(!$('library-subject').value||b.subjects.includes($('library-subject').value)));const sort=$('library-sort').value;if(sort!=='default')bookMatches.sort((a,b)=>(a[sort]||'').localeCompare(b[sort]||'','fa'));uiText($('library-count'), msg("research.0_of_1_collections", localizedNumber(bookMatches.length), localizedNumber(catalog.length)));$('library-list').replaceChildren();for(const b of bookMatches.slice(0,libraryLimit)){const card=el('article',undefined,'book-card'),body=el('div');const fullCover=availableBook(b.id)?.cover;if(fullCover){const cover=el('img');cover.src='full-books/'+fullCover;uiAttr(cover, "alt", joinText(msg("research.volume"), " ", b.title));cover.loading='lazy';cover.className='book-cover';card.append(cover,body)}else card.append(el('div','ک','book-icon'),body);body.append(el('h3',b.title),el('p',(b.author || msg("research.author_unrecorded"))),el('small',msg("research.0_volumes_catalogue_only", localizedNumber(b.volumes||0))));const details=el('details');details.append(el('summary',msg("research.more_catalogue_details")),el('p',msg("research.publisher_0", b.publisher||'نامشخص')),el('p',msg("research.subject_0", b.subjects.join('، ')||'ثبت نشده')),el('p',msg("research.source_id_0", b.id)));body.append(details);const full=availableBook(b.id),booklet=(fullManifest?.booklets||[]).find(x=>x.seriesId===b.id&&x.available);if(full){const read=el('button',(booklet ? msg("research.read_treatise_in_parent_book") : msg("research.read_text_0_volumes", localizedNumber(full.volumes.length))),'primary');read.onclick=()=>openCatalogBook(b.id).catch(e=>toast(e.message));body.append(read);uiText(body.querySelector('small'), (booklet ? msg("research.0_pages_in_the_parent_book", localizedNumber(booklet.pageIds.length)) : msg("research.0_text_pages", localizedNumber(full.volumes.reduce((n,v)=>n+v.pages,0)))));}$('library-list').append(card);}if($('group-library')?.checked)groupLibrary($('library-list'),bookMatches.slice(0,libraryLimit),openLibraryGroups);$('more-books').hidden=bookMatches.length<=libraryLimit;if(!bookMatches.length)$('library-list').append(empty('کتابی با این عبارت پیدا نشد.'));}
function renderNotes(){const query=$('notes-search').value;renderBookmarkPanel({model:personal,folders:preferences.bookmarkFolders,commit:persist,content,go:a=>{setSurah(a.surah_id,a.number);setView('reader')},label:currentLabel,toast,refresh:renderNotes});$('notes-list').replaceChildren();const notes=personal.notes.filter(n=>matches(n.text,query));for(const note of notes){const a=content.ayahs.find(a=>a.id===note.ayahId);if(!a)continue;const card=el('article',undefined,'note-card'),actions=el('div',undefined,'note-actions'),go=el('button',msg("research.return_to_verse")),del=el('button',msg("research.delete"));go.onclick=()=>{setSurah(a.surah_id,a.number);setView('reader')};del.onclick=()=>{if(confirm(msg("research.delete_this_note"))&&persist({...personal,notes:personal.notes.filter(n=>n.id!==note.id)})){if(selected.id===note.ayahId)showVerseNote();renderNotes();}};actions.append(go,del);card.append(el('h3',currentLabel(a)),el('p',note.text),actions);$('notes-list').append(card);}if(!notes.length)$('notes-list').append(empty('یادداشتی برای نمایش وجود ندارد.'));}
function renderSources(){const root=$('sources-list');root.replaceChildren();const overview=el('article',undefined,'source-card');overview.append(el('h3',msg("research.collection_contents")),el('p',msg("research.quran_0_surahs_and_1_verses_catalogue", localizedNumber(content.surahs.length), localizedNumber(content.ayahs.length), localizedNumber(catalog.length))),el('p',msg("research.source_origins_and_usage_terms_are_listed")),el('p',(fullManifest ? msg("research.full_text_0_collections_1_volumes_2", localizedNumber(fullManifest.counts.books), localizedNumber(fullManifest.counts.volumes), localizedNumber(fullManifest.counts.pages)) : msg("research.full_text_catalogue_unavailable"))),el('p',msg("research.lexical_and_grammatical_data_cover_6_236")));root.append(overview);for(const s of content.sources){const card=el('article',undefined,'source-card');card.append(el('h3',(s.title || s.id)),el('p',(s.license_name || msg("research.licence_unspecified_in_source_data"))));const details=el('details');details.append(el('summary',msg("research.recorded_licence_text")),el('p',(withoutAddresses(s.license_text) || msg("research.no_text_recorded_in_the_input_pack"))));card.append(details);root.append(card);}const assets=el('article',undefined,'source-card');assets.append(el('h3',msg("research.fonts_audio_and_other_content")),el('p',msg("research.bundled_fonts_retain_their_licence_notices_audio")));root.append(assets);}
async function renderNoorCoverage(){const root=$('sources-list');const quran=await data('noor-corpus/manifest.json',true);if(!quran)return;const card=el('article',undefined,'source-card');card.append(el('h3','پوشش واقعی متن‌های قرآنی'),el('p',`${fa(quran.coverage.length)} آیه از ۶٬۲۳۶ آیهٔ قرآن`),el('p','ترجمه‌ها، گزیده‌ها و قطعه‌های تفسیری و شواهد واژگانی در همین برنامه خوانده می‌شوند. پوشش تکمیلی محدود است.','footnote'));root.querySelector('[data-noor-coverage]')?.remove();card.dataset.noorCoverage='';root.prepend(card);}
let searchTicket=0;
async function search(){const query=$('search').value.trim(),ticket=++searchTicket,parsed=parseSearchQuery6(query);if(!query){$('search-results').hidden=true;return;}const result=$('search-results');result.hidden=false;result.replaceChildren(el('p',msg("research.searching")));await new Promise(r=>setTimeout(r,0));const books=content.books.map(b=>({book:b,entries:new Map(b.entries.map(e=>[e.ayah_id,e]))}));const hits=[];for(const a of content.ayahs){const fields=[{name:'قرآن',text:a.text_original},...books.map(b=>({name:b.book.title,text:b.entries.get(a.id)?.text||''}))];const hit=fields.find(f=>matchesSearchQuery6(f.text,parsed));if(hit)hits.push({ayah:a,hit});}if(ticket!==searchTicket)return;result.replaceChildren(el('p',msg("research.0_results_in_the_quran_rawwad_and", localizedNumber(hits.length)),'footnote'));const close=el('button',msg("research.close_results"));close.onclick=()=>result.hidden=true;result.append(close);for(const {ayah:a,hit}of hits.slice(0,100)){const b=el('button',undefined,'search-item');b.append(el('small',`${currentLabel(a)} · ${hit.name}`),el('p',(hit.text.length>280 ? hit.text.slice(0,280)+'…' : hit.text)));b.onclick=()=>{setSurah(a.surah_id,a.number);result.hidden=true;};result.append(b);}if(!hits.length)result.append(empty('نتیجه‌ای پیدا نشد.'));}
async function loadMizan(){mizanCatalog=await data('almizan/catalog.json');$('mizan-volume').replaceChildren(...mizanCatalog.volumes.map(v=>option(v.volume,msg("research.volume_0", localizedNumber(v.volume)))));await loadMizanVolume();}
async function loadMizanVolume(){pageAssistant($('mizan-text'),null);const ticket=++mizanTicket,volume=Number($('mizan-volume').value);uiText($('mizan-text'), msg("book-reader.loading_volume"));const rows=await data(`almizan/${volume}.json`);if(ticket!==mizanTicket)return;mizanRows=rows;const pages=[...new Set(rows.map(r=>r.pdfPage))].sort((a,b)=>a-b);$('mizan-page').replaceChildren(...pages.map(p=>option(p,localizedNumber(p))));renderMizanPage();}
function renderMizanPage(){const page=Number($('mizan-page').value);const rows=mizanRows.filter(r=>r.pdfPage===page);
 uiText($('mizan-text'), rows.map(r=>plain(r.text)).join('\n\n'));
 pageAssistant($('mizan-text'),{text:$('mizan-text').textContent,bookId:'mizan',bookTitle:rows[0]?.bookTitle,volume:rows[0]?.volume,page,lang:rows[0]?.language,pdf:true});$('mizan-prev').disabled=$('mizan-page').selectedIndex<=0;$('mizan-next').disabled=$('mizan-page').selectedIndex>=$('mizan-page').options.length-1;}
async function copyText(text){if(window.MansourDesktop){await window.MansourDesktop.copyText(text);return;}if(window.MansourAndroid){window.MansourAndroid.copyText(text);return;}await navigator.clipboard.writeText(text);}
window.jameBack=()=>{const drawer=$('tools-drawer');if(drawer?.open){drawer.close();return true;}if(!$('search-results').hidden){$('search-results').hidden=true;return true;}if(activeView!=='reader'){setView('reader');return true;}return false;};
function download(name,body,type){if(window.MansourAndroid){window.MansourAndroid.saveDocument(name,body,type);return;}const url=URL.createObjectURL(new Blob([body],{type})),a=el('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);}

const themes=[['emerald','سبز منصور','#1c6958'],['sky','آبی آسمانی','#245b93'],['sepia','کاغذ کرم','#76502d'],['rose','ارغوانی','#803f68'],['night','شب','#8bd2b2'],['contrast','کنتراست بالا','#ffe600'],['ivory','عاجی و زمردی','#0b3b34'],['midnight','سرمه‌ای نیمه‌شب','#13b99b'],['amoled','مشکی AMOLED','#18a98e'],['high-contrast','کنتراست زیاد روز','#00332c'],['forest','جنگل زمردی','#135b40'],['mist','مه پاستلی','#705c92'],['violet','بنفش سلطنتی','#633da4'],['ocean','فیروزهٔ اقیانوسی','#066a70'],['mono','تک‌رنگ','#242a2a']];
function applyAppearance(){
 if(!themes.some(t=>t[0]===preferences.theme))preferences.theme=preferences.dark?'midnight':'ivory';
 preferences.font=Math.min(28,Math.max(15,Number(preferences.font)||19));
 preferences.spacing=[1.9,2.15,2.6].includes(Number(preferences.spacing))?Number(preferences.spacing):2.15;
 preferences.layout=preferences.layout==='stack'?'stack':'side';
 preferences.dark=['night','contrast','midnight','amoled'].includes(preferences.theme);
 document.documentElement.dataset.theme=preferences.theme;
 document.body.classList.toggle('dark',preferences.dark);document.body.dataset.theme=preferences.theme;document.body.dataset.layout=preferences.layout;
 document.documentElement.style.setProperty('--reading',preferences.font+'px');document.documentElement.style.setProperty('--spacing',preferences.spacing);
 for(const [key,offset] of [['qSize',13],['tSize',0],['bSize',0]]){const size=Number(preferences[key])||preferences.font+offset;document.body.style.setProperty('--'+key,size+'px');if($(key))$(key).value=size;}
 uiText($('theme').querySelector('span'), (preferences.dark ? msg("research.day_mode") : msg("research.night_mode")));
 $('setting-font').value=preferences.font;uiText($('font-value'), localizedNumber(preferences.font));$('setting-spacing').value=preferences.spacing;$('setting-layout').value=preferences.layout;
 document.querySelectorAll('[data-choice]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.choice===preferences.theme)));
}
for(const [id,title,color] of themes){const b=el('button',authoredLabel(title),'theme-choice');b.dataset.choice=id;const swatch=el('span');swatch.style.background=color;b.prepend(swatch);b.onclick=()=>{preferences.theme=id;applyAppearance();remember()};$('theme-choices').append(b);}
for(const [id,key] of [['setting-font','font'],['setting-spacing','spacing'],['setting-layout','layout']])$(id).oninput=()=>{preferences[key]=$(id).value;if(key==='font'){delete preferences.qSize;delete preferences.tSize;delete preferences.bSize;}applyAppearance();remember()};

async function init(){[content,catalog,noorManifest,offlineManifest]=await Promise.all([data('content.json'),data('research-data/catalog.json'),data('research-data/manifest.json'),data('offline/manifest.json')]);if(content.surahs.length!==114||content.ayahs.length!==6236)throw Error('شمارش متن قرآن معتبر نیست.');$('surah').replaceChildren(...content.surahs.map(s=>option(s.id,`${fa(s.id)} · ${s.name_ar}`)));$('translation').replaceChildren(...content.books.filter(b=>b.kind==='translation').map(b=>option(b.id,b.title)),...noorManifest.translationBooks.map(b=>option(`noor:${b.id}`,b.title)));if([...$('translation').options].some(o=>o.value===preferences.quranTranslation))$('translation').value=preferences.quranTranslation;if(!content.books.some(b=>b.kind==='translation'&&/^en(?:-|$)/i.test(b.language||''))&&!noorManifest.translationBooks.some(b=>/^en(?:-|$)/i.test(b.language||''))){const hint=el('small',msg('home.noEnglish'),'footnote');$('translation').closest('.card-top').after(hint);}const choices=[['moyassar','التفسير الميسر'],...Object.entries(offlineManifest.books)];$('tafsir-one').replaceChildren(...choices.map(([id,title])=>option(id,title)));$('tafsir-two').replaceChildren(option('',msg("research.no_comparison")),...choices.map(([id,title])=>option(id,title)));$('tafsir-one').value='317';$('tafsir-two').value='21';applyAppearance();
 $('juz-jump').replaceChildren(...Array.from({length:30},(_,i)=>option(i+1,localizedNumber(i+1))));
 for(const [id,field,label] of [['library-language','languages','همهٔ زبان‌ها'],['library-subject','subjects','همهٔ موضوع‌ها']]){$(id).replaceChildren(option('',authoredLabel(label)),...[...new Set(catalog.flatMap(b=>b[field]))].sort((a,b)=>a.localeCompare(b,'fa')).map(v=>option(v,(field==='languages' ? ({fa:'فارسی',ar:'عربی',en:'انگلیسی',ur:'اردو'}[v] || v) : v))));$(id).onchange=()=>{libraryLimit=36;renderLibrary()};}
 fullManifest=await data('full-books/manifest.json',true);if(fullManifest){for(const b of fullManifest.books)if(!catalog.some(c=>c.id===b.id))catalog.push({id:b.id,title:b.title,author:b.author,publisher:'',volumes:b.volumes.length,languages:[b.language||'ar'],subjects:[b.subject||''],availability:'text'});}packManager=createPackManager({load:data,fa,toast,openView:setView});packManager.refresh().catch(()=>{});if(fullManifest)bookReader=createBookReader({manifest:fullManifest,load:data,normalize,matches,openView:setView,copyText,toast});grammarReader=createGrammarReader({load:data,fa});wordReader=createWordReader({ayahs:content.ayahs,load:data,matches,fa,select:(s,v)=>{setSurah(s,v);setView('reader');readingPane?.revealResearch();document.querySelector('[data-tab=words]').click()},view:setView,toast});wordReader.init().catch(e=>toast(e.message));readingPane=createReadingPane({content,preferences,selected:()=>selected,translation:()=>$('translation').value,load:data,plain,select:setSurah,remember,isMarked:id=>personal.bookmarks.includes(id),toggleMark});setSurah(preferences.surah,preferences.verse);$('loading').hidden=true;notebook=createNotebook({host:$('notebook'),toast,download,legacyNotes:()=>personal.notes.map(n=>({...n,label:currentLabel(content.ayahs.find(a=>a.id===n.ayahId))}))});setupGemini({notebook,copyText,setView});createExperience({openView:setView,copyText,download,toast});setView('home');document.body.dataset.ready='true';if(startupWarning)toast(startupWarning);}
$('nav').onclick=e=>{const b=e.target.closest('button[data-view]');if(b)setView(b.dataset.view);};
$('library-content').onchange=()=>{libraryLimit=36;renderLibrary()};$('library-sort').onchange=renderLibrary;$('library-reset').onclick=()=>{$('library-search').value='';$('library-language').value='';$('library-subject').value='';$('library-sort').value='default';libraryLimit=36;renderLibrary()};
$('juz-jump').onchange=()=>{const a=content.ayahs.find(a=>a.juz===Number($('juz-jump').value));if(a)setSurah(a.surah_id,a.number)};
$('go-page').onclick=()=>{const a=content.ayahs.find(a=>a.page===Number($('page-jump').value));if(a)setSurah(a.surah_id,a.number);else toast(msg("research.enter_a_page_from_1_to_604"))};
$('surah').onchange=()=>setSurah($('surah').value);$('verse').onchange=selectVerse;$('translation').onchange=()=>{preferences.quranTranslation=$('translation').value;remember();if(tab==='qa')renderResearch();renderTranslation();readingPane?.render().catch(e=>toast(e.message));};
for(const [id,delta]of [['prev',-1],['next',1]])$(id).onclick=()=>{const a=content.ayahs.find(a=>a.id===selected.id+delta);if(a)setSurah(a.surah_id,a.number)};
$('tabs').onclick=e=>{const b=e.target.closest('button[data-tab]');if(!b)return;tab=b.dataset.tab;document.querySelectorAll('#tabs button').forEach(x=>x.classList.toggle('active',x===b));renderResearch();};
$('tafsir-one').onchange=renderResearch;$('tafsir-two').onchange=renderResearch;
$('theme').onclick=()=>{preferences.theme=preferences.dark?'emerald':'night';applyAppearance();remember();};
for(const [id,d]of [['smaller',-1],['larger',1]])$(id).onclick=()=>{preferences.font=Math.min(28,Math.max(15,(Number(preferences.font)||19)+d));for(const key of ['qSize','tSize','bSize'])if(preferences[key])preferences[key]=Math.max(12,Math.min(50,Number(preferences[key])+d));applyAppearance();remember();};
const folderButton=el('button',msg("research.bookmark_in_folder"));$('bookmark').after(folderButton);
const folderDialog=document.createElement('dialog');folderDialog.className='verse-dialog';uiAttr(folderDialog, 'aria-label', msg("research.bookmark_folder_alt"));uiMarkup(folderDialog, '<form><label>نام پوشه<input name="folder" required maxlength="60"></label><label>رنگ نشان<input name="color" type="color"></label><button>ثبت نشان</button><button name="cancel" type="button">انصراف</button></form>');document.body.append(folderDialog);
const folderForm=folderDialog.querySelector('form');folderForm.elements.cancel.onclick=()=>folderDialog.close();
folderButton.onclick=()=>{const old=bookmarkRows(personal,preferences.bookmarkFolders).find(r=>r.ayah===selected.id);folderForm.elements.folder.value=old?.folder||'عمومی';folderForm.elements.color.value=old?.color||'#93732b';folderDialog.showModal()};
folderForm.onsubmit=e=>{e.preventDefault();const folder=folderForm.elements.folder.value.trim();if(!folder)return;const rows=bookmarkRows(personal,preferences.bookmarkFolders),old=rows.find(r=>r.ayah===selected.id);const row={id:old?.id||'verse-'+selected.id,ayah:selected.id,folder,color:folderForm.elements.color.value};const next={...personal,bookmarks:[...new Set([...personal.bookmarks,selected.id])],bookmarkRows:old?rows.map(r=>r.id===old.id?row:r):[...rows,row]};if(persist(next)){readingPane?.render();folderDialog.close();uiText($('bookmark'), msg("research.bookmarked"));toast(msg("research.bookmark_saved_in_folder"))}};
function toggleMark(verseId){const rows=bookmarkRows(personal,preferences.bookmarkFolders),old=rows.find(r=>r.ayah===verseId),updated=old?rows.filter(r=>r.id!==old.id):[...rows,{id:'verse-'+verseId,ayah:verseId,folder:'عمومی',color:'#93732b'}];const ids=[...new Set(updated.map(r=>r.ayah))];if(persist({...personal,bookmarks:ids,bookmarkRows:updated}) && verseId===selected.id)uiText($('bookmark'), (ids.includes(verseId) ? msg("research.bookmarked") : msg("research.bookmark")));};
$('bookmark').onclick=()=>{toggleMark(selected.id);readingPane?.render()};
let reflections;
const draftStatus=el('span',undefined,'footnote');
draftStatus.setAttribute('role','status');
const discardDraft=el('button',msg('draft.discard'));
discardDraft.type='button';
function savedText(){return personal.notes.find(n=>n.ayahId===selected.id)?.text??''}
function updateDraftStatus(){
  const dirty=drafts.has(selected.id);
  discardDraft.hidden=!dirty;
  const message=drafts.unsaved(selected.id)?msg('draft.failed'):dirty?msg('draft.local'):'';
  if(draftStatus.textContent!==String(message))uiText(draftStatus,message);
}
function showVerseNote(){
  $('note-text').value=drafts.get(selected.id)??savedText();
  updateDraftStatus();
}
discardDraft.onclick=()=>{
  if(!confirm(msg('draft.confirm')))return;
  drafts.delete(selected.id);
  showVerseNote();
};
$('note-text').oninput=()=>{
  if(!selected)return;
  const value=$('note-text').value;
  if(value===savedText())drafts.delete(selected.id);
  else drafts.set(selected.id,value);
  updateDraftStatus();
};
$('save-note').onclick=()=>{
  const text=$('note-text').value.trim();
  if(!text||text.length>100000){
    const issue=msg(text?'research.note_is_too_long':'research.write_your_note_first');
    toast(issue);reflections?.feedback(issue,true);return;
  }
  const old=personal.notes.find(n=>n.ayahId===selected.id);
  const note={id:old?.id||crypto.randomUUID(),ayahId:selected.id,text,updatedAt:new Date().toISOString()};
  if(!persist({...personal,notes:old?personal.notes.map(n=>n===old?note:n):[...personal.notes,note]})){
    reflections?.feedback($('toast').textContent,true);return;
  }
  $('note-text').value=text;
  drafts.delete(selected.id);updateDraftStatus();
  const saved=msg('research.note_saved_for_this_verse');
  toast(saved);
  if(!drafts.unsaved(selected.id))reflections?.feedback();
};
$('copy').onclick=async()=>{try{await copyText(`${selected.text_original}\n${$('translation-text').textContent}\n${currentLabel()} · ${$('translation').selectedOptions[0].textContent}\nمتن قرآن: Tanzil.net`);toast(msg("research.text_and_citation_copied"));}catch{toast(msg("research.automatic_copy_failed_select_the_text_and"));}};
let lastSelection='';document.addEventListener('selectionchange',()=>{const s=window.getSelection();if(s?.toString().trim())lastSelection=s.toString().trim();});$('word-search').onclick=()=>{if(!lastSelection)return toast(msg("research.select_a_word_or_phrase_first"));$('search').value=lastSelection;search();};
$('search-form').onsubmit=e=>{e.preventDefault();search().catch(e=>toast(e.message));};$('library-search').oninput=()=>{libraryLimit=36;renderLibrary();};$('more-books').onclick=()=>{libraryLimit+=36;renderLibrary();};$('notes-search').oninput=renderNotes;
$('export-notes').onclick=()=>personalStore.blocked?download('mansour-research-recovery.txt',personalStore.raw??'','text/plain;charset=utf-8'):download('mansour-research-backup.json',JSON.stringify({...personal,bookmarkRows:bookmarkRows(personal,preferences.bookmarkFolders),lastBatch:undefined},null,2),'application/json');
$('export-markdown').onclick=()=>download('mansour-research-notes.md','# یادداشت‌های پژوهشی منصور\n\n'+personal.notes.map(n=>`## ${currentLabel(content.ayahs.find(a=>a.id===n.ayahId))}\n\n${n.text}\n`).join('\n'),'text/markdown;charset=utf-8');
$('import-notes').onclick=()=>$('import-file').click();$('import-file').onchange=async()=>{const file=$('import-file').files[0];try{if(!file)return;if(file.size>20_000_000)throw Error('فایل پشتیبان بیش از حد بزرگ است.');const incoming=validateBackup(JSON.parse(await file.text()));const local={...personal,bookmarkRows:bookmarkRows(personal,preferences.bookmarkFolders)};
if(persist(mergeBackup(local,incoming))){
  if(!drafts.has(selected.id))$('note-text').value=personal.notes.find(n=>n.ayahId===selected.id)?.text??'';
  uiText($('bookmark'),msg(personal.bookmarks.includes(selected.id)?'research.bookmarked':'research.bookmark'));
  readingPane?.render();
  renderNotes();toast(msg("research.backup_merged_with_existing_notes"));}}catch(e){toast((e.message || msg("research.invalid_file")));}finally{$('import-file').value='';}};
$('mizan-volume').onchange=()=>loadMizanVolume().catch(e=>toast(e.message));$('mizan-page').onchange=renderMizanPage;for(const [id,d]of [['mizan-prev',-1],['mizan-next',1]])$(id).onclick=()=>{const s=$('mizan-page');s.selectedIndex=Math.min(s.options.length-1,Math.max(0,s.selectedIndex+d));renderMizanPage();};
document.addEventListener('keydown',e=>{if(e.ctrlKey&&e.key.toLowerCase()==='k'){e.preventDefault();setView('reader');$('search').focus();}if(e.ctrlKey&&e.key.toLowerCase()==='s'&&activeView==='reader'){e.preventDefault();$('save-note').click();}});
async function openMizanAt(volume,page){if(!mizanCatalog)await loadMizan();setView('mizan');$('mizan-volume').value=volume;await loadMizanVolume();$('mizan-page').value=page;renderMizanPage();}
init().then(()=>{
  showPersonalRecovery();
  try{if(!localStorage.getItem('mansour-backup-v6'))createMigrationBackup();}catch{}
  setupSearch({content,manifest:fullManifest,openBook:(...args)=>bookReader.open(...args),openMizan:openMizanAt,go:openSearchVerse,view:setView,load:data,toast,notebook});
  setupResearchControls();
  setupStudy({content,preferences,remember,selected:()=>selected,go:setSurah,view:setView,load:data,toast,applyAppearance,notebook});
  const folio=setupFolio({content,load:data,plain,selected:()=>selected,go:setSurah,view:setView,notebook,preferences,remember,toast,returningReader});
  $('save-note').after(discardDraft,draftStatus);
  reflections=setupReflections({selected:()=>selected,content,go:setSurah,discardDraft,draftStatus});
  function openSearchVerse(surah,verse) {
    ++searchTicket;
    $('search-results').hidden=true;
    folio.mode('read');
    setSurah(surah,verse);
    folio.mushaf.setEnabled(true);
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      if(activeView!=='reader'||selected.surah_id!==surah||selected.number!==verse)return;
      const target=document.querySelector('.mushaf-unit[aria-current=true]');
      target?.focus({preventScroll:true});
      target?.scrollIntoView({block:'center'});
    }));
  }
  for(const form of document.querySelectorAll('.command-line,#fts-panel form,#search-form')){
    const input=form.querySelector('input[type=search],#search');
    if(!input)continue;
    form.addEventListener('submit',event=>{
      const ref=verseReference(input.value,content.surahs);
      if(ref===null)return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if(!ref){toast(msg('study.invalid_verse_address'));input.focus();return}
      input.blur();
      openSearchVerse(...ref);
    },true);
  }
  setupResearchCourt({content,selected:()=>selected,go:setSurah,download,toast,load:data,plain,translation:()=>$('translation').value});
  const navigate=destination=>{
    if(destination==='home')setView('home');
    else if(destination==='notebook')folio.mode('compose');
    else if(destination==='search'){
      setView('library');const panel=$('fts-panel');panel.open=true;panel.querySelector('input[name="term"]')?.focus();
    }else if(destination==='qa'){
      folio.mode('investigate');document.querySelector('#tabs [data-tab="qa"]').click();
    }else if(destination==='study'||destination==='mushaf'){
      folio.mode('read');folio.mushaf.setEnabled(destination==='mushaf');
    }
    document.dispatchEvent(new Event('mansour-route'));
  };
  setupKhatmTracker({selected:()=>selected,toast});installLanguageControls();setupMotionPolish();
  setupWorkspaceShell({view:setView,onOpenMushaf:()=>navigate('mushaf'),onOpenQA:()=>navigate('qa'),onOpenSearch:()=>navigate('search')});
  setupObservatoryDashboard({selected:()=>selected?{...selected,surah_name:content.surahs.find(s=>s.id===selected.surah_id)?.name_ar||''}:null,tafsir:()=>({id:$('tafsir-one')?.value||'',title:$('tafsir-one')?.selectedOptions?.[0]?.textContent||''}),go:setSurah,view:dest=>dest==='reader'?navigate('study'):setView(dest),onOpenQA:()=>navigate('qa'),toast});
  const s6Host=document.createElement('div');s6Host.id='search6-host';$('search-form')?.after(s6Host);
  setupSearchEngine6({host:s6Host,getQuery:()=>$('search')?.value||'',onSearch:q=>{if($('search')){$('search').value=q;search().catch(e=>toast(e.message));}},toast});
  setupOrbitNavigation({getAnchor:()=>selected?{surah_id:selected.surah_id,verse_number:selected.number,ayahId:selected.id}:null,onNavigate:navigate,getDestination:()=>{
    if(activeView==='reader')return document.body.dataset.mode==='read'&&folio.mushaf.isEnabled()?'mushaf':'study';
    return {home:'home',notebook:'notebook',library:'search'}[activeView]||null;
  }});
}).catch(e=>{$('loading').hidden=false;uiText($('loading'),msg('research.setup_failed_0',e.message));document.body.dataset.error=e.message;});

function setupResearchControls(){
  const first=$('tafsir-one');
  $('tafsir-controls').append(sourceCards(first));
  const label=document.createElement('label'),check=document.createElement('input'),name=document.createElement('span');
  label.className='fusion-group-switch';check.type='checkbox';check.id='group-library';
  check.checked=preferences.groupLibrary===true;uiText(name,msg('fusion.bySubject'));
  label.append(check,name);$('library-list').before(label);
  check.onchange=()=>{preferences.groupLibrary=check.checked;remember();renderLibrary()};
}
