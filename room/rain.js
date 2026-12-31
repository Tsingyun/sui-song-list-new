// Reconstruct the intersection with the actual window pane, in metres.
// Drops stay attached to the glass as the camera moves through the room.
export const glass=`
float randomCell(vec2 p) {
 vec3 q=fract(p.xyx*vec3(.1283,.0993,.1564));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
vec3 drops(vec2 pane,float scale,float fall) {
 vec2 p=pane*scale;
 p.y+=time*fall;
 vec2 cell=floor(p);
 float h=randomCell(cell);
 vec2 d=fract(p)-.5;
 d.x+=.33*sin(h*130.);
 d.y+=.25*sin(h*50.+time*.35);
 float radius=.028+.116*h*h;
 vec2 z=d*vec2(1.,.80)/radius;
 float a=1.-smoothstep(.88,1.,length(z));
 return vec3(z*a,a);
}
float shower(vec2 p,float speed){
 p.x+=p.y*.19;
 p*=vec2(44.,2.);
 p.y+=speed*time;
 float a=randomCell(floor(p));
 vec2 q=fract(p)-.5;
 q.x+=.38*cos(a*91.);
 return step(.72,a)*(1.-smoothstep(.01,.044,abs(q.x)))*(1.-smoothstep(.0,.24,abs(q.y)));
}
`
export const view=`
 vec2 uv=vMapUv;
 float water=smoothstep(.59,.63,uv.y)*(1.-smoothstep(.651,.69,uv.y));
 uv.x+=water*.0012*sin(time*1.35+uv.y*720.);
 vec3 ray=vWorld-cameraPosition;
 vec2 glassPos=cameraPosition.xy+ray.xy*((-1.96-cameraPosition.z)/ray.z);
 vec3 drop=vec3(0.);
 float streak=0.;
 if(rainfall>.001){
   drop=drops(glassPos,14.,.0)+drops(glassPos,8.,.72);
   streak=shower(glassPos,5.)+shower(glassPos*1.37,8.);
   uv+=drop.xy*.006*rainfall;
 }
 vec3 dusk=texture2D(map,uv).rgb;
 float luma=dot(dusk,vec3(.33,.56,.11));
 vec3 blue=pow(vec3(luma),vec3(1.48,1.3,1.12))*vec3(.23,.39,.82);
 float moonDisk=1.-smoothstep(.008,.010,length((uv-vec2(.340,.425))*vec2(1.,.5)));
 blue+=vec3(.82,.91,1.)*moonDisk;
 vec2 cell=uv*vec2(550.,275.);
 float spark=step(.984,randomCell(floor(cell)))*(1.-smoothstep(.01,.13,length(fract(cell)-.5)));
 blue+=spark*(1.-smoothstep(.19,.47,uv.y))*.72;

 vec3 coast=mix(dusk*1.69,blue,night);
 vec3 storm=mix(coast,vec3(dot(coast,vec3(.3,.56,.14)))*vec3(.56,.72,1.),.76)*.76;
 storm+=.085*streak+drop.z*(.034*drop.y-.009)+.55*pow(max(0.,1.-length(drop.xy-vec2(.25,.55))),6.)*drop.z;
 diffuseColor.rgb=mix(coast,storm,rainfall);
`
