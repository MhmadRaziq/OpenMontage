// Routes observed in the downloaded TeachPad navigation, not a general-purpose crawler.
export const sections = Object.freeze([
  {id:"home", localPage:["home"], source:"/dashboard", local:"/app", selector:".dashboard-stats", localSelector:".tp-home"},
  {id:"assistant", localPage:["assistant"], source:"/elif", local:"/app?view=assistant", selector:"[data-extracted-assistant]", localSelector:"[data-extracted-assistant]"},
  {id:"tools", localPage:["tools"], source:"/dashboard/classroom-tools", local:"/app?view=tools", selector:"[data-tool]", localSelector:"[data-tool]"},
  {id:"books", localPage:["books"], source:"/dashboard/textbooks", local:"/app/books", selector:".library", localSelector:"main"},
  {id:"workshops", localPage:["workshops"], source:"/dashboard/workshops", local:"/app?view=workshops", reason:"INFORMATION_ONLY"},
  {id:"recent", localPage:["resources"], source:"/dashboard/recent-generations", local:"/app?view=resources", selector:"main.workspace", localSelector:"main"},
  {id:"saved", localPage:["saved"], source:"/dashboard/resources", local:"/app?view=saved", selector:"main.workspace", localSelector:"main"},
  {id:"billing", localPage:["billing"], source:"/dashboard/billing", local:"/app?view=billing", selector:"main.workspace", localSelector:".plans-grid"},
  {id:"settings", localPage:["account"], source:"/dashboard/settings", local:"/app?view=account", selector:".account-details", localSelector:".tp-account"},

]);
export const tools = Object.freeze([
  {id:"lesson_plan", localPage:["selector","config","monthly_exam"], source:"/dashboard/lesson-plans/new", local:"/app/create/lesson-plan"},
  {id:"worksheet", localPage:["selector","config","monthly_exam"], source:"/dashboard/worksheets/new", local:"/app/create/worksheet"},
  {id:"presentation", localPage:["future"], source:"/dashboard/presentation-generator", local:"/app/create/presentation", reason:"PREVIEW_ONLY"},
  {id:"notes", localPage:["future"], source:"/dashboard/notes-generator", local:"/app/create/notes", reason:"PREVIEW_ONLY"},
  {id:"activity", localPage:["future"], source:"/dashboard/activity-generator", local:"/app/create/activity", reason:"PREVIEW_ONLY"},
  {id:"writing", localPage:["future"], source:"/dashboard/writing-assistant", local:"/app/create/writing", reason:"PREVIEW_ONLY"},
  {id:"exam", localPage:["selector","config","monthly_exam"], source:null, local:"/app/create/exam", reason:"NO_SOURCE_EQUIVALENT"},
  {id:"monthly", localPage:["selector","config","monthly_exam"], source:null, local:"/app/create/exam?documentType=monthly_exam", reason:"NO_SOURCE_EQUIVALENT"},
]);
export function allowedOrigin(value) {
  try { const u=new URL(value);return (u.protocol==="https:"&&["teachpad.in","www.teachpad.in"].includes(u.hostname)) || (u.protocol==="http:"&&["127.0.0.1","localhost"].includes(u.hostname)); } catch {return false;}
}
export function allowedPage(value) {
  if(!allowedOrigin(value))return false;
  const u=new URL(value);
  if(/\/(?:checkout|payment|logout|delete|cancel|purchase|subscribe)(?:\/|$)/i.test(u.pathname))return false;
  if(["teachpad.in","www.teachpad.in"].includes(u.hostname))return u.pathname==="/elif"||u.pathname==="/dashboard"||u.pathname.startsWith("/dashboard/");
  return u.pathname==="/app"||u.pathname.startsWith("/app/");
}
export function matrix({target="source",widths=[1440],themes=["light","dark"],includeTools=true}={}) {
  return [...sections,...(includeTools?tools:[])].flatMap(section=>widths.flatMap(width=>themes.map(theme=>({...section,width,height:1000,theme,path:section[target]}))));
}
