// The last pass over the picture: the night's colours, dark corners and grain, and what the player feels: red edges
// when hurt, a torn and noisy picture as the dread comes near, and closing eyelids.
import * as THREE from 'three';

export interface Feel {
  hurt: number;
  dread: number;
  blink: number;
}
export function createLastPass(picture: THREE.Texture, glow: THREE.Texture) {
  const material = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tPicture: { value: picture },
      tGlow: { value: glow },
      t: { value: 0 },
      hurt: { value: 0 },
      dread: { value: 0 },
      blink: { value: 0 },
      aspect: { value: 1 },
      exposure: { value: 1.25 },
    },
    vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: `uniform sampler2D tPicture,tGlow;
uniform float t,hurt,dread,blink,aspect,exposure;
varying vec2 v;
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 film(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
// (one broken pixel would spread over its neighbours)
vec3 seen(vec2 p){
  vec3 k=texture2D(tPicture,p).rgb+texture2D(tGlow,p).rgb;
  return isnan(k.r+k.g+k.b)?vec3(0.):max(k,vec3(0.));
}
void main(){
  vec2 p=v;
  float beat=floor(t*13.);
  // bands of the picture slip sideways, now and then
  float band=floor(p.y*mix(26.,64.,hash(vec2(beat,3.))));
  float slip=step(1.-dread*.34,hash(vec2(band,beat)))*step(.45,hash(vec2(beat,9.)))*dread;
  p.x+=(hash(vec2(band,beat+7.))-.5)*.075*slip;
  p+=vec2(sin(p.y*34.+t*3.1),cos(p.x*27.-t*2.3))*.0016*dread;
  vec2 c=p-.5;
  float r=length(c*vec2(1.,.8));
  vec2 split=c*r*(.0035+dread*.022)+vec2(.006*slip,0.);
  vec2 pr=p+split, pb=p-split;
  vec3 k=vec3(seen(pr).r,seen(p).g,seen(pb).b);
  k*=exposure;
  float grey=dot(k,vec3(.25,.6,.15));
  // the eye sees little colour in the dark, and that blue; what is lit keeps its own
  k=mix(mix(vec3(grey),k,.5)*vec3(.84,1.,1.22),k,smoothstep(.02,.3,grey));
  k=mix(k,vec3(grey)*vec3(1.05,.98,1.),dread*.45);
  k=pow(film(k),vec3(1./2.2));
  k=mix(k,k*k*(3.-2.*k),.22);
  k+=vec3(.004,.010,.022)*(1.-smoothstep(0.,.25,grey));
  k*=1.-smoothstep(.34,.86,r)*(.58+.25*dread);
  float edge=smoothstep(.2,.68,r+.05*sin(atan(c.y,c.x)*7.+t));
  k=mix(k,vec3(.55,.035,.02)*(.35+k),hurt*edge*.9);
  float grain=hash(floor(v*vec2(aspect,1.)*820.)+fract(t)*91.)-.5;
  k+=grain*(.026+.16*dread*dread);
  k*=1.-.12*dread*step(.5,fract(v.y*230.+t*4.));
  // the lids: two soft arcs that meet a little under the middle
  if(blink>.001){
    float arc=c.x*c.x*.55, open=(1.-blink)*.78;
    float upper=smoothstep(open+.01,open-.07,v.y-.44+arc), lower=smoothstep(open*.8+.01,open*.8-.05,.44-v.y+arc);
    k*=mix(1.,upper*lower,smoothstep(0.,.12,blink))*(1.-smoothstep(.93,1.,blink));
  }
  gl_FragColor=vec4(k,1.);
}`,
  });
  return {
    material,
    set(feel: Feel, t: number, aspect: number): void {
      const u = material.uniforms;
      u.t.value = t % 64;
      u.hurt.value = feel.hurt;
      u.dread.value = feel.dread;
      u.blink.value = feel.blink;
      u.aspect.value = aspect;
    },
  };
}
