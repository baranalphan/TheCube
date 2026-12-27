/** The most metal sheets a piece can have; every ray looks at each of them. */
export const MAX_SHEETS = 16;

/** Places the piece and its floor through the studio camera. */
export const STEEL_VERTEX = `#version 300 es
precision highp float;in vec3 p,n,t;in float g;uniform vec4 m0,m1,m2,V;uniform vec2 S,J;uniform vec3 c,O;uniform mat3 A;out vec3 P,N,T,B;
void main(){B=p;P=p+O*g;N=n;T=t;vec4 q=vec4(c+A*(P-c),1.);float w=dot(m2,q),x=dot(m0,q),y=dot(m1,q);gl_Position=vec4((V.x*w+V.z*x)*2./S.x-w+J.x*w,w-(V.y*w+V.z*y)*2./S.y+J.y*w,1.004*w-.4,w);}`;

/** Brushed steel lit like the studio photos: sheets that mirror each other, a pale floor and large soft lamps. */
export const STEEL_FRAGMENT = `#version 300 es
precision highp float;in vec3 P,N,T,B;out vec4 o;
uniform vec3 E;uniform mat2 Y;uniform vec2 C,Z,G;uniform vec3 hue;uniform vec3 qo[${MAX_SHEETS}],qe[${MAX_SHEETS}],qh[${MAX_SHEETS}];uniform float qk[${MAX_SHEETS}],R,seed;uniform int nq,K,kind,hole;uniform sampler2D sh;
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+1.),f.x),f.y);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float shadow(vec2 f){vec2 u=f/R*.5+.5;vec2 e=abs(f)/R;return mix(1.-texture(sh,u).a,1.,smoothstep(.8,1.,max(e.x,e.y)));}
float blob(vec3 q,vec3 c,float k){return exp(k*(dot(q,c)-1.));}
// the room, seen from the camera: x to the right, y away from it, z up. Z: how wide and how tall the piece is
float studio(vec3 p,vec3 d){
  if(d.z<-2e-3){float t=-p.z/d.z;vec2 f=p.xy+d.xy*t,g=Y*f;float w=Z.x+.8*max(0.,Z.y-.5),x=dot(g,vec2(C.y,-C.x))/w,y=dot(g,C)/w,r2=x*x+y*y;
    return shadow(f)*(1.02*exp(-r2*.10)*(.80-.30*tanh(x*.9))+.06+.24*smoothstep(.6,3.4,-y)*exp(-x*x*.10));}
  vec3 u=vec3(0.);u.xy=Y*p.xy;u.z=p.z-Z.y*.3;u=vec3(dot(u.xy,vec2(C.y,-C.x)),dot(u.xy,C),u.z);vec2 h=Y*d.xy;vec3 v=vec3(dot(h,vec2(C.y,-C.x)),dot(h,C),d.z);
  float Rs=2.0*Z.x+.7*Z.y,b=dot(u,v),s=-b+sqrt(max(0.,b*b-dot(u,u)+Rs*Rs));vec3 q=(u+v*s)/Rs;
  return 1.22*blob(q,vec3(-.44,.70,.56),10.)+.24*blob(q,vec3(.0,.80,.60),2.8)+.50*blob(q,vec3(-.1,.1,.99),5.)+.62*blob(q,vec3(-.30,-.56,.77),6.)+.42*blob(q,vec3(-.94,-.1,.32),5.)+.12*blob(q,vec3(.9,.2,.38),4.)+.022;
}
float hit(vec3 p,vec3 d,out vec3 bn){
  float best=1e9;bn=vec3(0.);
  for(int i=0;i<nq;i++){vec3 n=cross(qe[i],qh[i]);float D=dot(d,n);if(abs(D)<1e-9)continue;float t=dot(qo[i]-p,n)/D;if(t<9e-4||t>best)continue;
    vec3 r=p+d*t-qo[i];float le=dot(qe[i],qe[i]),lh=dot(qh[i],qh[i]),v=dot(r,qe[i])/le,ev=.0008/sqrt(le);if(v<-ev||v>1.+ev)continue;float u=dot(r-qe[i]*v,qh[i])/lh;if(abs(u)>mix(1.,qk[i],v)+.0008/sqrt(lh))continue;
    if(kind==4&&i==hole){vec2 h=p.xy+d.xy*t;if(h.x>0.&&h.y>0.&&h.x<.25&&h.y<.25)continue;}best=t;bn=n;}
  return best;
}
float see(vec3 p,vec3 d){
  vec3 n;float t=hit(p,d,n);if(t>1e8)return studio(p,d);n=normalize(n);if(dot(n,d)>0.)n=-n;p+=d*t+n*.0015;d=reflect(d,n);
  t=hit(p,d,n);if(t>1e8)return .66*studio(p,d);n=normalize(n);if(dot(n,d)>0.)n=-n;p+=d*t+n*.0015;d=reflect(d,n);vec3 k;return hit(p,d,k)>1e8?.42*studio(p,d):.012;   // steel that mirrors steel
}
float film(float s){float a=1.-exp(-s*1.45);return mix(a,a*a*(3.-2.*a),.45);}
void main(){
  vec3 v=normalize(P-E);float dn=fract(ign(gl_FragCoord.xy)+seed*.61803399),dm=fract(ign(vec2(-gl_FragCoord.y,gl_FragCoord.x)+vec2(531.7,83.1))+seed*.75487767);
  if(kind==1){ // the white floor with its 10 cm squares and the soft shadow of the piece
    float r=length(P.xy)/R,a=texture(sh,P.xy/R*.5+.5).a*step(max(abs(P.x),abs(P.y)),R),w=1.-smoothstep(.45,1.,r);a=(.30*a+.42*pow(a,2.6))*w;
    vec2 q=(P.xy+G)/.1,e=max(fwidth(q),1e-4),l=clamp(1.-abs(fract(q-.5)-.5)/(e*.75),0.,1.);float fade=exp(-max(0.,r-.45)*1.7)*clamp(.8/max(e.x,e.y)-.8,0.,1.);
    o=vec4(vec3(.9333,.9333,.9255)*(1.-a)*(1.-.15*max(l.x,l.y)*fade)+(dn-.5)/255.,1.);return;}
  vec3 n=normalize(N);if(dot(n,v)>0.)n=-n;bool rim=dot(T,T)<.01;vec3 t=rim?normalize(cross(n,abs(n.z)<.9?vec3(0.,0.,1.):vec3(1.,0.,0.))):normalize(T-n*dot(T,n)),b=cross(n,t);
  // the brushing: strokes finer than a pixel melt into a smooth satin, only the wide ones stay, and only faintly
  float x=dot(B,b),z=dot(B,t),fw=length(vec2(dFdx(x),dFdy(x)))+1e-6,f=log2(clamp(.62/fw,90.,3600.)),l=exp2(floor(f)),m_=fract(f);
  #define strokes(q,a) mix(vn(vec2(x*l*(q),z*l*(q)*(a))),vn(vec2(x*l*2.*(q),z*l*2.*(q)*(a))),m_)
  float g1=strokes(1.,.016)-.5,g2=strokes(.41,.011)-.5,g3=strokes(.17,.010)-.5,deep=smoothstep(.74,.96,strokes(.8,.009)),g=.60*g1+.34*g2+.10*g3;if(kind==4&&n.z>.9&&P.z<.34)g*=.16;   // the small floor of the recess mirrors its walls: without this their edge would look slanted
  float s=0.;int M=K;
  for(int i=0;i<M;i++){float a=(float(i)+dn)/float(M),c=fract(dm+float(i)*.61803399);a=clamp(a,.012,.988);c=clamp(c,.02,.98);
    float ga=log(a/(1.-a))*.55,gc=log(c/(1.-c))*.55;                                    // two bell curves: wide across the strokes, narrow along them
    vec3 m=normalize(n+b*(ga*(rim?.20:.175)+g*.075)+t*gc*(rim?.20:.045)),d=reflect(v,m);if(dot(d,n)<.01)d=normalize(d+n*(.02-dot(d,n)));s+=see(P+n*.0015,d);}
  s/=float(M);s*=.93+.07*pow(1.-abs(dot(n,v)),3.);s*=1.+.10*g1+.035*g2-.055*deep;if(rim)s=mix(s,.55,.35)+.05;
  if(kind==2&&abs(n.x)>.9&&abs(P.x)>.89&&P.z>.1){vec2 q=vec2((P.y+.25)/.0455,(P.z-.08)/.0506);vec2 c=(fract(q)-.5)*vec2(.0455,.0506);float d=length(c),e=fwidth(d);s*=mix(1.,.10,smoothstep(.0042+e,.0042-e,d)*step(abs(P.y),.243));}
  if(kind==3&&P.z<.752&&(n.z>.9&&P.z<.05||n.y*P.y<-.01&&abs(P.y)>.2))s=n.z>.9?s*.95+.13:s*mix(.95,.52,smoothstep(.08,.70,P.z))+.05*(1.-smoothstep(.0,.6,P.z));   // inside the ping pong table it is lit from the floor and gets quietly darker towards the top
  if(kind==3&&!rim&&P.z<.74&&n.y*P.y>.01)s+=.11*(1.-smoothstep(.05,.62,P.z));
  if(kind==4&&n.z>.9&&P.z>.2){ // the coffee table: the folded edges catch a thin line of light, around the top and around the recess
    vec2 q=max(-P.xy,P.xy-.25);float in_=abs(max(q.x,q.y)),ou=abs(.35-max(abs(P.x),abs(P.y))),e=fwidth(P.x)+fwidth(P.y),l1=(1.-smoothstep(.0008,.0008+e,in_))*step(max(q.x,q.y),.01),l2=1.-smoothstep(.0008,.0008+e,ou);
    s=P.z>.34?mix(s,.98,max(.62*l1,.5*l2)):mix(s,.62,.5*l1);}
  if(kind==3&&abs(P.y)<.0045&&P.z>.77){vec2 q=vec2(P.x,P.z)/.011,c=abs(fract(q)-.5);float e=fwidth(q.x)*1.2,r=min(smoothstep(.36+e,.36-e,c.x),smoothstep(.36+e,.36-e,c.y));float rm=max(smoothstep(.750,.7535,abs(P.x)),max(smoothstep(.9005,.903,P.z),smoothstep(.789,.786,P.z)));s*=mix(1.,.12,r*(1.-rm));}
  o=vec4(film(s)*hue+(dn-.5)/255.,1.);
}`;
