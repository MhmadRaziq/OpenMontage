// ZIP STORE: no CDN, remote code, dependencies or image re-encoding.
const table=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
function crc32(bytes){let crc=0xffffffff;for(const b of bytes)crc=table[(crc^b)&255]^(crc>>>8);return (crc^0xffffffff)>>>0;}
export function fileBytes(file){return file.base64?Uint8Array.from(atob(file.base64),c=>c.charCodeAt(0)):new TextEncoder().encode(file.text??"");}
export function zipFiles(files){
 const chunks=[],directory=[];let offset=0,centralSize=0;
 const header=(size)=>{const b=new Uint8Array(size);return [b,new DataView(b.buffer)];};
 for(const [path,file] of Object.entries(files)){
  if(path.startsWith("/")||path.split("/").includes(".."))throw Error("Unsafe archive path");
  const name=new TextEncoder().encode(path),data=fileBytes(file),crc=crc32(data);const [local,l]=header(30+name.length);
  l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x800,true);l.setUint32(14,crc,true);l.setUint32(18,data.length,true);l.setUint32(22,data.length,true);l.setUint16(26,name.length,true);local.set(name,30);chunks.push(local,data);
  const [central,c]=header(46+name.length);c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x800,true);c.setUint32(16,crc,true);c.setUint32(20,data.length,true);c.setUint32(24,data.length,true);c.setUint16(28,name.length,true);c.setUint32(42,offset,true);central.set(name,46);directory.push(central);centralSize+=central.length;offset+=local.length+data.length;
 }
 const [end,e]=header(22);e.setUint32(0,0x06054b50,true);e.setUint16(8,directory.length,true);e.setUint16(10,directory.length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
 return new Blob([...chunks,...directory,end],{type:"application/zip"});
}
