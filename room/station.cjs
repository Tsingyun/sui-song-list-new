// Screen print on the acoustic panel, artwork in local coordinates.
const {createCanvas}=require('@napi-rs/canvas'),fs=require('node:fs')
const panel=createCanvas(768,1024), c=panel.getContext('2d')
const paper='#d3d6cc',rust='#ef5025',ink='#1a2531'
function rect(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
function label(msg,x,y,size,color=paper){
 c.font='bold '+size+'px Arial';c.fillStyle=color;c.fillText(msg,x,y)
}
rect(0,0,768,1024,ink)
rect(40,45,164,9,rust)
label('S U I   /   S O U N D',40,113,38)
label('STATION',549,113,35)
rect(40,143,688,3,paper)
label('09',12,601,630)
rect(40,649,688,288,rust)
c.save();c.beginPath();c.rect(40,649,688,288);c.clip()
for(let i=0;i<22;i++){
 c.beginPath()
 for(let x=0;x<770;x++)c.lineTo(x,681+18*i+59*Math.cos(x*.008+i*.079)+16*Math.sin(x*.017+i*.07))
 c.lineWidth=6;c.strokeStyle=ink;c.stroke()
}
c.restore()
label('COASTAL RECORDINGS',40,990,29)
label('EST.  2022',581,990,27)
fs.writeFileSync('station.jpg',panel.toBuffer('image/jpeg',97))
