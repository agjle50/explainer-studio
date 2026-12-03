// shader files import as their source text, #include inlined (kit/glsl-loader.cjs)
declare module "*.glsl" {
  const source: string;
  export default source;
}
declare module "*.frag" {
  const source: string;
  export default source;
}
declare module "*.vert" {
  const source: string;
  export default source;
}
