import {findCandidates} from './policy.js';

const plain = value => value.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,180);
function documentInfo(path,source) {
  const html=source.replace(/<!--[^]*?-->/g,'').replace(/<(script|style)\b[^>]*>[^]*?<\/\1\s*>/gi,'');
  const title=plain(html.match(/<title\b[^>]*>([^]*?)<\/title\s*>/i)?.[1]||'');
  const forms=[...html.matchAll(/<form\b[^>]*>/gi)].slice(0,8).map(([tag])=>tag.match(/aria-label\s*=\s*["']([^"']*)["']/i)?.[1]||tag.match(/id\s*=\s*["']([^"']*)["']/i)?.[1]||'formularz');
  const headings=[...html.matchAll(/<h[12]\b[^>]*>([^]*?)<\/h[12]\s*>/gi)].slice(0,6).map(match=>plain(match[1]));
  const translations=[...html.matchAll(/<[^>]*\bdata-i18n\s*=\s*["']([^"']+)["'][^>]*>/gi)].slice(0,200).map(match=>({key:match[1],element:html.slice(Math.max(0,match.index-80),match.index+match[0].length+160).slice(0,400)}));
  return {path,title,forms,headings,translations};
}
function translationKey(content,start) {
  const prefix=content.slice(Math.max(0,start-400),start);
  const match=prefix.match(/"((?:[^"\\]|\\.)+)"\s*:\s*"(?:[^"\\]|\\.)*$/);
  if(!match)return null;
  try{return JSON.parse('"'+match[1]+'"');}catch{return null;}
}
// Static, bounded context only. No fetching URLs or executing application scripts.
export function discoverCandidates(files,input,config) {
  const candidates=findCandidates(files,input,config);
  const documents=[];
  for(const [path,source] of files){
    if(path.startsWith(config.sourceRoot)&&path.endsWith('.html')&&source.length<=200000&&!source.includes('\0'))documents.push(documentInfo(path,source));
    if(documents.length>=20)break;
  }
  return candidates.map(candidate=>{
    const key=candidate.path.endsWith('.json')?translationKey(files.get(candidate.path),candidate.start):null;
    const related=documents.filter(document=>document.path===candidate.path||(key&&document.translations.some(item=>item.key===key))).slice(0,4);
    const pageHints=related.map(({path,title,forms,headings,translations})=>({path,title,forms,headings,...(key?{elements:translations.filter(item=>item.key===key).slice(0,3).map(item=>item.element)}:{})}));
    return {...candidate,...(key?{translationKey:key}:{}),pageHints};
  });
}
