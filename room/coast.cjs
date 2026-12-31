// Painted procedural backdrop. Geometry is seeded identically for dusk and night.
const {createCanvas} = require('@napi-rs/canvas'),fs=require('fs')
for(const night of [false,true]){
let seed=11,R=()=> (seed=seed*16807%2147483647)/2147483647
let c=createCanvas(3072,1536),g=c.getContext('2d');g.scale(1.5,1.5)
function grad(a,b,...colors){let m=g.createLinearGradient(0,a,0,b);colors.forEach((s,i)=>m.addColorStop(i/(colors.length-1),s));return m}
function rect(x,y,w,h,col){g.fillStyle=col;g.fillRect(x,y,w,h)}
function circle(x,y,r,col){g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=col;g.fill()}
function line(x,y,X,Y,w,col){g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.strokeStyle=col;g.lineWidth=w;g.stroke()}
rect(0,0,2048,1024,night?grad(70,615,'#081128','#233673','#75629d','#ef968b'):grad(40,601,'#4761a2','#a78bb5','#fa9784','#ffcf86','#fff7bb'))
for(let i=0;i<1700;i++)circle(R()*2048,R()*550,R()*1.3,night?'#fff9':'#fff2')
let sx=758,sy=429
for(let i=0;i<90;i++){
let x=R()*2048,y=R()*415+40,w=R()*180+16;
for(let j=0;j<26;j++){
let xx=x+R()*w,h=R()*w*.105
rect(xx,y-h,w*R()*.75,h+R()*3,night?'#22295a46':'#ffdad139')
}}
let bloom=g.createRadialGradient(sx,sy,0,sx,sy,380)
bloom.addColorStop(0,night?'#deeaffaa':'#fffcc9');bloom.addColorStop(1,'#ffbf8200')
circle(sx,sy,380,bloom);circle(sx,sy,night?28:47,night?'#fffaf9':'#fffef4')
rect(0,585,2048,450,night?grad(585,900,'#545686','#19244b'):grad(585,900,'#ffbc8d','#7671a0','#474066'))
for(let i=0;i<5300;i++){let x=R()*2048,y=R()*275;rect(x,586+y,R()*24,R()*2,Math.abs(x-sx)<R()*(55+y*.48)?'#fff9cebd':'#fff5ed29')}
for(let l=0;l<4;l++){
let shade=(night?['#524a78','#393963','#25294b','#171933']:['#cd8190','#a36985','#5d4e73','#302f50'])[l]
for(let x=0;x<2050;){
let w=4+R()*18+l*6,h=R()**3*(l>1?186:76)+R()*39,y=590+l*10+(l>1?222+123*Math.sin(x/225-2):0)
rect(x,y-h,w,h+(l<2?5:400),shade)
rect(x+w*.2,y-h-6,w*.48,7,shade)
for(let a=2;a<w-2;a+=5)for(let b=3;b<h;b+=7)if(R()<.27)rect(x+a,y-b,2.5,3,night?'#ffce8e':'#ffe0ac88')
x+=w+R()*2
}}
for(let [x,y] of [[465,494],[1380,455],[1710,402]]){
rect(x,y,7,620,'#302339');rect(x-30,y+16,66,4,'#302339')
for(let j=0;j<3;j++){
g.beginPath();g.moveTo(x,y+j*14);g.quadraticCurveTo(x+460,y+145+j*15,x+915,y-39+j*22);g.strokeStyle='#362143';g.lineWidth=1.4;g.stroke()
}}
for(let j=0;j<12;j++){let x=800+R()*210,y=300+R()*101;line(x,y,x-6,y-4,1.5,'#583744');line(x,y,x+7,y-3,1.5,'#583744')}
fs.writeFileSync('../docs/room/'+(night?'night':'coast')+'.jpg',c.toBuffer('image/jpeg',94))
}
// Seamless grain along local X
let c=createCanvas(1024,512),g=c.getContext('2d'),pixels=g.createImageData(1024,512)
for(let y=0;y<512;y++)for(let x=0;x<1024;x++){
 const a=x*Math.PI/512,v=y+5*Math.sin(a+Math.sin(y*.042))+2*Math.cos(a*4+y*.07)
 let n=160+16*Math.sin(v*.59)+8*Math.sin(v*3)+9*Math.cos(v*.16)+8*Math.sin(x*461+y*17)
 pixels.data.set([n,n*.73,n*.55,255],(y*1024+x)*4)
}
g.putImageData(pixels,0,0);fs.writeFileSync('grain.jpg',c.toBuffer('image/jpeg',92))
