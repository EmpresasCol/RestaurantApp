// Deriva contornos de los píxeles del logo entregado. No cambia ni redibuja la imagen original.
import { readFileSync, writeFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
const file = readFileSync(new URL('../web/mi-restaurante/public/marca/logo-original.png', import.meta.url));
let offset = 8, width, height, chunks = [];
while (offset < file.length) {
  const size = file.readUInt32BE(offset), type = file.toString('ascii', offset + 4, offset + 8);
  const data = file.subarray(offset + 8, offset + 8 + size);
  if (type === 'IHDR') {
    width = data.readUInt32BE(0); height = data.readUInt32BE(4);
    if (data[8] !== 8 || data[9] !== 2 || data[12] !== 0) throw Error('Se requiere el PNG RGB original');
  }
  if (type === 'IDAT') chunks.push(data);
  offset += size + 12;
}
const raw = inflateSync(Buffer.concat(chunks)), stride = width * 3, pixels = Buffer.alloc(stride * height);
const paeth = (a,b,c) => { const p=a+b-c, x=Math.abs(p-a), y=Math.abs(p-b), z=Math.abs(p-c); return x<=y && x<=z ? a : y<=z ? b : c; };
for (let y=0;y<height;y++) {
 const filter=raw[y*(stride+1)];
 for(let x=0;x<stride;x++) {
  const i=y*stride+x, a=x>=3?pixels[i-3]:0,b=y?pixels[i-stride]:0,c=y&&x>=3?pixels[i-stride-3]:0;
  pixels[i]=(raw[y*(stride+1)+x+1]+[0,a,b,Math.floor((a+b)/2),paeth(a,b,c)][filter])&255;
 }
}
// El encuadre corresponde al área del logo, sin las franjas borrosas de la fotografía.
const W=480,H=220, bitmap=new Uint8Array(W*H);
for(let y=0;y<H;y++)for(let x=0;x<W;x++){
 const i=((230+y*2)*width+160+x*2)*3;
 const [r,g,b]=pixels.subarray(i,i+3);
 bitmap[y*W+x]=Math.min(r,g,b)<155 ? 1:0;
}
const on=(x,y)=>x>=0&&y>=0&&x<W&&y<H&&bitmap[y*W+x];
const edges=new Map();
const edge=(x,y,a,b)=>{const k=y*(W+1)+x; const list=edges.get(k)||[];list.push(b*(W+1)+a);edges.set(k,list);};
for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(on(x,y)){
 if(!on(x,y-1))edge(x,y,x+1,y);
 if(!on(x+1,y))edge(x+1,y,x+1,y+1);
 if(!on(x,y+1))edge(x+1,y+1,x,y+1);
 if(!on(x-1,y))edge(x,y+1,x,y);
}
const paths=[];
while(edges.size){
 const start=edges.keys().next().value;let key=start,pts=[];
 do {
  pts.push([key%(W+1),Math.floor(key/(W+1))]);const list=edges.get(key);if(!list)break;
  const next=list.pop();if(!list.length)edges.delete(key);key=next;
 }while(key!==start);
 if(pts.length<32)continue;
 // Elimina solo vértices colineales: mantiene la geometría de los contornos.
 pts=pts.filter((p,i)=>{const a=pts[(i+pts.length-1)%pts.length],b=pts[(i+1)%pts.length];return (p[0]-a[0])*(b[1]-p[1])!==(p[1]-a[1])*(b[0]-p[0]);});
 paths.push('M'+pts.map(([x,y])=>`${160+x*2} ${230+y*2}`).join('L')+'Z');
}
writeFileSync(new URL('../web/mi-restaurante/src/components/menu/logo-contornos.json',import.meta.url),JSON.stringify(paths)+'\n');
console.log(`${paths.length} contornos del logo original`);
