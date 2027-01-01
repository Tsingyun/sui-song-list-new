/* Typeset an original exercise, with seeded ink pressure and pencil strokes. */
const {createCanvas}=require('@napi-rs/canvas')
const c=createCanvas(1536,1024), g=c.getContext('2d')
let seed=94
const r=()=>((seed=seed*16807%2147483647)/2147483647)
const black='#282f3f',gray='#747776',red='#b64322'
g.fillStyle='#fff3d5';g.fillRect(0,0,c.width,c.height)
for(let i=0;i<57000;i++){
 g.fillStyle=r()<.5?'#8767311a':'#fff9'
 g.fillRect(r()*1536,r()*1024,r()*3,1)
}
function line(x,y,a,b,color=black,w=2){
 g.strokeStyle=color;g.lineWidth=w;g.beginPath();g.moveTo(x,y);g.lineTo(a,b);g.stroke()
}
function text(x,y,f,t,color=black){
 g.fillStyle=color;g.font=f;g.fillText(t,x,y)
}
function oval(x,y,w,h,color,fill=true){
 g.beginPath();g.ellipse(x,y,w,h,-.36,0,Math.PI*2)
 if(fill){g.fillStyle=color;g.fill()}else{g.strokeStyle=color;g.stroke()}
}
function doodle(x,y,n){
 g.strokeStyle='#303747';g.lineWidth=3;g.beginPath();g.moveTo(x,y)
 for(let i=0;i<n;i++){
  const w=r()*9+5
  g.bezierCurveTo(x+r()*21,y-10-r()*30,x-r()*15,y+19,x+w,y+r()*6)
  x+=w;if(r()<.13){x+=15;g.moveTo(x,y)}
 }
 g.stroke()
}
const shadow=g.createLinearGradient(680,0,856,0)
shadow.addColorStop(0,'#84562500');shadow.addColorStop(.5,'#45230c99');shadow.addColorStop(1,'#84562500')
g.fillStyle=shadow;g.fillRect(680,0,176,1024)
for(const side of [0,768]){
 g.save();g.translate(side,0)
 const start=68,end=699
 line(start,94,end,94,gray,2)
 text(start,75,'bold 23px monospace','SUI   /   FIELD NOTES',red)
 text(end-150,75,'20px monospace','09 . 04   '+(side?'B':'A'))
 if(!side){
  text(start,178,'italic bold 68px Georgia','Afterglow')
  text(start,222,'italic 25px Georgia','Andante     84 bpm')
  line(64,192,428,185,red,4)
 } else {
  text(75,157,'italic 37px Georgia','Reprise',red)
  doodle(94,210,22)
 }
 for(let i=0;i<5;i++){
  const y=282+i*138
  for(let n=0;n<5;n++)line(start,y+14*n,end,y+14*n,'#625955',1.55)
  for(let x of [68,302,498,699])line(x,y,x,y+56,black,x===699?4:2)
  g.save();g.translate(start+35,y+41)
  g.strokeStyle=black;g.lineWidth=4;g.beginPath()
  g.moveTo(-5,5)
  g.bezierCurveTo(-22,-12,17,-20,16,0)
  g.bezierCurveTo(15,26,-34,17,-19,-10)
  g.bezierCurveTo(-8,-28,21,-42,3,-65)
  g.bezierCurveTo(-15,-52,3,-16,6,23)
  g.bezierCurveTo(9,44,-15,41,-12,29)
  g.stroke();oval(-9,29,5,5,black);g.restore()
  let h=4
  for(let n=0;n<12;n++){
   if(side&&i===4&&n>5)break
   let x=146+n*46+r()*5
   h=Math.min(9,Math.max(-1,h+Math.round(r()*6-3)))
   let a=y+h*7
   oval(x,a,11,7.5,black)
   line(x+9,a,x+9,a-43,black,2.9)
   if(n%3===0&&n!==9)line(x+9,a-41,x+30,a-33,black,5)
  }
  if(i===1||i===3)doodle(180,y+99,20)
 }
 if(!side){
  g.lineWidth=3;oval(380,451,78,60,red,false)
  text(514,400,'italic bold 34px Georgia','rit.',red)
 }else{
  g.save();g.translate(580,868);g.rotate(-.16)
  text(-79,-5,'italic bold 49px Georgia','S u i',red)
  line(-100,15,92,7,red,3);line(-74,24,85,14,red,2);g.restore()
 }
 g.restore()
}
require('fs').writeFileSync(require('path').join(__dirname,'journal.jpg'),c.toBuffer('image/jpeg',94))
