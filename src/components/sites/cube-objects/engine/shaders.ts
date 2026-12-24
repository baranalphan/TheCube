/** The most mirroring sheets one model may have (`q` in models.json). */
export const MAX_SHEETS = 12;

/** Places the model in the camera of its studio photo. */
export const VERTEX = `#version 300 es
precision highp float;in vec3 p,n,t;uniform vec4 m0,m1,m2,V;uniform vec2 S;uniform vec3 c;uniform mat3 A;out vec3 P,N,T;
void main(){P=p;N=n;T=t;vec4 q=vec4(c+A*(p-c),1.);float w=dot(m2,q),x=dot(m0,q),y=dot(m1,q);gl_Position=vec4((V.x*w+V.z*x)*2./S.x-w,w-(V.y*w+V.z*y)*2./S.y,1.004*w-.4,w);}`;

/**
 * Brushed steel under a soft overhead lamp: every pixel looks into the studio, onto the floor
 * and into the neighbouring sheets, with the brushing spread along the grain.
 */
export const FRAGMENT = `#version 300 es
precision highp float;in vec3 P,N,T;out vec4 o;
uniform vec3 E;uniform mat2 Y;uniform vec2 C;uniform vec3 L,qo[${MAX_SHEETS}],qe[${MAX_SHEETS}],qh[${MAX_SHEETS}];uniform float qk[${MAX_SHEETS}],R;uniform int nq,K,kind,hole;uniform sampler2D sh;
float h1(float n){return fract(sin(n*91.345)*47453.5453);}
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+1.),f.x),f.y);}
float shadow(vec2 f){vec2 u=f/R*.5+.5;vec2 e=abs(f)/R;return mix(min(1.,texture(sh,u).r*1.12),1.,smoothstep(.85,1.,max(e.x,e.y)));}
// the studio: a big soft lamp overhead, pale paper on the floor, darkness all round
float studio(vec3 p,vec3 d){
  vec2 g=Y*d.xy;float to=dot(g,C),side=dot(g,vec2(C.y,-C.x));                                            // C: where the camera looks, along the floor
  if(d.z<-1e-3){float t=-p.z/d.z;vec2 f=p.xy+d.xy*t;float r=length(f)/R;return (r<1.?shadow(f):1.)*(.78*exp(-r*r*.24)+.17)+.14*exp(d.z*7.)*max(0.,-to);}
  float t=(L.z-p.z)/max(d.z,2e-3);vec2 q=Y*(p.xy+d.xy*t);float y=dot(q,C)/L.z,x=abs(dot(q,vec2(C.y,-C.x)));
  float lamp=smoothstep(L.x*3.4,L.x*.5,x)*smoothstep(-2.4,-.9,y)*smoothstep(8.,1.6,y),core=exp(-x*x/(L.x*L.x*.55)-(y-1.5)*(y-1.5)*.7);
  return .92*lamp+.75*core+.03+.30*exp(-d.z*d.z*14.)*max(0.,-to)+.30*exp(-d.z*d.z*20.)*abs(side);
}
float cut(int i,vec3 p,vec3 d,out vec3 n){
  n=cross(qe[i],qh[i]);float D=dot(d,n);if(abs(D)<1e-9)return -1.;float t=dot(qo[i]-p,n)/D;if(t<6e-4)return -1.;
  vec3 r=p+d*t-qo[i];float v=dot(r,qe[i])/dot(qe[i],qe[i]);float ev=.004/length(qe[i]),eu=.004/length(qh[i]);if(v<-ev||v>1.+ev)return -1.;float u=dot(r-qe[i]*v,qh[i])/dot(qh[i],qh[i]);if(kind==4&&i==hole&&p.z+d.z*t>.34){vec2 h=p.xy+d.xy*t;if(h.x>0.&&h.y>0.&&h.x<.25&&h.y<.25)return -1.;}return abs(u)<mix(1.,qk[i],v)+eu?t:-1.;
}
float see(vec3 p,vec3 d){
  float best=1e9;vec3 bn=vec3(0.);for(int i=0;i<nq;i++){vec3 n;float t=cut(i,p,d,n);if(t>0.&&t<best){best=t;bn=n;}}
  if(best>1e8)return studio(p,d);
  vec3 q=p+d*best;bn=normalize(bn);if(dot(bn,d)>0.)bn=-bn;vec3 r=reflect(d,bn);
  float s=0.;for(int i=0;i<nq;i++){vec3 n;float t=cut(i,q+bn*.002,r,n);if(t>0.){s=1.;break;}}   // steel that mirrors steel
  return .78*mix(studio(q+bn*.002,r),.16,s*.8);
}
void main(){
  vec3 v=normalize(P-E);
  if(kind==1){float r=length(P.xy)/R;float a=1.35*shadow(P.xy)*pow(smoothstep(1.12,.22,r),1.3);o=vec4(vec3(1.-exp(-a*1.05))*vec3(1.,.996,.988),1.);return;}
  vec3 n=normalize(N);if(dot(n,v)>0.)n=-n;vec3 t=normalize(T-n*dot(T,n)),b=cross(n,t);
  // brushing: long soft strokes along the grain, never finer than the pixels can carry
  float x=dot(P,b),fw=length(vec2(dFdx(x),dFdy(x))),z=dot(P,t),f=log2(clamp(.36/max(fw,1e-5),50.,1300.)),l=exp2(floor(f)),m_=fract(f);
  float g=mix(vn(vec2(x*l,z*4.)),vn(vec2(x*l*2.,z*4.)),m_),g2=mix(vn(vec2(x*l*.37+9.,z*2.2)),vn(vec2(x*l*.74+9.,z*2.2)),m_);
  float s=0.,ws=0.;
  for(int i=0;i<K;i++){float u=(float(i)+.1+g*.8)/float(K)*2.-1.,w=exp(-2.6*u*u),k=h1(float(i)*3.1)-.5+(g-.5)*.3;
    vec3 m=normalize(n+b*(u*.30+(g2-.5)*.012)+t*k*.11);vec3 d=reflect(v,m);if(dot(d,n)<.01)d=normalize(d+n*(.02-dot(d,n)));s+=w*see(P+n*.0015,d);ws+=w;}
  s/=ws;s*=.955+.05*g2+.04*g;
  if(kind==2&&abs(n.x)>.9&&abs(P.x)>.89&&P.z>.1){vec2 q=vec2((P.y+.25)/.0455,(P.z-.08)/.0506);vec2 c=(fract(q)-.5)*vec2(.0455,.0506);float d=length(c),e=fwidth(d);s*=mix(1.,.10,smoothstep(.0042+e,.0042-e,d)*step(abs(P.y),.243));}
  if(kind==3&&abs(P.y)<.0045&&P.z>.77){vec2 q=vec2(P.x,P.z)/.011,c=abs(fract(q)-.5);float e=fwidth(q.x)*1.2,r=min(smoothstep(.36+e,.36-e,c.x),smoothstep(.36+e,.36-e,c.y));float rim=max(smoothstep(.750,.7535,abs(P.x)),max(smoothstep(.9005,.903,P.z),smoothstep(.789,.786,P.z)));s*=mix(1.,.12,r*(1.-rim));}
  float a=1.-exp(-s*1.32);o=vec4(a*vec3(.985,.992,1.),1.);
}`;
