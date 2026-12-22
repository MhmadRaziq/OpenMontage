import fs from 'node:fs';
import {transformSync} from 'esbuild';
import {fileURLToPath} from 'node:url';
import crypto from 'node:crypto';
const root=fileURLToPath(new URL('../',import.meta.url));
const base='reference/teachpad/capture-runs/source-full-2026-12-10/source/books/1440/light/assets/';
const detail=fs.readFileSync(root+base+'0015.js','utf8'), reader=fs.readFileSync(root+base+'0011.js','utf8');
function balanced(text,start,open='{',close='}') {let depth=0,quote=null,escape=false;for(let i=start;i<text.length;i++){let c=text[i];if(quote){if(escape)escape=false;else if(c==='\\')escape=true;else if(c===quote)quote=null;continue;}if(c==='"'||c==="'"||c==='`'){quote=c;continue;}if(c===open)depth++;if(c===close&&!--depth)return text.slice(start,i+1);}throw Error('Unclosed source');}
const start=detail.indexOf('function R('),body=detail.indexOf('}){',start)+2;
let R=detail.slice(start,body)+balanced(detail,body);
let E=balanced(detail,detail.indexOf('let E=')+6,'[',']');
const vs=reader.indexOf('function({workspace:');const vb=reader.indexOf('}){',vs)+2;
let viewer=reader.slice(vs,vb)+balanced(reader,vb);
const at=reader.indexOf('let T=new class');const ab=reader.indexOf('{',at);let audio='new class'+balanced(reader,ab);
if(!R||!E||!viewer||!audio)throw Error('Missing source functions');
const originalViewer=viewer;
const fallbackStart=viewer.indexOf('X=(0,a.useMemo)'),fallbackEnd=viewer.indexOf(',J=(0,a.useMemo)',fallbackStart);
if(fallbackStart<0||fallbackEnd<0)throw Error('Missing title-match boundary');
viewer=viewer.slice(0,fallbackStart)+'X=null'+viewer.slice(fallbackEnd);

// Replace only data pagination and page-content adapter; source controls/animation remain.
const eiStart=viewer.indexOf('ei=')+3,eiEnd=viewer.indexOf(',en=Math.max',eiStart);
viewer=viewer.slice(0,eiStart)+'Array.from({length:ea.data?.pageCount??0},(_,index)=>index)'+viewer.slice(eiEnd);
const euStart=viewer.indexOf('eu=')+3,euEnd=viewer.indexOf(';return(0,t.jsxs)("div",{className:`jsx-',euStart);
if(euEnd<0)throw Error('Missing reader return');
viewer=viewer.slice(0,euStart)+'page=>t.jsx("article",{className:"tv-content-sheet tv-pdf-sheet",children:t.jsx("div",{className:"tv-page-body",children:t.jsx(PdfPage,{sourceId:eo,page})})})'+viewer.slice(euEnd);
// Add an immutable lesson identity to source tool links; display labels are not identities.
R=R.replace('chapter:d,topic:d','chapter:d,topic:d,canonicalLessonId:s.id').replace('h.length>0&&N(h[0])','N({id:"__book__",title:e.title})');
const imports=`import * as s from 'react';\nimport * as C from './original-sound.js';\nimport * as icons from 'lucide-react';\nimport {sourceJsx as t,BookLink,ReaderData,SourceStyle,PdfPage,SourceReaderModal} from './BookSourceRuntime';\nconst a=icons,u=icons,g=icons,b=icons,l=icons,d=icons,o=icons,n=icons,p=icons,v=icons,m=icons;\nconst x=icons.ChevronUp,h=icons.Gamepad2;\nconst r={default:BookLink},B={getSubjectThumbnail:()=>({src320:'/teachpad-app/assets/headers/books-3d-v1.webp'})};\nconst S={Skeleton:props=>t.jsx('div',{...props,'aria-busy':true})},T={cn:(...classes)=>classes.filter(Boolean).join(' ')};\nconst y={chapterDisplayNumber:chapter=>chapter.number,chapterDisplayLabel:chapter=>chapter.title};\nconst L={ElifTextbookViewer:SourceReaderModal};\n`;
const readerImports=`const a=s,o={useQuery:ReaderData},i=icons,n=icons,sIcons=icons,l=icons,d=icons,c=icons,u=icons,p=icons,f=icons;\nconst r={default:SourceStyle},b={},k={},j={getErrorMessage:(error,message)=>error==='PAGE_SCOPE_UNAVAILABLE'?'صفحات هذا الدرس غير محددة في المصدر بعد. افتح الكتاب كاملًا.':message};\nconst w=()=>{throw Error('Foreign API disabled')};\nconst T=${audio};\n`;
// Reader s means ChevronRight, alias it without shadowing React s outside module.
viewer=viewer.replaceAll('s.ChevronRight','sIcons.ChevronRight').replaceAll('teachpad_textbook_page_${eo}','musanid_pdf_page_${Q.data.bookId}_${eo}');
viewer=viewer.replace('inWorkspace:A=!1','inWorkspace:A=!1,initialPage:initialPage=0').replace('page:1}),[D,U]','page:initialPage||1}),[D,U]').replace('if(eo&&0!==ei.length){try','if(eo&&0!==ei.length){if(initialPage>=1&&initialPage<=ei.length){q({sourceId:eo,page:initialPage});return}try');

const source=`${imports}\nconst E=${E};\nexport ${R.replace('function R(','function OriginalBookDetails(')}\nexport const OriginalBookReader=(()=>{${readerImports}return ${viewer};})();\n`;
fs.writeFileSync(root+'src/features/extracted-app/original-books.js','// Mechanically extracted TeachPad client functions. See books-source-manifest.json.\n'+transformSync(source,{loader:'js',format:'esm',minify:false}).code);
fs.writeFileSync(root+'reference/teachpad/app-port/books-source-manifest.json',JSON.stringify({sources:[{file:base+'0015.js',sha256:crypto.createHash('sha256').update(detail).digest('hex'),symbols:['R (book details)','E (chapter tools)']},{file:base+'0011.js',sha256:crypto.createHash('sha256').update(reader).digest('hex'),symbols:['ElifTextbookViewer','T (page-turn audio)']}],originalReaderSha256:crypto.createHash('sha256').update(originalViewer).digest('hex'),adaptations:['Module imports/exports and formatting','Arabic text bindings, RTL overrides, local asset URLs','Own authenticated PDF page data replaces foreign Markdown pagination/content','Canonical lesson id added to creation links; notes slot binds the existing Palestinian exam tool','Whole-book reading and URL page identity preserved','Foreign network/query functions isolated; no TeachPad backend executed'],visualVerification:'PENDING'},null,2)+'\n');
