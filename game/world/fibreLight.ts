// Fuzzy and thin surfaces scatter a little of the light incident on
// the far side. Keep the same GGX lights and shadow atlases as the rest
// of the scene, with a fibre sheen and a broad sky and snow return in
// place of reflections from varnish and the indoor voxel integration.
export const fibreLight = {
  functions: `
 uniform vec4 fireLight;
 vec3 windowPool(vec3 v, vec3 n, float energy){
   float d2=dot(v,v);
   float wrap=clamp(.45+.55*dot(n,v)*inversesqrt(.01+d2),0.,1.);
   return vec3(.82,.325,.087)*wrap*energy/(1.+d2);
 }
 `,
  shade: `
 illuminate(surfaceNormal,eye,false,vec3(0.),vec3(0.));
 float nv=max(0.,dot(surfaceNormal,eye));
 float nl=dot(surfaceNormal,sunAxis);
 float grazing=1.-nv;
 float edge=grazing*grazing*grazing;
 float through=max(-nl,0.)*max(0.,-dot(eye,sunAxis));
 float forwardScatter=.14*through+.083*edge;
 vec3 paleFibre=sqrt(max(albedo,vec3(.0)));
 if(forwardScatter>.003){
    float sun=block(0,faceforward(surfaceNormal,-sunAxis,surfaceNormal));
    lightSum.directDiffuse+=sun*sunTint*paleFibre*forwardScatter;
 }
 float up=surfaceNormal.y*.5+.5;
 lightSum.indirectSpecular*=.43;
 lightSum.indirectDiffuse+=.082*albedo*skyLight*(1.-up)+.041*edge*paleFibre*skyLight;
 if(abs(worldSurface.x+2.)<14.&&abs(worldSurface.z)<12.){
   vec3 bounce=windowPool(vec3(2.13,1.96,2.94)-worldSurface,surfaceNormal,.97+.28*fireLight.z);
   bounce+=windowPool(vec3(-11.44,1.92,-0.53)-worldSurface,surfaceNormal,.78+.23*fireLight.y);
   bounce+=windowPool(vec3(-2.7,.81,1.2)-worldSurface,surfaceNormal,1.72*fireLight.x);
   lightSum.indirectDiffuse+=bounce*(albedo+.12*edge*paleFibre);
 }
 `,
}
