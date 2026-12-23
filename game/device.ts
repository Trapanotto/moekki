// Phones and tablets: fingers instead of a mouse, far less memory and a GPU
// that has to shed its heat through the case.
export const handheld =
  typeof matchMedia === 'function' && matchMedia('(hover: none) and (pointer: coarse)').matches
