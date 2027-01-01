// Original jacket, serial labels and rag paper edges in one UV atlas.
const {createCanvas}=require('@napi-rs/canvas'),fs=require('node:fs')
const sheet=createCanvas(1024,1024), c=sheet.getContext('2d')
const paper='#f3eacf',rust='#f15025',ink='#132838',sea='#26697b'
let seed=904
function random(){return (seed=seed*16807%2147483647)/2147483647}
function rect(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
function label(msg,x,y,size,color=paper){
 c.font='bold '+size+'px Arial';c.fillStyle=color;c.fillText(msg,x,y)
}
rect(0,0,1024,1024,paper)
rect(0,0,640,640,ink)
rect(24,24,592,592,paper)
label('S U I',49,91,53,ink)
label('COASTAL   /   RECORDINGS',307,79,20,ink)
rect(52,109,536,4,ink)
c.beginPath();c.arc(318,316,168,0,2*Math.PI);c.fillStyle=rust;c.fill()
c.save();c.beginPath();c.rect(51,252,538,270);c.clip()
for(let i=0;i<26;i++){
 c.beginPath()
 for(let x=0;x<660;x+=3)c.lineTo(x,318+13*i+31*Math.cos(x*.011+i*.12)+14*Math.sin(x*.026+i*.16))
 c.lineTo(659,540);c.lineTo(0,540);c.closePath()
 c.fillStyle=i<4?sea:ink;c.fill()
 c.strokeStyle=paper;c.lineWidth=3;c.stroke()
}
c.restore()
label('LOW TIDE',48,585,59,ink);label('SIDE  A    /    33 RPM',398,582,19,ink)
for(let i=0;i<32;i++){
 const x=640+i%8*48,y=Math.floor(i/8)*160
 const bg=[paper,paper,ink,sea][Math.floor(i/8)],fg=i<16?ink:paper
 rect(x,y,48,160,bg)
 rect(x+6,y+8,36,11,i<24?rust:paper)
 label(('0'+(i+1)).slice(-2),x+7,y+83,29,fg)
 label('SUI',x+10,y+47,16,fg)
 for(let j=0;j<9;j++)rect(x+6,y+104+j*5,36,1+random()*3,fg)
}
for(let y=640;y<1024;y++){
 rect(0,y,1024,1,'rgba(82,47,18,'+(random()*.32)+')')
 rect(random()*571,y,random()*800,1,'#634c2a28')
}
for(let i=0;i<43000;i++)rect(random()*1024,random()*1024,1.7,1.7,random()<.6?'#00112224':'#ffffff17')
fs.writeFileSync(require('path').join(__dirname,'library.jpg'),sheet.toBuffer('image/jpeg',96))
