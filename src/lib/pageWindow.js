// 635: qué números de página se muestran: la primera, la última y las vecinas de la actual; null = «…». Índices desde 0.
export function pageWindow(current, pages) {
  const wanted = [...new Set([0, current - 1, current, current + 1, pages - 1])].filter((n) => n >= 0 && n < pages).sort((a, b) => a - b);
  return wanted.flatMap((n, i) => {
    const gap = i > 0 ? n - wanted[i - 1] : 1;
    if (gap === 2) return [n - 1, n];
    return gap > 2 ? [null, n] : [n];
  });
}
