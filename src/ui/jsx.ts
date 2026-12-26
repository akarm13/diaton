/**
 * Compact lazy JSX factory injected by esbuild so `.tsx` files emit minified helper calls
 * instead of repeating `Spicetify.React.createElement` at every JSX tag, without dereferencing
 * `Spicetify.React` at module-evaluation time.
 */
export const __diatonFrag: any = Symbol.for('diaton.frag');

export function __diatonH(type: any, props: any, ...children: any[]) {
  const R = (globalThis as any).Spicetify.React;
  return R.createElement(type === __diatonFrag ? R.Fragment : type, props, ...children);
}
