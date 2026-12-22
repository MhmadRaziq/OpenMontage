export function allowRequest(url,method) {
  try {const u=new URL(url);if(/(^|\.)(api\.openai\.com|api\.anthropic\.com|generativelanguage\.googleapis\.com)$/.test(u.hostname)||/\/(?:generate|generation|completions|checkout|purchase|delete)(?:\/|$)/i.test(u.pathname))return false;}catch{return false;}
  if(["GET","HEAD","OPTIONS"].includes(method))return true;
  try {const u=new URL(url);return method==="POST"&&u.origin==="https://teachpad-backend-678500566627.asia-south1.run.app"&&u.pathname==="/api/v1/auth/refresh";}catch{return false;}
}
export function safeFilename(value){return value.replace(/[^a-zA-Z0-9_-]/g,"-").slice(0,100)||"capture";}
