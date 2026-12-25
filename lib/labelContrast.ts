/** 밝은 바탕 위 어두운 글씨용. 긴 변을 1800px 이하로 줄인 RGBA 버퍼를 제자리에서 보정한다. */
export function normalizeLabelPixels(data: Uint8ClampedArray, width: number, height: number) {
  const stride = width + 1;
  const sums = new Uint32Array(stride * (height + 1));
  const radius = Math.max(8, Math.round(Math.min(width, height) / 36));
  const luminance = (i: number) => (77 * data[i] + 150 * data[i+1] + 29 * data[i+2] + 128) >> 8;
  // 누적합으로 각 픽셀 주변의 평균 밝기를 일정한 비용으로 구한다.
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += luminance((y * width + x) * 4);
      sums[(y+1)*stride + x+1] = sums[y*stride + x+1] + row;
    }
  }
  for (let y = 0; y < height; y++) {
    const top = Math.max(y - radius, 0), bottom = Math.min(y + radius + 1, height);
    for (let x = 0; x < width; x++) {
      const left = Math.max(x - radius, 0), right = Math.min(x + radius + 1, width);
      const area = (right-left) * (bottom-top);
      const sum = sums[bottom*stride+right] - sums[top*stride+right] - sums[bottom*stride+left] + sums[top*stride+left];
      const i = (y * width + x) * 4;
      const ratio = luminance(i) / Math.max(1, sum / area);
      const gray = Math.round(255 * (1 + 2.2 * (ratio - 0.82)));
      data[i] = data[i+1] = data[i+2] = gray;
    }
  }
}
